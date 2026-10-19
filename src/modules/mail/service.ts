import { createHash, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, desc, eq, isNull } from 'drizzle-orm';
import type { AppDb, AppTx } from '../../db/client';
import { smtpConfig, smtpTestChallenge, user, userRole, customerUser } from '../../db/schema';
import { appendAudit } from '../../db/transaction';
import { persistentAuthLimiter } from '../auth/rate-limit';
import { ServiceError } from '../../lib/errors';
import type { Actor } from '../shared/types';
import { decryptPassword, encryptPassword, mailKeyAvailable } from './crypto';
import { parseMailSettings } from './validation';
import { deliverSmtp, verifySmtp, type DeliveryConfig } from './transport';
const ID='primary';
export type MailSettingsPublic = {version:number;host:string;port:465|587;tlsMode:'implicit'|'starttls';username:string;senderAddress:string;senderName:string;hasPassword:boolean;deliveryConfirmedAt:string|null;keyAvailable:boolean};
export type MailSender = (config:DeliveryConfig,to:string,subject:string,text:string)=>Promise<void>;
const conflict=():never=>{throw new ServiceError('CONFLICT','SMTP settings changed.');};
async function ownerOnly(db:AppDb|AppTx,actor:Actor,lock=false):Promise<{email:string}> {
 if (!actor.roles.includes('OWNER')) throw new ServiceError('FORBIDDEN','Owner access required.');
 const query=db.select({email:user.email}).from(user).innerJoin(userRole,and(eq(userRole.userId,user.id),eq(userRole.roleName,'OWNER'))).where(eq(user.id,actor.id)).limit(1);
 const [person]=await (lock?query.for('update'):query);
 if (!person) throw new ServiceError('FORBIDDEN','Owner access required.');
 return person;
}
function view(row:typeof smtpConfig.$inferSelect|undefined):MailSettingsPublic {
 return {version:row?.version??0,host:row?.host??'',port:row?.port===465?465:587,tlsMode:row?.tlsMode==='implicit'?'implicit':'starttls',username:row?.username??'',senderAddress:row?.senderAddress??'',senderName:row?.senderName??'',hasPassword:!!row?.passwordCiphertext,deliveryConfirmedAt:row?.deliveryConfirmedAt?.toISOString()??null,keyAvailable:mailKeyAvailable()};
}
export async function readMailSettings(db:AppDb,actor:Actor):Promise<MailSettingsPublic> {
 await ownerOnly(db,actor);
 const [row]=await db.select().from(smtpConfig).where(eq(smtpConfig.id,ID)).limit(1);
 return view(row);
}
export async function saveMailSettings(db:AppDb,actor:Actor,input:unknown,expectedVersion:number):Promise<MailSettingsPublic> {
 const data=parseMailSettings(input);
 if (!Number.isSafeInteger(expectedVersion)||expectedVersion<0) throw new ServiceError('VALIDATION','Invalid version.');
 if (!mailKeyAvailable()) throw new ServiceError('CONFIGURATION','Mail encryption is unavailable.');
 return db.transaction(async tx=>{
  await ownerOnly(tx,actor);
  // Singleton insert is guarded by a unique primary key; a concurrent first save fails closed.
  const [previous]=await tx.select().from(smtpConfig).where(eq(smtpConfig.id,ID)).for('update');
  if ((previous?.version??0)!==expectedVersion) return conflict();
  const passwordCiphertext=data.removePassword?null:data.password?encryptPassword(data.password):previous?.passwordCiphertext??null;
  const changedFields: string[] = (['host','port','tlsMode','username','senderAddress','senderName'] as const).filter(k=>previous?.[k]!==data[k]).map(k=>({host:'smtpHost',port:'smtpPort',tlsMode:'smtpTlsMode',username:'smtpUsername',senderAddress:'smtpSenderAddress',senderName:'smtpSenderName'} as const)[k]);
  if (previous?.passwordCiphertext!==passwordCiphertext) changedFields.push('smtpPassword');
  if(previous&&changedFields.length===0)return view(previous);
  const next={host:data.host,port:data.port,tlsMode:data.tlsMode,username:data.username,senderAddress:data.senderAddress,senderName:data.senderName,passwordCiphertext,deliveryConfirmedAt:null,version:expectedVersion+1};
  if (previous) await tx.update(smtpConfig).set(next).where(eq(smtpConfig.id,ID));
  else await tx.insert(smtpConfig).values({id:ID,...next});
  await appendAudit(tx,{actorId:actor.id,action:'SMTP_CONFIG_UPDATE',entityType:'smtp_config',entityId:ID,metadata:{reasonCode:'SETTINGS_CHANGE',version:next.version,changedFields}});
  return view({...previous,...next,id:ID,createdAt:previous?.createdAt??new Date(),updatedAt:new Date()});
 });
}
function ready(row:typeof smtpConfig.$inferSelect|undefined):DeliveryConfig {
 if (!row?.host||!row.port||!row.tlsMode||!row.username||!row.senderAddress||!row.senderName||!row.passwordCiphertext||!mailKeyAvailable()||!((row.port===465&&row.tlsMode==='implicit')||(row.port===587&&row.tlsMode==='starttls')))
  throw new ServiceError('CONFIGURATION','Mail is not configured.');
 return {host:row.host,port:row.port,tlsMode:row.tlsMode as 'implicit'|'starttls',username:row.username,senderAddress:row.senderAddress,senderName:row.senderName,password:decryptPassword(row.passwordCiphertext)};
}
function digest(value:string){return createHash('sha256').update(value).digest('hex');}
export async function checkOwnerSmtp(db:AppDb,actor:Actor,expectedVersion:number):Promise<void> {
 await ownerOnly(db,actor);
 if(!Number.isSafeInteger(expectedVersion)||expectedVersion<0)throw new ServiceError('VALIDATION','Invalid version.');
 const [row]=await db.select().from(smtpConfig).where(eq(smtpConfig.id,ID)).limit(1);
 if((row?.version??0)!==expectedVersion) return conflict();
 const config=ready(row);
 const rate=await persistentAuthLimiter(db).consume(`smtp:check:${actor.id}`,{window:60,max:1});
 if(!rate.allowed)throw new ServiceError('RATE_LIMITED','Try again later.');
 const stillCurrent=async()=>{
  const [current]=await db.select({version:smtpConfig.version}).from(smtpConfig).where(eq(smtpConfig.id,ID)).limit(1);
  if((current?.version??0)!==expectedVersion) return conflict();
 };
 await stillCurrent();
 let failure:unknown;
 try {await verifySmtp(config);}catch(error){failure=error;}
 await stillCurrent();
 if(failure)throw failure;
}
export async function sendOwnerTest(db:AppDb,actor:Actor,deliver:MailSender=deliverSmtp):Promise<void> {
 const {email}=await ownerOnly(db,actor);
 const [row]=await db.select().from(smtpConfig).where(eq(smtpConfig.id,ID)).limit(1);
 const config=ready(row);
 const rate=await persistentAuthLimiter(db).consume(`smtp:test:${actor.id}`,{window:60,max:1});
 if(!rate.allowed)throw new ServiceError('RATE_LIMITED','Try again later.');
 const challenge=randomBytes(6).toString('hex').toUpperCase();
 await db.insert(smtpTestChallenge).values({id:randomUUID(),configId:ID,actorId:actor.id,configVersion:row!.version,recipientHash:digest(email.toLowerCase()),challengeHash:digest(challenge),expiresAt:new Date(Date.now()+10*60_000)});
 // Accepted by SMTP is not delivery proof; only the confirmed one-time receipt is.
 await deliver(config,email,'Celestial Charms SMTP delivery test',`Enter this one-time challenge in your private OWNER panel: ${challenge}\nExpires in 10 minutes.`);
}
export async function confirmOwnerTest(db:AppDb,actor:Actor,challenge:string):Promise<void> {
 const rate=await persistentAuthLimiter(db).consume(`smtp:confirm:${actor.id}`,{window:600,max:10});
 if(!rate.allowed)throw new ServiceError('RATE_LIMITED','Try again later.');
 if(typeof challenge!=='string'|| !/^[A-F0-9]{12}$/.test(challenge))throw new ServiceError('VALIDATION','Invalid challenge.');
 await db.transaction(async tx=>{
  // Lock the owner row so the receipt's recipient cannot change between
  // matching the challenge and verifying that exact mailbox.
  const recipient=await ownerOnly(tx,actor,true);
  const [row]=await tx.select().from(smtpConfig).where(eq(smtpConfig.id,ID)).for('update');
  if(!row)throw new ServiceError('VALIDATION','Invalid challenge.');
  const [pending]=await tx.select().from(smtpTestChallenge).where(and(eq(smtpTestChallenge.configId,ID),eq(smtpTestChallenge.actorId,actor.id),isNull(smtpTestChallenge.consumedAt))).orderBy(desc(smtpTestChallenge.createdAt)).limit(1).for('update');
  const expected=pending?.challengeHash;
  if(!pending||!expected||!pending.recipientHash||pending.recipientHash!==digest(recipient.email.toLowerCase())||pending.configVersion!==row.version||pending.expiresAt.getTime()<=Date.now()||!timingSafeEqual(Buffer.from(expected,'hex'),Buffer.from(digest(challenge),'hex')))throw new ServiceError('VALIDATION','Invalid challenge.');
  ready(row);
  const now=new Date();
  await tx.update(smtpTestChallenge).set({consumedAt:now}).where(eq(smtpTestChallenge.id,pending.id));
  await tx.update(user).set({emailVerified:true}).where(and(eq(user.id,actor.id),eq(user.email,recipient.email)));
  await tx.update(smtpConfig).set({deliveryConfirmedAt:now}).where(eq(smtpConfig.id,ID));
  await appendAudit(tx,{actorId:actor.id,action:'SMTP_TEST_CONFIRMED',entityType:'smtp_config',entityId:ID,metadata:{reasonCode:'SETTINGS_CHANGE',version:row.version}});
 });
}
export async function sendAccountMail(db:AppDb,input:{kind:'verify'|'reset';to:string;url:string}):Promise<void> {
 // Release gate is independent of the OWNER test. Task 3 owns registration/abuse policy.
 if(process.env.CUSTOMER_AUTH_RELEASE_ENABLED!=='true'||process.env.CUSTOMER_PRIVACY_APPROVED!=='true')throw new ServiceError('CONFIGURATION','Customer mail is disabled.');
 if(!input||!['verify','reset'].includes(input.kind)||typeof input.to!=='string'||typeof input.url!=='string'||!process.env.APP_URL)throw new ServiceError('VALIDATION','Invalid mail request.');
 let url:URL,origin:URL;try{url=new URL(input.url);origin=new URL(process.env.APP_URL);}catch{throw new ServiceError('VALIDATION','Invalid mail request.');}
 if(url.origin!==origin.origin||url.username||url.password||url.hash||!['https:','http:'].includes(url.protocol))throw new ServiceError('VALIDATION','Invalid mail request.');
 const [customer]=await db.select({id:customerUser.id,emailVerified:customerUser.emailVerified,active:customerUser.active}).from(customerUser).where(eq(customerUser.email,input.to)).limit(1);
 if(!customer||!customer.active||(input.kind==='reset'&&!customer.emailVerified))throw new ServiceError('CONFIGURATION','Customer mail is unavailable.');
 const [row]=await db.select().from(smtpConfig).where(eq(smtpConfig.id,ID)).limit(1);
 if(!row?.deliveryConfirmedAt)throw new ServiceError('CONFIGURATION','Customer mail is unavailable.');
 await deliverSmtp(ready(row),input.to,input.kind==='verify'?'Verify your Celestial Charms email':'Reset your Celestial Charms password',`Open this link to ${input.kind==='verify'?'verify your email':'reset your password'}: ${url.href}`);
}
