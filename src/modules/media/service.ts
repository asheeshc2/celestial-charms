import {randomUUID} from 'node:crypto';
import {and,eq,inArray} from 'drizzle-orm';
import type {AppDb,AppTx} from '../../db/client';
import {mediaAsset,product,productMedia,userRole} from '../../db/schema';
import {appendAudit,withTransaction} from '../../db/transaction';
import {ServiceError} from '../../lib/errors';
import type {Actor} from '../shared/types';
import {assertPermission} from '../auth/permissions';
import {parseId,parseVersion} from '../catalog/validation';
import {validateImage} from './validation';
import {publishedKeyPattern} from './storage';
import type {Storage} from './types';

async function authorize(tx:AppTx,actor:Actor){const roles=await tx.select({role:userRole.roleName}).from(userRole).where(eq(userRole.userId,actor.id));assertPermission({id:actor.id,roles:roles.map(v=>v.role)},'catalog.write');}
const invalid=(field:string):never=>{throw new ServiceError('VALIDATION','Check the submitted fields.',{[field]:'Select valid processed media.'});};
export async function uploadImage(db:AppDb,storage:Storage,actor:Actor,input:{bytes:Uint8Array;filename:string;claimedMime:string}):Promise<{assetId:string;width:number;height:number;url:string}>{
 // Check actual roles before decoding or writing private bytes.
 await withTransaction(db,tx=>authorize(tx,actor));
 const image=await validateImage(input.bytes,input.filename,input.claimedMime);
 const id=randomUUID(),key=`${randomUUID()}.webp`;
 const staged=await storage.stage(image.bytes);
 let recorded=false;
 try{
  await withTransaction(db,async tx=>{await authorize(tx,actor);await tx.insert(mediaAsset).values({id,state:'STAGED',stagingKey:staged.key,processedKey:key,mimeType:image.mimeType,byteSize:image.bytes.length,width:image.width,height:image.height});await appendAudit(tx,{actorId:actor.id,action:'MEDIA_UPLOAD',entityType:'media_asset',entityId:id,metadata:{reasonCode:'CATALOG_EDIT',changedFields:['media']}});});
  recorded=true;
  await storage.commit(staged.key,key);
  await withTransaction(db,async tx=>{await tx.update(mediaAsset).set({state:'PROCESSED',stagingKey:null}).where(and(eq(mediaAsset.id,id),eq(mediaAsset.state,'STAGED')));});
  return {assetId:id,width:image.width,height:image.height,url:`/media/${key}`};
 }catch(error){
  // Keep a STAGED recovery record if storage removal fails; never advertise it publicly.
  let removed=true;
  for(const candidate of [key,staged.key])try{await storage.remove(candidate);}catch{removed=false;}
  if(recorded&&removed)try{await db.delete(mediaAsset).where(and(eq(mediaAsset.id,id),eq(mediaAsset.state,'STAGED')));}catch{/* Cleanup worker retries. */}
  throw error;
 }
}
export type Attachment={productId:string;assetIds:string[];coverAssetId:string|null;altTexts?:Record<string,string>};
export async function attachProductMedia(db:AppDb,actor:Actor,input:Attachment,expectedVersion:number):Promise<void>{
 parseId(input.productId);parseVersion(expectedVersion);
 if(!Array.isArray(input.assetIds)||input.assetIds.length>50||new Set(input.assetIds).size!==input.assetIds.length||input.assetIds.some(id=>{try{parseId(id);return false;}catch{return true;}}))invalid('assetIds');
 if(input.coverAssetId!==null&&!input.assetIds.includes(input.coverAssetId)||input.assetIds.length>0&&!input.coverAssetId)invalid('coverAssetId');
 if(input.altTexts&&(!Object.keys(input.altTexts).every(id=>input.assetIds.includes(id))||Object.values(input.altTexts).some(text=>typeof text!=='string'||!text.trim()||text.length>500)))invalid('altTexts');
 await withTransaction(db,async tx=>{
  await authorize(tx,actor);
  const [item]=await tx.select().from(product).where(eq(product.id,input.productId)).for('update');
  if(!item)throw new ServiceError('NOT_FOUND','Product not found.');
  if(item.version!==expectedVersion)throw new ServiceError('CONFLICT','Product changed.');
  if(item.status==='ARCHIVED')invalid('productId');
  const prior=await tx.select().from(productMedia).where(eq(productMedia.productId,item.id)).for('update');
  const ids=[...new Set([...input.assetIds,...prior.map(v=>v.mediaId)])].sort();
  const assets=ids.length?await tx.select().from(mediaAsset).where(inArray(mediaAsset.id,ids)).orderBy(mediaAsset.id).for('update'):[];
  if(input.assetIds.some(id=>!assets.some(asset=>asset.id===id&&['PROCESSED','ATTACHED','PUBLISHED'].includes(asset.state)&&asset.processedKey&&asset.mimeType==='image/webp')))invalid('assetIds');
  const owners=input.assetIds.length?await tx.select().from(productMedia).where(inArray(productMedia.mediaId,input.assetIds)).for('update'):[];
  if(owners.some(row=>row.productId!==item.id))invalid('assetIds');
  const ordered=input.coverAssetId?[input.coverAssetId,...input.assetIds.filter(id=>id!==input.coverAssetId)]:[];
  await tx.delete(productMedia).where(eq(productMedia.productId,item.id));
  for(const [position,id] of ordered.entries()){
   const alt=input.altTexts?.[id]??prior.find(row=>row.mediaId===id)?.altText??item.name;
   if(!alt.trim()||alt.length>500)invalid('altTexts');
   await tx.insert(productMedia).values({productId:item.id,mediaId:id,position,altText:alt});
  }
  for(const id of ids)await tx.update(mediaAsset).set({state:ordered.includes(id)?item.status==='PUBLISHED'?'PUBLISHED':'ATTACHED':'PROCESSED'}).where(eq(mediaAsset.id,id));
  await tx.update(product).set({version:item.version+1}).where(eq(product.id,item.id));
  await appendAudit(tx,{actorId:actor.id,action:'MEDIA_ATTACH',entityType:'product',entityId:item.id,metadata:{reasonCode:'CATALOG_EDIT',changedFields:['media'],version:item.version+1}});
 });
}
export async function readPublicMedia(db:AppDb,storage:Storage,key:string):Promise<Uint8Array|null>{
 if(!publishedKeyPattern.test(key))return null;
 const rows=await db.select({id:mediaAsset.id}).from(mediaAsset).innerJoin(productMedia,eq(mediaAsset.id,productMedia.mediaId)).innerJoin(product,eq(product.id,productMedia.productId)).where(and(eq(mediaAsset.processedKey,key),eq(mediaAsset.state,'PUBLISHED'),eq(mediaAsset.mimeType,'image/webp'),eq(product.status,'PUBLISHED'))).limit(1);
 if(!rows.length)return null;
 return storage.readPublished(key);
}
