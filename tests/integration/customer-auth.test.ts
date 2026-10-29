import { beforeAll, beforeEach, afterAll, expect, it } from 'vitest';
import { eq,sql } from 'drizzle-orm';
import { randomBytes } from 'node:crypto';
import type { AppDb } from '../../src/db/client';
import { customerUser, customerAccount, customerSession, customerVerification, user, account, smtpConfig, contentPage, policyPublication } from '../../src/db/schema';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import { seedPolicy } from '../helpers/fixtures';
import { seedStaff } from '../helpers/auth';
import { createAuth } from '../../src/modules/auth/config';
import { createCustomerAuth } from '../../src/modules/customer-auth/config';
import { canRegisterCustomers } from '../../src/modules/customer-auth/gates';
import { requireVerifiedCustomer } from '../../src/modules/customer-auth/session';
import { handleCustomerAuth } from '../../src/modules/customer-auth/http';
import { encryptPassword } from '../../src/modules/mail/crypto';
let db:AppDb;
const origin='http://127.0.0.1:3100';
const password=()=>randomBytes(24).toString('base64url');
const sent:{kind:'verify'|'reset';to:string;url:string}[]=[];
const env=()=>({CUSTOMER_AUTH_RELEASE_ENABLED:process.env.CUSTOMER_AUTH_RELEASE_ENABLED,CUSTOMER_PRIVACY_APPROVED:process.env.CUSTOMER_PRIVACY_APPROVED,CUSTOMER_ABUSE_CONTROLS_APPROVED:process.env.CUSTOMER_ABUSE_CONTROLS_APPROVED});
function auth(){return createCustomerAuth(db,{secret:process.env.AUTH_SECRET!,baseURL:origin,sendMail:async input=>{sent.push(input);}});}
function req(path:string,body?:unknown,cookie?:string,override:Record<string,string>={}){return new Request(`${origin}/api/customer-auth/${path}`,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{}),...override},...(body===undefined?{}:{body:JSON.stringify(body)})});}
const route=(path:string,body?:unknown,cookie?:string,override:Record<string,string>={})=>handleCustomerAuth(req(path,body,cookie,override),db,auth(),env());
const cookie=(response:Response)=>response.headers.getSetCookie().map(v=>v.split(';')[0]).join('; ');
async function enable(){await seedPolicy(db,'signup-test-v1');process.env.CUSTOMER_AUTH_RELEASE_ENABLED='true';process.env.CUSTOMER_PRIVACY_APPROVED='true';process.env.CUSTOMER_ABUSE_CONTROLS_APPROVED='true';process.env.SMTP_CONFIG_KEY=randomBytes(32).toString('base64');await db.insert(smtpConfig).values({id:'primary',version:1,host:'smtp.example.com',port:465,tlsMode:'implicit',username:'sender',senderAddress:'sender@example.com',senderName:'Sender',passwordCiphertext:encryptPassword('synthetic'),deliveryConfirmedAt:new Date()});}
async function register(email='shopper@example.invalid',pass=password()){const response=await route('sign-up/email',{name:'Shopper',email,password:pass,adultConfirmed:true});return {response,pass};}
async function verify(email='shopper@example.invalid'){const link=sent.filter(v=>v.kind==='verify'&&v.to===email).at(-1)!.url;return route('verify-email',{token:new URL(link).searchParams.get('token')});}
beforeAll(async()=>{process.env.APP_URL=origin;db=await getTestDb();});
beforeEach(async()=>{await resetTestDatabase(db);sent.length=0;delete process.env.CUSTOMER_AUTH_RELEASE_ENABLED;delete process.env.CUSTOMER_PRIVACY_APPROVED;delete process.env.CUSTOMER_ABUSE_CONTROLS_APPROVED;delete process.env.SMTP_CONFIG_KEY;});
afterAll(async()=>{await db.$client.end();});
it.each([undefined,false,'true',1,null,[],{}])('rejects non-true adult declaration %j without creating an account or mail',async adultConfirmed=>{
 await enable();
 const response=await route('sign-up/email',{name:'Shopper',email:'shopper@example.invalid',password:password(),adultConfirmed});
 expect(response.status).toBe(400);expect(await db.select().from(customerUser)).toHaveLength(0);expect(await db.select().from(customerAccount)).toHaveLength(0);expect(await db.select().from(customerVerification)).toHaveLength(0);expect(sent).toHaveLength(0);
});
it('rejects extra signup fields even with a true adult declaration',async()=>{
 await enable();const response=await route('sign-up/email',{name:'Shopper',email:'shopper@example.invalid',password:password(),adultConfirmed:true,role:'OWNER'});
 expect(response.status).toBe(400);expect(await db.select().from(customerUser)).toHaveLength(0);expect(sent).toHaveLength(0);
});
const unavailablePolicies=['missing','draft','archived','empty','uncaptured','missing-snapshot','mismatched-body','mismatched-title','mismatched-version'] as const;
async function withdrawPolicy(state:typeof unavailablePolicies[number]){
 if(state==='missing')await db.delete(contentPage);
 else if(state==='draft'||state==='archived')await db.update(contentPage).set({status:state==='draft'?'DRAFT':'ARCHIVED'});
 else if(state==='empty'){
  await db.update(contentPage).set({body:'   '});await db.update(policyPublication).set({body:'   '});
 }else if(state==='uncaptured')await db.update(policyPublication).set({provenance:'LEGACY_CURRENT_UNVERIFIED'});
 else if(state==='missing-snapshot')await db.delete(policyPublication);
 else if(state==='mismatched-body')await db.update(contentPage).set({body:'Changed without a snapshot'});
 else if(state==='mismatched-title')await db.update(contentPage).set({title:'Changed title'});
 else await db.update(contentPage).set({version:'unknown-v2'});
}
it.each(unavailablePolicies)('blocks signup without customer or mail when privacy is %s',async state=>{
 await enable();await withdrawPolicy(state);
 expect((await register()).response.status).toBe(404);
 expect(await db.select().from(customerUser)).toHaveLength(0);expect(await db.select().from(customerAccount)).toHaveLength(0);expect(await db.select().from(customerVerification)).toHaveLength(0);expect(sent).toHaveLength(0);
});
it.each(unavailablePolicies)('privacy %s blocks only signup, not existing login, session, recovery or logout',async state=>{
 await enable();const {pass}=await register();expect((await verify()).status).toBe(200);
 await withdrawPolicy(state);sent.length=0;
 expect((await register('new@example.invalid')).response.status).toBe(404);expect(sent).toHaveLength(0);
 const login=await route('sign-in/email',{email:'shopper@example.invalid',password:pass});expect(login.status).toBe(200);
 const saved=cookie(login);expect((await (await route('get-session',undefined,saved)).json()).user.email).toBe('shopper@example.invalid');
 expect(await requireVerifiedCustomer(new Headers({cookie:saved}),db,auth())).toMatchObject({email:'shopper@example.invalid'});
 expect((await route('sign-out',{},saved)).status).toBe(200);expect(await (await route('get-session',undefined,saved)).json()).toBeNull();
 expect((await route('request-password-reset',{email:'shopper@example.invalid'})).status).toBe(200);expect(sent).toHaveLength(1);expect(sent[0].kind).toBe('reset');
 const changed=password();const token=new URL(sent[0].url).searchParams.get('token');
 expect((await route('reset-password',{token,newPassword:changed})).status).toBe(200);
 expect((await route('sign-in/email',{email:'shopper@example.invalid',password:changed})).status).toBe(200);
 expect(await db.select().from(customerUser)).toHaveLength(1);
});
it('direct signup is denied by default and missing each release prerequisite',async()=>{expect(await canRegisterCustomers(db,env())).toBe(false);expect((await register()).response.status).toBe(404);expect(await db.select().from(customerUser)).toHaveLength(0);await enable();for(const key of ['CUSTOMER_AUTH_RELEASE_ENABLED','CUSTOMER_PRIVACY_APPROVED','CUSTOMER_ABUSE_CONTROLS_APPROVED'] as const){const prior=process.env[key];delete process.env[key];expect((await register()).response.status).toBe(404);process.env[key]=prior;}await db.update(smtpConfig).set({deliveryConfirmedAt:null});expect(await canRegisterCustomers(db,env())).toBe(false);expect(await db.select().from(customerUser)).toHaveLength(0);});
it('configured SMTP proof with the wrong encryption key cannot activate customer auth',async()=>{await enable();expect(await canRegisterCustomers(db,env())).toBe(true);process.env.SMTP_CONFIG_KEY=randomBytes(32).toString('base64');expect(await canRegisterCustomers(db,env())).toBe(false);expect((await register()).response.status).toBe(404);});
it('same email creates separate identity, unverified denied, verified signs in with customer cookie only',async()=>{await enable();const staff=await seedStaff(db,['OWNER']);const {response,pass}=await register(staff.email);expect(response.status).toBe(200);expect(cookie(response)).toBe('');expect(sent).toHaveLength(1);expect(sent[0].url).toMatch(/^http:\/\/127\.0\.0\.1:3100\/account\/verify\?token=/);expect(await db.select().from(customerUser)).toHaveLength(1);expect((await db.select().from(customerAccount))[0].password).not.toBe(pass);expect((await route('sign-in/email',{email:staff.email,password:pass})).status).not.toBe(200);await expect(requireVerifiedCustomer(new Headers(),db,auth())).rejects.toMatchObject({code:'UNAUTHENTICATED'});expect((await verify(staff.email)).status).toBe(200);const login=await route('sign-in/email',{email:staff.email,password:pass});expect(login.status).toBe(200);expect(cookie(login)).toContain('customer_auth.session_token');expect(await requireVerifiedCustomer(new Headers({cookie:cookie(login)}),db,auth())).toMatchObject({email:staff.email});const staffAuth=createAuth(db,{baseURL:origin,secret:process.env.AUTH_SECRET!});expect(await staffAuth.api.getSession({headers:new Headers({cookie:cookie(login)})})).toBeNull();const staffLogin=await staffAuth.handler(new Request(`${origin}/api/auth/sign-in/email`,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:staff.email,password:staff.password})}));expect(staffLogin.status).toBe(200);await expect(requireVerifiedCustomer(new Headers({cookie:cookie(staffLogin)}),db,auth())).rejects.toMatchObject({code:'UNAUTHENTICATED'});expect(await db.select().from(user)).toHaveLength(1);});
it('verification tokens are hashed, expire, single-use and cannot verify disabled identities',async()=>{await enable();await register();const token=new URL(sent[0].url).searchParams.get('token')!;const [row]=await db.select().from(customerVerification);expect(row.identifier).not.toContain(token);expect(row.value).not.toContain(token);await db.update(customerVerification).set({expiresAt:new Date(Date.now()-1000)});expect((await route('verify-email',{token})).status).toBe(400);expect((await db.select().from(customerUser))[0].emailVerified).toBe(false);await route('send-verification-email',{email:'shopper@example.invalid'});const next=new URL(sent.at(-1)!.url).searchParams.get('token')!;expect((await route('verify-email',{token:next})).status).toBe(200);expect((await route('verify-email',{token:next})).status).toBe(400);await db.update(customerUser).set({active:false});expect((await route('sign-in/email',{email:'shopper@example.invalid',password:password()})).status).not.toBe(200);});
it('serializes overlapping verification resends on the customer row and accepts only the newest link',async()=>{
 await enable();await register();
 const initial=new URL(sent[0].url).searchParams.get('token')!;
 const [person]=await db.select({id:customerUser.id}).from(customerUser);
 let locked!:()=>void;const acquired=new Promise<void>(resolve=>{locked=resolve;});
 let release!:()=>void;const held=new Promise<void>(resolve=>{release=resolve;});
 const blocker=db.transaction(async tx=>{await tx.select().from(customerUser).where(eq(customerUser.id,person.id)).for('update');locked();await held;});
 await acquired;
 let first:Promise<Response>|undefined,second:Promise<Response>|undefined;
 try{
  first=route('send-verification-email',{email:'shopper@example.invalid'});
  second=route('send-verification-email',{email:'shopper@example.invalid'});
  // A held independent MySQL row lock must keep issuance (and delivery) pending.
  await new Promise(resolve=>setTimeout(resolve,250));
  expect(sent).toHaveLength(1);
 }finally{release();await blocker;}
 expect((await first!).status).toBe(200);
 expect((await second!).status).toBe(200);
 expect(sent).toHaveLength(3);
 expect(await db.select().from(customerVerification).where(eq(customerVerification.value,person.id))).toHaveLength(1);
 const older=new URL(sent[1].url).searchParams.get('token')!;
 const newest=new URL(sent[2].url).searchParams.get('token')!;
 expect((await route('verify-email',{token:initial})).status).toBe(400);
 expect((await route('verify-email',{token:older})).status).toBe(400);
 expect((await route('verify-email',{token:newest})).status).toBe(200);
});
it('failed resend leaves the customer unverified and does not retain either verification link',async()=>{
 await enable();await register();
 const original=new URL(sent[0].url).searchParams.get('token')!;
 const failing=createCustomerAuth(db,{secret:process.env.AUTH_SECRET!,baseURL:origin,sendMail:async()=>{throw Error('offline');}});
 const result=await handleCustomerAuth(req('send-verification-email',{email:'shopper@example.invalid'}),db,failing,env());
 const absent=await route('send-verification-email',{email:'absent@example.invalid'});
 expect(result.status).toBe(absent.status);
 expect(await result.json()).toEqual(await absent.json());
 expect((await db.select().from(customerUser))[0].emailVerified).toBe(false);
 expect(await db.select().from(customerVerification)).toHaveLength(0);
 expect((await route('verify-email',{token:original})).status).toBe(400);
});
it('reset is generic, hashed, expiring and single-use; revokes customer session without staff password change',async()=>{await enable();const staff=await seedStaff(db,['OWNER']);const {pass}=await register(staff.email);await verify(staff.email);const login=await route('sign-in/email',{email:staff.email,password:pass});const oldCookie=cookie(login);const missing=await route('request-password-reset',{email:'absent@example.invalid'});const existing=await route('request-password-reset',{email:staff.email});expect(missing.status).toBe(existing.status);expect(await missing.json()).toEqual(await existing.json());const token=new URL(sent.at(-1)!.url).searchParams.get('token')!;const stored=await db.select().from(customerVerification);expect(stored.some(v=>v.identifier.includes(token)||v.value.includes(token))).toBe(false);await db.update(customerVerification).set({expiresAt:new Date(Date.now()-1000)});expect((await route('reset-password',{token,newPassword:password()})).status).not.toBe(200);await route('request-password-reset',{email:staff.email});const fresh=new URL(sent.at(-1)!.url).searchParams.get('token')!;const changed=password();expect((await route('reset-password',{token:fresh,newPassword:changed})).status).toBe(200);expect((await route('reset-password',{token:fresh,newPassword:changed})).status).not.toBe(200);await expect(requireVerifiedCustomer(new Headers({cookie:oldCookie}),db,auth())).rejects.toMatchObject({code:'UNAUTHENTICATED'});expect(await db.select().from(customerSession)).toHaveLength(0);expect((await route('sign-in/email',{email:staff.email,password:changed})).status).toBe(200);const staffAuth=createAuth(db,{baseURL:origin,secret:process.env.AUTH_SECRET!});expect((await staffAuth.handler(new Request(`${origin}/api/auth/sign-in/email`,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:staff.email,password:staff.password})}))).status).toBe(200);expect(await db.select().from(account)).toHaveLength(1);});
it('failed reset password write preserves token and existing customer sessions atomically',async()=>{await enable();const {pass}=await register();await verify();const login=await route('sign-in/email',{email:'shopper@example.invalid',password:pass});const saved=cookie(login);await route('request-password-reset',{email:'shopper@example.invalid'});const token=new URL(sent.at(-1)!.url).searchParams.get('token')!;const [old]=await db.select().from(customerAccount);const oldHash=old.password!;await db.execute(sql.raw(`ALTER TABLE customer_account ADD CONSTRAINT customer_auth_reject_password_change CHECK (password = X'${Buffer.from(oldHash).toString('hex')}')`));try{expect((await route('reset-password',{token,newPassword:password()})).status).not.toBe(200);expect((await db.select().from(customerAccount))[0].password).toBe(oldHash);expect(await db.select().from(customerVerification).where(eq(customerVerification.value,old.userId))).toHaveLength(1);expect(await requireVerifiedCustomer(new Headers({cookie:saved}),db,auth())).toMatchObject({email:'shopper@example.invalid'});}finally{await db.execute(sql`ALTER TABLE customer_account DROP CHECK customer_auth_reject_password_change`);}});
it('disabled customer reset token cannot change its password',async()=>{await enable();const {pass}=await register();await verify();await route('request-password-reset',{email:'shopper@example.invalid'});const token=new URL(sent.at(-1)!.url).searchParams.get('token')!;await db.update(customerUser).set({active:false});expect((await route('reset-password',{token,newPassword:password()})).status).not.toBe(200);await db.update(customerUser).set({active:true});expect((await route('sign-in/email',{email:'shopper@example.invalid',password:pass})).status).toBe(200);});
it('disabled customer loses even the direct get-session endpoint',async()=>{await enable();const {pass}=await register();await verify();const login=await route('sign-in/email',{email:'shopper@example.invalid',password:pass});const saved=cookie(login);expect((await route('get-session',undefined,saved)).status).toBe(200);await db.update(customerUser).set({active:false});expect(await (await route('get-session',undefined,saved)).json()).toBeNull();await expect(requireVerifiedCustomer(new Headers({cookie:saved}),db,auth())).rejects.toMatchObject({code:'UNAUTHENTICATED'});});
it('forged customer cookies never authenticate or gain a session',async()=>{await enable();const {pass}=await register();await verify();const login=await route('sign-in/email',{email:'shopper@example.invalid',password:pass});expect(login.status).toBe(200);const forged='customer_auth.session_token='+randomBytes(32).toString('base64url');expect(await (await route('get-session',undefined,forged)).json()).toBeNull();await expect(requireVerifiedCustomer(new Headers({cookie:forged}),db,auth())).rejects.toMatchObject({code:'UNAUTHENTICATED'});expect((await db.select().from(customerSession)).length).toBe(1);});
it('resend attempts across different addresses share a conservative request budget',async()=>{await enable();let result:Response|undefined;for(let index=0;index<12;index++)result=await route('send-verification-email',{email:`missing-${index}@example.invalid`});expect(result!.status).toBe(429);});
it('verification attempts have a persistent bounded retry budget',async()=>{await enable();let last:Response|undefined;for(let index=0;index<12;index++)last=await route('verify-email',{token:'forged'});expect(last!.status).toBe(429);});
it('reset attempts with unknown tokens exhaust a persistent client budget',async()=>{await enable();let last:Response|undefined;for(let index=0;index<12;index++)last=await route('reset-password',{token:randomBytes(32).toString('base64url'),newPassword:password()});expect(last!.status).toBe(429);});
it('mail outage leaves new customer unverified without revealing account existence',async()=>{await enable();const verified='verified@example.invalid';await register(verified);await verify(verified);const failing=createCustomerAuth(db,{secret:process.env.AUTH_SECRET!,baseURL:origin,sendMail:async()=>{throw Error('offline');}});const signup=(email:string)=>handleCustomerAuth(req('sign-up/email',{name:'Shopper',email,password:password(),adultConfirmed:true}),db,failing,env());const existing=await signup(verified);const unknown=await signup('new@example.invalid');expect(unknown.status).toBe(existing.status);expect(await unknown.json()).toEqual(await existing.json());expect((await db.select().from(customerUser).where(eq(customerUser.email,'new@example.invalid')))[0].emailVerified).toBe(false);expect(await db.select().from(customerVerification).where(eq(customerVerification.value,(await db.select().from(customerUser).where(eq(customerUser.email,'new@example.invalid')))[0].id))).toHaveLength(0);},120000);
it('route bounds bodies, origin, methods, token URLs and throttles direct mutation attempts',async()=>{await enable();expect((await route('sign-up/email',{name:'S',email:'shopper@example.invalid',password:password(),adultConfirmed:true},undefined,{origin:'https://evil.example'})).status).toBe(403);expect((await route('sign-up/email',{name:'S',email:'shopper@example.invalid',password:password(),adultConfirmed:true},undefined,{origin:''})).status).toBe(403);const huge=new Request(`${origin}/api/customer-auth/sign-up/email`,{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({email:'x'.repeat(9000)})});expect((await handleCustomerAuth(huge,db,auth(),env())).status).toBe(400);expect((await route('change-password',{newPassword:password()})).status).toBe(404);expect((await route('verify-email',{token:'forged'})).status).toBe(400);expect((await route('request-password-reset',{email:'missing@example.invalid',redirectTo:'https://evil.example'})).status).not.toBe(200);let last:Response|undefined;for(let i=0;i<7;i++)last=await route('sign-in/email',{email:'absent@example.invalid',password:password()});expect(last!.status).toBe(429);expect(await db.select().from(customerUser)).toHaveLength(0);});
