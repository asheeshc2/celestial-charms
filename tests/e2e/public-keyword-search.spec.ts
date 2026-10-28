import {test,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
import {eq} from 'drizzle-orm';
import type {AppDb} from '../../src/db/client';
import {product} from '../../src/db/schema';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';

let db:AppDb,slug:string;
const evidence=`.superpowers/sdd/2026-10-28-storefront-navigation-revamp/visual/search-followup-${process.env.RETAIL_EVIDENCE_RUN??'green'}`;
test.beforeAll(async()=>{
 db=await getTestDb();await resetTestDatabase(db);
 const item=await seedCatalog(db,{status:'PUBLISHED'});slug=item.slug;
 await db.update(product).set({name:'Amethyst Cathedral Cluster Sample'}).where(eq(product.id,item.productId));
 const draft=await seedCatalog(db,{status:'DRAFT'});
 await db.update(product).set({name:'amethyst private draft',description:'amethyst'}).where(eq(product.id,draft.productId));
 await seedCatalog(db,{status:'PUBLISHED'});
 await mkdir(evidence,{recursive:true});
});
test.afterAll(async()=>{try{if(db)await resetTestDatabase(db);}finally{await db?.$client.end();}});

for(const width of [390,1440]){
 test(`lowercase header search finds the titlecase product at ${width}px`,async({page})=>{
  await page.setViewportSize({width,height:844});await page.goto('/');
  const header=page.locator('header');
  await header.getByRole('searchbox',{name:'Search catalog'}).fill('amethyst');
  await header.getByRole('button',{name:'Search',exact:true}).click();
  await expect(page).toHaveURL(url=>url.pathname==='/shop'&&url.searchParams.get('q')==='amethyst');
  await page.screenshot({path:`${evidence}/header-search-${width}.png`,fullPage:true,caret:'initial'});
  const cards=page.locator('main article');
  await expect(cards).toHaveCount(1);
  await expect(cards.getByRole('link',{name:'View Amethyst Cathedral Cluster Sample',exact:true})).toHaveAttribute('href',`/products/${slug}`);
  await expect(page.getByText('amethyst private draft')).toHaveCount(0);
 });
}
