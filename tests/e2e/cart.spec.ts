import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {eq} from 'drizzle-orm';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';
import {productVariant} from '../../src/db/schema';
import type {AppDb} from '../../src/db/client';
let db:AppDb;
test.beforeAll(async()=>{db=await getTestDb();});
test.beforeEach(async()=>{await resetTestDatabase(db);});
test.afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
test('add, edit, remove and reload cart; review current price and keep in-flight edits',async({page})=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:700,quantity:5});const b=await seedCatalog(db,{status:'PUBLISHED',priceMinor:1200,quantity:5});
 await page.goto(`/products/${a.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto(`/products/${b.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();const initialResponsePromise=page.waitForResponse(response=>response.url().endsWith('/api/cart/review'));await page.goto('/cart');await initialResponsePromise;await expect(page.getByText('Synthetic variant')).toHaveCount(2);
 await page.reload();await expect(page.getByText('Synthetic variant')).toHaveCount(2);
 await page.getByLabel(`Quantity for ${a.variantId}`).fill('2');await page.getByRole('button',{name:'Review cart'}).click();await expect(page.getByText('₹26.00')).toBeVisible();await page.getByRole('button',{name:'Accept current review'}).click();await expect(page.getByRole('link',{name:'Continue to order request'})).toBeVisible();expect(await page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'))).toEqual(expect.any(String));
 for(const width of [390,768,1280]){await page.setViewportSize({width,height:850});expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);await page.screenshot({path:`.superpowers/sdd/2026-10-13-celestial-charms-initial-store/task7-cart-${width}.png`,fullPage:true});}
 await db.update(productVariant).set({priceMinor:900,version:2}).where(eq(productVariant.id,a.variantId));await page.getByRole('button',{name:'Review cart'}).click();await expect(page.getByText(/price changed/i)).toBeVisible();await expect(page.getByRole('link',{name:'Continue to order request'})).toHaveCount(0);
 let release!:()=>void;const gate=new Promise<void>(resolve=>{release=resolve;});let seen!:()=>void;const intercepted=new Promise<void>(resolve=>{seen=resolve;});await page.route('**/api/cart/review',async route=>{seen();await gate;await route.continue();});const pending=page.getByRole('button',{name:'Accept current review'}).click();await intercepted;await page.getByLabel(`Quantity for ${a.variantId}`).fill('3');release();await pending;await expect(page.getByLabel(`Quantity for ${a.variantId}`)).toHaveValue('3');await expect(page.getByText('₹30.00')).toHaveCount(0);expect(await page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'))).toBeNull();await expect(page.getByRole('link',{name:'Continue to order request'})).toHaveCount(0);await page.unroute('**/api/cart/review');
 await page.getByRole('button',{name:`Remove ${b.variantId}`}).click();await page.reload();await expect(page.getByText('Synthetic variant')).toHaveCount(1);await expect(page.getByLabel(`Quantity for ${a.variantId}`)).toHaveValue('3');
 await page.route('**/api/cart/review',route=>route.abort());await page.getByRole('button',{name:'Review cart'}).click();await expect(page.getByText('Review unavailable. Your cart was kept; please try again.')).toBeVisible();await page.reload();await expect(page.getByLabel(`Quantity for ${a.variantId}`)).toHaveValue('3');
});
test('adding from product invalidates an earlier accepted review',async({page})=>{
 const a=await seedCatalog(db,{status:'PUBLISHED'});
 await page.goto(`/products/${a.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await expect(page.getByText('Synthetic variant')).toBeVisible();await page.getByRole('button',{name:'Accept current review'}).click();await expect(page.getByRole('link',{name:'Continue to order request'})).toBeVisible();
 await page.goto(`/products/${a.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();expect(await page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'))).toBeNull();await page.goto('/cart');await expect(page.getByLabel(`Quantity for ${a.variantId}`)).toHaveValue('2');await expect(page.getByRole('link',{name:'Continue to order request'})).toHaveCount(0);
});
