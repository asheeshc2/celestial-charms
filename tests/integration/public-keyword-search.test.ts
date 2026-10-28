import {beforeAll,beforeEach,afterAll,it,expect} from 'vitest';
import {eq} from 'drizzle-orm';
import type {AppDb} from '../../src/db/client';
import {product} from '../../src/db/schema';
import {listPublishedProducts} from '../../src/modules/catalog/public-queries';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';

let db:AppDb;
const query={sort:'featured' as const,page:1,pageSize:12};
beforeAll(async()=>{db=await getTestDb();});
beforeEach(async()=>{await resetTestDatabase(db);});
afterAll(async()=>{await db?.$client.end();});

for(const field of ['name','description'] as const){
 it.each(['amethyst','Amethyst','AMETHYST'])('matches '+field+' with keyword %s without exposing unpublished products',async(keyword)=>{
  const published=await seedCatalog(db,{status:'PUBLISHED'});
  await db.update(product).set({name:'Quiet corner piece',description:null,[field]:'Amethyst Cathedral Cluster'}).where(eq(product.id,published.productId));
  for(const status of ['DRAFT','ARCHIVED'] as const){
   const hidden=await seedCatalog(db,{status});
   await db.update(product).set({name:keyword,description:keyword}).where(eq(product.id,hidden.productId));
  }
  await seedCatalog(db,{status:'PUBLISHED'});
  const result=await listPublishedProducts(db,{...query,q:`  ${keyword}  `});
  expect(result.total).toBe(1);
  expect(result.items.map(item=>item.slug)).toEqual([published.slug]);
 });

 it.each(['%','_','!'])('treats %s in '+field+' as a literal, not a wildcard or escape instruction',async(literal)=>{
  const published=await seedCatalog(db,{status:'PUBLISHED'});
  await db.update(product).set({name:'Quiet corner piece',description:null,[field]:`Moon${literal}stone`}).where(eq(product.id,published.productId));
  for(const text of ['MoonXstone','Moonstone','Moon!Xstone']){
   const decoy=await seedCatalog(db,{status:'PUBLISHED'});
   await db.update(product).set({name:'Other piece',description:null,[field]:text}).where(eq(product.id,decoy.productId));
  }
  const draft=await seedCatalog(db,{status:'DRAFT'});
  await db.update(product).set({name:`Moon${literal}stone`,description:`Moon${literal}stone`}).where(eq(product.id,draft.productId));
  for(const keyword of [`Moon${literal}stone`,`moon${literal}stone`,`MOON${literal}STONE`]){
   const result=await listPublishedProducts(db,{...query,q:keyword});
   expect(result.total).toBe(1);
   expect(result.items.map(item=>item.slug)).toEqual([published.slug]);
  }
 });
}
