import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';
import {product,productVariant,inventoryBalance,category,collection,mediaAsset,productMedia,productCategory} from '../../src/db/schema';
import {mkdir,writeFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import sharp from 'sharp';
import {randomUUID} from 'node:crypto';
import {eq} from 'drizzle-orm';
import type {AppDb} from '../../src/db/client';
async function seedPublishedGallery(productId:string){
 const dir=resolve('storage/e2e-media');await mkdir(dir,{recursive:true,mode:0o700});
 const keys:string[]=[];
 for(const [position,color] of ['#45695a','#ab795b'].entries()){
  const id=randomUUID(),key=`${id}.webp`,bytes=await sharp({create:{width:360,height:360,channels:3,background:color}}).webp().toBuffer();
  await writeFile(join(dir,key),bytes,{mode:0o600});keys.push(key);
  await db.insert(mediaAsset).values({id,state:'PUBLISHED',processedKey:key,mimeType:'image/webp',byteSize:bytes.length,width:360,height:360});
  await db.insert(productMedia).values({productId,mediaId:id,altText:`Synthetic image ${position+1}`,position});
 }
 return async()=>{for(const key of keys)await rm(join(dir,key),{force:true});};
}
let db:AppDb;
test.beforeAll(async()=>{db=await getTestDb();});
test.beforeEach(async()=>{await resetTestDatabase(db);});
test.afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
test('empty catalog and homepage are honest, accessible and responsive',async({page})=>{
 for(const width of [390,768,1280]){
  await page.setViewportSize({width,height:850});await page.goto('/');
  await expect(page.getByRole('heading',{name:/Crystals, candles/i})).toBeVisible();
  await page.screenshot({ caret: 'initial',path:`.superpowers/sdd/2026-10-28-storefront-navigation-revamp/visual/catalog/home-${width}.png`,fullPage:true});
  await expect(page.getByText(/UPI at checkout/i)).toHaveCount(0);
  await expect(page.getByText(/design review/i)).toHaveCount(0);
  await page.goto('/shop');await expect(page.getByRole('heading',{name:/Shop all pieces/i})).toBeVisible();
  await expect(page.getByText(/New pieces are on their way/i)).toBeVisible();
  await page.screenshot({ caret: 'initial',path:`.superpowers/sdd/2026-10-28-storefront-navigation-revamp/visual/catalog/storefront-${width}.png`,fullPage:true});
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
 await page.goto('/shop#categories');await page.getByText('Browse all categories',{exact:true}).click();await page.getByRole('link',{name:'Next categories'}).click();await expect(page).toHaveURL(/categoryPage=2/);await expect(page.getByRole('link',{name:'Next categories'})).toHaveAttribute('href',/categoryPage=3/);await page.getByRole('link',{name:'Next categories'}).click();await expect(page).toHaveURL(/categoryPage=3/);
 await expect(page.getByRole('link',{name:'Synthetic 204'})).toBeVisible();await page.getByRole('link',{name:'Synthetic 204'}).click();
 await expect(page).toHaveURL(/\/categories\/category-204$/);
});
test('published mixed options and two real synthetic images render at three widths, gallery responds to arrows',async({page})=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:100,quantity:0});
 const id=randomUUID();await db.insert(productVariant).values({id,productId:a.productId,name:'Available option',sku:`SYN-${id}`,mode:'READY_STOCK',priceMinor:900,position:1});await db.insert(inventoryBalance).values({variantId:id,quantity:3});
 const sourced=randomUUID();await db.insert(productVariant).values({id:sourced,productId:a.productId,name:'Sourced option',sku:`SYN-${sourced}`,mode:'SOURCED_ON_REQUEST',priceMinor:500,position:2});
 const cleanup=await seedPublishedGallery(a.productId);
 try{
  for(const width of [390,768,1280]){
   await page.setViewportSize({width,height:850});
   for(const [route,name] of [['/','populated-home'],['/shop','populated-shop'],[`/products/${a.slug}`,'populated-detail']] as const){
    await page.goto(route);await expect(page.getByRole('img',{name:'Synthetic image 1'}).first()).toBeVisible();
    await page.getByRole('img',{name:'Synthetic image 1'}).first().evaluate(async image=>{if(!(image instanceof HTMLImageElement))throw new Error('Expected image');await image.decode();});
    await page.screenshot({ caret: 'initial',path:`.superpowers/sdd/2026-10-28-storefront-navigation-revamp/visual/catalog/${name}-${width}.png`,fullPage:true});
    expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),`${name} at ${width}`).toBe(true);
    expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
   }
  }
  await expect(page.getByRole('heading',{name:'Synthetic test product'})).toBeVisible();
  await expect(page.locator('.variant').filter({has:page.getByText('Synthetic variant', {exact:true})})).toContainText('₹1.00');
  await expect(page.getByText('Available option').locator('..')).toContainText('₹9.00');
  await expect(page.getByText('Sourced option').locator('..')).toContainText('Indicative ₹5.00');
  const next=page.getByRole('button',{name:'Next image'});await next.focus();await page.keyboard.press('ArrowRight');
  await expect(page.getByRole('img',{name:'Synthetic image 2'})).toBeVisible();await expect(page.getByText('2 of 2')).toBeVisible();await expect(next).toBeFocused();
  await page.keyboard.press('ArrowLeft');await expect(page.getByRole('img',{name:'Synthetic image 1'}).first()).toBeVisible();
  await page.goto('/shop?maxPriceMinor=100&availability=available');await expect(page.getByText(/No pieces match/i)).toBeVisible();
 }finally{await cleanup();}
});
test('product request controls have touch targets, wrap at 320px and keep feedback below',async({page})=>{
 const item=await seedCatalog(db,{status:'PUBLISHED',priceMinor:900,quantity:3});
 const sourced=randomUUID();await db.insert(productVariant).values({id:sourced,productId:item.productId,name:'Sourced option',sku:`SYN-${sourced}`,mode:'SOURCED_ON_REQUEST',priceMinor:500,position:1});
 for(const width of [320,390,768,1280]){
  await page.setViewportSize({width,height:850});await page.goto(`/products/${item.slug}`);
  for(const [name,label] of [['Synthetic variant','Add to cart'],['Sourced option','Add to request cart']] as const){
   const option=page.locator('.variant').filter({has:page.getByText(name,{exact:true})});
   const add=option.getByRole('button',{name:label}),view=option.getByRole('link',{name:'View cart'});
   for(const control of [add,view]){
    await expect(control).toBeVisible();
    const size=await control.boundingBox();expect(size!.height).toBeGreaterThanOrEqual(44);
    expect(size!.x).toBeGreaterThanOrEqual(0);expect(size!.x+size!.width).toBeLessThanOrEqual(width);
    expect(await control.evaluate(node=>parseFloat(getComputedStyle(node).minHeight))).toBeGreaterThanOrEqual(44);
   }
   expect(await add.evaluate(node=>({background:getComputedStyle(node).backgroundColor,color:getComputedStyle(node).color}))).toEqual({background:'rgb(20, 44, 37)',color:'rgb(243, 238, 227)'});
   expect(await view.evaluate(node=>({background:getComputedStyle(node).backgroundColor,color:getComputedStyle(node).color}))).toEqual({background:'rgb(243, 238, 227)',color:'rgb(20, 44, 37)'});
   if(width===320){const addBox=(await add.boundingBox())!,viewBox=(await view.boundingBox())!;expect(viewBox.y).toBeGreaterThanOrEqual(addBox.y+addBox.height);}
   await add.click();await expect(option.getByRole('status')).toHaveText('Added to cart.');
   const statusBox=(await option.getByRole('status').boundingBox())!;
   for(const control of [add,view]){const box=(await control.boundingBox())!;expect(statusBox.y).toBeGreaterThanOrEqual(box.y+box.height);}
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
 }
});
test('rupee filter, published taxonomy metadata and terminal page links are safe',async({page})=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:12550});
 const cat=randomUUID();await db.insert(category).values({id:cat,name:'Synthetic category',slug:'synthetic-category',description:'Synthetic category description',status:'PUBLISHED'});await db.insert(productCategory).values({productId:a.productId,categoryId:cat});
 const col=randomUUID();await db.insert(collection).values({id:col,name:'Synthetic collection',slug:'synthetic-collection',description:'Synthetic collection description',status:'PUBLISHED'});
 await page.goto('/shop');await page.getByRole('button',{name:/Show filters/}).click();await page.getByLabel('Maximum price (₹)').fill('125.50');await page.getByRole('button',{name:'Apply filters'}).click();
 await expect(page).toHaveURL(/maxPriceMinor=12550/);await expect(page.getByRole('link',{name:/Synthetic test product/})).toBeVisible();
 await page.getByRole('button',{name:/Show filters/}).click();await page.getByLabel('Maximum price (₹)').fill('125.505');await page.getByRole('button',{name:'Apply filters'}).click();await expect(page.getByRole('alert')).toContainText('Invalid filters');
 await page.goto('/categories/synthetic-category');await expect(page.getByRole('heading',{level:1,name:'Synthetic category'})).toBeVisible();await expect(page).toHaveTitle(/Synthetic category/);await expect(page.getByText('Synthetic category description')).toBeVisible();
 await page.goto('/collections/synthetic-collection');await expect(page.getByRole('heading',{level:1,name:'Synthetic collection'})).toBeVisible();await expect(page).toHaveTitle(/Synthetic collection/);
 await page.goto(`/products/${a.slug}`);await expect(page).toHaveTitle(/Synthetic test product/);
 await db.update(category).set({status:'ARCHIVED'}).where(eq(category.id,cat));await page.goto('/categories/synthetic-category');await expect(page.getByRole('heading',{name:/not found/i})).toBeVisible();await expect(page).not.toHaveTitle(/Synthetic category/);
 await page.goto('/shop?page=10000&categoryPage=10000&collectionPage=10000');await expect(page.getByRole('link',{name:'Next',exact:true})).toHaveCount(0);await expect(page.getByRole('link',{name:'Next categories'})).toHaveCount(0);await expect(page.getByRole('link',{name:'Next collections'})).toHaveCount(0);
});
test('mobile navigation, keyboard filters and gallery have reachable focus',async({page})=>{
 await seedCatalog(db,{status:'PUBLISHED'});await page.setViewportSize({width:390,height:850});await page.goto('/');
 const menu=page.getByRole('button',{name:'Open navigation'});
 await menu.click();await expect(page.getByRole('button',{name:'Close navigation'})).toHaveAttribute('aria-expanded','true');
 await page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('link',{name:'Shop all',exact:true}).focus();
 await page.keyboard.press('Escape');await expect(menu).toBeFocused();await expect(menu).toHaveAttribute('aria-expanded','false');
 await menu.click();await page.getByRole('navigation',{name:'Mobile navigation'}).getByRole('link',{name:'Shop all',exact:true}).click();
 await expect(page.getByLabel('Minimum price (₹)')).toBeHidden();
 const filters=page.getByRole('button',{name:/Show filters/});await expect(filters).toHaveAttribute('aria-expanded','false');await filters.click();
 await page.getByRole('searchbox',{name:'Search catalog'}).fill('Synthetic');await page.getByRole('button',{name:'Search',exact:true}).click();
 await expect(page.getByRole('link',{name:/Synthetic test product/})).toBeVisible();
 await expect(page.getByText(/Active filters:/)).toContainText('Synthetic');
 await expect(page.getByLabel('Minimum price (₹)')).toBeHidden();
 await page.getByRole('button',{name:/Show filters/}).click();expect(await page.locator('form[aria-label="Filter products"] input[name=q]').inputValue()).toBe('Synthetic');await expect(page.getByLabel('Minimum price (₹)')).toBeVisible();
 await page.getByRole('button',{name:/Hide filters/}).click();
 await page.setViewportSize({width:1280,height:850});await expect(page.getByLabel('Minimum price (₹)')).toBeHidden();await page.getByRole('button',{name:/Show filters/}).click();await expect(page.getByLabel('Minimum price (₹)')).toBeVisible();
 await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.activeElement?.tagName)).not.toBe('BODY');
});
