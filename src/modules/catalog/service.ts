import { randomUUID } from 'node:crypto';
import { and,desc,eq,inArray } from 'drizzle-orm';
import type { AppDb,AppTx } from '../../db/client';
import { capacityBalance,category,collection,inventoryAdjustment,inventoryBalance,mediaAsset,product,productCategory,productCollection,productMedia,productVariant,userRole } from '../../db/schema';
import { appendAudit,withTransaction } from '../../db/transaction';
import { ServiceError } from '../../lib/errors';
import type {Actor} from '../shared/types';
import { assertPermission } from '../auth/permissions';
import { parseId,parseProductInput,parseTaxonomyInput,parseVersion } from './validation';
import type {ProductInput,TaxonomyInput} from './types';

async function authorized(tx:AppTx,actor:Actor):Promise<void>{
 const roles=await tx.select({role:userRole.roleName}).from(userRole).where(eq(userRole.userId,actor.id));
 assertPermission({id:actor.id,roles:roles.map(row=>row.role)},'catalog.write');
}
function conflict():never {throw new ServiceError('CONFLICT','Catalog entry changed.');}
function invalid(field:string):never {throw new ServiceError('VALIDATION','Check the submitted fields.',{[field]:'Select an existing valid entry.'});}
function duplicate(error:unknown):never {
 if(error && typeof error==='object' && ('code' in error && error.code==='ER_DUP_ENTRY' || 'cause' in error && (error.cause as {code?:string}|null)?.code==='ER_DUP_ENTRY')) conflict();
 throw error;
}
async function checkRefs(tx:AppTx,data:ProductInput,productId:string):Promise<void>{
 if(data.categoryIds.length){const rows=await tx.select({id:category.id}).from(category).where(inArray(category.id,data.categoryIds));if(rows.length!==data.categoryIds.length)invalid('categoryIds');}
 if(data.collectionIds.length){const rows=await tx.select({id:collection.id}).from(collection).where(inArray(collection.id,data.collectionIds));if(rows.length!==data.collectionIds.length)invalid('collectionIds');}
 if(data.mediaIds.length){
  const rows=await tx.select().from(mediaAsset).where(inArray(mediaAsset.id,data.mediaIds)).for('update');
  if(rows.length!==data.mediaIds.length || rows.some(row=>!['PROCESSED','ATTACHED','PUBLISHED'].includes(row.state)||!row.processedKey||!row.mimeType||!row.width||!row.height))invalid('mediaIds');
  // A locking read is current under InnoDB REPEATABLE READ, unlike the earlier role snapshot.
  const ownership=await tx.select().from(productMedia).where(inArray(productMedia.mediaId,data.mediaIds)).for('update');
  if(ownership.some(row=>row.productId!==productId))invalid('mediaIds');
 }
}
export async function saveProduct(db:AppDb,actor:Actor,input:ProductInput,expectedVersion?:number):Promise<{id:string;version:number}>{
 const data=parseProductInput(input);
 if(data.id)parseId(data.id);
 if(expectedVersion!==undefined)parseVersion(expectedVersion);
 if(Boolean(data.id)!==Boolean(expectedVersion))invalid('version');
 try{return await withTransaction(db,async tx=>{
  await authorized(tx,actor);
  const id=data.id??randomUUID();let version=1;
  if(data.id){
   const [existing]=await tx.select().from(product).where(eq(product.id,id)).for('update');
   if(!existing)throw new ServiceError('NOT_FOUND','Product not found.');
   if(existing.version!==expectedVersion)conflict();
   if(existing.status==='ARCHIVED'||data.status!==existing.status)invalid('status');
   version=existing.version+1;
   await tx.update(product).set({name:data.name,slug:data.slug,description:data.description,materials:data.materials,care:data.care,fulfillmentMode:data.variants[0].mode,leadTime:data.variants[0].leadTime,version}).where(eq(product.id,id));
  }else{
   if(data.status!=='DRAFT')invalid('status');
   await tx.insert(product).values({id,name:data.name,slug:data.slug,description:data.description,materials:data.materials,care:data.care,status:'DRAFT',fulfillmentMode:data.variants[0].mode,leadTime:data.variants[0].leadTime});
  }
  await checkRefs(tx,data,id);
  const existingVariants=await tx.select().from(productVariant).where(eq(productVariant.productId,id));
  const retained=new Set(data.variants.map(v=>v.id).filter(Boolean));
  if(existingVariants.some(v=>!retained.has(v.id)))invalid('variants'); // Never drop referenced snapshots or balances.
  // Product lock is held before variant/balance locks, matching inventory adjustments.
  for(const item of [...data.variants].filter(v=>v.id).sort((a,b)=>a.id!.localeCompare(b.id!))){
   const old=existingVariants.find(v=>v.id===item.id);if(!old)invalid('variants');
   if(old.mode!==item.mode){
    await tx.select({id:productVariant.id}).from(productVariant).where(eq(productVariant.id,old.id)).for('update');
    const [stock]=await tx.select().from(inventoryBalance).where(eq(inventoryBalance.variantId,old.id)).for('update');
    const [capacity]=await tx.select().from(capacityBalance).where(eq(capacityBalance.variantId,old.id)).for('update');
    if(stock && capacity)invalid('variants');
    if(stock && item.mode!=='READY_STOCK' || capacity && item.mode!=='MADE_TO_ORDER'){
     const oldBalance=stock??capacity;
     const [review]=await tx.select().from(inventoryAdjustment).where(and(eq(inventoryAdjustment.variantId,old.id),eq(inventoryAdjustment.kind,stock?'STOCK':'CAPACITY'),eq(inventoryAdjustment.balanceVersion,oldBalance.version))).orderBy(desc(inventoryAdjustment.createdAt),desc(inventoryAdjustment.id)).limit(1);
     if(oldBalance.quantity!==0 || !review || review.afterQuantity!==0 || review.balanceVersion!==oldBalance.version || !review.reason.trim())invalid('variants');
     if(stock)await tx.delete(inventoryBalance).where(eq(inventoryBalance.variantId,old.id));
     else await tx.delete(capacityBalance).where(eq(capacityBalance.variantId,old.id));
    }
   }
  }
  for(const [position,item] of data.variants.entries()){
   const values={sku:item.sku,priceMinor:item.priceMinor,mode:item.mode,leadTime:item.leadTime,weightGrams:item.shippingWeightGrams,position};
   if(item.id){
    const old=existingVariants.find(v=>v.id===item.id);if(!old)invalid('variants');
    await tx.update(productVariant).set({...values,name:old.name===old.sku?item.sku:old.name,version:old.version+1}).where(and(eq(productVariant.id,item.id),eq(productVariant.productId,id)));
   }else await tx.insert(productVariant).values({id:randomUUID(),productId:id,name:item.sku,...values});
  }
  await tx.delete(productCategory).where(eq(productCategory.productId,id));
  if(data.categoryIds.length)await tx.insert(productCategory).values(data.categoryIds.map((categoryId,position)=>({productId:id,categoryId,position})));
  await tx.delete(productCollection).where(eq(productCollection.productId,id));
  if(data.collectionIds.length)await tx.insert(productCollection).values(data.collectionIds.map((collectionId,position)=>({productId:id,collectionId,position})));
  const oldMedia=await tx.select().from(productMedia).where(eq(productMedia.productId,id));
  await tx.delete(productMedia).where(eq(productMedia.productId,id));
  for(const [position,mediaId] of data.mediaIds.entries())await tx.insert(productMedia).values({productId:id,mediaId,altText:oldMedia.find(row=>row.mediaId===mediaId)?.altText??data.name,position});
  for(const mediaId of data.mediaIds)await tx.update(mediaAsset).set({state:data.status==='PUBLISHED'?'PUBLISHED':'ATTACHED'}).where(eq(mediaAsset.id,mediaId));
  for(const old of oldMedia)if(!data.mediaIds.includes(old.mediaId))await tx.update(mediaAsset).set({state:'PROCESSED'}).where(eq(mediaAsset.id,old.mediaId));
  await appendAudit(tx,{actorId:actor.id,action:data.id?'PRODUCT_UPDATE':'PRODUCT_CREATE',entityType:'product',entityId:id,metadata:{reasonCode:'CATALOG_EDIT',version,changedFields:['name','slug','description','materials','care','sku','priceMinor','fulfillmentMode','leadTime','categories','collections','media']}});
  return {id,version};
 });}catch(error){duplicate(error);}
}
async function setStatus(db:AppDb,actor:Actor,productId:string,expectedVersion:number,next:'PUBLISHED'|'ARCHIVED'){
 parseId(productId);parseVersion(expectedVersion);
 await withTransaction(db,async tx=>{
  await authorized(tx,actor);
  const [row]=await tx.select().from(product).where(eq(product.id,productId)).for('update');
  if(!row)throw new ServiceError('NOT_FOUND','Product not found.');
  if(row.version!==expectedVersion)conflict();
  if(next==='PUBLISHED' && row.status!=='DRAFT' || next==='ARCHIVED' && row.status==='ARCHIVED')invalid('status');
  if(next==='PUBLISHED'){
   const variants=await tx.select().from(productVariant).where(eq(productVariant.productId,productId));
   if(!variants.length||variants.some(v=>v.mode!=='SOURCED_ON_REQUEST'&&v.priceMinor===null||v.mode!=='READY_STOCK'&&!v.leadTime?.trim()))invalid('variants');
   const attached=await tx.select().from(productMedia).where(eq(productMedia.productId,productId));
   if(attached.length){const assets=await tx.select().from(mediaAsset).where(inArray(mediaAsset.id,attached.map(v=>v.mediaId))).for('update');if(assets.length!==attached.length||assets.some(v=>!v.processedKey||!['ATTACHED','PUBLISHED'].includes(v.state)))invalid('mediaIds');}
   for(const item of attached)await tx.update(mediaAsset).set({state:'PUBLISHED'}).where(eq(mediaAsset.id,item.mediaId));
  }
  await tx.update(product).set({status:next,version:row.version+1}).where(eq(product.id,productId));
  if(next==='ARCHIVED'){
   const attached=await tx.select().from(productMedia).where(eq(productMedia.productId,productId));
   for(const item of attached)await tx.update(mediaAsset).set({state:'ATTACHED'}).where(eq(mediaAsset.id,item.mediaId));
  }
  await appendAudit(tx,{actorId:actor.id,action:next==='PUBLISHED'?'PRODUCT_PUBLISH':'PRODUCT_ARCHIVE',entityType:'product',entityId:productId,metadata:{reasonCode:'CATALOG_EDIT',version:row.version+1,status:next}});
 });
}
export async function publishProduct(db:AppDb,actor:Actor,productId:string,expectedVersion:number):Promise<void>{await setStatus(db,actor,productId,expectedVersion,'PUBLISHED');}
export async function archiveProduct(db:AppDb,actor:Actor,productId:string,expectedVersion:number):Promise<void>{await setStatus(db,actor,productId,expectedVersion,'ARCHIVED');}
export async function saveTaxonomy(db:AppDb,actor:Actor,input:TaxonomyInput,expectedVersion?:number):Promise<{id:string}>{
 const data=parseTaxonomyInput(input);if(expectedVersion!==undefined)parseVersion(expectedVersion);if(Boolean(data.id)!==Boolean(expectedVersion))invalid('version');
 try{return await withTransaction(db,async tx=>{
  await authorized(tx,actor);
  const id=data.id??randomUUID();const table=data.kind==='category'?category:collection;
  let version=1;
  if(data.id){const [current]=await tx.select().from(table).where(eq(table.id,id)).for('update');if(!current)throw new ServiceError('NOT_FOUND','Taxonomy not found.');if(current.version!==expectedVersion)conflict();if(current.status==='ARCHIVED')invalid('status');version=current.version+1;}
  else if(data.status && data.status!=='DRAFT')invalid('status');
  if(data.kind==='category' && data.parentId){
   // Lock the chain and reject loops, including direct self-parenting.
   let cursor:string|null=data.parentId;const seen=new Set<string>([id]);
   while(cursor){if(seen.has(cursor))invalid('parentId');seen.add(cursor);const [parent]=await tx.select().from(category).where(eq(category.id,cursor)).for('update');if(!parent)invalid('parentId');cursor=parent.parentId;}
  }
  if(data.kind==='category'){
   if(data.id)await tx.update(category).set({name:data.name,slug:data.slug,parentId:data.parentId??null,status:data.status,version}).where(eq(category.id,id));
   else await tx.insert(category).values({id,name:data.name,slug:data.slug,parentId:data.parentId??null});
  }else{
   if(data.id)await tx.update(collection).set({name:data.name,slug:data.slug,status:data.status,version}).where(eq(collection.id,id));
   else await tx.insert(collection).values({id,name:data.name,slug:data.slug});
  }
  await appendAudit(tx,{actorId:actor.id,action:data.id?'TAXONOMY_UPDATE':'TAXONOMY_CREATE',entityType:data.kind,entityId:id,metadata:{reasonCode:'CATALOG_EDIT',version,changedFields:data.status?['name','slug','status']:['name','slug']}});
  return {id};
 });}catch(error){duplicate(error);}
}
