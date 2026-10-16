import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog,seedPolicy} from '../helpers/fixtures';
import type {AppDb} from '../../src/db/client';
let db:AppDb;
test.beforeAll(async()=>{db=await getTestDb();});test.beforeEach(async()=>{await resetTestDatabase(db);});test.afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
test.setTimeout(90000);
test('store and request at 390/768/1280px: axe and horizontal bounds',async({page})=>{
 await seedPolicy(db,'synthetic-policy');const item=await seedCatalog(db,{status:'PUBLISHED',quantity:5,priceMinor:12345});
 for(const width of [390,768,1280]){
 await page.setViewportSize({width,height:850});await page.emulateMedia({reducedMotion:'reduce'});
 await page.goto(`/products/${item.slug}`);expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
 await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await expect(page).toHaveTitle(/Celestial Charms/);expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);await page.getByRole('button',{name:'Accept current review'}).click();await page.getByRole('link',{name:'Continue to order request'}).click();await expect(page).toHaveURL(/\/request$/);await expect(page.getByRole('heading',{name:'Send an order request'})).toBeVisible();await expect(page).toHaveTitle('Celestial Charms');expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);expect(await page.evaluate(()=>document.documentElement.scrollWidth)).toBeLessThanOrEqual(width+1);
 await page.getByRole('button',{name:'Send order request'}).click();await expect(page.getByLabel('Name')).toBeFocused();expect(await page.getByLabel('Name').evaluate((input:HTMLInputElement)=>input.validity.valueMissing)).toBe(true);
 }
});

test('keyboard navigation reaches shop filters and advances through request fields',async({page})=>{
await seedPolicy(db,'synthetic-policy');const item=await seedCatalog(db,{status:'PUBLISHED',quantity:5});
await page.goto('/shop');await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Skip to content'})).toBeFocused();
await page.keyboard.press('Tab');await expect(page.getByRole('link',{name:'Celestial Charms home'})).toBeFocused();
await page.keyboard.press('Tab');await expect(page.getByRole('navigation',{name:'Main navigation'}).getByRole('link',{name:'Shop'})).toBeFocused();
const search=page.getByRole('search',{name:'Filter products'}).getByRole('searchbox',{name:'Search pieces'});
for(let index=0;index<8&&!(await search.evaluate(node=>node===document.activeElement));index++)await page.keyboard.press('Tab');
await expect(search).toBeFocused();await page.keyboard.type('Synthetic');
const apply=page.getByRole('button',{name:'Apply filters'});await apply.focus();await page.keyboard.press('Enter');await expect(page).toHaveURL(/q=Synthetic/);
await page.goto(`/products/${item.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await page.getByRole('button',{name:'Accept current review'}).click();await page.getByRole('link',{name:'Continue to order request'}).click();
await page.getByLabel('Name').focus();await page.keyboard.type('Synthetic Buyer');await page.keyboard.press('Tab');await expect(page.getByLabel('Email')).toBeFocused();
});
