import {test,expect,type Page} from '@playwright/test';
import {randomUUID} from 'node:crypto';
import {mkdir,rm,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import sharp from 'sharp';
import {eq} from 'drizzle-orm';
import AxeBuilder from '@axe-core/playwright';
import type {AppDb} from '../../src/db/client';
import {category,collection,product,productCategory,productCollection,productVariant,inventoryBalance,mediaAsset,productMedia} from '../../src/db/schema';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';

// Owned isolated fixture only. Keep original revamp evidence untouched.
const run=process.env.RETAIL_EVIDENCE_RUN==='before'?'red':process.env.RETAIL_EVIDENCE_RUN??'green';
const evidence=`.superpowers/sdd/2026-10-28-storefront-navigation-revamp/visual/review-fixes-${run}`;
const mediaPaths:string[]=[];
let db:AppDb,productRoute:string,smallId:string,largeId:string;
test.beforeAll(async()=>{
 test.setTimeout(120000);
 db=await getTestDb();await resetTestDatabase(db);
 const categoryId=randomUUID(),collectionId=randomUUID();
 await db.insert(category).values({id:categoryId,name:'Crystals',slug:'crystals',status:'PUBLISHED'});
 await db.insert(collection).values({id:collectionId,name:'Moon',slug:'moon',status:'PUBLISHED'});
 await mkdir(resolve('storage/e2e-media'),{recursive:true,mode:0o700});
 for(let index=0;index<3;index++){
  const item=await seedCatalog(db,{status:'PUBLISHED',quantity:10,priceMinor:1200});
  await db.update(product).set({name:index===0?'Moon candle':`Synthetic scope piece ${index}`}).where(eq(product.id,item.productId));
  const mediaId=randomUUID(),key=`${mediaId}.webp`,file=resolve('storage/e2e-media',key);
  const bytes=await sharp(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="240" height="280"><rect width="240" height="280" fill="#e7dfcf"/><path d="M70 230L95 70L125 35L170 230Z" fill="#796d95"/><text x="120" y="260" text-anchor="middle" fill="#243c2c" font-size="12">SAMPLE ILLUSTRATION</text></svg>')).webp().toBuffer();
  mediaPaths.push(file);await writeFile(file,bytes,{mode:0o600});
  await db.insert(mediaAsset).values({id:mediaId,state:'PUBLISHED',processedKey:key,mimeType:'image/webp',byteSize:bytes.length,width:240,height:280});
  await db.insert(productMedia).values({productId:item.productId,mediaId,altText:'Synthetic sample illustration',position:0});
  if(index<2)await db.insert(productCategory).values({productId:item.productId,categoryId});
  if(index!==1)await db.insert(productCollection).values({productId:item.productId,collectionId});
  if(index===0){
   productRoute=`/products/${item.slug}`;smallId=item.variantId;largeId=randomUUID();
   await db.update(productVariant).set({name:'Small'}).where(eq(productVariant.id,smallId));
   await db.insert(productVariant).values({id:largeId,productId:item.productId,name:'Large',sku:`SYN-${largeId}`,mode:'READY_STOCK',priceMinor:2400,position:1});
   await db.insert(inventoryBalance).values({variantId:largeId,quantity:10});
  }
 }
 await mkdir(evidence,{recursive:true});
});
test.afterAll(async()=>{try{if(db)await resetTestDatabase(db);}finally{try{if(db)await db.$client.end();}finally{await Promise.all(mediaPaths.map(file=>rm(file,{force:true})));}}});

async function capture(page:Page,name:string,width:number){
 await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.querySelectorAll<HTMLImageElement>('main img')].map(image=>image.decode()));});
 const bounds=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
 expect(bounds.scroll).toBeLessThanOrEqual(bounds.width+1);
 const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(axe.violations).toEqual([]);
 const screenshot=`${evidence}/${name}-${width}.png`;
 await page.screenshot({path:screenshot,fullPage:true,caret:'initial'});
 await writeFile(`${evidence}/${name}-${width}.json`,JSON.stringify({route:new URL(page.url()).pathname+new URL(page.url()).search,viewportWidth:width,...bounds,screenshot,violations:axe.violations.length},null,2));
}

for(const width of [320,1440]){
 test(`taxonomy-only shop queries are visible and clear to the full catalog at ${width}px`,async({page})=>{
  test.setTimeout(120000);await page.setViewportSize({width,height:900});
  for(const [field,slug,label] of [['category','crystals','Category: crystals'],['collection','moon','Collection: moon']]){
   await page.goto(`/shop?${field}=${slug}`);
   await expect(page.getByRole('heading',{name:'Shop all pieces'})).toBeVisible();
   await expect(page.locator('main article')).toHaveCount(2);
   await expect(page.getByText(/Active filters:/)).toContainText(label);
   await expect(page.getByRole('link',{name:'Clear filters'})).toHaveAttribute('href','/shop');
   await capture(page,`shop-${field}`,width);
   await page.getByRole('link',{name:'Clear filters'}).click();await expect(page).toHaveURL(/\/shop$/);
   await expect(page.locator('main article')).toHaveCount(3);await expect(page.getByText(/Active filters:/)).toHaveCount(0);
  }
 });
 test(`taxonomy intersections survive apply and sort then clear only refinements at ${width}px`,async({page})=>{
  test.setTimeout(120000);await page.setViewportSize({width,height:900});
  for(const scope of [
   {route:'/categories/crystals',heading:'Crystals',field:'collection',slug:'moon',visible:'Collection: moon',hidden:'Category: crystals'},
   {route:'/collections/moon',heading:'Moon',field:'category',slug:'crystals',visible:'Category: crystals',hidden:'Collection: moon'},
  ]){
   await page.goto(`${scope.route}?${scope.field}=${scope.slug}`);
   await expect(page.getByRole('heading',{name:scope.heading,exact:true})).toBeVisible();
   await expect(page.locator('main article')).toHaveCount(1);
   const summary=page.getByText(/Active filters:/);
   await expect(summary).toContainText(scope.visible);await expect(summary).not.toContainText(scope.hidden);
   await capture(page,scope.field==='collection'?'category-intersection':'collection-intersection',width);
   await page.getByRole('button',{name:/Show filters/}).click();await page.getByRole('button',{name:'Apply filters'}).click();
   await expect(page).toHaveURL(new RegExp(`${scope.field}=${scope.slug}`));await expect(page.locator('main article')).toHaveCount(1);
   await page.getByLabel('Sort by').selectOption('price_desc');await expect(page).toHaveURL(/sort=price_desc/);
   await expect(summary).toContainText(scope.visible);await expect(page.locator('main article')).toHaveCount(1);
   await expect(page.getByRole('link',{name:'Clear filters'})).toHaveAttribute('href',scope.route);
   await page.getByRole('link',{name:'Clear filters'}).click();
   await expect(page).toHaveURL(url=>url.pathname===scope.route&&url.search==='');
   await expect(page.getByRole('heading',{name:scope.heading,exact:true})).toBeVisible();
   await expect(page.locator('main article')).toHaveCount(2);await expect(summary).toHaveCount(0);
  }
 });
 test(`same-product variants have distinct cart controls without visible IDs at ${width}px`,async({page,context})=>{
  test.setTimeout(120000);await page.setViewportSize({width,height:900});
  await page.goto(productRoute);
  // Hydrated header readiness precedes the product's client-side add actions.
  await expect(page.locator('header button[aria-controls="mobile-navigation"]')).toBeEnabled();
  for(const variant of ['Small','Large']){
   const option=page.locator('.variant').filter({has:page.getByText(variant,{exact:true})});
   await option.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(option.getByRole('status')).toHaveText('Added to cart.');
  }
  await page.getByRole('link',{name:'Cart, 2 items'}).click();
  const second=await context.newPage();await second.goto('/');
  await expect(second.getByRole('link',{name:'Cart, 2 items'})).toBeVisible();
  for(const variant of ['Small','Large']){
   await expect(page.getByRole('spinbutton',{name:`Quantity for Moon candle — ${variant}`,exact:true})).toHaveValue('1');
   await expect(page.getByRole('button',{name:`Remove Moon candle — ${variant}`,exact:true})).toBeVisible();
  }
  await expect(page.locator('main')).not.toContainText(smallId);await expect(page.locator('main')).not.toContainText(largeId);
  await capture(page,'cart-variants',width);
  await page.getByRole('spinbutton',{name:'Quantity for Moon candle — Large',exact:true}).fill('2');
  await expect(page.getByRole('link',{name:'Cart, 3 items'})).toBeVisible();
  await expect(second.getByRole('link',{name:'Cart, 3 items'})).toBeVisible();
  await page.getByRole('button',{name:'Review cart',exact:true}).click();
  await expect(page.getByRole('spinbutton',{name:'Quantity for Moon candle — Large',exact:true})).toHaveValue('2');
  await page.getByRole('button',{name:'Remove Moon candle — Small',exact:true}).click();
  await expect(page.getByRole('link',{name:'Cart, 2 items'})).toBeVisible();
  await expect(second.getByRole('link',{name:'Cart, 2 items'})).toBeVisible();await second.close();
  await expect(page.getByRole('spinbutton',{name:'Quantity for item 2 awaiting review',exact:true})).toHaveValue('2');
  expect(await page.evaluate(()=>JSON.parse(localStorage.getItem('celestial-charms-cart')!))).toEqual({version:1,lines:[{variantId:largeId,quantity:2}]});
 });
}
