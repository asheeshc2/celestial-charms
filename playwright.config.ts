import { defineConfig } from '@playwright/test';
import { loadTestEnv } from './scripts/test-env';
import { resolve } from 'node:path';
const testEnv = loadTestEnv();
Object.assign(process.env, testEnv, {
  DATABASE_URL: testEnv.TEST_DATABASE_URL,
});
process.env.TEST_DATABASE_URL = testEnv.E2E_DATABASE_URL;
process.env.PLAYWRIGHT_BROWSERS_PATH = resolve('.tools/playwright-browsers');
export default defineConfig({
  testDir: './tests/e2e',
  testIgnore: ['customer-auth-enabled.spec.ts','customer-requests.spec.ts'],
  fullyParallel: false,
  workers: 1,
  use: { baseURL: 'http://127.0.0.1:3101' },
  webServer: {
    command:
      'node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3101',
    url: 'http://127.0.0.1:3101',
    reuseExistingServer: false,
    timeout: 60000,
    env: {
      DATABASE_URL: testEnv.E2E_DATABASE_URL,
      AUTH_SECRET: testEnv.AUTH_SECRET,
      REVIEW_TOKEN_SECRET: testEnv.REVIEW_TOKEN_SECRET,
      APP_URL: 'http://127.0.0.1:3101',
      MEDIA_ROOT: './storage/e2e-media',
      PRIVATE_STAGING_ROOT: './storage/e2e-staging',
    },
  },
});
