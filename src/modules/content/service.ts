import {randomUUID} from 'node:crypto';
import {eq,and} from 'drizzle-orm';
import type {AppDb,AppTx} from '../../db/client';
import {businessSetting,contentPage,policyPublication,orderRequest,userRole} from '../../db/schema';
import {appendAudit,withTransaction} from '../../db/transaction';
import {ServiceError} from '../../lib/errors';
import {assertPermission} from '../auth/permissions';
import type {Actor} from '../shared/types';
import {POLICY_SLUGS,type SettingsInput,type ContentInput} from './types';
import {parseSettings,parseContent} from './validation';
const defaults={brandName:'Celestial Charms',contactEmail:null as string|null};
async function authorize(tx:AppTx,actor:Actor){assertPermission(actor,'settings.write');const roles=await tx.select({name:userRole.roleName}).from(userRole).where(eq(userRole.userId,actor.id));assertPermission({id:actor.id,roles:roles.map(r=>r.name)},'settings.write');}
function conflict():never{throw new ServiceError('CONFLICT','This entry has changed. Reload and try again.');}
function conflictOnContention(error:unknown):never{
 const e=error as {code?:string;cause?:{code?:string}}|null;
 if(['ER_DUP_ENTRY','ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT'].includes(e?.code??e?.cause?.code??''))conflict();
 throw error;
}
export async function getPublicSettings(db:AppDb):Promise<{brandName:string;contactEmail:string|null;requestMode:true;publishedPolicyVersions:Record<string,string>}>{
 const [setting,policies,snapshots]=await Promise.all([db.select({value:businessSetting.value}).from(businessSetting).where(eq(businessSetting.key,'public')).limit(1),db.select({slug:contentPage.slug,version:contentPage.version,title:contentPage.title,body:contentPage.body}).from(contentPage).where(eq(contentPage.status,'PUBLISHED')),db.select({slug:policyPublication.slug,version:policyPublication.version,title:policyPublication.title,body:policyPublication.body}).from(policyPublication).where(eq(policyPublication.provenance,'CAPTURED'))]);
 let values=defaults;try{values=parseSettings(setting[0]?.value as SettingsInput);}catch{values=defaults;}
 return {...values,requestMode:true,publishedPolicyVersions:Object.fromEntries(policies.filter(p=>POLICY_SLUGS.includes(p.slug as never)&&p.body.trim()&&snapshots.some(s=>s.slug===p.slug&&s.version===p.version&&s.title===p.title&&s.body===p.body)).map(p=>[p.slug,p.version]))};
}
export async function getSettings(db:AppDb,actor:Actor){assertPermission(actor,'settings.read');const roles=await db.select({name:userRole.roleName}).from(userRole).where(eq(userRole.userId,actor.id));assertPermission({id:actor.id,roles:roles.map(r=>r.name)},'settings.read');const [row]=await db.select().from(businessSetting).where(eq(businessSetting.key,'public'));let values=defaults;try{values=parseSettings(row?.value as SettingsInput);}catch{values=defaults;}return {version:row?.version??0,...values};}
export async function saveSettings(db:AppDb,owner:Actor,input:SettingsInput,expectedVersion?:number):Promise<{version:number}>{
 const values=parseSettings(input);if(expectedVersion!==undefined&&(!Number.isSafeInteger(expectedVersion)||expectedVersion<1))throw new ServiceError('VALIDATION','Invalid version.');
 try{return await withTransaction(db,async tx=>{
  await authorize(tx,owner);
  const [row]=await tx.select().from(businessSetting).where(eq(businessSetting.key,'public')).for('update');
  if(row){if(expectedVersion!==row.version)conflict();await tx.update(businessSetting).set({value:values,version:row.version+1}).where(eq(businessSetting.key,'public'));}
  else{if(expectedVersion!==undefined)conflict();await tx.insert(businessSetting).values({key:'public',value:values,version:1});}
  const version=(row?.version??0)+1;
  await appendAudit(tx,{actorId:owner.id,action:'SETTINGS_UPDATE',entityType:'business_setting',entityId:'public',metadata:{reasonCode:'SETTINGS_CHANGE',version,changedFields:['name']}});
  return {version};
 });}catch(error){conflictOnContention(error);}
}
export async function saveContent(db:AppDb,owner:Actor,input:ContentInput,expectedVersion?:string):Promise<{id:string;version:string}>{
 const data=parseContent(input);if(expectedVersion!==undefined&&(typeof expectedVersion!=='string'||! /^[A-Za-z0-9._-]{1,64}$/.test(expectedVersion)))throw new ServiceError('VALIDATION','Invalid version.');
 try{return await withTransaction(db,async tx=>{
  await authorize(tx,owner);
  const [row]=await tx.select().from(contentPage).where(eq(contentPage.slug,data.slug)).for('update');
  if(row&&row.version!==expectedVersion||!row&&expectedVersion!==undefined)conflict();
  if(row?.status==='ARCHIVED'&&data.status!=='ARCHIVED')throw new ServiceError('VALIDATION','Archived content cannot be republished.');
  if(data.status==='PUBLISHED'&&POLICY_SLUGS.includes(data.slug as never)){
   // Check the exact version, not the mutable content row's draft revision token.
   const [prior]=await tx.select({id:policyPublication.id}).from(policyPublication).where(and(eq(policyPublication.slug,data.slug),eq(policyPublication.version,data.policyVersion!))).limit(1);
   const [legacyRequest]=data.slug==='privacy'?await tx.select({id:orderRequest.id}).from(orderRequest).where(eq(orderRequest.policyVersion,data.policyVersion!)).limit(1):[];
   if(prior||legacyRequest||data.policyVersion===row?.version)throw new ServiceError('VALIDATION','Publishing requires a never-used policy version.');
  }
  const version=data.status==='PUBLISHED'&&POLICY_SLUGS.includes(data.slug as never)?data.policyVersion!:randomUUID();
  const id=row?.id??randomUUID();
  if(data.status==='PUBLISHED'&&POLICY_SLUGS.includes(data.slug as never))await tx.insert(policyPublication).values({id:randomUUID(),slug:data.slug,version,title:data.title,body:data.markdown,provenance:'CAPTURED'});
  if(row)await tx.update(contentPage).set({title:data.title,body:data.markdown,status:data.status,version}).where(eq(contentPage.id,id));
  else await tx.insert(contentPage).values({id,slug:data.slug,title:data.title,body:data.markdown,status:data.status,version});
  await appendAudit(tx,{actorId:owner.id,action:!row?'CONTENT_CREATE':data.status==='PUBLISHED'?'CONTENT_PUBLISH':data.status==='ARCHIVED'?'CONTENT_ARCHIVE':'CONTENT_UPDATE',entityType:'content_page',entityId:id,metadata:{reasonCode:'SETTINGS_CHANGE',changedFields:['name','status']}});
  return {id,version};
 });}catch(error){conflictOnContention(error);}
}
