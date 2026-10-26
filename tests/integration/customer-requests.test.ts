import {beforeAll,beforeEach,afterAll,it,expect} from 'vitest';
import {randomUUID} from 'node:crypto';
import {eq} from 'drizzle-orm';
import type {AppDb} from '../../src/db/client';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog,seedPolicy} from '../helpers/fixtures';
import {seedStaff} from '../helpers/auth';
import {customerUser,customerProfile,orderRequest,requestEvent,requestQuote,requestItem,productVariant} from '../../src/db/schema';
import {reviewCart} from '../../src/modules/cart/review';
import {signCartReview} from '../../src/modules/cart/review-token';
import {signVisitorCookie} from '../../src/modules/cart/visitor-cookie';
import {submitRequest} from '../../src/modules/requests/submission';
import {getCustomerProfile,saveCustomerProfile} from '../../src/modules/customer/profile';
import {listCustomerRequests,getCustomerRequest} from '../../src/modules/customer/queries';
import {POST} from '../../src/app/api/requests/route';
import {GET as profileGet,POST as profilePost} from '../../src/app/api/account/profile/route';
import {GET as historyGet} from '../../src/app/api/account/requests/route';
import {GET as detailGet} from '../../src/app/api/account/requests/[id]/route';
import {getCustomerAuthRuntime} from '../../src/modules/customer-auth/runtime';
import {smtpConfig,customerAccount,customerSession} from '../../src/db/schema';
import {encryptPassword} from '../../src/modules/mail/crypto';
import {hashPassword} from 'better-auth/crypto';
import {randomBytes} from 'node:crypto';
import {getAuthRuntime} from '../../src/modules/auth/runtime';
const origin='http://127.0.0.1:3101';
let db:AppDb;
beforeAll(async()=>{process.env.APP_URL=origin;process.env.MEDIA_ROOT='./storage/test-media';process.env.PRIVATE_STAGING_ROOT='./storage/test-staging';db=await getTestDb();});
beforeEach(async()=>{await resetTestDatabase(db);});
afterAll(async()=>{for(const pool of new Set([db.$client,getCustomerAuthRuntime().db.$client,getAuthRuntime().db.$client]))await pool.end();});
async function person(email='same@example.invalid'){const id=randomUUID();await db.insert(customerUser).values({id,name:'Customer',email,emailVerified:true});return {id,email};}
async function setup(){const item=await seedCatalog(db,{status:'PUBLISHED',quantity:50,priceMinor:12345});await seedPolicy(db,'test-policy-v1');const visitor=randomUUID();const lines=[{variantId:item.variantId,quantity:1}];return {visitor,input:{lines,reviewToken:signCartReview(await reviewCart(db,lines),visitor,Date.now()),idempotencyKey:randomUUID(),policyVersion:'test-policy-v1',contact:{name:'Snapshot Name',email:'same@example.invalid',phone:'+919876543210',stateCode:'KA',pinCode:'560001',note:'Public product note'}}};}
it('profile validates and a later profile edit does not change the submitted contact snapshot',async()=>{const a=await person();await expect(saveCustomerProfile(db,a.id,{name:'A',phone:'invalid',stateCode:'KA',pinCode:'560001'})).rejects.toMatchObject({code:'VALIDATION'});await saveCustomerProfile(db,a.id,{name:'First Name',phone:'+919876543210',stateCode:'KA',pinCode:'560001'});expect(await getCustomerProfile(db,a.id)).toMatchObject({name:'First Name',email:a.email});const {visitor,input}=await setup();await submitRequest(db,visitor,input,{customer:a});await saveCustomerProfile(db,a.id,{name:'Second Name',phone:'+919876543211',stateCode:'DL',pinCode:'110001'});expect((await db.select().from(orderRequest))[0]).toMatchObject({customerId:a.id,contactName:'Snapshot Name',phone:'+919876543210',state:'KA'});});
it('guest history remains unowned and neither matching email nor reference claims it',async()=>{const a=await person();const {visitor,input}=await setup();const receipt=await submitRequest(db,visitor,input);expect((await db.select().from(orderRequest))[0].customerId).toBeNull();expect((await listCustomerRequests(db,a.id)).requests).toEqual([]);expect(await getCustomerRequest(db,a.id,(await db.select().from(orderRequest))[0].id)).toBeNull();expect(receipt.reference).toBeTruthy();});
it('owned details exclude staff notes, quote and internal amounts; A cannot read B',async()=>{const a=await person('a@example.invalid'),b=await person('b@example.invalid');const {visitor,input}=await setup();await submitRequest(db,visitor,{...input,contact:{...input.contact,email:b.email}},{customer:b});const [row]=await db.select().from(orderRequest);await db.update(orderRequest).set({status:'QUOTED'}).where(eq(orderRequest.id,row.id));await db.insert(requestEvent).values({id:randomUUID(),requestId:row.id,fromStatus:'AWAITING_REVIEW',toStatus:'QUOTED',requestVersion:2,notes:'internal-staff-note'});await db.insert(requestQuote).values({id:randomUUID(),requestId:row.id,version:1,merchandiseMinor:12345,notes:'internal-quote'});expect((await listCustomerRequests(db,a.id)).requests).toEqual([]);expect(await getCustomerRequest(db,a.id,row.id)).toBeNull();const detail=await getCustomerRequest(db,b.id,row.id);expect(detail).toMatchObject({id:row.id,reference:row.reference,status:'QUOTED',contact:{name:'Snapshot Name'}});expect(JSON.stringify(detail)).not.toMatch(/internal-staff-note|internal-quote|merchandiseMinor|totalMinor|fingerprint|submissionKey/);});
it('request detail items use a stable ID order independent of insertion order',async()=>{
 const a=await person();const {visitor,input}=await setup();await submitRequest(db,visitor,input,{customer:a});
 const [row]=await db.select().from(orderRequest);const [first]=await db.select().from(requestItem);
 await db.insert(requestItem).values({...first,id:'ffffffff-ffff-4fff-8fff-ffffffffffff',sku:'SECOND-LINE'});
 expect((await getCustomerRequest(db,a.id,row.id))?.items.map(item=>item.sku)).toEqual(['SECOND-LINE',first.sku]);
});
it('existing B ID satisfies FK but A cannot attach B ID through HTTP or replay after account switch',async()=>{const a=await person('a@example.invalid'),b=await person('b@example.invalid');const {visitor,input}=await setup();const attempt=await POST(new Request(`${origin}/api/requests`,{method:'POST',headers:{origin,'content-type':'application/json',cookie:`cc_visitor=${signVisitorCookie(visitor)}`},body:JSON.stringify({...input,customerId:b.id})}));expect(attempt.status).toBe(400);expect(await db.select().from(orderRequest)).toHaveLength(0);const receipt=await submitRequest(db,visitor,{...input,contact:{...input.contact,email:a.email}},{customer:a});await expect(submitRequest(db,visitor,{...input,contact:{...input.contact,email:a.email}},{customer:b})).rejects.toMatchObject({code:'CONFLICT'});await expect(submitRequest(db,visitor,{...input,contact:{...input.contact,email:a.email}})).rejects.toMatchObject({code:'CONFLICT'});expect((await db.select().from(orderRequest))[0].customerId).toBe(a.id);expect(receipt.reference).toBeTruthy();});
it('history uses stable bounded keyset even when a newer request arrives between pages and rejects invalid cursors',async()=>{const a=await person();const {input}=await setup();for(let i=0;i<22;i++){const v=randomUUID();await submitRequest(db,v,{...input,reviewToken:signCartReview(await reviewCart(db,input.lines),v,Date.now()),idempotencyKey:randomUUID()},{customer:a});}
 const first=await listCustomerRequests(db,a.id);expect(first.requests.length).toBe(20);expect(first.nextCursor).toBeTruthy();const v=randomUUID();await submitRequest(db,v,{...input,reviewToken:signCartReview(await reviewCart(db,input.lines),v,Date.now()),idempotencyKey:randomUUID()},{customer:a});const second=await listCustomerRequests(db,a.id,first.nextCursor!);expect(second.requests).toHaveLength(2);expect(new Set([...first.requests,...second.requests].map(r=>r.id)).size).toBe(22);expect(second.requests.some(r=>first.requests.some(f=>f.id===r.id))).toBe(false);await expect(listCustomerRequests(db,a.id,'invalid')).rejects.toMatchObject({code:'VALIDATION'});const forged=Buffer.from(JSON.stringify({customerId:a.id,createdAt:new Date().toISOString(),id:randomUUID()})).toString('base64url');await expect(listCustomerRequests(db,a.id,forged)).rejects.toMatchObject({code:'VALIDATION'});});
it('staff with same email is not a customer identity and nonexistent customer ID cannot create ownership',async()=>{const staff=await seedStaff(db,['OWNER']);const a=await person(staff.email);expect(a.email).toBe(staff.email);const {visitor,input}=await setup();await expect(submitRequest(db,visitor,input,{customer:{id:staff.actor.id,email:staff.email}})).rejects.toThrow();expect(await db.select().from(orderRequest)).toHaveLength(0);});
it('private APIs reject missing, forged and staff-only cookies without leaking data',async()=>{const a=await person();const {visitor,input}=await setup();await submitRequest(db,visitor,input,{customer:a});const [row]=await db.select().from(orderRequest);const forged=new Request(`${origin}/api/account/requests`,{headers:{cookie:'customer_auth.session_token=forged'}});for(const request of [new Request(`${origin}/api/account/requests`),forged]){expect((await profileGet(request)).status).toBe(401);expect((await historyGet(request)).status).toBe(401);expect((await detailGet(request,{params:Promise.resolve({id:row.id})})).status).toBe(401);}const changed=await profilePost(new Request(`${origin}/api/account/profile`,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({name:'Forged',phone:'+919876543210',stateCode:'KA',pinCode:'560001'})}));expect(changed.status).toBe(401);expect(await db.select().from(customerProfile)).toHaveLength(0);});
it('real verified session owns requests; B ID injection, other account, revocation and unverified session fail closed',async()=>{
 const key=randomBytes(32).toString('base64');process.env.SMTP_CONFIG_KEY=key;process.env.CUSTOMER_AUTH_RELEASE_ENABLED='true';process.env.CUSTOMER_PRIVACY_APPROVED='true';process.env.CUSTOMER_ABUSE_CONTROLS_APPROVED='true';
 try{await db.insert(smtpConfig).values({id:'primary',version:1,host:'capture.example.com',port:465,tlsMode:'implicit',username:'test',senderAddress:'sender@example.invalid',senderName:'Capture',passwordCiphertext:encryptPassword('synthetic'),deliveryConfirmedAt:new Date()});
  const a=await person(),b=await person('other@example.invalid');const staff=await seedStaff(db,['OWNER']);await person(staff.email);const password='test-account-password-long';for(const identity of [a,b])await db.insert(customerAccount).values({id:randomUUID(),accountId:identity.id,providerId:'credential',userId:identity.id,password:await hashPassword(password)});
  const login=async(email:string)=>{const response=await getCustomerAuthRuntime().auth.handler(new Request(`${origin}/api/customer-auth/sign-in/email`,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email,password})}));expect(response.status).toBe(200);return response.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');};
  const cookieA=await login(a.email),cookieB=await login(b.email);const {visitor,input}=await setup();const send=(cookie:string|undefined,body:unknown)=>POST(new Request(`${origin}/api/requests`,{method:'POST',headers:{origin,'content-type':'application/json',cookie:`cc_visitor=${signVisitorCookie(visitor)}${cookie?`; ${cookie}`:''}`},body:JSON.stringify(body)}));
  const staffLogin=await getAuthRuntime().auth.handler(new Request(`${origin}/api/auth/sign-in/email`,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:staff.email,password:staff.password})}));expect(staffLogin.status).toBe(200);const staffCookie=staffLogin.headers.getSetCookie().map(value=>value.split(';')[0]).join('; ');expect((await historyGet(new Request(`${origin}/api/account/requests`,{headers:{cookie:staffCookie}}))).status).toBe(401);
  const update=(mutationOrigin:string,body:unknown)=>profilePost(new Request(`${origin}/api/account/profile`,{method:'POST',headers:{origin:mutationOrigin,cookie:cookieA,'content-type':'application/json'},body:JSON.stringify(body)}));
  expect((await update('https://evil.invalid',{name:'Malice',phone:'+919876543210',stateCode:'KA',pinCode:'560001'})).status).toBe(403);
  expect((await update(origin,{name:'Malice',phone:'+919876543210',stateCode:'KA',pinCode:'560001',email:b.email})).status).toBe(400);
  expect((await update(origin,{name:'First Name',phone:'+919876543210',stateCode:'KA',pinCode:'560001'})).status).toBe(200);
  expect((await profileGet(new Request(`${origin}/api/account/profile`,{headers:{cookie:cookieA}}))).status).toBe(200);
  expect((await send(cookieA,{...input,customerId:b.id})).status).toBe(400);
  const first=await send(cookieA,input);expect(first.status).toBe(200);const receipt=(await first.json()).data.reference;const [row]=await db.select().from(orderRequest);expect(row.customerId).toBe(a.id);
  const detail=(await detailGet(new Request(`${origin}/api/account/requests/${row.id}`,{headers:{cookie:cookieA}}),{params:Promise.resolve({id:row.id})}));expect(detail.status).toBe(200);
  const otherHistory=await historyGet(new Request(`${origin}/api/account/requests`,{headers:{cookie:cookieB}}));expect(otherHistory.status).toBe(200);expect((await otherHistory.json()).data.requests).toEqual([]);expect((await detailGet(new Request(`${origin}/api/account/requests/${row.id}`,{headers:{cookie:cookieB}}),{params:Promise.resolve({id:row.id})})).status).toBe(404);
  const switched=await send(cookieB,input);expect(switched.status).toBe(409);expect(JSON.stringify(await switched.json())).not.toContain(receipt);
  const guest=await send(undefined,input);expect(guest.status).toBe(409);expect(JSON.stringify(await guest.json())).not.toContain(receipt);
  await db.delete(customerSession).where(eq(customerSession.userId,a.id));expect((await profileGet(new Request(`${origin}/api/account/profile`,{headers:{cookie:cookieA}}))).status).toBe(401);expect((await send(cookieA,input)).status).toBe(401);
  await db.update(customerUser).set({emailVerified:false}).where(eq(customerUser.id,b.id));expect((await historyGet(new Request(`${origin}/api/account/requests`,{headers:{cookie:cookieB}}))).status).toBe(401);
 }finally{delete process.env.SMTP_CONFIG_KEY;delete process.env.CUSTOMER_AUTH_RELEASE_ENABLED;delete process.env.CUSTOMER_PRIVACY_APPROVED;delete process.env.CUSTOMER_ABUSE_CONTROLS_APPROVED;}
},60000);

it('two real same-owner writers wait on a held row lock and keyset pages do not duplicate or omit boundary rows',async()=>{
 const a=await person();const {input}=await setup();
 for(let i=0;i<21;i++){const visitor=randomUUID();await submitRequest(db,visitor,{...input,reviewToken:signCartReview(await reviewCart(db,input.lines),visitor,Date.now()),idempotencyKey:randomUUID()},{customer:a});}
 const before=await listCustomerRequests(db,a.id);expect(before.requests).toHaveLength(20);expect(before.nextCursor).toBeTruthy();
 let release!:()=>void;const hold=new Promise<void>(resolve=>{release=resolve;});let locked!:()=>void;const hasLock=new Promise<void>(resolve=>{locked=resolve;});
 const blocker=db.transaction(async tx=>{await tx.select({id:customerUser.id}).from(customerUser).where(eq(customerUser.id,a.id)).for('update');locked();await hold;});
 await hasLock;
 const reviewed=await reviewCart(db,input.lines);
 const writers=[0,1].map(()=>{const visitor=randomUUID();return submitRequest(db,visitor,{...input,reviewToken:signCartReview(reviewed,visitor,Date.now()),idempotencyKey:randomUUID()},{customer:a});});
 const outcomes=Promise.allSettled(writers);
 let boundaryIds:string[]=[];
 // Real lock waits, not a timer or a mock: both submissions have reached MySQL while the gate owns the customer row.
 try{
  await expect.poll(async()=>{const [rows]=await db.$client.query<import('mysql2').RowDataPacket[]>('SHOW FULL PROCESSLIST');return rows.filter(row=>/customer_user/i.test(String(row.Info))&&/FOR UPDATE/i.test(String(row.Info))).length;},{timeout:15000}).toBeGreaterThanOrEqual(2);
  const boundary=await listCustomerRequests(db,a.id,before.nextCursor!);expect(boundary.requests).toHaveLength(1);expect(boundary.requests[0].id).not.toBe(before.requests[0].id);boundaryIds=boundary.requests.map(row=>row.id);
 }finally{release();await blocker;await outcomes;}
 const settled=await outcomes;expect(settled.every(result=>result.status==='fulfilled'),JSON.stringify(settled)).toBe(true);
 const receipts=settled.map(result=>{if(result.status==='rejected')throw result.reason;return result.value;});expect(new Set(receipts.map(r=>r.reference)).size).toBe(2);
 const boundaryAfterCommit=await listCustomerRequests(db,a.id,before.nextCursor!);
 expect(boundaryAfterCommit.requests.map(row=>row.id)).toEqual(boundaryIds);
 const after=await listCustomerRequests(db,a.id);const older=await listCustomerRequests(db,a.id,after.nextCursor!);const ids=[...after.requests,...older.requests].map(r=>r.id);
 expect(ids).toHaveLength(23);expect(new Set(ids).size).toBe(23);
 expect(older.nextCursor).toBeNull();expect(before.requests.every(r=>ids.includes(r.id))).toBe(true);
 const committed=await db.select().from(orderRequest).where(eq(orderRequest.customerId,a.id));expect(committed).toHaveLength(23);
 const wrote=committed.filter(row=>receipts.some(receipt=>receipt.reference===row.reference));expect(wrote).toHaveLength(2);
 expect(wrote[0].createdAt.getTime()).not.toBe(wrote[1].createdAt.getTime());
},60000);

it.each(['guest','other customer'] as const)('overlapping same-key customer vs %s transactions wait on the unique index without crossing owner or leaking a reference',async(context)=>{
 const a=await person(),b=await person('other@example.invalid');const {visitor,input}=await setup();
 const contender=context==='guest'?undefined:{customer:b};
 const secondInput=context==='guest'?input:{...input,contact:{...input.contact,email:b.email}};
 // An exclusive catalog-row lock blocks A *after* its real order_request INSERT.
 // B then reaches its own INSERT and waits for that uncommitted unique key.
 // Both observations are scoped to this guarded schema and made before releasing the lock.
 const [target]=await db.$client.query<import('mysql2').RowDataPacket[]>('SELECT DATABASE() AS db');
 let release!:()=>void;const hold=new Promise<void>(resolve=>{release=resolve;});
 let locked!:()=>void;const hasLock=new Promise<void>(resolve=>{locked=resolve;});
 const blocker=db.transaction(async tx=>{await tx.select({id:productVariant.id}).from(productVariant).where(eq(productVariant.id,input.lines[0].variantId)).for('update');locked();await hold;});
 await hasLock;
 let firstSettled:Promise<PromiseSettledResult<Awaited<ReturnType<typeof submitRequest>>>[]>|undefined;
 let outcomes:Promise<PromiseSettledResult<Awaited<ReturnType<typeof submitRequest>>>[]>|undefined;
 try{
  const first=submitRequest(db,visitor,input,{customer:a});
  // Register a rejection handler immediately so a failed submission cannot go unobserved during polling.
  firstSettled=Promise.allSettled([first]);
  const active=async()=>{const [rows]=await db.$client.query<import('mysql2').RowDataPacket[]>('SHOW FULL PROCESSLIST');return rows.filter(row=>row.db===target[0].db&&row.Command==='Query').map(row=>String(row.Info));};
  await expect.poll(async()=> (await active()).filter(info=>/product_variant/i.test(info)&&/FOR SHARE/i.test(info)).length,{timeout:15000}).toBe(1);
  const second=submitRequest(db,visitor,secondInput,contender);
  outcomes=Promise.allSettled([first,second]);
  await expect.poll(async()=>{const statements=await active();return {first:statements.filter(info=>/product_variant/i.test(info)&&/FOR SHARE/i.test(info)).length,second:statements.filter(info=>/^insert into `?order_request`?/i.test(info)).length};},{timeout:15000}).toEqual({first:1,second:1});
  expect(await db.select().from(orderRequest)).toHaveLength(0);
 }finally{release();await blocker;if(outcomes)await outcomes;else if(firstSettled)await firstSettled;}
 if(!outcomes)throw Error('Second contender did not start');
 const results=await outcomes;
 expect(results[0].status).toBe('fulfilled');expect(results[1].status).toBe('rejected');
 const winner=results[0],loser=results[1];
 if(winner.status!=='fulfilled'||loser.status!=='rejected')throw Error('Expected A to win and contender to conflict');
 expect(loser.reason).toMatchObject({code:'CONFLICT'});
 expect(JSON.stringify(loser.reason)).not.toContain(winner.value.reference);
 const rows=await db.select().from(orderRequest);expect(rows).toHaveLength(1);expect(rows[0].reference).toBe(winner.value.reference);
 expect(rows[0].customerId).toBe(a.id);
 const replay=await submitRequest(db,visitor,input,{customer:a});
 expect(replay.reference).toBe(winner.value.reference);expect(await db.select().from(orderRequest)).toHaveLength(1);
 expect((await listCustomerRequests(db,a.id)).requests.map(r=>r.reference)).toEqual([winner.value.reference]);
 expect((await listCustomerRequests(db,b.id)).requests).toEqual([]);
},60000);
