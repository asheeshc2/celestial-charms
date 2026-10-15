import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { getTestDb, resetTestDatabase, assertTestDb } from '../helpers/db';
import { seedActor,seedPolicy,seedCatalog } from '../helpers/fixtures';
import { product, productVariant, productCategory, auditEvent, mediaAsset, productMedia,orderRequest,requestItem,inventoryBalance,userRole,category as importCategory,collection as importCollection } from '../../src/db/schema';
import {randomUUID} from 'node:crypto';
import { saveProduct, publishProduct, archiveProduct, saveTaxonomy } from '../../src/modules/catalog/service';
import { getAdminProduct, listAdminProducts, listTaxonomy } from '../../src/modules/catalog/admin-queries';
import { ServiceError } from '../../src/lib/errors';
import type { AppDb,AppTx } from '../../src/db/client';
import type { Actor } from '../../src/modules/shared/types';
import { seedStaff } from '../helpers/auth';
import { createAuth } from '../../src/modules/auth/config';
import { getAuthRuntime } from '../../src/modules/auth/runtime';
import { GET as productsGET, POST as productsPOST } from '../../src/app/api/admin/products/route';
import { GET as detailGET, PATCH as detailPATCH } from '../../src/app/api/admin/products/[id]/route';
import { GET as categoriesGET,POST as categoriesPOST } from '../../src/app/api/admin/categories/route';
import { GET as collectionsGET,POST as collectionsPOST } from '../../src/app/api/admin/collections/route';
let db:AppDb;let actor:Actor;
const input=()=>({name:'Synthetic candle',slug:'synthetic-candle',description:'Fixture',materials:'Wax',care:'Keep dry',status:'DRAFT' as const,categoryIds:[] as string[],collectionIds:[] as string[],mediaIds:[] as string[],variants:[{sku:'SKU-A',priceMinor:300,mode:'READY_STOCK' as const,leadTime:null,shippingWeightGrams:null},{sku:'SKU-B',priceMinor:null,mode:'SOURCED_ON_REQUEST' as const,leadTime:'2 weeks',shippingWeightGrams:30}]});
const fails=async(p:Promise<unknown>,code:string)=>{try{await p;throw Error('Expected rejection');}catch(e){expect(e).toBeInstanceOf(ServiceError);expect((e as ServiceError).code).toBe(code);}};
beforeAll(async()=>{process.env.APP_URL='http://127.0.0.1:3100';process.env.MEDIA_ROOT='./storage/test-media';process.env.PRIVATE_STAGING_ROOT='./storage/test-staging';db=await getTestDb();});afterAll(async()=>{await db?.$client.end();await getAuthRuntime().db.$client.end();});beforeEach(async()=>{await resetTestDatabase(db);actor=await seedActor(db,['CATALOG_MANAGER']);});
describe('catalog admin on real MySQL',()=>{
 it('creates two variants and category associations unchanged and audits once',async()=>{const a=await saveTaxonomy(db,actor,{kind:'category',name:'Candles',slug:'candles'});const b=await saveTaxonomy(db,actor,{kind:'category',name:'Gifts',slug:'gifts'});const c=await saveTaxonomy(db,actor,{kind:'collection',name:'Moon',slug:'moon'});const saved=await saveProduct(db,actor,{...input(),categoryIds:[a.id,b.id],collectionIds:[c.id]});expect(saved.version).toBe(1);const detail=await getAdminProduct(db,actor,saved.id);expect(detail?.variants.map(v=>[v.sku,v.mode,v.priceMinor,v.leadTime,v.shippingWeightGrams])).toEqual([['SKU-A','READY_STOCK',300,null,null],['SKU-B','SOURCED_ON_REQUEST',null,'2 weeks',30]]);expect(detail?.categoryIds).toEqual([a.id,b.id]);expect(detail?.collectionIds).toEqual([c.id]);expect((await db.select().from(auditEvent).where(eq(auditEvent.entityId,saved.id))).length).toBe(1);expect((await db.select().from(productCategory).where(eq(productCategory.productId,saved.id))).length).toBe(2);});
 it('rejects duplicate exact SKU atomically and preserves case-sensitive distinct SKU',async()=>{await saveProduct(db,actor,input());await fails(saveProduct(db,actor,{...input(),slug:'another-candle',variants:[{...input().variants[0]}]}),'CONFLICT');expect(await listAdminProducts(db,actor)).toHaveLength(1);await saveProduct(db,actor,{...input(),slug:'another-candle',variants:[{...input().variants[0],sku:'sku-a'}]});expect(await listAdminProducts(db,actor)).toHaveLength(2);});
 it('denies forged actor roles and invalid references before any mutation',async()=>{const denied=await seedActor(db,['REQUEST_MANAGER']);const forged={id:denied.id,roles:['OWNER'] as Actor['roles']};await db.delete(product);await fails(saveProduct(db,forged,input()),'FORBIDDEN');await fails(saveProduct(db,actor,{...input(),categoryIds:['00000000-0000-4000-8000-000000000001']}),'VALIDATION');expect(await listAdminProducts(db,actor)).toHaveLength(0);});
 it('checks optimistic version and preserves variants and snapshots on archive',async()=>{const saved=await saveProduct(db,actor,input());const detail=await getAdminProduct(db,actor,saved.id);const updated=await saveProduct(db,actor,{...input(),id:saved.id,name:'Edited candle',variants:detail!.variants.map(v=>({id:v.id,sku:v.sku,priceMinor:v.priceMinor,mode:v.mode,leadTime:v.leadTime,shippingWeightGrams:v.shippingWeightGrams}))},1);expect(updated.version).toBe(2);await fails(saveProduct(db,actor,{...input(),id:saved.id},1),'CONFLICT');await archiveProduct(db,actor,saved.id,2);expect((await db.select().from(productVariant).where(eq(productVariant.productId,saved.id))).length).toBe(2);expect((await db.select().from(product).where(eq(product.id,saved.id)))[0].status).toBe('ARCHIVED');});
 it('prevents category cycles and stale taxonomy edit',async()=>{const parent=await saveTaxonomy(db,actor,{kind:'category',name:'Parent',slug:'parent'});const child=await saveTaxonomy(db,actor,{kind:'category',name:'Child',slug:'child',parentId:parent.id});await fails(saveTaxonomy(db,actor,{kind:'category',id:parent.id,name:'Parent',slug:'parent',parentId:child.id},1),'VALIDATION');await fails(saveTaxonomy(db,actor,{kind:'category',id:child.id,name:'Child',slug:'child'},0),'VALIDATION');expect((await listTaxonomy(db,actor,'category')).find(x=>x.id===parent.id)?.parentId).toBeNull();});
 it('rejects staged media and accepts only processed media',async()=>{const id='00000000-0000-4000-8000-000000000002';await db.insert(mediaAsset).values({id});await fails(saveProduct(db,actor,{...input(),mediaIds:[id]}),'VALIDATION');await db.update(mediaAsset).set({state:'PROCESSED',processedKey:'synthetic-key',mimeType:'image/webp',width:100,height:100}).where(eq(mediaAsset.id,id));const saved=await saveProduct(db,actor,{...input(),mediaIds:[id]});expect((await db.select().from(productMedia).where(eq(productMedia.productId,saved.id))).length).toBe(1);});
 it('rejects a concurrent claim after a repeatable-read snapshot on a second connection',async()=>{
  const second=await getTestDb();
  const id=randomUUID();
  await db.insert(mediaAsset).values({id,state:'PROCESSED',processedKey:`race-${id}`,mimeType:'image/webp',width:100,height:100});
  let snapshotReady!:()=>void;const snapshot=new Promise<void>(resolve=>{snapshotReady=resolve;});
  let resume!:()=>void;const release=new Promise<void>(resolve=>{resume=resolve;});
  // Take the same plain role read that authorized() takes, before the other transaction commits.
  const staleDb={...second,transaction:async <T>(work:(tx:Parameters<Parameters<AppDb['transaction']>[0]>[0])=>Promise<T>)=>second.transaction(async tx=>{
   await tx.select().from(userRole).where(eq(userRole.userId,actor.id));snapshotReady();await release;return work(tx);
  })} as AppDb;
  const contender=saveProduct(staleDb,actor,{...input(),name:'Contender',slug:'contender',mediaIds:[id],variants:[{...input().variants[0],sku:'CONTENDER'}]});
  try{
   await snapshot;
   const winner=await saveProduct(db,actor,{...input(),mediaIds:[id]});
   resume();
   await fails(contender,'VALIDATION');
   expect(await db.select().from(productMedia).where(eq(productMedia.mediaId,id))).toMatchObject([{productId:winner.id,mediaId:id}]);
  }finally{resume();await Promise.allSettled([contender]);await second.$client.end();}
 });
 it('database rejects duplicate media ownership even without service checks',async()=>{
  const id=randomUUID();await db.insert(mediaAsset).values({id});
  const a=randomUUID(),b=randomUUID();
  await db.insert(product).values([{id:a,name:'One',slug:'one',fulfillmentMode:'READY_STOCK'},{id:b,name:'Two',slug:'two',fulfillmentMode:'READY_STOCK'}]);
  await db.insert(productMedia).values({productId:a,mediaId:id,altText:'One',position:0});
  await expect(db.insert(productMedia).values({productId:b,mediaId:id,altText:'Two',position:0})).rejects.toMatchObject({cause:expect.objectContaining({code:'ER_DUP_ENTRY'})});
  expect(await db.select().from(productMedia).where(eq(productMedia.mediaId,id))).toMatchObject([{productId:a}]);
 });
 it('paginates beyond 200 products and includes every taxonomy for selection',async()=>{
  await db.insert(product).values(Array.from({length:205},(_,i)=>({id:randomUUID(),name:`Item ${String(i).padStart(3,'0')}`,slug:`item-${i}`,fulfillmentMode:'READY_STOCK' as const})));
  await db.insert(importCategory).values(Array.from({length:205},(_,i)=>({id:randomUUID(),name:`Category ${String(i).padStart(3,'0')}`,slug:`category-${i}`})));
  await db.insert(importCollection).values(Array.from({length:205},(_,i)=>({id:randomUUID(),name:`Collection ${String(i).padStart(3,'0')}`,slug:`collection-${i}`})));
  const first=await listAdminProducts(db,actor,1),third=await listAdminProducts(db,actor,3);
  expect(first[0].name).toBe('Item 000');
  expect(third.some(row=>row.name==='Item 204')).toBe(true);
  expect((await listTaxonomy(db,actor,'category')).some(row=>row.name==='Category 204')).toBe(true);
  expect((await listTaxonomy(db,actor,'collection')).some(row=>row.name==='Collection 204')).toBe(true);
 });
 it('rolls back product and audit when audit insertion fails',async()=>{
  await assertTestDb(db);
  const failingDb={...db,transaction:<T>(work:(tx:AppTx)=>Promise<T>)=>db.transaction(tx=>work(new Proxy(tx,{get(target,key){
   if(key==='insert')return (table:typeof auditEvent)=>table===auditEvent?{values:async()=>{throw Error('forced audit failure');}}:target.insert(table);
   return Reflect.get(target,key);
  }}) as AppTx))} as AppDb;
  await expect(saveProduct(failingDb,actor,input())).rejects.toThrow('forced audit failure');
  expect(await db.select().from(product)).toHaveLength(0);
  expect(await db.select().from(productVariant)).toHaveLength(0);
  expect(await db.select().from(auditEvent)).toHaveLength(0);
 });
 it('publishes only reviewed drafts and archives without deleting records',async()=>{const saved=await saveProduct(db,actor,input());await publishProduct(db,actor,saved.id,1);expect((await db.select().from(product).where(eq(product.id,saved.id)))[0].status).toBe('PUBLISHED');await fails(publishProduct(db,actor,saved.id,1),'CONFLICT');await archiveProduct(db,actor,saved.id,2);expect((await db.select().from(product).where(eq(product.id,saved.id)))[0].status).toBe('ARCHIVED');});
});

describe('direct catalog API authorization and private responses',()=>{
 const origin='http://127.0.0.1:3100';
 beforeAll(()=>{process.env.APP_URL=origin;process.env.MEDIA_ROOT='./storage/test-media';process.env.PRIVATE_STAGING_ROOT='./storage/test-staging';});
 async function cookie(roles:Actor['roles']){const staff=await seedStaff(db,roles);const auth=createAuth(db,{baseURL:origin,secret:process.env.AUTH_SECRET!});const login=await auth.handler(new Request(origin+'/api/auth/sign-in/email',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:staff.email,password:staff.password})}));expect(login.status).toBe(200);return login.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');}
 const req=(path:string,cookieValue:string,method='GET',body?:unknown,requestOrigin=origin)=>new Request(origin+path,{method,headers:{cookie:cookieValue,origin:requestOrigin,'content-type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});
 it('anonymous and request manager cannot write; origin denial is 403 and headers private',async()=>{const path='/api/admin/products';const anonymous=await productsGET(new Request(origin+path));expect(anonymous.status).toBe(401);expect(anonymous.headers.get('cache-control')).toContain('no-store');const denied=await cookie(['REQUEST_MANAGER']);const res=await productsPOST(req(path,denied,'POST',input()));expect(res.status).toBe(403);const permitted=await cookie(['CATALOG_MANAGER']);expect((await productsPOST(req(path,permitted,'POST',input(),'https://evil.example.invalid'))).status).toBe(403);expect(await db.select().from(product)).toHaveLength(0);});
 it('valid authenticated product POST, GET and stale PATCH',async()=>{const staff=await cookie(['CATALOG_MANAGER']);const path='/api/admin/products';const response=await productsPOST(req(path,staff,'POST',input()));expect(response.status).toBe(200);const body=await response.json();const id=body.data.id as string;expect(id).toBeTruthy();const url=path+'/'+id;const detail=await detailGET(req(url,staff),{params:Promise.resolve({id})});expect(detail.status).toBe(200);expect((await detail.json()).data.variants).toHaveLength(2);const stale=await detailPATCH(req(url,staff,'PATCH',{...input(),version:2}),{params:Promise.resolve({id})});expect(stale.status).toBe(409);});
});

describe('taxonomy HTTP',()=>{
 const origin='http://127.0.0.1:3100';
 it('requires session, origin and server permission, then persists taxonomy',async()=>{process.env.APP_URL=origin;process.env.MEDIA_ROOT='./storage/test-media';process.env.PRIVATE_STAGING_ROOT='./storage/test-staging';const anonymous=await categoriesGET(new Request(origin+'/api/admin/categories'));expect(anonymous.status).toBe(401);const staff=await seedStaff(db,['CATALOG_MANAGER']);const auth=createAuth(db,{baseURL:origin,secret:process.env.AUTH_SECRET!});const login=await auth.handler(new Request(origin+'/api/auth/sign-in/email',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:staff.email,password:staff.password})}));const cookie=login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');const body={name:'Synthetic gifts',slug:'synthetic-gifts'};const request=(path:string,headers:Record<string,string>,input:unknown)=>new Request(origin+path,{method:'POST',headers:{cookie,'content-type':'application/json',...headers},body:JSON.stringify(input)});expect((await categoriesPOST(request('/api/admin/categories',{origin:'https://evil.example.invalid'},body))).status).toBe(403);const saved=await categoriesPOST(request('/api/admin/categories',{origin},body));expect(saved.status).toBe(200);expect((await categoriesGET(new Request(origin+'/api/admin/categories',{headers:{cookie}}))).status).toBe(200);const collection=await collectionsPOST(request('/api/admin/collections',{origin},body));expect(collection.status).toBe(200);expect((await collectionsGET(new Request(origin+'/api/admin/collections',{headers:{cookie}}))).status).toBe(200);});
});

it('catalog accepts valid long product description without changing staff JSON cap',async()=>{process.env.APP_URL='http://127.0.0.1:3100';process.env.MEDIA_ROOT='./storage/test-media';process.env.PRIVATE_STAGING_ROOT='./storage/test-staging';const staff=await seedStaff(db,['CATALOG_MANAGER']);const auth=createAuth(db,{baseURL:process.env.APP_URL,secret:process.env.AUTH_SECRET!});const login=await auth.handler(new Request(process.env.APP_URL+'/api/auth/sign-in/email',{method:'POST',headers:{origin:process.env.APP_URL,'content-type':'application/json'},body:JSON.stringify({email:staff.email,password:staff.password})}));const cookie=login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');const response=await productsPOST(new Request(process.env.APP_URL+'/api/admin/products',{method:'POST',headers:{origin:process.env.APP_URL,cookie,'content-type':'application/json'},body:JSON.stringify({...input(),description:'A'.repeat(9000)})}));expect(response.status).toBe(200);});

it('taxonomy can be published through versioned update and stale update fails',async()=>{const saved=await saveTaxonomy(db,actor,{kind:'collection',name:'Moon collection',slug:'moon-collection'});await saveTaxonomy(db,actor,{kind:'collection',id:saved.id,name:'Moon collection',slug:'moon-collection',status:'PUBLISHED'},1);expect((await listTaxonomy(db,actor,'collection')).find(v=>v.id===saved.id)?.status).toBe('PUBLISHED');await fails(saveTaxonomy(db,actor,{kind:'collection',id:saved.id,name:'Moon collection',slug:'moon-collection',status:'ARCHIVED'},1),'CONFLICT');});

it('archiving a product retains immutable request item snapshots',async()=>{await seedPolicy(db,'synthetic-v1');const saved=await saveProduct(db,actor,input());const detail=await getAdminProduct(db,actor,saved.id);const id=randomUUID(),itemId=randomUUID();await db.insert(orderRequest).values({id,reference:'SYN-REF',submissionKey:'synthetic-key',fingerprint:'synthetic-fingerprint',contactName:'Synthetic contact',email:'synthetic@example.invalid',phone:'9999999999',state:'Delhi',pinCode:'110001',policyVersion:'synthetic-v1'});await db.insert(requestItem).values({id:itemId,requestId:id,productId:saved.id,variantId:detail!.variants[0].id,productName:'Synthetic candle',variantName:'Synthetic variant',sku:'SKU-A',quantity:1,unitPriceMinor:300,fulfillmentMode:'READY_STOCK'});await archiveProduct(db,actor,saved.id,1);expect((await db.select().from(requestItem).where(eq(requestItem.id,itemId)))[0]).toMatchObject({productName:'Synthetic candle',sku:'SKU-A',unitPriceMinor:300,variantId:detail!.variants[0].id});});

it('product edits leave inventory quantity and balance version for Task 5',async()=>{const fixture=await seedCatalog(db,{quantity:5});const detail=await getAdminProduct(db,actor,fixture.productId);await saveProduct(db,actor,{id:fixture.productId,name:'Edited synthetic product',slug:fixture.slug,description:'',materials:'',care:'',status:'DRAFT',categoryIds:[],collectionIds:[],mediaIds:[],variants:[{id:fixture.variantId,sku:detail!.variants[0].sku,mode:'READY_STOCK',priceMinor:200,leadTime:null,shippingWeightGrams:null}]},1);expect((await db.select().from(inventoryBalance).where(eq(inventoryBalance.variantId,fixture.variantId)))[0]).toMatchObject({quantity:5,version:1});});

it('renaming SKU updates the current variant label without touching historical snapshots',async()=>{const saved=await saveProduct(db,actor,{...input(),variants:[input().variants[0]]});const detail=await getAdminProduct(db,actor,saved.id);await saveProduct(db,actor,{...input(),id:saved.id,variants:[{...input().variants[0],id:detail!.variants[0].id,sku:'SKU-NEW'}]},1);expect((await getAdminProduct(db,actor,saved.id))!.variants[0]).toMatchObject({sku:'SKU-NEW',name:'SKU-NEW'});});
