import {afterAll, beforeAll, beforeEach, expect, test} from 'vitest';
import {readFileSync, existsSync} from 'node:fs';
import {mkdtemp, mkdir, writeFile, readFile, rm, symlink, stat} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID, randomBytes, createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import type {PoolConnection, RowDataPacket, ResultSetHeader} from 'mysql2/promise';
import type {AppDb} from '../../src/db/client';
import {getTestDb, resetTestDatabase} from '../helpers/db';
import {seedCatalog, seedPolicy} from '../helpers/fixtures';
import {seedStaff} from '../helpers/auth';
import {customerUser, customerAccount, customerSession, customerProfile, customerVerification, smtpConfig} from '../../src/db/schema';
import {createCustomerAuth} from '../../src/modules/customer-auth/config';
import {handleCustomerAuth} from '../../src/modules/customer-auth/http';
import {encryptPassword} from '../../src/modules/mail/crypto';
import {submitRequest} from '../../src/modules/requests/submission';
import {reviewCart} from '../../src/modules/cart/review';
import {signCartReview} from '../../src/modules/cart/review-token';

// These tests execute the operator document, not a second privacy implementation.
// Wrong predicates, skipped revocation, lost acknowledgements or unsafe unlink must fail.
const path = 'docs/runbooks/customer-privacy-operations.md';
function recipe(name: string, language = 'sql'): string {
  const text = existsSync(path) ? readFileSync(path, 'utf8') : '';
  const matches = [...text.matchAll(new RegExp('```'+language+' recipe:'+name+'\\n([\\s\\S]*?)\\n```', 'g'))];
  expect(matches, `exactly one executable recipe ${name}`).toHaveLength(1);
  return matches[0][1];
}
let db: AppDb;
const cutoff = '2026-09-29 00:00:00.000';
const closedCutoff = '2025-10-29 00:00:00.000';
const rows = async (sql: string, params: (string | number | boolean | Date | null)[] = []) => (await db.$client.query<RowDataPacket[]>(sql, params))[0];
beforeAll(async () => {db = await getTestDb();});
beforeEach(async () => {await resetTestDatabase(db);});
afterAll(async () => {await resetTestDatabase(db); await db.$client.end();});
async function person(created = '2026-09-28 00:00:00.000', verified = false, email = `${randomUUID()}@example.invalid`) {
  const id = randomUUID();
  await db.$client.execute('INSERT INTO customer_user (id,name,email,email_verified,created_at) VALUES (?,?,?,?,?)', [id,'Synthetic person',email,verified,created]);
  await db.insert(customerAccount).values({id:randomUUID(),userId:id,accountId:id,providerId:'credential',password:'synthetic-not-a-real-password-hash'});
  await db.insert(customerProfile).values({customerId:id,name:'Synthetic profile',phone:'9999999999',state:'KA',pinCode:'560001'});
  await db.insert(customerSession).values({id:randomUUID(),userId:id,token:randomUUID(),expiresAt:new Date('2027-01-01')});
  await db.insert(customerVerification).values({id:randomUUID(),identifier:randomUUID(),value:id,expiresAt:new Date('2027-01-01')});
  return id;
}
async function transaction(work: (c: PoolConnection) => Promise<void>, rollback = false) {
  const c = await db.$client.getConnection();
  try {await c.beginTransaction(); await work(c); if(rollback) await c.rollback(); else await c.commit();}
  catch(e) {await c.rollback(); throw e;}
  finally {c.release();}
}
async function execute(c: PoolConnection, name: string, params: (string | number | boolean | Date | null)[]) {
  return (await c.execute<ResultSetHeader>(recipe(name), params))[0];
}
async function locked(c: PoolConnection, name: string, params: (string | number | boolean | Date | null)[]) {
  const [result] = await c.execute<RowDataPacket[]>(recipe(name), params);
  if(result.length !== 1) throw Error('STOP: case no longer eligible');
  return result[0];
}
// Steps and parameter order follow the document's U/C/E transaction worksheets.
async function unverified(id: string, hold = 'CLEAR', rollback = false) {
  await transaction(async c => {
    await locked(c,'lock-unverified',[id,cutoff,hold,'APPROVED']);
    await execute(c,'revoke-customer-tokens',[id]);
    expect((await execute(c,'delete-unverified',[id,cutoff])).affectedRows).toBe(1);
  },rollback);
}
async function closure(id: string, disposition: 'DELETE'|'MINIMIZE'|'DISABLE' = 'MINIMIZE', hold = 'CLEAR', rollback = false) {
  const [before] = await rows('SELECT updated_at FROM customer_user WHERE id=?',[id]);
  await transaction(async c => {
    await locked(c,'lock-customer',[id,before.updated_at,hold,'APPROVED']);
    await c.execute(recipe('lock-customer-links'),[id]);
    expect((await execute(c,'disable-customer',[id])).affectedRows).toBe(1);
    await execute(c,'revoke-customer-sessions',[id]);
    await execute(c,'revoke-customer-tokens',[id]);
    if(disposition === 'DISABLE') return;
    await execute(c,'remove-customer-profile',[id]);
    await execute(c,'remove-customer-credentials',[id]);
    const result = disposition === 'DELETE'
      ? await execute(c,'delete-unlinked-customer',[id])
      : await execute(c,'minimize-customer',[`${randomUUID()}@deleted.invalid`,id]);
    expect(result.affectedRows).toBe(1);
  },rollback);
}
async function enquiry(status = 'DECLINED', when = '2025-10-28 00:00:00.000', customer: string|null = null, snapshot = true) {
  const id = randomUUID(), event = randomUUID();
  const pub = snapshot ? (await rows('SELECT id FROM policy_publication LIMIT 1'))[0].id : null;
  await db.$client.execute('INSERT INTO order_request (id,reference,submission_key,fingerprint,contact_name,email,phone,state,pin_code,note,status,version,customer_id,policy_version,policy_snapshot_id,policy_acknowledged_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)',
    [id,'CC-'+id,randomUUID(),'original-fingerprint','Synthetic request','enquiry@example.invalid','9999999999','KA','560001','Synthetic private note',status,2,customer,'privacy-test-v1',pub,'2024-01-01 00:00:00.123']);
  await db.$client.execute('INSERT INTO request_event (id,request_id,to_status,request_version,notes,created_at) VALUES (?,?,?,?,?,?)',[event,id,status,2,'Synthetic event note',when]);
  await db.$client.execute('INSERT INTO request_quote (id,request_id,version,merchandise_minor,notes) VALUES (?,?,1,100,?)',[randomUUID(),id,'Synthetic quote note']);
  return id;
}
async function minimize(id: string, version = 2, hold = 'CLEAR', outcome = 'UNSUCCESSFUL', rollback = false) {
  await transaction(async c => {
    await locked(c,'lock-closed-enquiry',[id,version,closedCutoff,hold,outcome,'APPROVED']);
    await c.execute(recipe('lock-enquiry-events'),[id]);
    await c.execute(recipe('lock-enquiry-quotes'),[id]);
    await execute(c,'clear-enquiry-event-notes',[id]);
    await execute(c,'clear-enquiry-quote-notes',[id]);
    expect((await execute(c,'minimize-enquiry-header',[randomBytes(32).toString('hex'),id,version])).affectedRows).toBe(1);
  },rollback);
}

test('U: thirty-day boundary and exact-ID deletion preserve recent verified held linked and same-email staff', async () => {
  await seedPolicy(db,'privacy-test-v1');
  const staff = await seedStaff(db,['OWNER']);
  const old = await person(undefined,false,staff.email), boundary = await person(cutoff), recent = await person('2026-09-29 00:00:00.001');
  const verified = await person(undefined,true), held = await person(), linked = await person();
  await enquiry('DECLINED',undefined,linked);
  const candidates = await rows(recipe('unverified-candidates'),[cutoff]);
  expect(candidates.map(r=>r.id).sort()).toEqual([old,boundary,held].sort());
  for(const [id,hold] of [[verified,'CLEAR'],[recent,'CLEAR'],[held,'HOLD'],[held,'UNKNOWN'],[linked,'CLEAR']]) await expect(unverified(id,hold)).rejects.toThrow('STOP');
  const staffBefore = await rows('SELECT * FROM user WHERE id=?',[staff.actor.id]);
  await unverified(old); await unverified(boundary);
  expect((await rows('SELECT id FROM customer_user')).map(r=>r.id).sort()).toEqual([recent,verified,held,linked].sort());
  for(const table of ['customer_session','customer_account','customer_profile','customer_verification']) {
    const field = table==='customer_profile'?'customer_id':table==='customer_verification'?'value':'user_id';
    expect(await rows(`SELECT * FROM ${table} WHERE ${field}=?`,[old])).toHaveLength(0);
  }
  expect(await rows('SELECT * FROM user WHERE id=?',[staff.actor.id])).toEqual(staffBefore);
  expect(await rows('SELECT * FROM account WHERE user_id=?',[staff.actor.id])).toHaveLength(1);
});

test('U: rollback restores dependencies and recheck refuses a newly verified or linked identity', async () => {
  await seedPolicy(db,'privacy-test-v1'); const id = await person();
  await unverified(id,'CLEAR',true);
  expect(await rows('SELECT * FROM customer_verification WHERE value=?',[id])).toHaveLength(1);
  expect(await rows('SELECT * FROM customer_account WHERE user_id=?',[id])).toHaveLength(1);
  await db.$client.execute('UPDATE customer_user SET email_verified=1 WHERE id=?',[id]);
  await expect(unverified(id)).rejects.toThrow('STOP');
  await db.$client.execute('UPDATE customer_user SET email_verified=0 WHERE id=?',[id]);
  await enquiry('DECLINED',undefined,id);
  await expect(unverified(id)).rejects.toThrow('STOP');
});

test('U: lock recipe blocks a competing verification write, and recheck sees the committed change', async () => {
  const id = await person(); const owner = await db.$client.getConnection(), contender = await db.$client.getConnection();
  try {
    await owner.beginTransaction();await locked(owner,'lock-unverified',[id,cutoff,'CLEAR','APPROVED']);
    await contender.query('SET SESSION innodb_lock_wait_timeout=1');
    await expect(contender.execute('UPDATE customer_user SET email_verified=1 WHERE id=?',[id])).rejects.toMatchObject({code:'ER_LOCK_WAIT_TIMEOUT'});
    await owner.rollback();
    await contender.execute('UPDATE customer_user SET email_verified=1 WHERE id=?',[id]);
    await expect(unverified(id)).rejects.toThrow('STOP');
    expect(await rows('SELECT id FROM customer_verification WHERE value=?',[id])).toHaveLength(1);
  } finally {await owner.rollback();await contender.query('SET SESSION innodb_lock_wait_timeout=50');owner.release();contender.release();}
});

test('C: unknown holds and stale review refuse mutation; absence of sessions is only an activity observation', async () => {
  const id = await person('2020-01-01 00:00:00.000',true);
  await db.$client.execute('DELETE FROM customer_session WHERE user_id=?',[id]);
  const activity = await rows(recipe('customer-activity'),[id]);
  expect(activity[0]).toMatchObject({id,last_session:null,last_request:null});
  await expect(closure(id,'DELETE','UNKNOWN')).rejects.toThrow('STOP');
  await transaction(async c => {
    await expect(locked(c,'lock-customer',[id,'2000-01-01 00:00:00.000','CLEAR','APPROVED'])).rejects.toThrow('STOP');
    await expect(locked(c,'lock-customer',[id,activity[0].updated_at,'CLEAR','PENDING'])).rejects.toThrow('STOP');
  });
  expect((await rows('SELECT active FROM customer_user WHERE id=?',[id]))[0].active).toBe(1);
});

test('C: approved unlinked deletion removes identity; linked deletion rolls back rather than destroying history', async () => {
  await seedPolicy(db,'privacy-test-v1'); const unlinked = await person(), linked = await person();
  await enquiry('DECLINED',undefined,linked);
  await closure(unlinked,'DELETE');
  expect(await rows('SELECT id FROM customer_user WHERE id=?',[unlinked])).toHaveLength(0);
  await expect(closure(linked,'DELETE')).rejects.toThrow();
  expect((await rows('SELECT active FROM customer_user WHERE id=?',[linked]))[0].active).toBe(1);
  expect(await rows('SELECT id FROM customer_account WHERE user_id=?',[linked])).toHaveLength(1);
});

test('C: closure removes live authentication, preserves acknowledgements, staff, SMTP and catalog', async () => {
  const origin = 'http://127.0.0.1:3101'; process.env.APP_URL=origin;
  process.env.SMTP_CONFIG_KEY=randomBytes(32).toString('base64');
  await seedPolicy(db,'privacy-test-v1'); await seedCatalog(db,{status:'PUBLISHED'});
  await db.insert(smtpConfig).values({id:'primary',host:'smtp.example.invalid',port:465,tlsMode:'implicit',username:'synthetic',senderAddress:'sender@example.invalid',passwordCiphertext:encryptPassword('synthetic'),deliveryConfirmedAt:new Date()});
  const staff = await seedStaff(db,['OWNER']);
  const sent: {url:string}[] = [];
  const auth = createCustomerAuth(db,{secret:process.env.AUTH_SECRET!,baseURL:origin,sendMail:async m=>{sent.push(m);}});
  const env = {CUSTOMER_AUTH_RELEASE_ENABLED:'true',CUSTOMER_PRIVACY_APPROVED:'true',CUSTOMER_ABUSE_CONTROLS_APPROVED:'true'};
  const route = (p:string, body?:unknown, cookie?:string) => handleCustomerAuth(new Request(origin+'/api/customer-auth/'+p,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})}),db,auth,env);
  const password = randomBytes(24).toString('base64url');
  expect((await route('sign-up/email',{name:'Synthetic',email:staff.email,password,adultConfirmed:true})).status).toBe(200);
  const verifyToken = new URL(sent[0].url).searchParams.get('token');
  expect((await route('verify-email',{token:verifyToken})).status).toBe(200);
  const login = await route('sign-in/email',{email:staff.email,password});expect(login.status).toBe(200);
  const cookie = login.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
  await route('request-password-reset',{email:staff.email});
  const resetToken = new URL(sent.at(-1)!.url).searchParams.get('token');
  const id = (await rows('SELECT id FROM customer_user'))[0].id;
  const request = await enquiry('DECLINED',undefined,id), other = await person(undefined,true);
  const history = await rows('SELECT * FROM order_request WHERE id=?',[request]);
  const protectedTables = ['user','account','smtp_config','product','policy_publication'];
  const before = await Promise.all(protectedTables.map(t=>rows(`SELECT * FROM ${t} ORDER BY id`)));
  await closure(id);
  expect((await rows('SELECT * FROM customer_user WHERE id=?',[id]))[0]).toMatchObject({active:0,name:'Removed customer',email_verified:0,image:null});
  for(const [table,field] of [['customer_account','user_id'],['customer_profile','customer_id'],['customer_session','user_id'],['customer_verification','value']]) expect(await rows(`SELECT * FROM ${table} WHERE ${field}=?`,[id])).toHaveLength(0);
  expect(await rows('SELECT * FROM order_request WHERE id=?',[request])).toEqual(history);
  expect(await Promise.all(protectedTables.map(t=>rows(`SELECT * FROM ${t} ORDER BY id`)))).toEqual(before);
  expect((await rows('SELECT active FROM customer_user WHERE id=?',[other]))[0].active).toBe(1);
  expect(await (await route('get-session',undefined,cookie)).json()).toBeNull();
  expect((await route('reset-password',{token:resetToken,newPassword:randomBytes(24).toString('base64url')})).status).toBe(400);
  expect((await route('verify-email',{token:verifyToken})).status).toBe(400);
  expect((await route('sign-in/email',{email:staff.email,password})).status).not.toBe(200);
  delete process.env.SMTP_CONFIG_KEY;
});

test('C: disable-only and rollback are distinct from minimization and complete erasure', async () => {
  const id = await person(); await closure(id,'MINIMIZE','CLEAR',true);
  expect((await rows('SELECT active,name FROM customer_user WHERE id=?',[id]))[0]).toEqual({active:1,name:'Synthetic person'});
  expect(await rows('SELECT * FROM customer_verification WHERE value=?',[id])).toHaveLength(1);
  await closure(id,'DISABLE');
  expect((await rows('SELECT active FROM customer_user WHERE id=?',[id]))[0].active).toBe(0);
  expect(await rows('SELECT * FROM customer_account WHERE user_id=?',[id])).toHaveLength(1);
  expect(await rows('SELECT * FROM customer_profile WHERE customer_id=?',[id])).toHaveLength(1);
  expect(await rows('SELECT * FROM customer_session WHERE user_id=?',[id])).toHaveLength(0);
  expect(await rows('SELECT * FROM customer_verification WHERE value=?',[id])).toHaveLength(0);
});

test('E: latest closure clock excludes QUOTED open reopened recently reclosed and missing/mismatched events', async () => {
  await seedPolicy(db,'privacy-test-v1');
  const old = await enquiry(), boundary = await enquiry('CANCELLED',closedCutoff), recent = await enquiry('DECLINED','2025-10-29 00:00:00.001');
  const quoted = await enquiry('QUOTED'), open = await enquiry('AWAITING_REVIEW'), reopened = await enquiry(), reclosed = await enquiry();
  await db.$client.execute("UPDATE order_request SET status='IN_REVIEW',version=3 WHERE id=?",[reopened]);
  await db.$client.execute('UPDATE order_request SET version=4 WHERE id=?',[reclosed]);
  await db.$client.execute("INSERT INTO request_event (id,request_id,to_status,request_version,created_at) VALUES (?,?,'DECLINED',4,'2026-01-01')",[randomUUID(),reclosed]);
  const missing = await enquiry();await db.$client.execute('DELETE FROM request_event WHERE request_id=?',[missing]);
  const mismatch = await enquiry();await db.$client.execute('UPDATE order_request SET version=3 WHERE id=?',[mismatch]);
  const candidates = await rows(recipe('closed-enquiry-candidates'),[closedCutoff]);
  expect(candidates.map(r=>r.id).sort()).toEqual([old,boundary].sort());
  for(const id of [recent,quoted,open,reopened,reclosed,missing,mismatch]) await expect(minimize(id)).rejects.toThrow('STOP');
  for(const [hold,outcome] of [['UNKNOWN','UNSUCCESSFUL'],['HOLD','UNSUCCESSFUL'],['CLEAR','UNKNOWN'],['CLEAR','SUCCESSFUL']]) await expect(minimize(old,2,hold,outcome)).rejects.toThrow('STOP');
});

test('E: minimization clears request/event/quote contacts and keeps exact known and unknown acknowledgement history', async () => {
  await seedPolicy(db,'privacy-test-v1'); const linked = await person();
  const known = await enquiry('DECLINED',undefined,linked), legacy = await enquiry('CANCELLED',undefined,null,false);
  const publications = await rows('SELECT * FROM policy_publication');
  for(const id of [known,legacy]) {
    const before = (await rows('SELECT * FROM order_request WHERE id=?',[id]))[0];
    await minimize(id);
    const after = (await rows('SELECT * FROM order_request WHERE id=?',[id]))[0];
    expect(after).toMatchObject({contact_name:'Removed contact',email:'removed@deleted.invalid',phone:'',state:'',pin_code:'',note:null,customer_id:null,version:3,submission_key:before.submission_key,reference:before.reference,policy_version:before.policy_version,policy_snapshot_id:before.policy_snapshot_id,policy_acknowledged_at:before.policy_acknowledged_at});
    expect(after.fingerprint).not.toBe(before.fingerprint);
    expect((await rows('SELECT notes FROM request_event WHERE request_id=?',[id]))[0].notes).toBeNull();
    expect((await rows('SELECT notes FROM request_quote WHERE request_id=?',[id]))[0].notes).toBeNull();
  }
  expect(await rows('SELECT * FROM policy_publication')).toEqual(publications);
  expect(await rows('SELECT id FROM customer_user WHERE id=?',[linked])).toHaveLength(1);
});

test('E: rollback restores all notes and header; old approval/version cannot apply twice', async () => {
  await seedPolicy(db,'privacy-test-v1'); const id = await enquiry();
  const before = await rows('SELECT * FROM order_request WHERE id=?',[id]);
  await minimize(id,2,'CLEAR','UNSUCCESSFUL',true);
  expect(await rows('SELECT * FROM order_request WHERE id=?',[id])).toEqual(before);
  expect((await rows('SELECT notes FROM request_event WHERE request_id=?',[id]))[0].notes).toBe('Synthetic event note');
  expect((await rows('SELECT notes FROM request_quote WHERE request_id=?',[id]))[0].notes).toBe('Synthetic quote note');
  await minimize(id);await expect(minimize(id)).rejects.toThrow('STOP');
});

test('E: a retired submission key refuses old personal payload replay; unrelated active committed replay survives', async () => {
  await seedPolicy(db,'privacy-test-v1');const item = await seedCatalog(db,{status:'PUBLISHED'});
  const visitor = randomUUID(), lines = [{variantId:item.variantId,quantity:1}];
  const input = {lines,reviewToken:signCartReview(await reviewCart(db,lines),visitor,Date.now()),idempotencyKey:randomUUID(),policyVersion:'privacy-test-v1',contact:{name:'Synthetic',email:'buyer@example.invalid',phone:'+919876543210',stateCode:'KA',pinCode:'560001'}};
  const old = await submitRequest(db,visitor,input);
  const activeInput = {...input,idempotencyKey:randomUUID()}; const active = await submitRequest(db,visitor,activeInput);
  const id = (await rows('SELECT id FROM order_request WHERE reference=?',[old.reference]))[0].id;
  await db.$client.execute("UPDATE order_request SET status='DECLINED',version=2 WHERE id=?",[id]);
  await db.$client.execute("INSERT INTO request_event (id,request_id,to_status,request_version,created_at) VALUES (?,?,'DECLINED',2,'2025-01-01')",[randomUUID(),id]);
  // Historical fixture's initial event must precede its closure.
  await db.$client.execute("UPDATE request_event SET created_at='2024-01-01' WHERE request_id=? AND request_version=1",[id]);
  await minimize(id);
  await expect(submitRequest(db,visitor,input)).rejects.toMatchObject({code:'CONFLICT'});
  expect(await submitRequest(db,visitor,activeInput)).toEqual(active);
  expect(await rows('SELECT id FROM order_request')).toHaveLength(2);
});

test('R: synthetic snapshot reintroduction remains closed until exact-ID suppression is reapplied', async () => {
  const dir = await mkdtemp(join(tmpdir(),'cc-privacy-suppression-'));
  try {
    const id = await person(undefined,true), other = await person(undefined,true);
    // Minimal synthetic snapshot, not the production restore program (covered separately).
    const snapshot = (await rows('SELECT id,name,email,active,email_verified FROM customer_user WHERE id=?',[id]))[0];
    await writeFile(join(dir,'snapshot.json'),JSON.stringify(snapshot),{mode:0o600});
    await closure(id,'DELETE');
    const restore = JSON.parse(await readFile(join(dir,'snapshot.json'),'utf8'));
    await db.insert(customerUser).values({id:restore.id,name:restore.name,email:restore.email,active:!!restore.active,emailVerified:!!restore.email_verified});
    await db.insert(customerSession).values({id:randomUUID(),userId:id,token:randomUUID(),expiresAt:new Date('2027-01-01')});
    expect((await rows('SELECT active FROM customer_user WHERE id=?',[id]))[0].active).toBe(1);
    // Private suppression register supplies immutable customer ID, not an email match.
    await closure(id,'DELETE');
    expect(await rows('SELECT id FROM customer_user WHERE id=?',[id])).toHaveLength(0);
    expect(await rows('SELECT id FROM customer_session WHERE user_id=?',[id])).toHaveLength(0);
    expect(await rows('SELECT id FROM customer_user WHERE id=?',[other])).toHaveLength(1);
  } finally {await rm(dir,{recursive:true,force:true});}
});

test('B: exact-file expiry removes only approved due regular files and refuses holds unknowns changed bytes and symlinks', async () => {
  const dir = await mkdtemp(join(tmpdir(),'cc-privacy-expiry-'));
  try {
    const file = join(dir,'due.json');await writeFile(file,'synthetic snapshot',{mode:0o600});
    const held = join(dir,'held.json');await writeFile(held,'held snapshot',{mode:0o600});
    const metadata = await stat(file);
    const entry = {root:dir,path:file,sha256:createHash('sha256').update('synthetic snapshot').digest('hex'),device:metadata.dev,inode:metadata.ino,createdAt:'2026-09-29T00:00:00.000Z',asOf:'2026-10-29T00:00:00.000Z',hold:'CLEAR',approval:'APPROVED',classification:'ROUTINE'};
    const run = (changes:object = {}) => spawnSync(process.execPath,['--input-type=module','-e',recipe('expire-backup-file','javascript')],{input:JSON.stringify({...entry,...changes}),encoding:'utf8'});
    for(const changes of [{hold:'HOLD'},{hold:'UNKNOWN'},{approval:'PENDING'},{classification:'LEGAL_HOLD'},{createdAt:'2026-09-29T00:00:00.001Z'},{sha256:'0'.repeat(64)},{inode:metadata.ino+1}]) {expect(run(changes).status).not.toBe(0);expect(existsSync(file)).toBe(true);}
    await symlink(file,join(dir,'link.json'));expect(run({path:join(dir,'link.json')}).status).not.toBe(0);
    await mkdir(join(dir,'nested'));await symlink(join(dir,'nested'),join(dir,'linked-dir'));expect(run({root:join(dir,'linked-dir'),path:join(dir,'linked-dir','missing')} ).status).not.toBe(0);
    expect(run().status).toBe(0);expect(existsSync(file)).toBe(false);
    expect(await readFile(held,'utf8')).toBe('held snapshot');
  } finally {await rm(dir,{recursive:true,force:true});}
});
