import { defineConfig } from 'vitest/config';
import { loadTestEnv } from './scripts/test-env.js';
const testEnv = loadTestEnv();
Object.assign(process.env, testEnv, {
  DATABASE_URL: testEnv.TEST_DATABASE_URL,
});
export default defineConfig({
  envDir: false,
  test: {
    environment: 'node',
    include: ['tests/integration/**/*.test.ts'],
    fileParallelism: false,
    maxWorkers: 1,
    testTimeout: 15000,
    hookTimeout: 30000,
  },
});
