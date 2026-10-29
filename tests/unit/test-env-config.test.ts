import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterAll, expect, it } from 'vitest';

// Synthetic only. Every real entry point must reject before Docker/DB access.
const root = resolve('.');
const scratch = mkdtempSync(join(process.env.TMPDIR!, 'cc-test-env-'));
const entries = [
  'vitest.integration.config.ts',
  'playwright.config.ts',
  'scripts/test-database.ts',
];
const inherited = {
  ...process.env,
  TEST_PURPOSE: 'celestial-charms-foundation',
  TEST_DATABASE_URL:
    'mysql://cc_test:synthetic@127.0.0.1:3318/celestial_charms_integration_test',
  E2E_DATABASE_URL:
    'mysql://cc_test:synthetic@127.0.0.1:3318/celestial_charms_e2e_test',
  AUTH_SECRET: 'inherited-not-a-fixture'.repeat(3),
  REVIEW_TOKEN_SECRET: 'inherited-not-a-fixture'.repeat(3),
  PATH: `${scratch}:${process.env.PATH}`,
};
writeFileSync(
  join(scratch, 'docker'),
  '#!/bin/sh\nprintf attempted > "$PWD/docker-attempted"\nexit 1\n',
  { mode: 0o700 },
);
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

it.each(['vitest.unit.config.ts', 'vitest.integration.config.ts'])(
  '%s does not autoload local environment files',
  (entry) => {
    writeFileSync(join(scratch, '.env.test.local'), Object.entries(inherited)
      .filter(([key]) => ['TEST_PURPOSE', 'TEST_DATABASE_URL', 'E2E_DATABASE_URL', 'AUTH_SECRET', 'REVIEW_TOKEN_SECRET'].includes(key))
      .map(([key, value]) => `${key}=${value}`).join('\n'));
    writeFileSync(join(scratch, '.env.local'), 'VITE_PRIVATE_SENTINEL=synthetic-local-file\n');
    const result = spawnSync(process.execPath, [
      '--import', resolve('node_modules/tsx/dist/loader.mjs'), '--input-type=module', '-e',
      `import config from ${JSON.stringify(join(root, entry))};
       import { resolveConfig } from ${JSON.stringify(join(root, 'node_modules/vite/dist/node/index.js'))};
       const resolved = await resolveConfig({...config, root: process.cwd(), configFile: false}, 'serve', 'test');
       console.log(JSON.stringify({leaked: resolved.env.VITE_PRIVATE_SENTINEL ?? null}));`,
    ], {cwd: scratch, env: inherited, encoding: 'utf8'});
    expect(result.status, result.stderr).toBe(0);
    expect(JSON.parse(result.stdout.trim())).toEqual({leaked: null});
  },
);

it.each(entries)(
  '%s rejects a missing explicit test file despite valid inherited keys',
  (entry) => {
    rmSync(join(scratch, '.env.test.local'), { force: true });
    rmSync(join(scratch, 'docker-attempted'), { force: true });
    const result = spawnSync(
      process.execPath,
      [
        '--import',
        resolve('node_modules/tsx/dist/loader.mjs'),
        join(root, entry),
      ],
      { cwd: scratch, env: inherited, encoding: 'utf8' },
    );
    expect(result.status).not.toBe(0);
    expect(result.stderr).toContain(
      'Test environment file is missing or invalid.',
    );
    expect(() =>
      execFileSync('test', ['!', '-e', join(scratch, 'docker-attempted')]),
    ).not.toThrow();
  },
);

it.each(entries)(
  '%s rejects each omitted required file key without inherited fallback',
  (entry) => {
    const required = [
      'TEST_PURPOSE',
      'TEST_DATABASE_URL',
      'E2E_DATABASE_URL',
      'AUTH_SECRET',
      'REVIEW_TOKEN_SECRET',
    ] as const;
    for (const missing of required) {
      const contents = required
        .filter((key) => key !== missing)
        .map((key) => `${key}=${inherited[key]}`)
        .join('\n');
      writeFileSync(join(scratch, '.env.test.local'), contents);
      rmSync(join(scratch, 'docker-attempted'), { force: true });
      const result = spawnSync(
        process.execPath,
        [
          '--import',
          resolve('node_modules/tsx/dist/loader.mjs'),
          join(root, entry),
        ],
        { cwd: scratch, env: inherited, encoding: 'utf8' },
      );
      expect(result.status, `${entry} missing ${missing}`).not.toBe(0);
      expect(result.stderr, `${entry} missing ${missing}`).toContain(
        'Test environment file is missing or invalid.',
      );
      expect(() =>
        execFileSync('test', ['!', '-e', join(scratch, 'docker-attempted')]),
      ).not.toThrow();
    }
  },
);
