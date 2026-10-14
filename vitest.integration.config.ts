import { defineConfig } from 'vitest/config';
import { config } from 'dotenv';
config({ path: '.env.test.local', override: true, quiet: true });
export default defineConfig({ test: { environment: 'node', include: ['tests/integration/**/*.test.ts'], fileParallelism: false, maxWorkers: 1, testTimeout: 15000, hookTimeout: 30000 } });
