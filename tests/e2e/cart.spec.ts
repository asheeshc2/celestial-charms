import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {eq} from 'drizzle-orm';
import {randomUUID} from 'node:crypto';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';
import {product,productVariant,inventoryBalance} from '../../src/db/schema';
import type {AppDb} from '../../src/db/client';
const evidenceRoot=`.superpowers/sdd/2026-10-28-storefront-navigation-revamp/visual/${process.env.RETAIL_EVIDENCE_RUN??'regression'}/cart`;
let db:AppDb;
test.beforeAll(async()=>{db=await getTestDb();});
test.beforeEach(async()=>{await resetTestDatabase(db);});
test.afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
test('add, edit, remove and reload cart; review current price and keep in-flight edits',async({page})=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:700,quantity:5});const b=await seedCatalog(db,{status:'PUBLISHED',priceMinor:1200,quantity:5});
 await page.goto(`/products/${a.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto(`/products/${b.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();const initialResponsePromise=page.waitForResponse(response=>response.url().endsWith('/api/cart/review'));await page.goto('/cart');await initialResponsePromise;await expect(page.getByText('Synthetic variant',{exact:true})).toHaveCount(2);
 await page.reload();await expect(page.getByText('Synthetic variant',{exact:true})).toHaveCount(2);
 await page.locator(`[id=\"qty-${a.variantId}\"]`).fill('2');await page.getByRole('button',{name:'Review cart'}).click();await expect(page.getByText('₹26.00')).toBeVisible();await page.getByRole('button',{name:'Accept current review'}).click();await expect(page.getByRole('link',{name:'Continue to order request'})).toBeVisible();expect(await page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'))).toEqual(expect.any(String));
 for(const width of [390,768,1280]){await page.setViewportSize({width,height:850});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);await page.screenshot({path:`${evidenceRoot}/task7-cart-${width}.png`,caret:'initial',fullPage:true});}
 await db.update(productVariant).set({priceMinor:900,version:2}).where(eq(productVariant.id,a.variantId));await page.getByRole('button',{name:'Review cart'}).click();await expect(page.getByText(/price changed/i)).toBeVisible();await expect(page.getByRole('link',{name:'Continue to order request'})).toHaveCount(0);
 let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});let seen!:()=>void;const intercepted=new Promise<void>(resolve=>{seen=resolve;});await page.route('**/api/cart/review',async route=>{seen();await gate;await route.continue();});const pending=page.getByRole('button',{name:'Accept current review'}).click();await intercepted;await page.locator(`[id=\"qty-${a.variantId}\"]`).fill('3');release();await pending;await expect(page.locator(`[id=\"qty-${a.variantId}\"]`)).toHaveValue('3');await expect(page.getByText('₹30.00')).toHaveCount(0);expect(await page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'))).toBeNull();await expect(page.getByRole('link',{name:'Continue to order request'})).toHaveCount(0);await page.unroute('**/api/cart/review');
 await page.locator(`[id="qty-${b.variantId}"]`).locator('..').getByRole('button',{name:/Remove/}).click();await page.reload();await expect(page.getByText('Synthetic variant',{exact:true})).toHaveCount(1);await expect(page.locator(`[id=\"qty-${a.variantId}\"]`)).toHaveValue('3');
 await page.route('**/api/cart/review',route=>route.abort());await page.getByRole('button',{name:'Review cart'}).click();await expect(page.getByText('Review unavailable. Your cart was kept; please try again.')).toBeVisible();await page.reload();await expect(page.locator(`[id=\"qty-${a.variantId}\"]`)).toHaveValue('3');
});
test('real HTTP accepts fifty long-name MySQL options and round-trips their signed review',async({request})=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:100});
 await db.update(product).set({name:'星'.repeat(255)}).where(eq(product.id,a.productId));
 await db.update(productVariant).set({name:'星'.repeat(255),sku:'S'.repeat(64)}).where(eq(productVariant.id,a.variantId));
 const variants=Array.from({length:49},()=>randomUUID());
 await db.insert(productVariant).values(variants.map((id,index)=>({id,productId:a.productId,name:'星'.repeat(255),sku:`S${String(index).padStart(63,'0')}`,mode:'READY_STOCK' as const,priceMinor:100})));
 await db.insert(inventoryBalance).values(variants.map(variantId=>({variantId,quantity:5})));
 const lines=[a.variantId,...variants].map(variantId=>({variantId,quantity:1}));
 const first=await request.post('/api/cart/review',{data:{lines},headers:{origin:'http://127.0.0.1:3101'}});expect(first.status()).toBe(200);
 const accepted=await request.post('/api/cart/review',{data:{lines,acceptChanges:true},headers:{origin:'http://127.0.0.1:3101'}});expect(accepted.status()).toBe(200);
 const token=(await accepted.json()).data.token as string;expect(token).toEqual(expect.any(String));
 const second=await request.post('/api/cart/review',{data:{lines,previousToken:token,acceptChanges:true},headers:{origin:'http://127.0.0.1:3101'}});expect(second.status()).toBe(200);
 const body=await second.json();expect(body.data.review.lines).toHaveLength(50);expect(body.data.review.lines[0]).toMatchObject({productName:'星'.repeat(255),variantName:'星'.repeat(255)});expect(body.data.review.merchandiseSubtotalMinor).toBe(5000);expect(body.data.review.changes).toEqual([]);expect(body.data.token).toEqual(expect.any(String));
});
test('adding from product invalidates an earlier accepted review',async({page})=>{
 const a=await seedCatalog(db,{status:'PUBLISHED'});
 await page.goto(`/products/${a.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await expect(page.getByText('Synthetic variant',{exact:true})).toBeVisible();await page.getByRole('button',{name:'Accept current review'}).click();await expect(page.getByRole('link',{name:'Continue to order request'})).toBeVisible();
 await page.goto(`/products/${a.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();expect(await page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'))).toBeNull();await page.goto('/cart');await expect(page.locator(`[id=\"qty-${a.variantId}\"]`)).toHaveValue('2');await expect(page.getByRole('link',{name:'Continue to order request'})).toHaveCount(0);
});
