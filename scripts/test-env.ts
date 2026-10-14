import { readFileSync } from 'node:fs';
import { parse } from 'dotenv';
import { readEnv } from '../src/lib/env.js';
import { ServiceError } from '../src/lib/errors.js';

export type TestEnv = {
  TEST_PURPOSE: string;
  TEST_DATABASE_URL: string;
  E2E_DATABASE_URL: string;
  AUTH_SECRET: string;
  REVIEW_TOKEN_SECRET: string;
};

// Parse the explicit file, never dotenv's merged process.env. Error text must not
// include file contents, secrets, connection URLs, or the underlying parse error.
export function loadTestEnv(path = '.env.test.local'): TestEnv {
  try {
    const parsed = parse(readFileSync(path));
    const keys = [
      'TEST_PURPOSE',
      'TEST_DATABASE_URL',
      'E2E_DATABASE_URL',
      'AUTH_SECRET',
      'REVIEW_TOKEN_SECRET',
    ] as const;
    const result = {} as TestEnv;
    for (const key of keys) {
      if (!parsed[key]?.trim()) throw new Error();
      result[key] = parsed[key];
    }
    if (result.TEST_PURPOSE !== 'celestial-charms-foundation')
      throw new Error();
    for (const [key, schema] of [
      ['TEST_DATABASE_URL', 'celestial_charms_integration_test'],
      ['E2E_DATABASE_URL', 'celestial_charms_e2e_test'],
    ] as const) {
      const url = new URL(result[key]);
      if (
        url.protocol !== 'mysql:' ||
        url.hostname !== '127.0.0.1' ||
        url.port !== '3318' ||
        url.username !== 'cc_test' ||
        url.pathname !== `/${schema}` ||
        url.search ||
        url.hash
      )
        throw new Error();
    }
    readEnv({
      DATABASE_URL: result.TEST_DATABASE_URL,
      AUTH_SECRET: result.AUTH_SECRET,
      REVIEW_TOKEN_SECRET: result.REVIEW_TOKEN_SECRET,
      APP_URL: 'http://127.0.0.1:3101',
      MEDIA_ROOT: './storage/test-media',
      PRIVATE_STAGING_ROOT: './storage/test-staging',
    });
    return result;
  } catch {
    throw new ServiceError(
      'CONFIGURATION',
      'Test environment file is missing or invalid.',
    );
  }
}
