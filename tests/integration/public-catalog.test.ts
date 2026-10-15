import {beforeAll,beforeEach,afterAll,it,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {eq} from 'drizzle-orm';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';
import {product,productVariant,category,collection,productCategory,productCollection,mediaAsset,productMedia,inventoryBalance,capacityBalance} from '../../src/db/schema';
import type {AppDb} from '../../src/db/client';
import {listPublishedProducts,getPublishedProduct,listPublishedTaxonomy} from '../../src/modules/catalog/public-queries';
import {GET} from '../../src/app/api/catalog/route';
let db:AppDb;
const query={sort:'featured' as const,page:1,pageSize:12};
beforeAll(async()=>{process.env.APP_URL='http://127.0.0.1:3100';process.env.MEDIA_ROOT='./storage/test-media';process.env.PRIVATE_STAGING_ROOT='./storage/test-staging';db=await getTestDb();});
beforeEach(async()=>{await resetTestDatabase(db);});
afterAll(async()=>{await db?.$client.end();});
it('never lists or resolves guessed draft and archived slugs',async()=>{
 const draft=await seedCatalog(db,{status:'DRAFT'}), archived=await seedCatalog(db,{status:'ARCHIVED'});
 expect(await listPublishedProducts(db,query)).toMatchObject({items:[],total:0});
 expect(await getPublishedProduct(db,draft.slug)).toBeNull();expect(await getPublishedProduct(db,archived.slug)).toBeNull();
});
it('filters published taxonomy, search literals, price, mode and availability',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:300,quantity:3});
 const b=await seedCatalog(db,{status:'PUBLISHED',mode:'MADE_TO_ORDER',priceMinor:700,quantity:0});
 const c=await seedCatalog(db,{status:'PUBLISHED',mode:'SOURCED_ON_REQUEST'});
 const cat=randomUUID(),col=randomUUID();await db.insert(category).values({id:cat,name:'Synthetic category',slug:'synthetic-category',status:'PUBLISHED'});
 await db.insert(collection).values({id:col,name:'Synthetic collection',slug:'synthetic-collection',status:'PUBLISHED'});
 await db.insert(productCategory).values({productId:a.productId,categoryId:cat});await db.insert(productCollection).values({productId:a.productId,collectionId:col});
 const slugs=async(q:Partial<typeof query>&Record<string,unknown>)=>(await listPublishedProducts(db,{...query,...q})).items.map(x=>x.slug);
 expect(await slugs({categorySlug:'synthetic-category'})).toEqual([a.slug]);expect(await slugs({collectionSlug:'synthetic-collection'})).toEqual([a.slug]);
 expect(await slugs({q:'Synthetic test'})).toHaveLength(3);
 expect(await slugs({q:'%'})).toEqual([]);expect(await slugs({q:"%' OR 1=1 --"})).toEqual([]);
 expect(await slugs({minPriceMinor:301})).toEqual([b.slug]);expect(await slugs({maxPriceMinor:300})).toEqual([a.slug]);
 expect(await slugs({mode:'MADE_TO_ORDER'})).toEqual([b.slug]);expect(new Set(await slugs({availability:'available'}))).toEqual(new Set([a.slug,c.slug]));
 expect(await slugs({availability:'unavailable'})).toEqual([b.slug]);
 await db.update(category).set({status:'ARCHIVED'}).where(eq(category.id,cat));expect(await slugs({categorySlug:'synthetic-category'})).toEqual([]);
 expect(await listPublishedTaxonomy(db,'category')).toEqual([]);
});
it('matches mode, price and availability on the same variant',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:100,quantity:4});
 await db.insert(productVariant).values({id:randomUUID(),productId:a.productId,name:'Custom',sku:`SYN-${randomUUID()}`,mode:'MADE_TO_ORDER',priceMinor:900,leadTime:'Three weeks',position:1});
 expect((await listPublishedProducts(db,{...query,mode:'MADE_TO_ORDER',maxPriceMinor:300})).items).toEqual([]);
 const result=await listPublishedProducts(db,{...query,mode:'MADE_TO_ORDER'});
 expect(result.items[0]).toMatchObject({slug:a.slug,mode:'MADE_TO_ORDER',priceMinor:900,availability:'Currently unavailable'});
});
it('does not combine a sold-out cheap option with an available expensive option',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:100,quantity:0});
 const expensive=randomUUID();await db.insert(productVariant).values({id:expensive,productId:a.productId,name:'Available option',sku:`SYN-${expensive}`,mode:'READY_STOCK',priceMinor:900,position:1});
 await db.insert(inventoryBalance).values({variantId:expensive,quantity:3});
 expect((await listPublishedProducts(db,{...query,maxPriceMinor:100,availability:'available'})).items).toEqual([]);
 expect((await listPublishedProducts(db,{...query,minPriceMinor:900,availability:'unavailable'})).items).toEqual([]);
 expect((await listPublishedProducts(db,{...query,minPriceMinor:900,availability:'available'})).items[0]).toMatchObject({priceMinor:900,availability:'Available to request'});
 expect((await listPublishedProducts(db,query)).items[0]).toMatchObject({priceMinor:100,availability:'Currently unavailable'});
});
it('shows the selected priced option mode and indicative status in sourced and ready mixes',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:900,quantity:2});
 const sourced=randomUUID();await db.insert(productVariant).values({id:sourced,productId:a.productId,name:'Sourced option',sku:`SYN-${sourced}`,mode:'SOURCED_ON_REQUEST',priceMinor:100,position:1});
 const unfiltered=(await listPublishedProducts(db,query)).items[0];
 expect(unfiltered).toMatchObject({priceMinor:100,mode:'SOURCED_ON_REQUEST',priceIndicative:true,availability:'Available to request'});
 expect((await listPublishedProducts(db,{...query,mode:'READY_STOCK'})).items[0]).toMatchObject({priceMinor:900,mode:'READY_STOCK',priceIndicative:false});
 expect((await listPublishedProducts(db,{...query,minPriceMinor:800})).items[0]).toMatchObject({priceMinor:900,mode:'READY_STOCK',priceIndicative:false});
 const detail=await getPublishedProduct(db,a.slug);
 expect(detail?.variants.map(v=>[v.name,v.priceMinor,v.availability.label])).toEqual([['Synthetic variant',900,'2 in stock'],['Sourced option',100,expect.stringContaining('review')]]);
});
it('uses product lead time when a made-to-order option has blank lead time in both filter and card',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:900,quantity:0});await db.update(product).set({leadTime:'Three weeks'}).where(eq(product.id,a.productId));
 const id=randomUUID();await db.insert(productVariant).values({id,productId:a.productId,name:'Made option',sku:`SYN-${id}`,mode:'MADE_TO_ORDER',priceMinor:100,leadTime:' ',position:1});await db.insert(capacityBalance).values({variantId:id,quantity:2});
 expect((await listPublishedProducts(db,{...query,availability:'available',mode:'MADE_TO_ORDER'})).items[0]).toMatchObject({mode:'MADE_TO_ORDER',priceMinor:100,availability:'Available to request'});
});
it('keeps unknown price last and pagination deterministic on ties',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:100});const b=await seedCatalog(db,{status:'PUBLISHED',priceMinor:100});const c=await seedCatalog(db,{status:'PUBLISHED',mode:'SOURCED_ON_REQUEST'});
 const first=await listPublishedProducts(db,{...query,sort:'price_asc',pageSize:1});const second=await listPublishedProducts(db,{...query,sort:'price_asc',pageSize:1,page:2});
 expect(first.total).toBe(3);expect(new Set([first.items[0].slug,second.items[0].slug])).toEqual(new Set([a.slug,b.slug]));
 expect((await listPublishedProducts(db,{...query,sort:'price_desc'})).items.at(-1)?.slug).toBe(c.slug);
});
it('returns only safe media and public fields, with honest source and stock messages',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',mode:'SOURCED_ON_REQUEST'});
 await db.update(product).set({materials:'Synthetic material',care:'Keep dry',safety:'Synthetic caution'}).where(eq(product.id,a.productId));
 const mediaId=randomUUID();await db.insert(mediaAsset).values({id:mediaId,state:'PUBLISHED',processedKey:'synthetic-safe-key.webp',mimeType:'image/webp',width:20,height:20});await db.insert(productMedia).values({productId:a.productId,mediaId,altText:'Synthetic uploaded object',position:0});
 const view=await getPublishedProduct(db,a.slug);expect(view?.images).toEqual([{url:'/media/synthetic-safe-key.webp',alt:'Synthetic uploaded object'}]);expect(view?.variants[0].availability.label).toMatch(/review/);expect(view?.variants[0].priceMinor).toBeNull();
 const serialized=JSON.stringify(view);for(const secret of ['stagingKey','processedKey','sku','version','actorId','email','phone','audit'])expect(serialized).not.toContain(`"${secret}"`);
 const response=await GET(new Request('http://localhost/api/catalog?q=Synthetic'));expect(response.status).toBe(200);expect(response.headers.get('cache-control')).toContain('no-store');
 expect((await GET(new Request('http://localhost/api/catalog?q=Synthetic&mode=&availability=&minPriceMinor=&maxPriceMinor='))).status).toBe(200);
});
it('walks every published page with stable ties and excludes archived records',async()=>{
 const ids=Array.from({length:27},()=>randomUUID());
 await db.insert(product).values(ids.map((id,i)=>({id,name:`Synthetic ${String(i).padStart(2,'0')}`,slug:`synthetic-${String(i).padStart(2,'0')}`,status:i===26?'ARCHIVED' as const:'PUBLISHED' as const,fulfillmentMode:'READY_STOCK' as const})));
 await db.insert(productVariant).values(ids.map((id,i)=>({id:randomUUID(),productId:id,name:'Standard',sku:`TEST-${i}`,mode:'READY_STOCK' as const,priceMinor:100})));
 const first=await listPublishedProducts(db,{...query,pageSize:12}),second=await listPublishedProducts(db,{...query,pageSize:12,page:2}),third=await listPublishedProducts(db,{...query,pageSize:12,page:3});
 expect([first.items.length,second.items.length,third.items.length]).toEqual([12,12,2]);expect(first.total).toBe(26);
 expect([...first.items,...second.items,...third.items].map(v=>v.slug)).toEqual(ids.slice(0,26).map((_,i)=>`synthetic-${String(i).padStart(2,'0')}`));
});
it('keeps published taxonomy reachable beyond the first page',async()=>{
 await db.insert(category).values(Array.from({length:205},(_,i)=>({id:randomUUID(),name:`Synthetic ${String(i).padStart(3,'0')}`,slug:`category-${i}`,status:'PUBLISHED' as const})));
 expect((await listPublishedTaxonomy(db,'category',3)).map(v=>v.slug)).toContain('category-204');
});
it('rejects invalid bounds, sort, slug and excessive search',async()=>{
 for(const invalid of [{...query,page:0},{...query,pageSize:49},{...query,q:'x'.repeat(121)},{...query,minPriceMinor:-1},{...query,minPriceMinor:20,maxPriceMinor:10},{...query,sort:'hacked' as typeof query.sort}])await expect(listPublishedProducts(db,invalid)).rejects.toThrow();
 expect(await getPublishedProduct(db,'../admin')).toBeNull();
});
