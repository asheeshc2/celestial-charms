import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';
import {product,category} from '../../src/db/schema';
import {randomUUID} from 'node:crypto';
import {eq} from 'drizzle-orm';
import type {AppDb} from '../../src/db/client';
let db:AppDb;
test.beforeAll(async()=>{db=await getTestDb();});
test.beforeEach(async()=>{await resetTestDatabase(db);});
test.afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
test('empty catalog and homepage are honest, accessible and responsive',async({page})=>{
 for(const width of [390,768,1280]){
  await page.setViewportSize({width,height:850});await page.goto('/');
  await expect(page.getByRole('heading',{name:/For the magic you make/i})).toBeVisible();
  await page.screenshot({path:`.superpowers/sdd/2026-10-13-celestial-charms-initial-store/home-${width}.png`,fullPage:true});
  await expect(page.getByText(/UPI at checkout/i)).toHaveCount(0);
  await expect(page.getByText(/design review/i)).toHaveCount(0);
  await page.goto('/shop');await expect(page.getByRole('heading',{name:/Explore the collection/i})).toBeVisible();
  await expect(page.getByText(/No pieces are published yet/i)).toBeVisible();
  await page.screenshot({path:`.superpowers/sdd/2026-10-13-celestial-charms-initial-store/storefront-${width}.png`,fullPage:true});
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
  const result=await new AxeBuilder({page}).analyze();expect(result.violations).toEqual([]);
 }
});
test('published product navigates from filtered shop, draft and archive stay hidden',async({page})=>{
 const published=await seedCatalog(db,{status:'PUBLISHED',priceMinor:2500,quantity:3});const draft=await seedCatalog(db,{status:'DRAFT'});
 await page.goto('/shop');await page.getByRole('link',{name:/Synthetic test product/}).click();
 await expect(page).toHaveURL(new RegExp(`/products/${published.slug}$`));await expect(page.getByText('3 in stock')).toBeVisible();
 await expect(page.getByText(/request does not reserve stock/i)).toBeVisible();
 await page.goto(`/products/${draft.slug}`);await expect(page.getByRole('heading',{name:/not found/i})).toBeVisible();
 await db.update(product).set({status:'ARCHIVED'}).where(eq(product.id,published.productId));await page.goto(`/products/${published.slug}`);await expect(page.getByRole('heading',{name:/not found/i})).toBeVisible();
});
test('published category 205 is reachable through public pagination',async({page})=>{
 await db.insert(category).values(Array.from({length:205},(_,i)=>({id:randomUUID(),name:`Synthetic ${String(i).padStart(3,'0')}`,slug:`category-${i}`,status:'PUBLISHED' as const})));
 await page.goto('/shop#categories');await page.getByRole('link',{name:'Next categories'}).click();await page.getByRole('link',{name:'Next categories'}).click();
 await expect(page.getByRole('link',{name:'Synthetic 204'})).toBeVisible();await page.getByRole('link',{name:'Synthetic 204'}).click();
 await expect(page).toHaveURL(/\/categories\/category-204$/);
});
test('mobile navigation, keyboard filters and gallery have reachable focus',async({page})=>{
 await seedCatalog(db,{status:'PUBLISHED'});await page.setViewportSize({width:390,height:850});await page.goto('/');
 await page.getByRole('button',{name:'Open navigation'}).click();await page.getByRole('link',{name:'Shop',exact:true}).last().click();
 await page.getByLabel('Search pieces').fill('Synthetic');await page.getByRole('button',{name:'Apply filters'}).click();
 await expect(page.getByRole('link',{name:/Synthetic test product/})).toBeVisible();
 await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement?.tagName)).not.toBe('BODY');
});
