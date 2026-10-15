import {beforeAll,beforeEach,afterAll,expect,it,vi} from 'vitest';
import {eq} from 'drizzle-orm';
import type {AppDb} from '../../src/db/client';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';
import {product,productVariant,inventoryBalance,capacityBalance} from '../../src/db/schema';
import {reviewCart,compareCartReviews} from '../../src/modules/cart/review';
import {POST} from '../../src/app/api/cart/review/route';
import {getAuthRuntime} from '../../src/modules/auth/runtime';
import {randomUUID} from 'node:crypto';
let db:AppDb;
beforeAll(async()=>{process.env.APP_URL='http://127.0.0.1:3101';process.env.MEDIA_ROOT='./storage/test-media';process.env.PRIVATE_STAGING_ROOT='./storage/test-staging';db=await getTestDb();});
beforeEach(async()=>{await resetTestDatabase(db);});
afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();await getAuthRuntime().db.$client.end();});
it('reads current published price, versions and bounded stock from guarded MySQL',async()=>{const fixture=await seedCatalog(db,{status:'PUBLISHED',quantity:2,priceMinor:750});const lines=[{variantId:fixture.variantId,quantity:2}];const first=await reviewCart(db,lines);expect(first.merchandiseSubtotalMinor).toBe(1500);expect(first.changes).toEqual([]);expect(first.lines[0]).toMatchObject({productId:fixture.productId,variantId:fixture.variantId,quantity:2,priceMinor:750,mode:'READY_STOCK',variantVersion:1});await db.update(productVariant).set({priceMinor:900,version:2}).where(eq(productVariant.id,fixture.variantId));const next=await reviewCart(db,lines);expect(compareCartReviews(first.lines,next.lines)).toEqual(expect.arrayContaining([expect.objectContaining({variantId:fixture.variantId,kind:'PRICE_CHANGED'})]));expect(next.merchandiseSubtotalMinor).toBe(1800);await db.update(inventoryBalance).set({quantity:1}).where(eq(inventoryBalance.variantId,fixture.variantId));const soldOut=await reviewCart(db,lines);expect(soldOut.changes).toEqual(expect.arrayContaining([expect.objectContaining({kind:'UNAVAILABLE'})]));expect(soldOut.merchandiseSubtotalMinor).toBeNull();});
it('notices archived, missing and made-to-order capacity without exposing draft merchandise',async()=>{const a=await seedCatalog(db,{status:'PUBLISHED'});await db.update(product).set({status:'ARCHIVED'}).where(eq(product.id,a.productId));expect((await reviewCart(db,[{variantId:a.variantId,quantity:1}])).changes).toEqual(expect.arrayContaining([expect.objectContaining({kind:'UNAVAILABLE'})]));expect((await reviewCart(db,[{variantId:'11111111-1111-4111-8111-111111111111',quantity:1}]))).toMatchObject({merchandiseSubtotalMinor:null,changes:[expect.objectContaining({kind:'UNAVAILABLE'})]});const b=await seedCatalog(db,{status:'PUBLISHED',mode:'MADE_TO_ORDER',quantity:0,priceMinor:500});const exhausted=await reviewCart(db,[{variantId:b.variantId,quantity:1}]);expect(exhausted.changes).toEqual(expect.arrayContaining([expect.objectContaining({kind:'UNAVAILABLE'})]));expect(exhausted.merchandiseSubtotalMinor).toBeNull();await db.update(capacityBalance).set({quantity:2}).where(eq(capacityBalance.variantId,b.variantId));expect((await reviewCart(db,[{variantId:b.variantId,quantity:2}])).changes).toEqual([]);});
it('sourced null prices yield unknown subtotal and indicative status',async()=>{const a=await seedCatalog(db,{status:'PUBLISHED',mode:'SOURCED_ON_REQUEST',priceMinor:null});const result=await reviewCart(db,[{variantId:a.variantId,quantity:1}]);expect(result).toMatchObject({merchandiseSubtotalMinor:null,priceIndicative:true,changes:[]});expect(result.lines[0]).toMatchObject({priceMinor:null,mode:'SOURCED_ON_REQUEST'});});
it('HTTP review signs only acknowledged current catalog and binds it to visitor cookie',async()=>{const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:100});const lines=[{variantId:a.variantId,quantity:1}];const send=(body:unknown,cookie?:string)=>POST(new Request('http://127.0.0.1:3101/api/cart/review',{method:'POST',headers:{origin:'http://127.0.0.1:3101','content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)}));const first=await send({lines,acceptChanges:false});expect(first.status).toBe(200);const cookie=first.headers.get('set-cookie')?.split(';')[0];expect(cookie).toBeTruthy();const initial=await first.json();expect(initial.data.token).toBeNull();const acknowledged=await send({lines,acceptChanges:true},cookie);const signed=await acknowledged.json();expect(signed.data.token).toEqual(expect.any(String));await db.update(productVariant).set({priceMinor:200,version:2}).where(eq(productVariant.id,a.variantId));const changed=await send({lines,previousToken:signed.data.token,acceptChanges:false},cookie);const changedBody=await changed.json();expect(changedBody.data.review.changes).toEqual(expect.arrayContaining([expect.objectContaining({kind:'PRICE_CHANGED'})]));expect(changedBody.data.token).toBeNull();expect((await send({lines,previousToken:signed.data.token,acceptChanges:true},cookie)).status).toBe(200);expect((await send({lines,previousToken:signed.data.token,acceptChanges:true},'cc_visitor=00000000-0000-4000-8000-000000000000')).status).toBe(409);expect((await POST(new Request('http://127.0.0.1:3101/api/cart/review',{method:'POST',headers:{origin:'https://unrelated.invalid','content-type':'application/json'},body:JSON.stringify({lines})}))).status).toBe(403);});
it('accepts fifty valid lines through HTTP but rejects a fifty-first and forged totals have no effect',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:100});
 const variants=Array.from({length:49},()=>randomUUID());
 await db.insert(productVariant).values(variants.map((id,index)=>({id,productId:a.productId,name:`Synthetic option ${index}`,sku:`SYN-${id}`,mode:'READY_STOCK' as const,priceMinor:100})));
 await db.insert(inventoryBalance).values(variants.map(variantId=>({variantId,quantity:5})));
 const lines=[a.variantId,...variants].map(variantId=>({variantId,quantity:1}));
 const send=async(value:unknown)=>POST(new Request('http://127.0.0.1:3101/api/cart/review',{method:'POST',headers:{origin:'http://127.0.0.1:3101','content-type':'application/json'},body:JSON.stringify(value)}));
 const result=await send({lines,merchandiseSubtotalMinor:0,shippingMinor:0,taxMinor:0});expect(result.status).toBe(200);expect((await result.json()).data.review.merchandiseSubtotalMinor).toBe(5000);
 expect((await send({lines:[...lines,{variantId:randomUUID(),quantity:1}]})).status).toBe(400);
});

it('round-trips fifty lines with maximum legitimate multibyte names and SKUs via signed acceptance',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED',priceMinor:100});
 await db.update(product).set({name:'星'.repeat(255)}).where(eq(product.id,a.productId));
 const variants=Array.from({length:49},()=>randomUUID());
 await db.update(productVariant).set({name:'星'.repeat(255),sku:'S'.repeat(64)}).where(eq(productVariant.id,a.variantId));
 await db.insert(productVariant).values(variants.map((id,index)=>({id,productId:a.productId,name:'星'.repeat(255),sku:`S${String(index).padStart(63,'0')}`,mode:'READY_STOCK' as const,priceMinor:100})));
 await db.insert(inventoryBalance).values(variants.map(variantId=>({variantId,quantity:5})));
 const lines=[a.variantId,...variants].map(variantId=>({variantId,quantity:1}));
 const send=(body:unknown,cookie?:string)=>POST(new Request('http://127.0.0.1:3101/api/cart/review',{method:'POST',headers:{origin:'http://127.0.0.1:3101','content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)}));
 const first=await send({lines});expect(first.status).toBe(200);const cookie=first.headers.get('set-cookie')!.split(';')[0];
 const accepted=await send({lines,acceptChanges:true},cookie);expect(accepted.status).toBe(200);const token=(await accepted.json()).data.token as string;expect(token).toEqual(expect.any(String));
 const again=await send({lines,previousToken:token,acceptChanges:true},cookie);expect(again.status).toBe(200);const body=await again.json();expect(body.data.review.lines).toHaveLength(50);expect(body.data.review.lines[0]).toMatchObject({productName:'星'.repeat(255),variantName:'星'.repeat(255),sku:'S'.repeat(64)});expect(body.data.review.merchandiseSubtotalMinor).toBe(5000);expect(body.data.review.changes).toEqual([]);expect(body.data.token).toEqual(expect.any(String));
});

it('rejects a decoded visitor ID forged as a cookie and tampered or expired tokens',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED'});const lines=[{variantId:a.variantId,quantity:1}];
 const send=(body:unknown,cookie?:string)=>POST(new Request('http://127.0.0.1:3101/api/cart/review',{method:'POST',headers:{origin:'http://127.0.0.1:3101','content-type':'application/json',...(cookie?{cookie}:{})},body:JSON.stringify(body)}));
 const initial=await send({lines});const cookie=initial.headers.get('set-cookie')!.split(';')[0];const accepted=await send({lines,acceptChanges:true},cookie);const token=(await accepted.json()).data.token as string;
 const decoded=JSON.parse(Buffer.from(token.split('.')[0],'base64url').toString('utf8')) as [number,string,number,unknown[]];
 expect(decoded[1]).toBe(cookie.slice('cc_visitor='.length).split('.')[0]);
 expect((await send({lines,previousToken:token},`cc_visitor=${decoded[1]}`)).status).toBe(409);
 expect((await send({lines,previousToken:token},`cc_visitor=${decoded[1]}.forged`)).status).toBe(409);
 const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
 const cookieMac=cookie.at(-1)!;const tamperedCookie=cookie.slice(0,-1)+alphabet[alphabet.indexOf(cookieMac)^1];
 expect((await send({lines,previousToken:token},tamperedCookie)).status).toBe(409);
 expect((await send({lines,previousToken:token},'cc_visitor=00000000-0000-4000-8000-000000000000')).status).toBe(409);
 expect((await send({lines,previousToken:token+'x'},cookie)).status).toBe(409);
 expect((await send({lines,previousToken:token},cookie)).status).toBe(200);
 const clock=vi.spyOn(Date,'now').mockReturnValue(decoded[2]+900000);
 try{expect((await send({lines,previousToken:token},cookie)).status).toBe(409);}finally{clock.mockRestore();}
});

it('caps streamed UTF-8 bytes before reading further chunks, despite a misleading length',async()=>{
 const a=await seedCatalog(db,{status:'PUBLISHED'});
 for(const declaredLength of [undefined,'2']){
  let chunksRead=0;
  const stream=new ReadableStream<Uint8Array>({pull(controller){chunksRead++;controller.enqueue(new TextEncoder().encode(chunksRead===1?'星'.repeat(6000):'x'.repeat(1000000)));if(chunksRead===3)controller.close();}});
  const response=await POST(new Request('http://127.0.0.1:3101/api/cart/review',{method:'POST',duplex:'half',headers:{origin:'http://127.0.0.1:3101','content-type':'application/json',...(declaredLength?{'content-length':declaredLength}:{})},body:stream} as RequestInit));
  expect(response.status).toBe(400);expect((await response.json()).error.code).toBe('VALIDATION');expect(chunksRead).toBeLessThan(3);
 }
 const body=JSON.stringify({lines:[{variantId:a.variantId,quantity:1}],padding:'星'.repeat(5500)});
 expect(Buffer.byteLength(body,'utf8')).toBeGreaterThan(16384);
 expect(body.length).toBeLessThan(16384);
 const response=await POST(new Request('http://127.0.0.1:3101/api/cart/review',{method:'POST',headers:{origin:'http://127.0.0.1:3101','content-type':'application/json'},body}));
 expect(response.status).toBe(400);expect((await response.json()).error.code).toBe('VALIDATION');
});
