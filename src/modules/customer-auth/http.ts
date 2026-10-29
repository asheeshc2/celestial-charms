import { createHash,randomBytes,randomUUID } from 'node:crypto';
import { and,eq } from 'drizzle-orm';
import { hashPassword } from 'better-auth/crypto';
import type { AppDb } from '../../db/client';
import { customerUser,customerVerification,customerAccount,customerSession } from '../../db/schema';
import { ServiceError } from '../../lib/errors';
import { PRIVATE_HEADERS,assertMutationOrigin,readPrivateJson,privateResult } from '../auth/http';
import { assertProxyContract,hasProxyClientIp,CLIENT_IP_HEADER } from '../auth/proxy-contract';
import { persistentAuthLimiter } from '../auth/rate-limit';
import { createCustomerAuth,customerSender } from './config';
import { canRegisterCustomers,canStartCustomerRegistration,type CustomerReleaseEnv } from './gates';
import { getCustomerAuthRuntime } from './runtime';
const digest=(token:string)=>createHash('sha256').update(token).digest('hex');
const allowed=new Set(['sign-up/email','sign-in/email','sign-out','request-password-reset','reset-password','send-verification-email','verify-email']);
const missing=()=>Response.json({error:{code:'NOT_FOUND',message:'The resource was not found.'}},{status:404,headers:PRIVATE_HEADERS});
const invalid=()=>Response.json({error:{code:'VALIDATION',message:'Invalid or expired link.'}},{status:400,headers:PRIVATE_HEADERS});
const generic=()=>Response.json({status:true,message:'If this address is eligible, check your email.'},{headers:PRIVATE_HEADERS});
async function limited(db:AppDb,key:string,max=5){const result=await persistentAuthLimiter(db).consume(`customer:${key}`,{window:600,max});if(!result.allowed)throw new ServiceError('RATE_LIMITED','Try again later.');}
async function issue(db:AppDb,auth:ReturnType<typeof createCustomerAuth>,email:string,origin:string){
 const issued=await db.transaction(async tx=>{
  // The stable customer row serializes issuance even when no verification row exists.
  const [person]=await tx.select({id:customerUser.id,email:customerUser.email,active:customerUser.active,emailVerified:customerUser.emailVerified}).from(customerUser).where(eq(customerUser.email,email.toLowerCase())).limit(1).for('update');
  if(!person?.active||person.emailVerified)return null;
  const token=randomBytes(32).toString('base64url');
  await tx.delete(customerVerification).where(eq(customerVerification.value,person.id));
  await tx.insert(customerVerification).values({id:randomUUID(),identifier:`customer-email:${digest(token)}`,value:person.id,expiresAt:new Date(Date.now()+15*60_000)});
  return {token,email:person.email};
 });
 if(!issued)return;
 const {token}=issued;
 try{await customerSender(auth)({kind:'verify',to:issued.email,url:`${origin}/account/verify?token=${token}`});}
 catch{await db.delete(customerVerification).where(eq(customerVerification.identifier,`customer-email:${digest(token)}`));throw new ServiceError('CONFIGURATION','Account email is unavailable.');}
}
async function verify(db:AppDb,token:unknown){
 if(typeof token!=='string'||!/^[-_A-Za-z0-9]{43}$/.test(token))return invalid();
 const identifier=`customer-email:${digest(token)}`;
 const accepted=await db.transaction(async tx=>{
  const [row]=await tx.select().from(customerVerification).where(eq(customerVerification.identifier,identifier)).limit(1).for('update');
  if(!row)return false;
  await tx.delete(customerVerification).where(eq(customerVerification.id,row.id));
  if(row.expiresAt.getTime()<=Date.now())return false;
  const [person]=await tx.select().from(customerUser).where(eq(customerUser.id,row.value)).limit(1).for('update');
  if(!person?.active||person.emailVerified)return false;
  await tx.update(customerUser).set({emailVerified:true}).where(eq(customerUser.id,person.id));
  await tx.delete(customerVerification).where(eq(customerVerification.value,person.id));
  return true;
 });
 return accepted?Response.json({status:true},{headers:PRIVATE_HEADERS}):invalid();
}
export async function handleCustomerAuth(request:Request,db?:AppDb,auth?:ReturnType<typeof createCustomerAuth>,env:CustomerReleaseEnv=process.env as CustomerReleaseEnv):Promise<Response>{
 const path=new URL(request.url).pathname;
 const route=path.startsWith('/api/customer-auth/')?path.slice('/api/customer-auth/'.length):'';
 if(!(request.method==='GET'&&route==='get-session')&&!(request.method==='POST'&&allowed.has(route)))return missing();
 try{
  if(assertProxyContract(process.env)&&!hasProxyClientIp(request.headers))return Response.json({error:{code:'SERVICE_UNAVAILABLE',message:'Authentication is temporarily unavailable.'}},{status:503,headers:PRIVATE_HEADERS});
  const runtime=(!db||!auth)?getCustomerAuthRuntime():null;
  const connection=db??runtime!.db,library=auth??runtime!.auth;
  const gate=route==='sign-up/email'?canStartCustomerRegistration:canRegisterCustomers;
  if(!await gate(connection,env))return missing();
  const origin=new URL(process.env.APP_URL!).origin;
  if(request.method==='GET'){
   const response=await library.handler(request);
   if(response.status===200){const content=await response.json() as {user?:{id?:string}}|null;if(content?.user?.id){const [person]=await connection.select({active:customerUser.active,emailVerified:customerUser.emailVerified}).from(customerUser).where(eq(customerUser.id,content.user.id)).limit(1);if(!person?.active||!person.emailVerified)return Response.json(null,{headers:PRIVATE_HEADERS});}return Response.json(content,{status:response.status,headers:PRIVATE_HEADERS});}
   const headers=new Headers(response.headers);for(const [key,value] of Object.entries(PRIVATE_HEADERS))headers.set(key,value);return new Response(response.body,{status:response.status,headers});
  }
  assertMutationOrigin(request,origin);
  const payload=await readPrivateJson(request);
  if(!payload||typeof payload!=='object'||Array.isArray(payload))return invalid();
  const body=payload as Record<string,unknown>;
  if(route==='verify-email'){await limited(connection,`verify:${assertProxyContract(process.env)?request.headers.get(CLIENT_IP_HEADER):'unknown'}`,10);return verify(connection,body.token);}
  if(route==='send-verification-email'||route==='request-password-reset'||route==='sign-up/email'){
   if(typeof body.email!=='string'||body.email.length>255||!/^\S+@\S+\.\S+$/.test(body.email))return invalid();
   await limited(connection,`${route}:client:${assertProxyContract(process.env)?request.headers.get(CLIENT_IP_HEADER):'unknown'}`,10);
   await limited(connection,`${route}:${body.email.toLowerCase()}`);
  }
  if(route==='send-verification-email'){
   try{await issue(connection,library,body.email as string,origin);}catch{return generic();}
   return generic();
  }
  if(route==='sign-up/email'){
   if(typeof body.name!=='string'||body.name.trim().length<1||body.name.length>100||typeof body.password!=='string'||body.password.length<12||body.password.length>128||body.adultConfirmed!==true||Object.keys(body).some(k=>!['email','name','password','adultConfirmed'].includes(k)))return invalid();
   const response=await library.handler(new Request(request.url,{method:'POST',headers:request.headers,body:JSON.stringify({name:body.name,email:body.email,password:body.password})}));
   if(response.status===200){try{await issue(connection,library,body.email as string,origin);}catch{console.error('Customer verification delivery failed; unverified customer may request another verification email.');}return generic();}
   return generic();
  }
  if(route==='request-password-reset'){
   if(Object.keys(body).some(k=>k!=='email'))return invalid();
   const [person]=await connection.select({active:customerUser.active,emailVerified:customerUser.emailVerified}).from(customerUser).where(eq(customerUser.email,(body.email as string).toLowerCase())).limit(1);
   if(!person?.active||!person.emailVerified)return generic();
  }
  if(route==='sign-in/email'&&typeof body.email==='string'){
   const [person]=await connection.select({active:customerUser.active,emailVerified:customerUser.emailVerified}).from(customerUser).where(eq(customerUser.email,body.email.toLowerCase())).limit(1);
   if(person&&!person.active)return Response.json({error:{code:'UNAUTHORIZED',message:'Invalid email or password.'}},{status:401,headers:PRIVATE_HEADERS});
  }
  if(route==='reset-password'&&(typeof body.token!=='string'||body.token.length>128||typeof body.newPassword!=='string'||body.newPassword.length<12||body.newPassword.length>128))return invalid();
  if(route==='reset-password'){
   await limited(connection,`reset:client:${assertProxyContract(process.env)?request.headers.get(CLIENT_IP_HEADER):'unknown'}`,10);
   const identifier=createHash('sha256').update(`reset-password:${body.token}`).digest('base64url');
   const [candidate]=await connection.select({id:customerVerification.id,expiresAt:customerVerification.expiresAt}).from(customerVerification).where(eq(customerVerification.identifier,identifier)).limit(1);
   if(!candidate||candidate.expiresAt.getTime()<=Date.now())return invalid();
   const hashed=await hashPassword(body.newPassword as string);
   const changed=await connection.transaction(async tx=>{
    const [verification]=await tx.select().from(customerVerification).where(eq(customerVerification.identifier,identifier)).limit(1).for('update');
    if(!verification||verification.expiresAt.getTime()<=Date.now())return false;
    const [person]=await tx.select().from(customerUser).where(eq(customerUser.id,verification.value)).limit(1).for('update');
    if(!person?.active||!person.emailVerified)return false;
    const [credential]=await tx.select({id:customerAccount.id}).from(customerAccount).where(and(eq(customerAccount.userId,person.id),eq(customerAccount.accountId,person.id),eq(customerAccount.providerId,'credential'))).limit(1).for('update');
    if(!credential)return false;
    await tx.update(customerAccount).set({password:hashed}).where(eq(customerAccount.id,credential.id));
    await tx.delete(customerSession).where(eq(customerSession.userId,person.id));
    await tx.delete(customerVerification).where(eq(customerVerification.value,person.id));
    return true;
   });
   return changed?Response.json({status:true},{headers:PRIVATE_HEADERS}):invalid();
  }
  const bounded=new Request(request.url,{method:'POST',headers:request.headers,body:JSON.stringify(body)});
  const result=await library.handler(bounded);
  const headers=new Headers(result.headers);for(const [key,value] of Object.entries(PRIVATE_HEADERS))headers.set(key,value);
  if(route==='request-password-reset')return generic();
  return new Response(result.body,{status:result.status,headers});
 }catch(error){return privateResult(async()=>{throw error;});}
}
