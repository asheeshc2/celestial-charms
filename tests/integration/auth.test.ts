import { beforeAll, beforeEach, afterAll, expect, it } from 'vitest';
import type { AppDb } from '../../src/db/client';
import { createAuth } from '../../src/modules/auth/config';
import { getTestDb,resetTestDatabase } from '../helpers/db';
import { seedStaff } from '../helpers/auth';
import { session, userRole, user, account, auditEvent, rateLimitRecord } from '../../src/db/schema';
import { provisionStaff, changeStaffRole, bootstrapOwner, recoverOwner } from '../../src/modules/auth/provisioning';
import { randomBytes } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { eq,sql } from 'drizzle-orm';
import { persistentAuthLimiter } from '../../src/modules/auth/rate-limit';
import { privateResult } from '../../src/modules/auth/http';
import { requireActor } from '../../src/modules/auth/session';
import { GET as staffGET,POST as staffPOST,PATCH as staffPATCH } from '../../src/app/api/admin/staff/route';
import { assertPermission } from '../../src/modules/auth/permissions';
import { POST as authPOST,GET as authGET } from '../../src/app/api/auth/[...all]/route';
import { authorizeAdminRequest } from '../../src/modules/auth/http';
import { getAuthRuntime } from '../../src/modules/auth/runtime';
let db:AppDb;
const baseURL='http://127.0.0.1:3100';
function auth() {return createAuth(db,{baseURL,secret:process.env.AUTH_SECRET!});}
function request(path:string,body?:unknown,cookie?:string) {
 return new Request(baseURL+'/api/auth/'+path,{method:body===undefined?'GET':'POST',headers:{origin:baseURL,'content-type':'application/json',...(cookie?{cookie}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
}
function cookieFrom(response:Response) {return response.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');}
beforeAll(async()=>{process.env.APP_URL=baseURL;process.env.MEDIA_ROOT='./storage/test-media';process.env.PRIVATE_STAGING_ROOT='./storage/test-staging';db=await getTestDb();});
beforeEach(async()=>{await resetTestDatabase(db);});
afterAll(async()=>{await db.$client.end();await getAuthRuntime().db.$client.end();});
it('owner_provisions_hashed_staff_with_role_and_audit_in_one_transaction',async()=>{
 const owner=await seedStaff(db,['OWNER']);
 const password=randomBytes(24).toString('base64url');
 const result=await provisionStaff(db,owner.actor,{email:'new-staff@example.invalid',role:'CATALOG_MANAGER',password});
 expect(Object.keys(result)).toEqual(['userId']);
 expect((await db.select().from(userRole).where(eq(userRole.userId,result.userId))).map(row=>row.roleName)).toEqual(['CATALOG_MANAGER']);
 expect(await db.select().from(auditEvent)).toHaveLength(1);
 const login=await auth().handler(request('sign-in/email',{email:'new-staff@example.invalid',password}));
 expect(login.status).toBe(200);
 expect((await requireActor(new Headers({cookie:cookieFrom(login)}),db,auth())).roles).toEqual(['CATALOG_MANAGER']);
 const stored=await db.select().from(account).where(eq(account.userId,result.userId));
 expect(stored.length).toBe(1);
 expect(stored[0].password===password).toBe(false);
});
it('anonymous_staff_api_returns_401_private_no_store',async()=>{
 const response=await staffGET(new Request(baseURL+'/api/admin/staff'));
 expect(response.status).toBe(401);
 expect(response.headers.get('cache-control')).toContain('no-store');
 expect(response.headers.get('x-robots-tag')).toContain('noindex');
});
it.each(['CATALOG_MANAGER','REQUEST_MANAGER'] as const)('direct_staff_API_%s_cannot_create_OWNER',async role=>{
 const staff=await seedStaff(db,[role]);
 const login=await auth().handler(request('sign-in/email',{email:staff.email,password:staff.password}));
 const cookie=cookieFrom(login);
 expect((await staffGET(new Request(baseURL+'/api/admin/staff',{headers:{cookie}}))).status).toBe(403);
 const response=await staffPOST(new Request(baseURL+'/api/admin/staff',{method:'POST',headers:{cookie,origin:baseURL,'content-type':'application/json'},body:JSON.stringify({email:'denied@example.invalid',role:'OWNER',password:randomBytes(24).toString('base64url')})}));
 expect(response.status).toBe(403);
 expect(await db.select().from(user)).toHaveLength(1);
});
it('direct_owner_API_provisions_and_blocks_cross_origin_and_last_owner_disable',async()=>{
 const staff=await seedStaff(db,['OWNER']);
 const login=await auth().handler(request('sign-in/email',{email:staff.email,password:staff.password}));
 const cookie=cookieFrom(login);
 const body={email:'api-staff@example.invalid',role:'REQUEST_MANAGER',password:randomBytes(24).toString('base64url')};
 function mutation(origin:string|undefined,payload:unknown,method='POST'){return new Request(baseURL+'/api/admin/staff',{method,headers:{cookie,'content-type':'application/json',...(origin?{origin}:{})},body:JSON.stringify(payload)});}
 expect((await staffPOST(mutation('https://evil.example.invalid',body))).status).toBe(403);
 expect((await staffPOST(mutation(undefined,body))).status).toBe(403);
 const response=await staffPOST(mutation(baseURL,body));
 expect(response.status).toBe(200);
 const result=await response.json();
 expect(typeof result.data.userId).toBe('string');
 expect(result.data.password).toBeUndefined();
 const disable=await staffPATCH(mutation(baseURL,{userId:staff.actor.id,role:null},'PATCH'));
 expect(disable.status).toBe(409);
 expect(await db.select().from(userRole).where(eq(userRole.roleName,'OWNER'))).toHaveLength(1);
});
it.each(['CATALOG_MANAGER','REQUEST_MANAGER'] as const)('non_owner_%s_cannot_provision_OWNER',async role=>{
 const staff=await seedStaff(db,[role]);
 await expect(provisionStaff(db,staff.actor,{email:'denied@example.invalid',role:'OWNER',password:randomBytes(24).toString('base64url')})).rejects.toMatchObject({code:'FORBIDDEN'});
 expect(await db.select().from(user)).toHaveLength(1);
 expect(await db.select().from(auditEvent)).toHaveLength(0);
});
it.each([null,'CATALOG_MANAGER'] as const)('last_owner_change_%s_is_conflict_and_preserves_rows',async next=>{
 const staff=await seedStaff(db,['OWNER']);
 await expect(changeStaffRole(db,staff.actor,staff.actor.id,next)).rejects.toMatchObject({code:'CONFLICT'});
 expect(await db.select().from(userRole)).toEqual([{userId:staff.actor.id,roleName:'OWNER'}]);
 expect(await db.select().from(auditEvent)).toHaveLength(0);
});
it.each([null,'CATALOG_MANAGER'] as const)('two_independent_connections_cannot_remove_all_owners_%s',async next=>{
 const a=await seedStaff(db,['OWNER']), b=await seedStaff(db,['OWNER']);
 const second=await getTestDb();
 try {
 const results=await Promise.allSettled([changeStaffRole(db,a.actor,a.actor.id,next),changeStaffRole(second,b.actor,b.actor.id,next)]);
 expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 expect(results.filter(r=>r.status==='rejected').map(r=>(r as PromiseRejectedResult).reason.code)).toEqual(['CONFLICT']);
 expect(await db.select().from(userRole).where(eq(userRole.roleName,'OWNER'))).toHaveLength(1);
 expect(await db.select().from(auditEvent)).toHaveLength(1);
 } finally {await second.$client.end();}
});
it('stale_actor_roles_are_rechecked_inside_the_staff_guard',async()=>{
 const a=await seedStaff(db,['OWNER']), b=await seedStaff(db,['OWNER']);
 await changeStaffRole(db,a.actor,b.actor.id,'CATALOG_MANAGER');
 await expect(provisionStaff(db,b.actor,{email:'stale@example.invalid',role:'OWNER',password:randomBytes(24).toString('base64url')})).rejects.toMatchObject({code:'FORBIDDEN'});
 expect(await db.select().from(user)).toHaveLength(2);
});
it('role_removal_retains_identity_history_but_revokes_sessions',async()=>{
 const a=await seedStaff(db,['OWNER']), b=await seedStaff(db,['CATALOG_MANAGER']);
 const login=await auth().handler(request('sign-in/email',{email:b.email,password:b.password}));
 expect(login.status).toBe(200);
 await changeStaffRole(db,a.actor,b.actor.id,null);
 expect((await auth().api.getSession({headers:new Headers({cookie:cookieFrom(login)})}))===null).toBe(true);
 expect(await db.select().from(user).where(eq(user.id,b.actor.id))).toHaveLength(1);
 expect(await db.select().from(userRole).where(eq(userRole.userId,b.actor.id))).toHaveLength(0);
});
it('masked_operator_CLI_bootstrap_and_recovery_rehearsal_on_guarded_test_schema',async()=>{
 const email='cli-owner@example.invalid';
 const first=randomBytes(24).toString('base64url'),second=randomBytes(24).toString('base64url');
 function run(action:string,password:string){
  const result=spawnSync('python3',['tests/helpers/owner-cli-pty.py',action],{input:JSON.stringify({email,password}),encoding:'utf8',timeout:40000});
  expect(result.status).toBe(0);
  return JSON.parse(result.stdout) as {exitCode:number;masked:boolean;leaked:boolean;completed:boolean};
 }
 const bootstrap=run('bootstrap',first);
 expect(bootstrap).toEqual({exitCode:0,masked:true,leaked:false,completed:true});
 const login=await auth().handler(request('sign-in/email',{email,password:first}));
 expect(login.status).toBe(200);
 const recovery=run('recover',second);
 expect(recovery).toEqual({exitCode:0,masked:true,leaked:false,completed:true});
 expect((await auth().api.getSession({headers:new Headers({cookie:cookieFrom(login)})}))===null).toBe(true);
 expect((await auth().handler(request('sign-in/email',{email,password:second}))).status).toBe(200);
 expect((await db.select().from(auditEvent)).map(row=>row.action).sort()).toEqual(['OWNER_BOOTSTRAP','OWNER_RECOVERY']);
});
it('bootstrap_creates_only_the_first_owner_and_refuses_reuse',async()=>{
 const password=randomBytes(24).toString('base64url');
 const result=await bootstrapOwner(db,{email:'bootstrap@example.invalid',password});
 expect((await db.select().from(userRole)).map(row=>row.roleName)).toEqual(['OWNER']);
 expect(result.userId.length>0).toBe(true);
 expect(await db.select().from(auditEvent)).toHaveLength(1);
 await expect(bootstrapOwner(db,{email:'another@example.invalid',password})).rejects.toMatchObject({code:'CONFLICT'});
 expect(await db.select().from(user)).toHaveLength(1);
 expect((await auth().handler(request('sign-in/email',{email:'bootstrap@example.invalid',password}))).status).toBe(200);
});
it('owner_recovery_resets_library_password_revokes_sessions_and_audits',async()=>{
 const staff=await seedStaff(db,['OWNER']);
 const oldLogin=await auth().handler(request('sign-in/email',{email:staff.email,password:staff.password}));
 const password=randomBytes(24).toString('base64url');
 await recoverOwner(db,{email:staff.email,password});
 expect((await auth().api.getSession({headers:new Headers({cookie:cookieFrom(oldLogin)})}))===null).toBe(true);
 expect((await auth().handler(request('sign-in/email',{email:staff.email,password:staff.password}))).status).toBe(401);
 expect((await auth().handler(request('sign-in/email',{email:staff.email,password}))).status).toBe(200);
 expect((await db.select().from(auditEvent)).map(row=>row.action)).toEqual(['OWNER_RECOVERY']);
});
it('disabled_staff_cannot_sign_in_again_with_old_password',async()=>{
 const owner=await seedStaff(db,['OWNER']),staff=await seedStaff(db,['CATALOG_MANAGER']);
 await changeStaffRole(db,owner.actor,staff.actor.id,null);
 const response=await auth().handler(request('sign-in/email',{email:staff.email,password:staff.password}));
 expect(response.status>=400).toBe(true);
 expect(await db.select({id:session.id}).from(session)).toHaveLength(0);
});
it('auth_HTTP_login_requires_origin_and_sets_private_headers',async()=>{
 const staff=await seedStaff(db,['OWNER']);
 const noOrigin=new Request(baseURL+'/api/auth/sign-in/email',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:staff.email,password:staff.password})});
 expect((await authPOST(noOrigin)).status).toBe(403);
 const response=await authPOST(request('sign-in/email',{email:staff.email,password:staff.password}));
 expect(response.status).toBe(200);
 expect(response.headers.get('cache-control')).toContain('no-store');
 expect(response.headers.get('x-robots-tag')).toContain('noindex');
});
it('auth_rate_limit_is_persistent_across_instances',async()=>{
 let response:Response|undefined;
 for(let n=0;n<6;n++)response=await auth().handler(request('sign-in/email',{email:'absent@example.invalid',password:randomBytes(24).toString('base64url')}));
 expect(response!.status).toBe(429);
 expect((await db.select().from(rateLimitRecord)).length>0).toBe(true);
});
it('public_signup_and_server_only_credential_paths_cannot_create_staff',async()=>{
 const body={email:'public@example.invalid',password:randomBytes(24).toString('base64url'),name:'Synthetic',role:'OWNER'};
 expect((await authPOST(request('sign-up/email',body))).status).toBe(404);
 expect((await auth().handler(request('sign-up/email',body))).status>=400).toBe(true);
 for(const path of ['create-staff-credential','reset-staff-credential','admin/create-user'])expect((await authPOST(request(path,body))).status).toBe(404);
 expect(await db.select().from(user)).toHaveLength(0);
 expect(await db.select({id:account.id}).from(account)).toHaveLength(0);
 expect(await db.select().from(userRole)).toHaveLength(0);
});
it.each(['requests.read','settings.read'] as const)('catalog_manager_real_session_API_guard_denies_%s',async permission=>{
 const staff=await seedStaff(db,['CATALOG_MANAGER']);
 const login=await auth().handler(request('sign-in/email',{email:staff.email,password:staff.password}));
 let entered=false;
 const response=await privateResult(async()=>{await authorizeAdminRequest(new Request(baseURL+'/api/admin/'+permission.split('.')[0],{headers:{cookie:cookieFrom(login)}}),permission);entered=true;return {};});
 expect(response.status).toBe(403);
 expect(entered).toBe(false);
 const actor=await requireActor(new Headers({cookie:cookieFrom(login)}),db,auth());
 expect(()=>assertPermission(actor,permission)).toThrow();
});
it('request_manager_real_session_API_guard_denies_stock_mutation',async()=>{
 const staff=await seedStaff(db,['REQUEST_MANAGER']);
 const login=await auth().handler(request('sign-in/email',{email:staff.email,password:staff.password}));
 const response=await privateResult(async()=>{await authorizeAdminRequest(new Request(baseURL+'/api/admin/inventory',{method:'POST',headers:{cookie:cookieFrom(login)}}),'inventory.write');return {};});
 expect(response.status).toBe(403);
});
it('expired_mysql_session_is_unauthenticated_and_auth_response_is_not_cached',async()=>{
 const staff=await seedStaff(db,['OWNER']);
 const login=await authPOST(request('sign-in/email',{email:staff.email,password:staff.password}));
 expect(login.status).toBe(200);
 await db.update(session).set({expiresAt:new Date(Date.now()-1000)}).where(eq(session.userId,staff.actor.id));
 await expect(requireActor(new Headers({cookie:cookieFrom(login)}),db,auth())).rejects.toMatchObject({code:'UNAUTHENTICATED'});
 const response=await authGET(request('get-session',undefined,cookieFrom(login)));
 expect((await response.json())===null).toBe(true);
 expect(response.headers.get('cache-control')).toContain('no-store');
});
it('production_refuses_missing_or_unknown_private_proxy_contract',async()=>{
 const {assertProxyContract}=await import('../../src/modules/auth/proxy-contract');
 expect(()=>assertProxyContract({NODE_ENV:'production'})).toThrow();
 expect(()=>assertProxyContract({NODE_ENV:'production',AUTH_PROXY_CONTRACT:'trust-x-forwarded-for'})).toThrow();
 expect(()=>assertProxyContract({NODE_ENV:'production',AUTH_PROXY_CONTRACT:'private-overwriting-proxy-v1'})).not.toThrow();
});
it('proxy_client_identity_keeps_two_login_buckets_independent_and_ignores_forwarding_spoofs',async()=>{
 const previous=process.env.AUTH_PROXY_CONTRACT;
 process.env.AUTH_PROXY_CONTRACT='private-overwriting-proxy-v1';
 try {
  const password=randomBytes(24).toString('base64url');
  const login=async (ip:string,forwarded:string)=>{
   const req=request('sign-in/email',{email:'absent@example.invalid',password});
   req.headers.set('x-cc-client-ip',ip);
   req.headers.set('x-forwarded-for',forwarded);
   return authPOST(req);
  };
  for(let n=0;n<5;n++)expect((await login('198.51.100.11',`203.0.113.${n+1}`)).status).toBe(401);
  expect((await login('198.51.100.11','203.0.113.99')).status).toBe(429);
  expect((await login('198.51.100.12','198.51.100.11')).status).toBe(401);
  expect((await db.select().from(rateLimitRecord)).map(row=>row.count).sort()).toEqual([1,5]);
 } finally {if(previous===undefined)delete process.env.AUTH_PROXY_CONTRACT;else process.env.AUTH_PROXY_CONTRACT=previous;}
});
it('proxy_contract_rejects_missing_malformed_and_multi_value_identity_without_auth_buckets',async()=>{
 const previous=process.env.AUTH_PROXY_CONTRACT;
 process.env.AUTH_PROXY_CONTRACT='private-overwriting-proxy-v1';
 try {
  for(const ip of [null,'198.51.100.11, 198.51.100.12','not-an-ip','']){
   const req=request('sign-in/email',{email:'absent@example.invalid',password:randomBytes(24).toString('base64url')});
   if(ip!==null)req.headers.set('x-cc-client-ip',ip);
   req.headers.set('x-forwarded-for','203.0.113.77');
   expect((await authPOST(req)).status).toBe(503);
  }
  expect(await db.select().from(rateLimitRecord)).toHaveLength(0);
 } finally {if(previous===undefined)delete process.env.AUTH_PROXY_CONTRACT;else process.env.AUTH_PROXY_CONTRACT=previous;}
});
it('spoofed_forwarded_addresses_cannot_bypass_persistent_login_limit',async()=>{
 let status=0;
 for(let index=0;index<6;index++){
  const req=request('sign-in/email',{email:'absent@example.invalid',password:randomBytes(24).toString('base64url')});
  req.headers.set('x-forwarded-for',`198.51.100.${index+1}`);
  status=(await auth().handler(req)).status;
 }
 expect(status).toBe(429);
 expect(await db.select().from(rateLimitRecord)).toHaveLength(1);
});
it('atomic_persistent_limit_allows_only_one_concurrent_consumer_and_reopens_expired_window',async()=>{
 const second=await getTestDb();
 try{
 const results=await Promise.all([persistentAuthLimiter(db).consume('synthetic-key',{window:60,max:1}),persistentAuthLimiter(second).consume('synthetic-key',{window:60,max:1})]);
 expect(results.filter(result=>result.allowed)).toHaveLength(1);
 const rows=await db.select().from(rateLimitRecord);
 expect(rows.map(row=>row.count)).toEqual([1]);
 await db.update(rateLimitRecord).set({expiresAt:new Date(Date.now()-1000)}).where(eq(rateLimitRecord.key,rows[0].key));
 expect((await persistentAuthLimiter(second).consume('synthetic-key',{window:60,max:1})).allowed).toBe(true);
 expect((await db.select().from(rateLimitRecord)).map(row=>row.count)).toEqual([1]);
 }finally{await second.$client.end();}
});
it('provisioning_rolls_back_library_identity_account_role_when_audit_fails',async()=>{
 const owner=await seedStaff(db,['OWNER']);
 await db.execute(sql`ALTER TABLE audit_event ADD CONSTRAINT task2_reject_audit CHECK (action <> 'STAFF_PROVISION')`);
 try{
 let failed=false;
 try{await provisionStaff(db,owner.actor,{email:'rollback@example.invalid',role:'REQUEST_MANAGER',password:randomBytes(24).toString('base64url')});}catch{failed=true;}
 expect(failed).toBe(true);
 expect(await db.select().from(user)).toHaveLength(1);
 expect(await db.select({id:account.id}).from(account)).toHaveLength(1);
 expect(await db.select().from(userRole)).toEqual([{userId:owner.actor.id,roleName:'OWNER'}]);
 expect(await db.select().from(auditEvent)).toHaveLength(0);
 }finally{await db.execute(sql`ALTER TABLE audit_event DROP CHECK task2_reject_audit`);}
});
it('recovery_cannot_promote_non_owner_and_rejects_short_password_without_changes',async()=>{
 const staff=await seedStaff(db,['CATALOG_MANAGER']);
 await expect(recoverOwner(db,{email:staff.email,password:randomBytes(24).toString('base64url')})).rejects.toMatchObject({code:'NOT_FOUND'});
 await expect(provisionStaff(db,staff.actor,{email:'bad@example.invalid',role:'OWNER',password:''})).rejects.toMatchObject({code:'VALIDATION'});
 expect(await db.select().from(userRole)).toEqual([{userId:staff.actor.id,roleName:'CATALOG_MANAGER'}]);
 expect(await db.select().from(auditEvent)).toHaveLength(0);
});
it('concurrent_first_owner_bootstrap_is_single_winner',async()=>{
 const second=await getTestDb();
 try{
 const results=await Promise.allSettled([bootstrapOwner(db,{email:'first@example.invalid',password:randomBytes(24).toString('base64url')}),bootstrapOwner(second,{email:'second@example.invalid',password:randomBytes(24).toString('base64url')})]);
 expect(results.filter(result=>result.status==='fulfilled')).toHaveLength(1);
 expect(results.filter(result=>result.status==='rejected').map(result=>(result as PromiseRejectedResult).reason.code)).toEqual(['CONFLICT']);
 expect(await db.select().from(user)).toHaveLength(1);
 expect(await db.select({id:account.id}).from(account)).toHaveLength(1);
 expect(await db.select().from(userRole).where(eq(userRole.roleName,'OWNER'))).toHaveLength(1);
 expect(await db.select().from(auditEvent)).toHaveLength(1);
 }finally{await second.$client.end();}
});
it('operator_scripts_reject_non_tty_input_without_writing_staff',async()=>{
 for(const script of ['bootstrap-owner.ts','recover-owner.ts']){
 const result=spawnSync(process.execPath,['--import','tsx','scripts/'+script,'--test'],{input:'',encoding:'utf8'});
 expect(result.status).toBe(1);
 expect(result.stderr).toContain('Owner operation refused (CONFIGURATION).');
 }
 expect(await db.select().from(user)).toHaveLength(0);
});
it('real_staff_login_session_logout_revokes_mysql_session',async()=>{
 const staff=await seedStaff(db,['OWNER']);
 const login=await auth().handler(request('sign-in/email',{email:staff.email,password:staff.password}));
 expect(login.status).toBe(200);
 const cookie=cookieFrom(login);
 expect(cookie.length>0).toBe(true);
 const current=await auth().handler(request('get-session',undefined,cookie));
 expect((await current.json()).user.id).toBe(staff.actor.id);
 expect((await db.select().from(session)).length).toBe(1);
 const logout=await auth().handler(request('sign-out',{},cookie));
 expect(logout.status).toBe(200);
 expect(await (await auth().handler(request('get-session',undefined,cookie))).json()).toBeNull();
 expect(await db.select({id:session.id}).from(session)).toHaveLength(0);
});
