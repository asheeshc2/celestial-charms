import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterAll, expect, it } from 'vitest';
import { loadTestEnv } from '../../scripts/test-env';

const directory = mkdtempSync(join(process.env.TMPDIR!, 'cc-parsed-env-'));
const path = join(directory, '.env.test.local');
const fixture = {
  TEST_PURPOSE: 'celestial-charms-foundation',
  TEST_DATABASE_URL:
    'mysql://cc_test:synthetic@127.0.0.1:3318/celestial_charms_integration_test',
  E2E_DATABASE_URL:
    'mysql://cc_test:synthetic@127.0.0.1:3318/celestial_charms_e2e_test',
  AUTH_SECRET: 'synthetic-file-auth'.repeat(3),
  REVIEW_TOKEN_SECRET: 'synthetic-file-review'.repeat(3),
};
function save(values: Record<string, string>) {
  writeFileSync(
    path,
    Object.entries(values)
      .map(([key, value]) => `${key}=${value}`)
      .join('\n'),
  );
}
afterAll(() => rmSync(directory, { recursive: true, force: true }));
it('returns only validated parsed test keys, not ambient or arbitrary file keys', () => {
  const ambientBefore = { ...process.env };
  save({
    ...fixture,
    DATABASE_URL: 'mysql://never-use.invalid/staging',
    UNTRUSTED_EXTRA: 'ignored',
  });
  expect(loadTestEnv(path)).toEqual(fixture);
  expect(process.env).toEqual(ambientBefore);
});
it.each([
  ['TEST_PURPOSE', 'different-project'],
  ['AUTH_SECRET', 'short'],
  ['REVIEW_TOKEN_SECRET', 'short'],
  ['TEST_DATABASE_URL', 'mysql://cc_test:synthetic@127.0.0.1:3318/staging'],
  ['E2E_DATABASE_URL', fixture.TEST_DATABASE_URL],
  ['TEST_DATABASE_URL', `${fixture.TEST_DATABASE_URL}?unsafe=true`],
  [
    'E2E_DATABASE_URL',
    'mysql://cc_test:synthetic@public.invalid:3318/celestial_charms_e2e_test',
  ],
])(
  'rejects invalid file %s with a redacted configuration error',
  (key, value) => {
    save({ ...fixture, [key]: value });
    expect(() => loadTestEnv(path)).toThrow(
      expect.objectContaining({
        code: 'CONFIGURATION',
        message: 'Test environment file is missing or invalid.',
      }),
    );
  },
);
