import {and,eq,inArray} from 'drizzle-orm';
import type {AppDb,AppTx} from '../../db/client';
import {product,productVariant,inventoryBalance,capacityBalance} from '../../db/schema';
import type {CartLine,CartReview,CartChange,ReviewedLine,ReviewSnapshotLine} from './types';
import {normalizeCart} from './validation';
const change=(variantId:string,kind:CartChange['kind'],message:string):CartChange=>({variantId,kind,message});
export function compareCartReviews(before:ReviewSnapshotLine[],after:ReviewedLine[]):CartChange[]{
 const existing=new Map(after.map(line=>[line.variantId,line]));const changes:CartChange[]=[];
 for(const previous of before){const current=existing.get(previous.variantId);
  if(!current){changes.push(change(previous.variantId,'UNAVAILABLE','This option is no longer available.'));continue;}
  if(previous.quantity!==current.quantity)changes.push(change(previous.variantId,'QUANTITY_CHANGED','Quantity changed; review again.'));
  if(previous.priceMinor!==current.priceMinor)changes.push(change(previous.variantId,'PRICE_CHANGED','The price changed; please accept the current price.'));
  if(previous.mode!==current.mode)changes.push(change(previous.variantId,'MODE_CHANGED','Fulfillment changed; please review again.'));
  if(previous.variantVersion!==current.variantVersion||previous.productVersion!==current.productVersion||previous.productId!==current.productId)changes.push(change(previous.variantId,'VERSION_CHANGED','This option changed; please review again.'));
 }
 return changes;
}
export async function reviewCart(db:AppDb|AppTx,lines:CartLine[]):Promise<CartReview>{
 const requested=normalizeCart(lines);if(!requested.length)return {lines:[],merchandiseSubtotalMinor:0,priceIndicative:false,changes:[]};
 const rows=await db.select({variantId:productVariant.id,productId:product.id,sku:productVariant.sku,productName:product.name,variantName:productVariant.name,priceMinor:productVariant.priceMinor,mode:productVariant.mode,variantVersion:productVariant.version,productVersion:product.version,stock:inventoryBalance.quantity,capacity:capacityBalance.quantity,leadTime:productVariant.leadTime,productLeadTime:product.leadTime}).from(productVariant).innerJoin(product,and(eq(product.id,productVariant.productId),eq(product.status,'PUBLISHED'))).leftJoin(inventoryBalance,eq(inventoryBalance.variantId,productVariant.id)).leftJoin(capacityBalance,eq(capacityBalance.variantId,productVariant.id)).where(inArray(productVariant.id,requested.map(line=>line.variantId)));
 const byId=new Map(rows.map(row=>[row.variantId,row]));const reviewed:ReviewedLine[]=[];const changes:CartChange[]=[];let subtotal:number|null=0;let priceIndicative=false;
 for(const item of requested){const row=byId.get(item.variantId);if(!row){changes.push(change(item.variantId,'UNAVAILABLE','This option is no longer available.'));subtotal=null;continue;}
  const available=row.mode==='SOURCED_ON_REQUEST'||row.mode==='READY_STOCK'&&row.stock!==null&&row.stock>=item.quantity||row.mode==='MADE_TO_ORDER'&&row.capacity!==null&&row.capacity>=item.quantity&&Boolean(row.leadTime?.trim()||row.productLeadTime?.trim());
  if(!available){changes.push(change(item.variantId,'UNAVAILABLE','Requested quantity is currently unavailable.'));subtotal=null;}
  const {variantId,productId,sku,productName,variantName,priceMinor,mode,variantVersion,productVersion}=row;
  reviewed.push({variantId,productId,sku,productName,variantName,quantity:item.quantity,priceMinor,mode,variantVersion,productVersion});
  if(priceMinor===null)subtotal=null;else if(subtotal!==null)subtotal+=priceMinor*item.quantity;
  if(mode==='SOURCED_ON_REQUEST')priceIndicative=true;
 }
 return {lines:reviewed,merchandiseSubtotalMinor:subtotal,priceIndicative,changes};
}
