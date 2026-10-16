import {randomUUID} from 'node:crypto';
import {eq,and,inArray,desc} from 'drizzle-orm';
import type {AppDb} from '../../db/client';
import {orderRequest,requestItem,requestEvent,contentPage,policyPublication,productVariant,product,inventoryBalance,capacityBalance,customerUser} from '../../db/schema';
import {ServiceError} from '../../lib/errors';
import {limitAction} from '../../lib/security/rate-limit';
import {reviewCart,compareCartReviews} from '../cart/review';
import {verifyCartReview} from '../cart/review-token';
import {parseRequestInput} from './validation';
import {fingerprintSubmission,scopedHash} from './idempotency';
import type {SubmitRequestInput,RequestReceipt} from './types';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const conflict=()=>new ServiceError('CONFLICT','This submission key was already used for different details.');
function codeOf(error:unknown):string|undefined{if(!error||typeof error!=='object')return undefined;const e=error as {code?:string;cause?:{code?:string}};return e.code??e.cause?.code;}
export async function submitRequest(db:AppDb,visitorId:string,value:SubmitRequestInput,options?:{ipHash?:string;customer?:{id:string;email:string}}):Promise<RequestReceipt>{
 if(!uuid.test(visitorId))throw new ServiceError('CART_CHANGED','Visitor session changed');
 const input=parseRequestInput(value);
 const submissionKey=scopedHash('request-key',`${visitorId}:${input.idempotencyKey}`);
 const fingerprint=fingerprintSubmission(input);
 // A committed replay is resolved before token expiry, rate limits, stock and policy checks.
 const existing=async():Promise<RequestReceipt|null>=>{
  const [row]=await db.select({reference:orderRequest.reference,fingerprint:orderRequest.fingerprint,customerId:orderRequest.customerId}).from(orderRequest).where(eq(orderRequest.submissionKey,submissionKey));
  if(!row)return null;
  if(row.fingerprint!==fingerprint||row.customerId!==(options?.customer?.id??null))throw conflict();
  return {reference:row.reference,status:'AWAITING_REVIEW'};
 };
 const previous=await existing();if(previous)return previous;
 const snapshot=verifyCartReview(input.reviewToken,visitorId,Date.now());
 if(snapshot.length!==input.lines.length||snapshot.some(line=>!input.lines.some(item=>item.variantId===line.variantId&&item.quantity===line.quantity)))throw new ServiceError('CART_CHANGED','Review does not match cart');
 for(let attempt=0;attempt<4;attempt++){
  try{
   return await db.transaction(async tx=>{
    const id=randomUUID(),reference=`CC-${randomUUID()}`;
    const {contact}=input;
    let ownedCreatedAt:Date|undefined;
    if(options?.customer){
     const [owner]=await tx.select({id:customerUser.id}).from(customerUser).where(and(eq(customerUser.id,options.customer.id),eq(customerUser.email,options.customer.email),eq(customerUser.emailVerified,true),eq(customerUser.active,true))).for('update');
     if(!owner)throw new ServiceError('UNAUTHENTICATED','Customer session changed');
     if(contact.email.toLowerCase()!==options.customer.email.toLowerCase())throw new ServiceError('VALIDATION','Verified email required');
     const [latest]=await tx.select({createdAt:orderRequest.createdAt}).from(orderRequest).where(eq(orderRequest.customerId,owner.id)).orderBy(desc(orderRequest.createdAt)).limit(1);
     const now=Date.now();ownedCreatedAt=new Date(Math.max(now,(latest?.createdAt.getTime()??0)+1));
    }
    // Claim the unique visitor-scoped key inside the transaction; an aborted write releases it.
    await tx.insert(orderRequest).values({id,reference,submissionKey,fingerprint,customerId:options?.customer?.id??null,...(ownedCreatedAt?{createdAt:ownedCreatedAt}:{}),contactName:contact.name,email:contact.email,phone:contact.phone,state:contact.stateCode,pinCode:contact.pinCode,note:contact.note??null,policyVersion:input.policyVersion,merchandiseMinor:null});
    // Lock the catalog and availability before the first consistent read in
    // REPEATABLE READ; a concurrent adjustment must finish before revalidation.
    const variantIds=input.lines.map(line=>line.variantId).sort();
    const lockedVariants=await tx.select({productId:productVariant.productId}).from(productVariant).where(inArray(productVariant.id,variantIds)).orderBy(productVariant.id).for('share');
    const productIds=[...new Set(lockedVariants.map(row=>row.productId))].sort();
    if(productIds.length)await tx.select({id:product.id}).from(product).where(inArray(product.id,productIds)).orderBy(product.id).for('share');
    await tx.select({variantId:inventoryBalance.variantId}).from(inventoryBalance).where(inArray(inventoryBalance.variantId,variantIds)).orderBy(inventoryBalance.variantId).for('share');
    await tx.select({variantId:capacityBalance.variantId}).from(capacityBalance).where(inArray(capacityBalance.variantId,variantIds)).orderBy(capacityBalance.variantId).for('share');
    const [policy]=await tx.select({version:contentPage.version,status:contentPage.status,title:contentPage.title,body:contentPage.body}).from(contentPage).where(eq(contentPage.slug,'privacy')).for('share');
    if(!policy||policy.status!=='PUBLISHED'||!policy.body.trim())throw new ServiceError('CONFIGURATION','Published privacy policy is missing');
    if(policy.version!==input.policyVersion)throw new ServiceError('CART_CHANGED','Policy changed');
    const [publication]=await tx.select().from(policyPublication).where(and(eq(policyPublication.slug,'privacy'),eq(policyPublication.version,input.policyVersion))).limit(1);
    if(!publication||publication.provenance!=='CAPTURED'||publication.title!==policy.title||publication.body!==policy.body)throw new ServiceError('CONFIGURATION','Published privacy policy lacks a verified snapshot');
    await tx.update(orderRequest).set({policySnapshotId:publication.id}).where(eq(orderRequest.id,id));
    const current=await reviewCart(tx,input.lines);
    if(current.changes.length||current.lines.length!==snapshot.length||compareCartReviews(snapshot,current.lines).length)throw new ServiceError('CART_CHANGED','Review changed');
    const now=new Date();
    await limitAction(tx,{scope:'request-visitor',keyHash:scopedHash('visitor',visitorId),max:5,windowSeconds:900},now);
    if(options?.ipHash)await limitAction(tx,{scope:'request-ip',keyHash:options.ipHash,max:50,windowSeconds:900},now);
    const variants=await tx.select({id:productVariant.id,leadTime:productVariant.leadTime,productLeadTime:product.leadTime}).from(productVariant).innerJoin(product,eq(product.id,productVariant.productId)).where(inArray(productVariant.id,variantIds));
    const leadTimes=new Map(variants.map(row=>[row.id,row.leadTime??row.productLeadTime]));
    await tx.update(orderRequest).set({merchandiseMinor:current.merchandiseSubtotalMinor}).where(eq(orderRequest.id,id));
    await tx.insert(requestItem).values(current.lines.map(line=>({id:randomUUID(),requestId:id,productId:line.productId,variantId:line.variantId,productName:line.productName,variantName:line.variantName,sku:line.sku,quantity:line.quantity,unitPriceMinor:line.priceMinor,fulfillmentMode:line.mode,leadTime:leadTimes.get(line.variantId)??null})));
    await tx.insert(requestEvent).values({id:randomUUID(),requestId:id,fromStatus:null,toStatus:'AWAITING_REVIEW',requestVersion:1});
    return {reference,status:'AWAITING_REVIEW'};
   });
  }catch(error){
   if(codeOf(error)==='ER_DUP_ENTRY'){const winner=await existing();if(winner)return winner;}
   if(['ER_LOCK_DEADLOCK','ER_LOCK_WAIT_TIMEOUT','ER_DUP_ENTRY'].includes(codeOf(error)??'')&&attempt<3)continue;
   throw error;
  }
 }
 throw new ServiceError('INTERNAL','Submission contention');
}
