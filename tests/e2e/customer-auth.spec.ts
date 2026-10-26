import { test,expect } from '@playwright/test';
import type { AppDb } from '../../src/db/client';
import { getTestDb,resetTestDatabase } from '../helpers/db';
let db:AppDb;
test.beforeAll(async()=>{db=await getTestDb();});
test.beforeEach(async()=>{await resetTestDatabase(db);});
test.afterAll(async()=>{await db.$client.end();});
test('closed account UI offers guest shopping and direct signup cannot create account',async({page})=>{
 await page.goto('/account');
 await expect(page.getByRole('heading',{name:'Your account'})).toBeVisible();
 await expect(page.getByRole('status')).toContainText('Customer accounts are unavailable');
 await expect(page.getByRole('status')).toContainText('guest request');
 await expect(page.getByRole('link',{name:'Continue shopping'})).toHaveAttribute('href','/shop');
 await expect(page.getByRole('button',{name:'Create account'})).toHaveCount(0);
 await expect(page.getByRole('button',{name:'Sign in'})).toHaveCount(0);
 await expect(page.getByRole('form',{name:'Request a recovery link'})).toHaveCount(0);
 const res=await page.request.post('/api/customer-auth/sign-up/email',{headers:{origin:'http://127.0.0.1:3101'},data:{name:'Synthetic',email:'synthetic@example.invalid',password:'very-long-synthetic-password'}});
 expect(res.status()).toBe(404);
});
test('verification and reset pages reject forged links without disclosing account data',async({page})=>{
 await page.goto('/account/verify?token=forged');
 await expect(page.getByRole('heading',{name:'Verify your email'})).toBeVisible();
 await page.getByRole('button',{name:'Verify email'}).click();
 await expect(page.getByRole('status')).toContainText('invalid');
 await page.goto('/account/reset?token=forged');
 await expect(page.getByRole('heading',{name:'Reset password'})).toBeVisible();
 await page.getByLabel('New password').fill('a-new-long-synthetic-password');
 await page.getByRole('button',{name:'Set new password'}).click();
 await expect(page.getByRole('status')).toContainText('invalid');
});
test('account token pages and auth API return private no-referrer headers',async({request})=>{
 const responses=[
  await request.get('/account/verify?token=forged'),
  await request.get('/account/reset?token=forged'),
  await request.post('/api/customer-auth/verify-email',{headers:{origin:'http://127.0.0.1:3101'},data:{token:'forged'}}),
  await request.post('/api/customer-auth/reset-password',{headers:{origin:'http://127.0.0.1:3101'},data:{token:'forged',newPassword:'synthetic-long-password'}}),
 ];
 for(const response of responses){
  expect(response.headers()['referrer-policy']).toBe('no-referrer');
  expect(response.headers()['cache-control']).toContain('no-store');
 }
});
