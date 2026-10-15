import {test,expect} from '@playwright/test';
import {eq} from 'drizzle-orm';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog,seedPolicy} from '../helpers/fixtures';
import {orderRequest,requestEvent,inventoryBalance} from '../../src/db/schema';
import type {AppDb} from '../../src/db/client';
let db:AppDb;
test.beforeAll(async()=>{db=await getTestDb();});
test.beforeEach(async()=>{await resetTestDatabase(db);});
test.afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
test('lost response retry returns original receipt, clears only acknowledged cart lines and never exposes contact',async({page,request})=>{
 const item=await seedCatalog(db,{status:'PUBLISHED',quantity:5,priceMinor:12345});await seedPolicy(db,'test-policy-v1');
 await page.goto(`/products/${item.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await page.getByRole('button',{name:'Accept current review'}).click();await page.getByRole('link',{name:'Continue to order request'}).click();
 await page.getByLabel('Name').fill('Synthetic Buyer');await page.getByLabel('Email').fill('buyer@example.test');await page.getByLabel('Phone').fill('+919876543210');await page.getByLabel('Indian state').selectOption('KA');await page.getByLabel('PIN code').fill('560001');await page.getByRole('checkbox',{name:/acknowledge the published privacy policy/i}).check();await expect(page.getByText('Synthetic test fixture. Not approved policy text.')).toBeVisible();
 let swallowed=false;await page.route('**/api/requests',async route=>{if(!swallowed){swallowed=true;const response=await route.fetch();expect(response.status()).toBe(200);await route.abort('failed');}else await route.continue();});
 await page.getByRole('button',{name:'Send order request'}).click();await expect(page.getByText('Network unavailable. Your cart was kept; retry this request.')).toBeVisible();expect(await db.select().from(orderRequest)).toHaveLength(1);expect(await page.evaluate(()=>localStorage.getItem('celestial-charms-cart'))).toContain(item.variantId);
 await page.getByRole('button',{name:'Send order request'}).click();await expect(page).toHaveURL(/\/request\/received$/);await expect(page.getByText(/awaiting review/i)).toBeVisible();const rows=await db.select().from(orderRequest);expect(rows).toHaveLength(1);expect(await db.select().from(requestEvent)).toHaveLength(1);expect((await db.select().from(inventoryBalance).where(eq(inventoryBalance.variantId,item.variantId)))[0].quantity).toBe(5);expect(await page.evaluate(()=>localStorage.getItem('celestial-charms-cart'))).not.toContain(item.variantId);expect(await page.evaluate(()=>JSON.stringify(localStorage))).not.toContain('buyer@example.test');
 const get=await request.get('/api/requests');expect(get.status()).toBe(405);expect(await get.text()).not.toContain('buyer@example.test');const detail=await request.get(`/api/requests/${rows[0].id}`);expect(detail.status()).toBe(404);expect(await detail.text()).not.toContain('buyer@example.test');
});
test('unconfigured policy prevents form submission without inventing policy text',async({page})=>{const item=await seedCatalog(db,{status:'PUBLISHED'});await page.goto(`/products/${item.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await page.getByRole('button',{name:'Accept current review'}).click();await page.getByRole('link',{name:'Continue to order request'}).click();await expect(page.getByText(/privacy policy is not configured/i)).toBeVisible();await expect(page.getByRole('button',{name:'Send order request'})).toHaveCount(0);expect(await db.select().from(orderRequest)).toHaveLength(0);});

test('committed receipt remains visible and cart remains retryable if receipt storage throws',async({page})=>{
 const item=await seedCatalog(db,{status:'PUBLISHED',quantity:5});await seedPolicy(db,'test-policy-v1');
 await page.goto(`/products/${item.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await page.getByRole('button',{name:'Accept current review'}).click();await page.getByRole('link',{name:'Continue to order request'}).click();
 await page.getByLabel('Name').fill('Synthetic Buyer');await page.getByLabel('Email').fill('buyer@example.test');await page.getByLabel('Phone').fill('+919876543210');await page.getByLabel('Indian state').selectOption('KA');await page.getByLabel('PIN code').fill('560001');await page.getByRole('checkbox',{name:/acknowledge the published privacy policy/i}).check();
 await page.evaluate(()=>{const original=Storage.prototype.setItem;let blocked=true;Storage.prototype.setItem=function(key,value){if(key==='celestial-charms-receipt'&&blocked){blocked=false;throw new DOMException('Storage disabled','QuotaExceededError');}return original.call(this,key,value);};});
 await page.getByRole('button',{name:'Send order request'}).click();
 await expect.poll(async()=>(await db.select().from(orderRequest)).length).toBe(1);const [row]=await db.select().from(orderRequest);await expect(page.getByText(`Reference: ${row.reference}`)).toBeVisible();await expect(page.getByText(/network unavailable/i)).toHaveCount(0);expect(await page.evaluate(()=>localStorage.getItem('celestial-charms-cart'))).toContain(item.variantId);expect(await page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'))).toBeTruthy();await expect(page.getByRole('button',{name:'Send order request'})).toBeVisible();
 await page.getByRole('button',{name:'Send order request'}).click();await expect(page).toHaveURL(/\/request\/received$/);await expect(page.getByText(row.reference)).toBeVisible();expect(await db.select().from(orderRequest)).toHaveLength(1);
});

test('new cart review and contact edits made during POST survive the older acknowledgement',async({page})=>{
 const item=await seedCatalog(db,{status:'PUBLISHED',quantity:5});await seedPolicy(db,'test-policy-v1');
 await page.goto(`/products/${item.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await page.getByRole('button',{name:'Accept current review'}).click();await page.getByRole('link',{name:'Continue to order request'}).click();
 await page.getByLabel('Name').fill('Synthetic Buyer');await page.getByLabel('Email').fill('buyer@example.test');await page.getByLabel('Phone').fill('+919876543210');await page.getByLabel('Indian state').selectOption('KA');await page.getByLabel('PIN code').fill('560001');await page.getByRole('checkbox',{name:/acknowledge the published privacy policy/i}).check();
 let release!:()=>void;const hold=new Promise<void>(resolve=>{release=resolve;});let started!:()=>void;const sent=new Promise<void>(resolve=>{started=resolve;});
 await page.route('**/api/requests',async route=>{const response=await route.fetch();expect(response.status()).toBe(200);started();await hold;await route.fulfill({response});});
 try{
  await page.getByRole('button',{name:'Send order request'}).click();await sent;
  await page.evaluate(()=>{const frame=document.createElement('iframe');frame.setAttribute('data-cart-review','');frame.src='/cart';document.body.append(frame);});
  const cart=page.frameLocator('iframe[data-cart-review]');await cart.getByLabel(`Quantity for ${item.variantId}`).fill('2');await cart.getByRole('button',{name:'Review cart'}).click();await cart.getByRole('button',{name:'Accept current review'}).click();
  await expect.poll(()=>page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'))).not.toBeNull();const newerToken=await page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'));await page.getByLabel('Email').fill('newer@example.test');
  release();const [row]=await db.select().from(orderRequest);await expect(page.getByText(`Reference: ${row.reference}`)).toBeVisible();await expect(page).toHaveURL(/\/request$/);await expect(page.getByLabel('Email')).toHaveValue('newer@example.test');expect(await page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'))).toBe(newerToken);expect(await page.evaluate(()=>localStorage.getItem('celestial-charms-cart'))).toContain('"quantity":2');await expect(page.getByRole('button',{name:'Send order request'})).toBeVisible();
 }finally{release();}
});
