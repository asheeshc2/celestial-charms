import net from 'node:net';
import tls from 'node:tls';
import type { PoolConnection } from 'mysql2/promise';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { runtimeDbHarness } from '../helpers/runtime-db-harness.mjs';

let harness: ReturnType<typeof runtimeDbHarness>;
let networkAttempts: number;
beforeEach(() => {
  networkAttempts = 0;
  const deny = () => { networkAttempts++; throw new Error('Network forbidden in runtime DB regression'); };
  vi.spyOn(net.Socket.prototype, 'connect').mockImplementation(deny);
  vi.spyOn(net, 'connect').mockImplementation(deny);
  vi.spyOn(net, 'createConnection').mockImplementation(deny);
  vi.spyOn(tls, 'connect').mockImplementation(deny);
  vi.stubGlobal('fetch', deny);
  harness = runtimeDbHarness();
});
afterEach(async () => {
  try {
    await harness?.close();
    expect(networkAttempts).toBe(0);
  } finally {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  }
});

function runtimes(graph = harness.graph()) {
  const staff = graph.load('src/modules/auth/runtime.ts');
  const customer = graph.load('src/modules/customer-auth/runtime.ts');
  return { graph, staff, customer };
}

async function exerciseBoth(graph: ReturnType<typeof harness.graph>) {
  const { staff, customer } = runtimes(graph);
  await harness.fill(staff.getAuthRuntime().db);
  await harness.fill(customer.getCustomerAuthRuntime().db);
}

// These regressions catch module-local pools, global auth/wrapper caching,
// changed-URL reuse, and accidentally globalizing the owned createDb factory.
describe('runtime-only pool lifetime', () => {
  it('keeps one pool and five connections through eight fresh staff/customer module graphs', async () => {
    for (let index = 0; index < 8; index++) await exerciseBoth(harness.graph());
    expect(harness.pools).toHaveLength(1);
    expect(harness.open.size).toBe(5);
    expect(harness.state).toMatchObject({ created: 5, peak: 5 });
    expect(harness.pools[0].pool._closed).toBe(false);
  });

  it('survives the installed Next afterEmit server-entry invalidation', async () => {
    await harness.nextReloads(exerciseBoth);
    expect(harness.pools).toHaveLength(1);
    expect(harness.open.size).toBe(5);
  });

  it('caches each unchanged runtime while keeping staff/customer auth configuration distinct', () => {
    const { staff, customer } = runtimes();
    const a = staff.getAuthRuntime(), b = customer.getCustomerAuthRuntime();
    for (let index = 0; index < 100; index++) {
      expect(staff.getAuthRuntime()).toBe(a);
      expect(customer.getCustomerAuthRuntime()).toBe(b);
    }
    expect(a.auth).not.toBe(b.auth);
    expect(a.db.$client).toBe(b.db.$client);
    expect(a.auth.options.emailAndPassword.disableSignUp).toBe(true);
    expect(a.auth.options.advanced.cookiePrefix).toBeUndefined();
    expect(b.auth.options).toMatchObject({
      basePath: '/api/customer-auth', user: { modelName: 'customerUser' },
      session: { modelName: 'customerSession', cookieCache: { enabled: false } },
      account: { modelName: 'customerAccount' }, verification: { modelName: 'customerVerification' },
      advanced: { cookiePrefix: 'customer_auth' },
    });
  });

  it('queues concurrent consumers behind the one five-connection pool and releases all holders', async () => {
    const { staff, customer } = runtimes();
    const a = staff.getAuthRuntime().db.$client, b = customer.getCustomerAuthRuntime().db.$client;
    const held = await Promise.all(Array.from({ length: 5 }, () => a.getConnection()));
    let acquired = 0;
    const pending = Array.from({ length: 20 }, (_, index) => (index % 2 ? a : b).getConnection().then((connection: PoolConnection) => {
      acquired++;
      connection.release();
    }));
    try {
      await new Promise<void>(resolve => setImmediate(resolve));
      expect(acquired).toBe(0);
      expect(harness.open.size).toBe(5);
    } finally {
      held.forEach(connection => connection.release());
      await Promise.all(pending);
    }
    expect(acquired).toBe(20);
    expect(harness.pools).toHaveLength(1);
    expect(harness.pools[0].pool._freeConnections.length).toBe(5);
  });

  it('rejects a changed URL with a sanitized CONFIGURATION error before allocating', () => {
    const first = runtimes().staff.getAuthRuntime();
    harness.env.DATABASE_URL = 'mysql://different-user:changed-password@other.invalid/changed-db';
    const { staff } = runtimes();
    expect(() => staff.getAuthRuntime()).toThrow(expect.objectContaining({
      code: 'CONFIGURATION', message: 'Runtime database configuration changed; restart required.',
    }));
    expect(harness.pools).toHaveLength(1);
    harness.env.DATABASE_URL = 'mysql://fixture:synthetic-only@invalid.test/runtime';
    expect(staff.getAuthRuntime().db.$client).toBe(first.db.$client);
  });

  it('returns fresh Drizzle wrappers with the current graph schema around the same pool', () => {
    const firstGraph = harness.graph(), secondGraph = harness.graph();
    const firstClient = firstGraph.load('src/db/client.ts');
    const first = firstClient.getRuntimeDb(harness.env.DATABASE_URL);
    const again = firstClient.getRuntimeDb(harness.env.DATABASE_URL);
    const refreshed = secondGraph.load('src/db/client.ts').getRuntimeDb(harness.env.DATABASE_URL);
    expect(again).not.toBe(first);
    expect(refreshed).not.toBe(first);
    expect(refreshed.$client).toBe(first.$client);
    expect(refreshed._.fullSchema).toBe(secondGraph.load('src/db/schema.ts'));
    expect(refreshed._.fullSchema).not.toBe(first._.fullSchema);
  });

  it('keeps owned factories and successful/failed health probes isolated from runtime lifetime', async () => {
    const { graph, staff } = runtimes();
    const runtime = staff.getAuthRuntime().db;
    await harness.fill(runtime);
    const { createDb } = graph.load('src/db/client.ts');
    const a = createDb(harness.env.DATABASE_URL), b = createDb(harness.env.DATABASE_URL);
    expect(new Set([a.$client, b.$client, runtime.$client]).size).toBe(3);
    for (const db of [a, b, runtime]) expect(db.$client.pool.config).toMatchObject({
      connectionLimit: 5, connectionConfig: { timezone: 'Z', multipleStatements: false },
    });
    await a.$client.end();
    await harness.fill(b);
    await b.$client.end();
    const health = graph.load('src/app/api/health/route.ts');
    for (const fail of [false, true]) {
      harness.state.failQuery = fail;
      const response = await health.GET();
      expect(response.status).toBe(fail ? 503 : 200);
      expect(await response.json()).toEqual({ status: fail ? 'degraded' : 'ok' });
      expect(harness.pools.at(-1).pool._closed).toBe(true);
      expect(harness.open.size).toBe(5);
    }
    expect(harness.pools).toHaveLength(5);
    expect(runtime.$client.pool._closed).toBe(false);
    await harness.fill(runtime);
  });

  it.each(['staff', 'customer'] as const)('reuses the pool after %s auth construction fails', (kind) => {
    const { staff, customer } = runtimes();
    const get = kind === 'staff' ? staff.getAuthRuntime : customer.getCustomerAuthRuntime;
    harness.state.failAuth = true;
    for (let index = 0; index < 3; index++) expect(get).toThrow('Synthetic auth construction failure');
    harness.state.failAuth = false;
    expect(get().auth).toBeDefined();
    expect(harness.pools).toHaveLength(1);
  });

  it.each([
    { AUTH_SECRET: 'too-short' }, { DATABASE_URL: 'not-a-mysql-url' },
    { NODE_ENV: 'production' }, { AUTH_PROXY_CONTRACT: 'invalid-proxy-contract' },
  ])('rejects invalid runtime configuration before allocating: %j', (invalid) => {
    Object.assign(harness.env, invalid);
    const { staff, customer } = runtimes();
    expect(() => staff.getAuthRuntime()).toThrow();
    expect(() => customer.getCustomerAuthRuntime()).toThrow();
    expect(harness.pools).toHaveLength(0);
  });

  it('registers fresh customer senders in each refreshed configuration WeakMap', async () => {
    const first = runtimes(), second = runtimes();
    const a = first.customer.getCustomerAuthRuntime(), b = second.customer.getCustomerAuthRuntime();
    const oldSender = first.graph.load('src/modules/customer-auth/config.ts').customerSender;
    const newSender = second.graph.load('src/modules/customer-auth/config.ts').customerSender;
    const input = { kind: 'verify', to: 'synthetic@example.invalid', url: 'http://example.invalid/account/verify' };
    await oldSender(a.auth)(input);
    await newSender(b.auth)(input);
    expect(a.auth).not.toBe(b.auth);
    expect(first.staff.getAuthRuntime().auth).not.toBe(second.staff.getAuthRuntime().auth);
    expect(() => newSender(a.auth)).toThrow('Customer mail is unavailable.');
    expect(harness.mail).toEqual([{ db: a.db, input }, { db: b.db, input }]);
    expect(a.db).not.toBe(b.db);
    expect(a.db.$client).toBe(b.db.$client);
  });
});
