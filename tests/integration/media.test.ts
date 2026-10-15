import {beforeAll,beforeEach,afterAll,it,expect} from 'vitest';
import {mkdtemp,rm,readdir} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import sharp from 'sharp';
import {eq} from 'drizzle-orm';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedActor} from '../helpers/fixtures';
import {seedStaff} from '../helpers/auth';
import {createAuth} from '../../src/modules/auth/config';
import {getAuthRuntime} from '../../src/modules/auth/runtime';
import {POST as mediaPOST,PATCH as mediaPATCH} from '../../src/app/api/admin/media/route';
import {GET as mediaGET} from '../../src/app/media/[key]/route';
import {mediaAsset,product,productVariant,productMedia,auditEvent} from '../../src/db/schema';
import type {AppTx} from '../../src/db/client';
import {publishProduct,archiveProduct,saveProduct} from '../../src/modules/catalog/service';
import {getAdminProduct} from '../../src/modules/catalog/admin-queries';
import {FileStorage} from '../../src/modules/media/storage';
import {uploadImage,attachProductMedia,readPublicMedia} from '../../src/modules/media/service';
import {cleanupStagedMedia} from '../../src/modules/media/cleanup';
import type {AppDb} from '../../src/db/client';
import type {Actor} from '../../src/modules/shared/types';
let db:AppDb,actor:Actor,storage:FileStorage,root:string;
const image=()=>sharp({create:{width:18,height:12,channels:3,background:'#a43c27'}}).jpeg().toBuffer();
const upload=async()=>uploadImage(db,storage,actor,{bytes:await image(),filename:'fixture.jpg',claimedMime:'image/jpeg'});
beforeAll(async()=>{db=await getTestDb();root=await mkdtemp(join(process.env.TMPDIR!,'cc-media-test-'));process.env.MEDIA_ROOT=join(root,'published');process.env.PRIVATE_STAGING_ROOT=join(root,'staged');process.env.APP_URL='http://127.0.0.1:3100';storage=new FileStorage(process.env.MEDIA_ROOT,process.env.PRIVATE_STAGING_ROOT);});
afterAll(async()=>{await db.$client.end();await getAuthRuntime().db.$client.end();await rm(root,{recursive:true,force:true});});
beforeEach(async()=>{await resetTestDatabase(db);actor=await seedActor(db,['CATALOG_MANAGER']);});
it('persists a processed WebP across storage restart but hides unattached and draft assets',async()=>{
 const asset=await upload();expect(asset).toMatchObject({width:18,height:12});
 const key=asset.url.split('/').at(-1)!;
 expect((await readPublicMedia(db,new FileStorage(join(root,'published'),join(root,'staged')),key))).toBeNull();
 const id=randomUUID();await db.insert(product).values({id,name:'Synthetic',slug:'synthetic',fulfillmentMode:'READY_STOCK'});
 await attachProductMedia(db,actor,{productId:id,assetIds:[asset.assetId],coverAssetId:asset.assetId,altTexts:{[asset.assetId]:'Synthetic jewelry'}},1);
 expect(await readPublicMedia(db,storage,key)).toBeNull();
 await db.insert(productVariant).values({id:randomUUID(),productId:id,name:'Synthetic',sku:'SYN-MEDIA',mode:'READY_STOCK',priceMinor:100});
 await publishProduct(db,actor,id,2);
 const bytes=await readPublicMedia(db,new FileStorage(join(root,'published'),join(root,'staged')),key);
 expect((await sharp(bytes!).metadata()).format).toBe('webp');
 expect(await readPublicMedia(db,storage,'../'+key)).toBeNull();
 expect(await readPublicMedia(db,storage,key+'%2f..')).toBeNull();
 await archiveProduct(db,actor,id,3);
 expect(await readPublicMedia(db,storage,key)).toBeNull();
});
it('rejects forbidden upload and never creates a media row',async()=>{
 const denied=await seedActor(db,['REQUEST_MANAGER']);
 await expect(uploadImage(db,storage,{id:denied.id,roles:['OWNER']}, {bytes:await image(),filename:'fixture.jpg',claimedMime:'image/jpeg'})).rejects.toMatchObject({code:'FORBIDDEN'});
 expect(await db.select().from(mediaAsset)).toHaveLength(0);
});
it('atomically orders cover and alt; stale and foreign ownership leave associations unchanged',async()=>{
 const one=await upload(),two=await upload(),id=randomUUID(),other=randomUUID();
 await db.insert(product).values([{id,name:'First',slug:'first',fulfillmentMode:'READY_STOCK'},{id:other,name:'Other',slug:'other',fulfillmentMode:'READY_STOCK'}]);
 await attachProductMedia(db,actor,{productId:id,assetIds:[one.assetId,two.assetId],coverAssetId:two.assetId,altTexts:{[one.assetId]:'Front view',[two.assetId]:'Back view'}},1);
 expect((await db.select().from(productMedia).where(eq(productMedia.productId,id)).orderBy(productMedia.position)).map(row=>[row.mediaId,row.position,row.altText])).toEqual([[two.assetId,0,'Back view'],[one.assetId,1,'Front view']]);
 await expect(attachProductMedia(db,actor,{productId:other,assetIds:[one.assetId],coverAssetId:one.assetId},1)).rejects.toMatchObject({code:'VALIDATION'});
 await expect(attachProductMedia(db,actor,{productId:id,assetIds:[],coverAssetId:null},1)).rejects.toMatchObject({code:'CONFLICT'});
 expect(await db.select().from(productMedia).where(eq(productMedia.productId,id))).toHaveLength(2);
});
it('audit failure rolls back media attachment, order and product version',async()=>{
 const asset=await upload(),id=randomUUID();await db.insert(product).values({id,name:'Synthetic',slug:'synthetic',fulfillmentMode:'READY_STOCK'});
 const failingDb={...db,transaction:<T>(work:(tx:AppTx)=>Promise<T>)=>db.transaction(tx=>work(new Proxy(tx,{get(target,key){if(key==='insert')return (table:typeof auditEvent)=>table===auditEvent?{values:async()=>{throw Error('synthetic audit failure');}}:target.insert(table);return Reflect.get(target,key);}}) as AppTx))} as AppDb;
 await expect(attachProductMedia(failingDb,actor,{productId:id,assetIds:[asset.assetId],coverAssetId:asset.assetId},1)).rejects.toThrow('synthetic audit failure');
 expect(await db.select().from(productMedia).where(eq(productMedia.productId,id))).toHaveLength(0);
 expect((await db.select().from(product).where(eq(product.id,id)))[0].version).toBe(1);
 expect((await db.select().from(mediaAsset).where(eq(mediaAsset.id,asset.assetId)))[0].state).toBe('PROCESSED');
 expect(await readPublicMedia(db,storage,asset.url.split('/').at(-1)!)).toBeNull();
});

it('failed storage commit and failed database finalize never expose orphans',async()=>{
 const broken:FileStorage=Object.assign(Object.create(storage),{commit:async()=>{throw Error('synthetic storage failure');}});
 await expect(uploadImage(db,broken,actor,{bytes:await image(),filename:'fixture.jpg',claimedMime:'image/jpeg'})).rejects.toThrow('synthetic storage failure');
 expect(await db.select().from(mediaAsset)).toHaveLength(0);
});
it('denies anonymous and role-forged HTTP uploads and blocks path traversal in public route',async()=>{
 const origin='http://127.0.0.1:3100';
 const form=new FormData();form.set('file',new File([await image()],'synthetic.jpg',{type:'image/jpeg'}));
 const anonymous=await mediaPOST(new Request(origin+'/api/admin/media',{method:'POST',headers:{origin},body:form}));expect(anonymous.status).toBe(401);expect(anonymous.headers.get('cache-control')).toContain('no-store');
 const staff=await seedStaff(db,['REQUEST_MANAGER']);const auth=createAuth(db,{baseURL:origin,secret:process.env.AUTH_SECRET!});
 const login=await auth.handler(new Request(origin+'/api/auth/sign-in/email',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:staff.email,password:staff.password})}));expect(login.status).toBe(200);
 const cookie=login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
 expect((await mediaPOST(new Request(origin+'/api/admin/media',{method:'POST',headers:{origin,cookie},body:form}))).status).toBe(403);
 expect((await mediaPATCH(new Request(origin+'/api/admin/media',{method:'PATCH',headers:{origin,cookie,'content-type':'application/json'},body:JSON.stringify({productId:randomUUID(),version:1,assetIds:[],coverAssetId:null})}))).status).toBe(403);
 expect(await db.select().from(mediaAsset)).toHaveLength(0);
 const asset=await upload();const key=asset.url.split('/').at(-1)!;
 for(const path of [key,'..%2f'+key,'%2e%2e',key+'%2F..']){
  const response=await mediaGET(new Request(origin+'/media/'+path),{params:Promise.resolve({key:path})});expect(response.status).toBe(404);expect(response.headers.get('x-content-type-options')).toBe('nosniff');
 }
});

it('failed database finalization removes the published copy and database row',async()=>{
 const original=db.transaction.bind(db);let count=0;
 const failingDb={...db,delete:db.delete.bind(db),transaction:async <T>(work:Parameters<AppDb['transaction']>[0]):Promise<T>=>{count++;if(count===3)throw new Error('synthetic finalize failure');return original(work) as Promise<T>;}} as AppDb;
 const before=(await readdir(join(root,'published')).catch(()=>[])).length;
 await expect(uploadImage(failingDb,storage,actor,{bytes:await image(),filename:'fixture.jpg',claimedMime:'image/jpeg'})).rejects.toThrow('synthetic finalize failure');
 expect((await readdir(join(root,'published'))).length).toBe(before);
 expect((await db.select().from(mediaAsset)).map(row=>row.state)).toEqual([]);
});

it('product detail edit preserves authored image alt text and cover order',async()=>{
 const a=await upload(),b=await upload();
 const saved=await saveProduct(db,actor,{name:'Synthetic ring',slug:'synthetic-ring',description:'Fixture',materials:'',care:'',status:'DRAFT',categoryIds:[],collectionIds:[],mediaIds:[],variants:[{sku:'MEDIA-RING',priceMinor:200,mode:'READY_STOCK',leadTime:null,shippingWeightGrams:null}]});
 await attachProductMedia(db,actor,{productId:saved.id,assetIds:[a.assetId,b.assetId],coverAssetId:b.assetId,altTexts:{[b.assetId]:'Crescent charm closeup',[a.assetId]:'Ring side view'}},1);
 const item=await getAdminProduct(db,actor,saved.id);
 await saveProduct(db,actor,{id:saved.id,name:'Synthetic ring revised',slug:'synthetic-ring',description:'Fixture',materials:'',care:'',status:'DRAFT',categoryIds:[],collectionIds:[],mediaIds:[b.assetId,a.assetId],variants:item!.variants.map(v=>({id:v.id,sku:v.sku,priceMinor:v.priceMinor,mode:v.mode,leadTime:v.leadTime,shippingWeightGrams:v.shippingWeightGrams}))},2);
 expect((await db.select().from(productMedia).where(eq(productMedia.productId,saved.id)).orderBy(productMedia.position)).map(v=>v.altText)).toEqual(['Crescent charm closeup','Ring side view']);
});

it('accepts the full 50-image, 500-character alt attachment through the bounded PATCH route',async()=>{
 const origin='http://127.0.0.1:3100',staff=await seedStaff(db,['CATALOG_MANAGER']);
 const auth=createAuth(db,{baseURL:origin,secret:process.env.AUTH_SECRET!});
 const login=await auth.handler(new Request(origin+'/api/auth/sign-in/email',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:staff.email,password:staff.password})}));
 expect(login.status).toBe(200);
 const cookie=login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
 const productId=randomUUID(),assetIds=Array.from({length:50},()=>randomUUID());
 await db.insert(product).values({id:productId,name:'Boundary',slug:'boundary',fulfillmentMode:'READY_STOCK'});
 await db.insert(mediaAsset).values(assetIds.map(id=>({id,state:'PROCESSED' as const,processedKey:`${randomUUID()}.webp`,mimeType:'image/webp',byteSize:10,width:1,height:1})));
 // U+0001 is six bytes when JSON-escaped; the first letter keeps each alt non-blank.
 const alt='A'+'\u0001'.repeat(499);
 const body=JSON.stringify({productId,version:1,assetIds,coverAssetId:assetIds[0],altTexts:Object.fromEntries(assetIds.map(id=>[id,alt]))});
 expect(Buffer.byteLength(body)).toBeGreaterThan(16*1024);
 const response=await mediaPATCH(new Request(origin+'/api/admin/media',{method:'PATCH',headers:{origin,cookie,'content-type':'application/json'},body}));
 expect(response.status).toBe(200);
 expect((await db.select().from(productMedia).where(eq(productMedia.productId,productId)))).toHaveLength(50);
 const tooLarge=JSON.stringify({productId,version:2,assetIds,coverAssetId:assetIds[0],altTexts:Object.fromEntries(assetIds.map(id=>[id,alt])),padding:'x'.repeat(160*1024)});
 expect(Buffer.byteLength(tooLarge)).toBeGreaterThan(160*1024);
 const rejected=await mediaPATCH(new Request(origin+'/api/admin/media',{method:'PATCH',headers:{origin,cookie,'content-type':'application/json'},body:tooLarge}));
 expect(rejected.status).toBe(400);
 expect((await db.select().from(product).where(eq(product.id,productId)))[0].version).toBe(2);
},60000);

it('cleans stale staged rows without deleting attached or historical processed assets',async()=>{
 const asset=await upload();const stagedId=randomUUID();await db.insert(mediaAsset).values({id:stagedId,stagingKey:randomUUID()});
 await db.update(mediaAsset).set({createdAt:new Date('2020-01-01')}).where(eq(mediaAsset.id,stagedId));
 expect(await cleanupStagedMedia(db,storage,new Date('2020-01-03'))).toBe(1);
 expect(await db.select().from(mediaAsset).where(eq(mediaAsset.id,asset.assetId))).toHaveLength(1);
});
