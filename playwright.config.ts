import { defineConfig } from '@playwright/test';
import { config } from 'dotenv';
import { resolve } from 'node:path';
config({ path: '.env.test.local', override: true, quiet: true });
if (!process.env.E2E_DATABASE_URL || !process.env.AUTH_SECRET || !process.env.REVIEW_TOKEN_SECRET) throw new Error('Run db:test:prepare before E2E.');
process.env.TEST_DATABASE_URL=process.env.E2E_DATABASE_URL;
process.env.PLAYWRIGHT_BROWSERS_PATH=resolve('.tools/playwright-browsers');
export default defineConfig({
 testDir:'./tests/e2e', fullyParallel:false, workers:1,
 use:{baseURL:'http://127.0.0.1:3101'},
 webServer:{command:'node node_modules/next/dist/bin/next dev --hostname 127.0.0.1 --port 3101',url:'http://127.0.0.1:3101',reuseExistingServer:false,timeout:60000,env:{DATABASE_URL:process.env.E2E_DATABASE_URL,AUTH_SECRET:process.env.AUTH_SECRET,REVIEW_TOKEN_SECRET:process.env.REVIEW_TOKEN_SECRET,APP_URL:'http://127.0.0.1:3101',MEDIA_ROOT:'./storage/e2e-media',PRIVATE_STAGING_ROOT:'./storage/e2e-staging'}}
});
