import { defineConfig } from '@playwright/test';
import { resolve } from 'node:path';
import { randomBytes } from 'node:crypto';
import { loadTestEnv } from './scripts/test-env';
const env=loadTestEnv();
// Playwright loads this config again in its worker; retain one isolated key across processes.
const key=process.env.PLAYWRIGHT_CUSTOMER_SMTP_KEY??randomBytes(32).toString('base64');
process.env.PLAYWRIGHT_CUSTOMER_SMTP_KEY=key;
const captureFile=resolve('storage/e2e-customer-mail.jsonl');
Object.assign(process.env,env,{DATABASE_URL:env.TEST_DATABASE_URL,TEST_DATABASE_URL:env.E2E_DATABASE_URL,SMTP_CONFIG_KEY:key,CAPTURE_MAIL_FILE:captureFile,CUSTOMER_AUTH_RELEASE_ENABLED:'true',CUSTOMER_PRIVACY_APPROVED:'true',CUSTOMER_ABUSE_CONTROLS_APPROVED:'true',PLAYWRIGHT_BROWSERS_PATH:resolve('.tools/playwright-browsers')});
export default defineConfig({
 testDir:'./tests/e2e',testMatch:['customer-auth-enabled.spec.ts','customer-requests.spec.ts'],fullyParallel:false,workers:1,
 projects:[{name:'desktop',use:{viewport:{width:1280,height:800}}},{name:'mobile',testMatch:'customer-requests.spec.ts',use:{viewport:{width:390,height:844},isMobile:true,hasTouch:true}}],
 use:{baseURL:'http://127.0.0.1:3101'},
 webServer:{command:'node tests/helpers/start-customer-e2e.mjs',url:'http://127.0.0.1:3101',reuseExistingServer:false,timeout:60000,
 env:{...env,DATABASE_URL:env.E2E_DATABASE_URL,AUTH_SECRET:env.AUTH_SECRET,REVIEW_TOKEN_SECRET:env.REVIEW_TOKEN_SECRET,APP_URL:'http://127.0.0.1:3101',MEDIA_ROOT:'./storage/e2e-media',PRIVATE_STAGING_ROOT:'./storage/e2e-staging',SMTP_CONFIG_KEY:key,CAPTURE_MAIL_FILE:captureFile,PLAYWRIGHT_CAPTURE_SMTP:'true',CUSTOMER_AUTH_RELEASE_ENABLED:'true',CUSTOMER_PRIVACY_APPROVED:'true',CUSTOMER_ABUSE_CONTROLS_APPROVED:'true'}}
});
