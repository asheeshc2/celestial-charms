import {test,expect} from '@playwright/test';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog,seedPolicy} from '../helpers/fixtures';
import {orderRequest,requestItem} from '../../src/db/schema';
import type {AppDb} from '../../src/db/client';
let db:AppDb;
test.beforeAll(async()=>{db=await getTestDb();});test.beforeEach(async()=>{await resetTestDatabase(db);});test.afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
test('readiness is generic and a lost acknowledgement retries exactly once without orphan rows',async({page,request})=>{
 const health=await request.get('/api/health');expect(health.status()).toBe(200);expect(await health.json()).toEqual({status:'ok'});expect(health.headers()['cache-control']).toContain('no-store');
 await seedPolicy(db,'synthetic-policy');const item=await seedCatalog(db,{status:'PUBLISHED',quantity:5,priceMinor:12345});await page.goto(`/products/${item.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await page.getByRole('button',{name:'Accept current review'}).click();await page.getByRole('link',{name:'Continue to order request'}).click();await page.getByLabel('Name').fill('Synthetic Buyer');await page.getByLabel('Email').fill('buyer@example.test');await page.getByLabel('Phone').fill('9999999999');await page.getByLabel('Indian state').selectOption('KA');await page.getByLabel('PIN code').fill('560001');await page.getByRole('checkbox',{name:/acknowledge the published privacy policy/i}).check();
 let first=true;await page.route('**/api/requests',async route=>{if(first){first=false;expect((await route.fetch()).status()).toBe(200);await route.abort('failed');}else await route.continue();});
 await page.getByRole('button',{name:'Send order request'}).click();await expect(page.getByText(/Network unavailable/)).toBeVisible();expect(await db.select().from(orderRequest)).toHaveLength(1);await page.getByRole('button',{name:'Send order request'}).click();await expect(page).toHaveURL(/\/request\/received$/);expect(await db.select().from(orderRequest)).toHaveLength(1);expect(await db.select().from(requestItem)).toHaveLength(1);
});
