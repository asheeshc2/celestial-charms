import {and,desc,eq,lt,or} from 'drizzle-orm';
import type {AppDb} from '../../db/client';
import {orderRequest,requestItem} from '../../db/schema';
import {ServiceError} from '../../lib/errors';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const LIMIT=20;
type Cursor={customerId:string;createdAt:string;id:string};
function decode(cursor:string,customerId:string):Cursor{
 if(cursor.length>512||!(/^[A-Za-z0-9_-]+$/).test(cursor))throw new ServiceError('VALIDATION','Invalid cursor');
 try{const value=JSON.parse(Buffer.from(cursor,'base64url').toString('utf8')) as Cursor;
  if(value.customerId!==customerId||!uuid.test(value.id)||typeof value.createdAt!=='string'||!Number.isFinite(Date.parse(value.createdAt))||new Date(value.createdAt).toISOString()!==value.createdAt)throw Error('cursor');
  return value;
 }catch{throw new ServiceError('VALIDATION','Invalid cursor');}
}
const summary={id:orderRequest.id,reference:orderRequest.reference,status:orderRequest.status,createdAt:orderRequest.createdAt};
export async function listCustomerRequests(db:AppDb,customerId:string,cursor?:string){
 const marker=cursor===undefined?null:decode(cursor,customerId);
 if(marker){const [anchor]=await db.select({createdAt:orderRequest.createdAt}).from(orderRequest).where(and(eq(orderRequest.id,marker.id),eq(orderRequest.customerId,customerId))).limit(1);if(!anchor||anchor.createdAt.toISOString()!==marker.createdAt)throw new ServiceError('VALIDATION','Unknown cursor');}
 const rows=await db.select(summary).from(orderRequest).where(and(eq(orderRequest.customerId,customerId),marker?or(lt(orderRequest.createdAt,new Date(marker.createdAt)),and(eq(orderRequest.createdAt,new Date(marker.createdAt)),lt(orderRequest.id,marker.id))):undefined)).orderBy(desc(orderRequest.createdAt),desc(orderRequest.id)).limit(LIMIT+1);
 const requests=rows.slice(0,LIMIT);
 const last=requests.at(-1);
 return {requests,nextCursor:rows.length>LIMIT&&last?Buffer.from(JSON.stringify({customerId,createdAt:last.createdAt.toISOString(),id:last.id})).toString('base64url'):null};
}
export async function getCustomerRequest(db:AppDb,customerId:string,id:string){
 if(!uuid.test(id))return null;
 const [row]=await db.select({id:orderRequest.id,reference:orderRequest.reference,status:orderRequest.status,createdAt:orderRequest.createdAt,contactName:orderRequest.contactName,email:orderRequest.email,phone:orderRequest.phone,state:orderRequest.state,pinCode:orderRequest.pinCode,note:orderRequest.note,policyVersion:orderRequest.policyVersion}).from(orderRequest).where(and(eq(orderRequest.id,id),eq(orderRequest.customerId,customerId))).limit(1);
 if(!row)return null;
 const items=await db.select({productName:requestItem.productName,variantName:requestItem.variantName,sku:requestItem.sku,quantity:requestItem.quantity,unitPriceMinor:requestItem.unitPriceMinor,fulfillmentMode:requestItem.fulfillmentMode,leadTime:requestItem.leadTime}).from(requestItem).where(eq(requestItem.requestId,id)).orderBy(desc(requestItem.id));
 return {id:row.id,reference:row.reference,status:row.status,createdAt:row.createdAt,policyVersion:row.policyVersion,contact:{name:row.contactName,email:row.email,phone:row.phone,stateCode:row.state,pinCode:row.pinCode,note:row.note},items};
}
