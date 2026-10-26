import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { readFileSync, existsSync, statSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import vm from 'node:vm';

const root = resolve(import.meta.dirname, '../..');
const requireDependency = createRequire(join(root, 'package.json'));
const ts = requireDependency('typescript');
const compiled = new Map();

// Keep real mysql2 allocation/queue/release/end and real Drizzle. Replace only
// physical connections, Better Auth construction and outbound mail. App auth
// configurations (including the customer sender WeakMap) are evaluated normally.
export function runtimeDbHarness() {
  const pools = [], open = new Set(), mail = [];
  const state = { failAuth: false, failQuery: false, created: 0, peak: 0 };
  class MemoryConnection extends EventEmitter {
    constructor(pool, options) {
      super();
      this._pool = pool;
      this.config = options.config;
      this._released = false;
      this.lastActiveTime = Date.now();
      this.threadId = ++state.created;
      open.add(this);
      state.peak = Math.max(state.peak, open.size);
    }
    connect(callback) { process.nextTick(() => callback(null)); }
    release() {
      if (this._released || !this._pool) return;
      this._released = true;
      this.lastActiveTime = Date.now();
      this._pool.releaseConnection(this);
    }
    query(command) {
      process.nextTick(() => {
        command.onResult(state.failQuery ? new Error('Synthetic query failure') : null, [[1]], []);
        command.emit('end');
      });
      return command;
    }
    _realEnd(callback) { open.delete(this); process.nextTick(() => callback(null)); }
  }
  // Restore the dependency cache after each case; never leave the fake socket
  // boundary installed for other test files or rely on import ordering.
  const mysqlRoot = dirname(requireDependency.resolve('mysql2/package.json'));
  const saved = new Map(Object.entries(requireDependency.cache).filter(([file]) => file.startsWith(mysqlRoot + '/')));
  for (const file of saved.keys()) delete requireDependency.cache[file];
  const connectionFile = join(mysqlRoot, 'lib/pool_connection.js');
  requireDependency.cache[connectionFile] = { id: connectionFile, filename: connectionFile, loaded: true, exports: MemoryConnection };
  const mysql = requireDependency('mysql2/promise');
  const createPool = mysql.createPool;
  mysql.createPool = options => {
    const pool = createPool(options);
    pools.push(pool);
    return pool;
  };
  const env = {
    NODE_ENV: 'development', DATABASE_URL: 'mysql://fixture:synthetic-only@invalid.test/runtime',
    AUTH_SECRET: 'synthetic-only-auth-secret-000000000000',
    REVIEW_TOKEN_SECRET: 'synthetic-only-review-secret-000000000',
    APP_URL: 'http://example.invalid', MEDIA_ROOT: '/synthetic/media', PRIVATE_STAGING_ROOT: '/synthetic/staging',
  };
  // Every fresh graph shares this realm, but gets its own module cache and
  // schema/auth objects. No production source substitutions or env-file loader.
  const realm = vm.createContext({ process: { env }, Buffer, URL, crypto, console });
  function graph() {
    const cache = new Map();
    function load(relative) {
      const file = resolve(root, relative);
      assert(file.startsWith(join(root, 'src') + '/'), 'Only application source may enter the graph');
      if (cache.has(file)) return cache.get(file).exports;
      const loaded = { exports: {} };
      cache.set(file, loaded);
      if (!compiled.has(file)) compiled.set(file, ts.transpileModule(readFileSync(file, 'utf8'), {
        fileName: file, compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true },
      }).outputText);
      const localRequire = spec => {
        if (spec === 'better-auth') return { betterAuth: options => {
          if (state.failAuth) throw new Error('Synthetic auth construction failure');
          return { options };
        } };
        if (spec === 'next/server') return { NextResponse: { json: (body, init) => Response.json(body, init) } };
        if (spec === '../mail/service') return { sendAccountMail: async (db, input) => { mail.push({ db, input }); } };
        if (spec.startsWith('.')) {
          const base = resolve(dirname(file), spec);
          const found = [base, `${base}.ts`, join(base, 'index.ts')].find(candidate => existsSync(candidate) && statSync(candidate).isFile());
          assert(found, `Missing source import: ${spec}`);
          return load(found);
        }
        return requireDependency(spec);
      };
      vm.runInContext(`(function(require,module,exports){${compiled.get(file)}\n})`, realm, { filename: file })(localRequire, loaded, loaded.exports);
      return loaded.exports;
    }
    return { load };
  }
  return {
    graph, env, pools, open, mail, state,
    async fill(db) {
      const held = await Promise.all(Array.from({ length: 5 }, () => db.$client.getConnection()));
      held.forEach(connection => connection.release());
    },
    async nextReloads(visit) {
      // Narrow characterization of the installed webpack invalidation hook,
      // not a claim that this is a full Next compilation or real database test.
      const { NextJsRequireCacheHotReloader } = requireDependency('next/dist/build/webpack/plugins/nextjs-require-cache-hot-reloader.js');
      let afterEmit;
      new NextJsRequireCacheHotReloader({ serverComponents: true }).apply({ hooks: {
        assetEmitted: { tap() {} },
        afterEmit: { tapPromise(_name, callback) { afterEmit = callback; } },
      } });
      const output = mkdtempSync(join(tmpdir(), 'runtime-db-hmr-'));
      const entry = join(output, 'app/page.js');
      const key = Symbol.for('celestial-charms.test.graph-loader');
      mkdirSync(dirname(entry));
      writeFileSync(entry, "module.exports = globalThis[Symbol.for('celestial-charms.test.graph-loader')]();\n");
      globalThis[key] = graph;
      try {
        for (let index = 0; index < 8; index++) {
          await visit(requireDependency(entry));
          await afterEmit({ outputOptions: { path: output }, entrypoints: new Map([['app/page', {}]]) });
          assert.equal(requireDependency.cache[entry], undefined, 'Next must invalidate the server entry');
        }
      } finally {
        delete globalThis[key];
        delete requireDependency.cache[entry];
        rmSync(output, { recursive: true, force: true });
      }
    },
    async close() {
      try {
        await Promise.all(pools.filter(pool => !pool.pool._closed).map(pool => pool.end()));
        assert.equal(open.size, 0, 'All synthetic connections must be cleaned up');
      } finally {
        for (const file of Object.keys(requireDependency.cache)) if (file.startsWith(mysqlRoot + '/')) delete requireDependency.cache[file];
        for (const [file, cached] of saved) requireDependency.cache[file] = cached;
      }
    },
  };
}
