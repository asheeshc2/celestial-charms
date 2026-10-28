import { test, expect } from '@playwright/test';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import type { AppDb } from '../../src/db/client';
import { category, productCategory, product, mediaAsset, productMedia } from '../../src/db/schema';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import AxeBuilder from '@axe-core/playwright';
import { seedCatalog, seedPolicy } from '../helpers/fixtures';

// Synthetic, image-backed fixtures on the attested isolated DB, never the preview.
const run = process.env.RETAIL_EVIDENCE_RUN === 'before' ? 'before' : 'after';
const evidence = `.superpowers/sdd/2026-10-28-storefront-navigation-revamp/visual/${run}`;
let db: AppDb;
const mediaPaths: string[] = [];
let detailRoute: string;
const names = [
  'Sample amethyst cluster for a quiet corner',
  'Sample botanical candle with a hand-finished vessel',
  'Sample crescent keepsake and ritual charm',
  'Sample rose quartz — a thoughtfully sourced piece',
];

test.beforeAll(async () => {
  test.setTimeout(120000);
  db = await getTestDb();
  await resetTestDatabase(db);
  await seedPolicy(db,'navigation-test-policy');
  const categoryId = randomUUID();
  await db.insert(category).values({ id: categoryId, slug: 'retail-fixtures', name: 'Ritual essentials', description: 'Sample pieces for considered everyday rituals. Requests are reviewed before confirmation.', status: 'PUBLISHED' });
  await mkdir(resolve('storage/e2e-media'), { recursive: true, mode: 0o700 });
  for (const [i, name] of names.entries()) {
    const item = await seedCatalog(db, { status: 'PUBLISHED', priceMinor: 125000 + i * 10000, quantity: 3, mode: i === 3 ? 'SOURCED_ON_REQUEST' : 'READY_STOCK' });
    if (i === 0) detailRoute = `/products/${item.slug}`;
    await db.update(product).set({ name, description: 'Sample illustration, not a stock photograph. No purchase or reservation is confirmed.\n\n' + 'A considered object for your personal space. Natural variations in texture, shape and colour make each piece different; final details are reviewed with your request. '.repeat(8), materials: 'Illustrative natural materials; final composition requires review.', care: 'Keep dry and handle gently.\n'.repeat(18), safety: 'Decorative use only. Keep away from children and pets.\n'.repeat(12) }).where(eq(product.id, item.productId));
    await db.insert(productCategory).values({ productId: item.productId, categoryId });
    if(i>0){const extraId=randomUUID();await db.insert(category).values({id:extraId,name:['','Candles','Charms','Botanicals'][i],slug:`navigation-category-${i}`,status:'PUBLISHED'});await db.insert(productCategory).values({productId:item.productId,categoryId:extraId});}

    const id = randomUUID(), key = `${id}.webp`;
    const colors = ['#796d95', '#c89a66', '#cbb782', '#c98e92'];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="552"><rect width="480" height="552" fill="#e7dfcf"/><ellipse cx="240" cy="430" rx="135" ry="25" fill="#d5cbb8"/><path d="M140 390L170 190L235 100L300 160L340 390Z" fill="${colors[i]}"/><path d="M235 100L240 390L170 190M300 160L240 390L340 390" fill="none" stroke="#f3eee3" stroke-width="4"/><text x="240" y="510" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#514b42">SAMPLE ILLUSTRATION</text></svg>`;
    const bytes = await sharp(Buffer.from(svg)).webp().toBuffer();
    const file = join(resolve('storage/e2e-media'), key); mediaPaths.push(file);
    await writeFile(file, bytes, { mode: 0o600 });
    await db.insert(mediaAsset).values({ id, state: 'PUBLISHED', processedKey: key, mimeType: 'image/webp', byteSize: bytes.length, width: 480, height: 552 });
    await db.insert(productMedia).values({ productId: item.productId, mediaId: id, altText: `Sample illustration ${i + 1}`, position: 0 });
  }
});
test.afterAll(async () => {
  try { if (db) await resetTestDatabase(db); } finally {
    try { if (db) await db.$client.end(); } finally {
      await Promise.all(mediaPaths.map(file => rm(file, { force: true })));
    }
  }
});

for (const width of [390, 1440]) {
 test(`direct browsing, visible search and counted cart at ${width}px`,async({page,context})=>{
  test.setTimeout(120000);await page.setViewportSize({width,height:844});
  await page.goto('/');await mkdir(evidence,{recursive:true});await page.screenshot({caret:'initial',path:`${evidence}/navigation-home-${width}.png`,fullPage:true});
  const header=page.locator('header');
  await expect(header.getByRole('searchbox',{name:'Search catalog'})).toBeVisible();
  await expect(header.getByRole('link',{name:'Cart, 0 items'})).toBeVisible();
  await expect(header.getByRole('link',{name:'Account',exact:true})).toHaveCount(0);
  await expect(page.getByRole('heading',{name:'Shop by category'})).toBeVisible();
  await expect(page.locator('main a[href="/categories/retail-fixtures"] img')).toBeVisible();
  await expect(page.locator('main img[src="/brand/cc-lunar.svg"]')).toHaveCount(0);
  if(width===390){
   const toggle=header.getByRole('button',{name:'Open navigation'});await toggle.focus();await page.keyboard.press('Enter');
   const nav=header.getByRole('navigation',{name:'Mobile navigation'});
   await expect(nav.getByRole('link',{name:'Ritual essentials'})).toBeVisible();
   await expect(header.getByRole('link',{name:'Cart, 0 items'})).toBeVisible();
   await nav.getByRole('link',{name:'Ritual essentials'}).focus();await page.keyboard.press('Escape');await expect(toggle).toBeFocused();
   await toggle.click();await nav.getByRole('link',{name:'Ritual essentials'}).click();await expect(nav).toHaveCount(0);
  }else await header.getByRole('navigation',{name:'Shop by category'}).getByRole('link',{name:'Ritual essentials'}).click();
  await expect(page).toHaveURL(/categories\/retail-fixtures/);
  await header.getByRole('searchbox').fill('Sample amethyst');await header.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page).toHaveURL(/shop\?q=Sample/);await expect(page.locator('main article')).toHaveCount(1);
  await expect(page.getByText('Collections will appear when published.')).toHaveCount(0);
  await page.locator('main article a').first().click();
  await page.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(page.getByRole('status')).toContainText('Added to cart.');
  await expect(header.getByRole('link',{name:'Cart, 1 item',exact:true})).toBeVisible();
  await page.reload();await expect(header.getByRole('link',{name:'Cart, 1 item',exact:true})).toBeVisible();
  const second=await context.newPage();await second.goto('/');await expect(second.locator('header').getByRole('link',{name:'Cart, 1 item',exact:true})).toBeVisible();
  await header.getByRole('link',{name:'Cart, 1 item',exact:true}).click();await expect(page.getByText(names[0],{exact:true})).toBeVisible();
  await page.getByRole('spinbutton').fill('2');await expect(header.getByRole('link',{name:'Cart, 2 items'})).toBeVisible();
  await expect(second.locator('header').getByRole('link',{name:'Cart, 2 items'})).toBeVisible();
  await page.getByRole('button',{name:/Remove/}).click();await expect(header.getByRole('link',{name:'Cart, 0 items'})).toBeVisible();
  await expect(second.locator('header').getByRole('link',{name:'Cart, 0 items'})).toBeVisible();await second.close();
 });
}
test('product options precede long details and the cart has a distinct request summary',async({page})=>{
 await page.goto(detailRoute);
 const add=page.getByRole('button',{name:'Add to cart',exact:true});
 const description=page.getByText(/Sample illustration, not a stock photograph/);
 expect((await add.boundingBox())!.y).toBeLessThan((await description.boundingBox())!.y);
 await add.click();await page.goto('/cart');
 await expect(page.getByRole('complementary',{name:'Request summary'})).toBeVisible();
 await expect(page.getByRole('spinbutton',{name:/Quantity for Sample amethyst/})).toBeVisible();
 await expect(page.locator('footer').getByRole('link',{name:'Collections',exact:true})).toHaveCount(0);
});
test('empty taxonomy pages preserve previous navigation without publishing messages',async({page})=>{
 await page.goto('/shop?categoryPage=2&collectionPage=2');
 await expect(page.getByRole('link',{name:'Previous categories'})).toBeVisible();await expect(page.getByRole('link',{name:'Previous collections'})).toBeVisible();
 await expect(page.getByText(/will appear when published/)).toHaveCount(0);
});

test('failed browser storage never invents add, update or remove success',async({page})=>{
 await page.goto(detailRoute);await page.getByRole('button',{name:'Add to cart',exact:true}).click();
 await expect(page.locator('header').getByRole('link',{name:'Cart, 1 item',exact:true})).toBeVisible();
 await page.evaluate(()=>{const original=Storage.prototype.setItem;Storage.prototype.setItem=function(key,value){if(key==='celestial-charms-cart')throw new DOMException('blocked','QuotaExceededError');return original.call(this,key,value);};});
 await page.getByRole('button',{name:'Add to cart',exact:true}).click();await expect(page.getByRole('status')).toContainText('could not be saved');
 await expect(page.locator('header').getByRole('link',{name:'Cart, 1 item',exact:true})).toBeVisible();
 // Client navigation retains the blocked storage implementation.
 await page.getByRole('link',{name:'View cart',exact:true}).click();await expect(page.getByRole('spinbutton')).toHaveValue('1');
 await page.getByRole('spinbutton').fill('2');await expect(page.getByRole('main').getByRole('alert')).toContainText('previous items were kept');
 await page.getByRole('button',{name:/Remove/}).click();await expect(page.getByRole('spinbutton')).toHaveValue('1');
 await expect(page.locator('header').getByRole('link',{name:'Cart, 1 item',exact:true})).toBeVisible();
});

test('guest acknowledgement clears the header count only after the real request commits',async({page})=>{
 await page.goto(detailRoute);await page.getByRole('button',{name:'Add to cart',exact:true}).click();await page.getByRole('link',{name:'View cart',exact:true}).click();
 await page.getByRole('button',{name:'Accept current review'}).click();await page.getByRole('link',{name:'Continue to order request'}).click();
 await page.getByLabel('Name',{exact:true}).fill('Synthetic Navigation Buyer');await page.getByLabel('Email',{exact:true}).fill('navigation@example.invalid');await page.getByLabel('Phone',{exact:true}).fill('+919876543210');await page.getByLabel('Indian state').selectOption('MH');await page.getByLabel('PIN code').fill('400001');await page.getByRole('checkbox').check();
 await expect(page.locator('header').getByRole('link',{name:'Cart, 1 item',exact:true})).toBeVisible();
 const response=page.waitForResponse(r=>r.url().endsWith('/api/requests')&&r.request().method()==='POST');await page.getByRole('button',{name:'Send order request'}).click();expect((await response).status()).toBe(200);
 await expect(page).toHaveURL(/request\/received/);await expect(page.locator('header').getByRole('link',{name:'Cart, 0 items'})).toBeVisible();
});

for(const width of [320,390,768,1440]){
 test(`additional browsing states and accessibility at ${width}px`,async({page})=>{
  test.setTimeout(120000);await page.setViewportSize({width,height:844});await mkdir(evidence,{recursive:true});const records:object[]=[];
  async function capture(name:string){
   await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(i=>i.decode()));});
   const bounds=await page.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));expect(bounds.scroll).toBeLessThanOrEqual(bounds.width+1);
   const axe=await new AxeBuilder({page}).withTags(['wcag2a','wcag2aa','wcag21aa']).analyze();expect(axe.violations).toEqual([]);
   const screenshot=`${evidence}/${name}-${width}.png`;await page.screenshot({path:screenshot,caret:'initial',fullPage:true});records.push({name,viewportWidth:width,screenshot,...bounds,violations:axe.violations.length});await writeFile(`${evidence}/extra-${width}.json`,JSON.stringify(records,null,2));
  }
  await page.goto('/');await capture('four-category-home');
  if(width<=768){await page.getByRole('button',{name:'Open navigation'}).click();await expect(page.getByRole('navigation',{name:'Mobile navigation'})).toBeVisible();await capture('menu-open');await expect(page.getByRole('navigation',{name:'Mobile navigation'})).toBeVisible();await page.keyboard.press('Escape');}
  await page.goto('/cart');await expect(page.getByText(/Your cart is empty/)).toBeVisible();await capture('cart-empty');
  await page.goto('/shop?q=not-a-matching-piece');await expect(page.getByRole('heading',{name:'No pieces match these filters'})).toBeVisible();await capture('no-matches');
  await page.goto('/categories/retail-fixtures?q=Sample&minPriceMinor=10000&sort=price_asc');await expect(page.getByText(/Active filters:/)).toBeVisible();await capture('active-filters');
  await page.getByRole('button',{name:/Show filters/}).click();await capture('filters-open');
  await page.getByLabel('Maximum price (₹)').fill('1500');await page.getByRole('button',{name:'Apply filters'}).click();await expect(page).toHaveURL(/categories\/retail-fixtures.*q=Sample/);await expect(page).toHaveURL(/maxPriceMinor=150000/);
  // Prove the new document is hydrated before exercising the client-side sort action.
  await page.getByRole('button',{name:/Show filters/}).click();await expect(page.getByLabel('Maximum price (₹)')).toBeVisible();await page.getByRole('button',{name:/Hide filters/}).click();
  await page.getByLabel('Sort by').selectOption('price_desc');await expect(page).toHaveURL(/sort=price_desc/);await expect(page).toHaveURL(/maxPriceMinor=150000/);
 });
}

test('long published category names wrap without clipping, with drafts hidden',async({page})=>{
 const longId=randomUUID(),draftId=randomUUID();
 const name='A long category name for botanical curiosities and meaningful ritual objects '.repeat(2);
 try{
  await db.insert(category).values([{id:longId,slug:'long-navigation-category',name,status:'PUBLISHED'},{id:draftId,slug:'private-navigation-category',name:'Private navigation draft',status:'DRAFT'}]);
  for(const width of [320,1440]){
   await page.setViewportSize({width,height:900});await page.goto('/shop');
   if(width===320)await page.getByRole('button',{name:'Open navigation'}).click();
   const nav=page.getByRole('navigation',{name:width===320?'Mobile navigation':'Shop by category'});
   await expect(nav.getByRole('link',{name,exact:true})).toBeVisible();await expect(page.getByText('Private navigation draft')).toHaveCount(0);
   expect(await page.evaluate(()=>document.documentElement.scrollWidth<=document.documentElement.clientWidth+1)).toBe(true);
   await page.screenshot({path:`${evidence}/long-category-${width}.png`,caret:'initial',fullPage:true});
  }
 }finally{await db.delete(category).where(eq(category.id,longId));await db.delete(category).where(eq(category.id,draftId));}
});

test('mobile menu survives height-only resize and closes at the desktop breakpoint',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/');await page.getByRole('button',{name:'Open navigation'}).click();
 await expect(page.getByRole('navigation',{name:'Mobile navigation'})).toBeVisible();
 await page.setViewportSize({width:390,height:900});await page.evaluate(()=>window.dispatchEvent(new Event('resize')));await expect(page.getByRole('navigation',{name:'Mobile navigation'})).toBeVisible();
 await page.setViewportSize({width:1440,height:900});await page.evaluate(()=>window.dispatchEvent(new Event('resize')));await expect(page.getByRole('navigation',{name:'Mobile navigation'})).toHaveCount(0);
 await page.setViewportSize({width:390,height:844});await expect(page.getByRole('button',{name:'Open navigation'})).toHaveAttribute('aria-expanded','false');
});
