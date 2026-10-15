import {eq,sql,desc} from 'drizzle-orm';
import type {AppDb} from '../../db/client';
import {product,inventoryBalance,capacityBalance,productVariant,orderRequest,auditEvent,userRole} from '../../db/schema';
import {assertPermission,can,type Permission} from '../auth/permissions';
import type {Actor} from '../shared/types';
import {REQUEST_STATUSES} from '../shared/types';
import {ServiceError} from '../../lib/errors';
async function allowed(db:AppDb,actor:Actor,permission:Permission){assertPermission(actor,permission);const roles=await db.select({name:userRole.roleName}).from(userRole).where(eq(userRole.userId,actor.id));assertPermission({id:actor.id,roles:roles.map(r=>r.name)},permission);}
export async function getDashboardCounts(db:AppDb,actor:Actor):Promise<{publishedProducts?:number;lowStock?:number;lowCapacity?:number;requestCounts?:Record<string,number>}>{
 const result:{publishedProducts?:number;lowStock?:number;lowCapacity?:number;requestCounts?:Record<string,number>}={};
 if(can(actor,'catalog.read')){await allowed(db,actor,'catalog.read');const [{count}]=await db.select({count:sql<number>`count(*)`}).from(product).where(eq(product.status,'PUBLISHED'));result.publishedProducts=Number(count);}
 if(can(actor,'inventory.read')){await allowed(db,actor,'inventory.read');const [stock,capacity]=await Promise.all([
  db.select({count:sql<number>`count(*)`}).from(inventoryBalance).innerJoin(productVariant,eq(productVariant.id,inventoryBalance.variantId)).innerJoin(product,eq(product.id,productVariant.productId)).where(sql`${product.status}='PUBLISHED' AND ${productVariant.mode}='READY_STOCK' AND ${inventoryBalance.quantity}<=2`),
  db.select({count:sql<number>`count(*)`}).from(capacityBalance).innerJoin(productVariant,eq(productVariant.id,capacityBalance.variantId)).innerJoin(product,eq(product.id,productVariant.productId)).where(sql`${product.status}='PUBLISHED' AND ${productVariant.mode}='MADE_TO_ORDER' AND ${capacityBalance.quantity}<=2`)]);
  result.lowStock=Number(stock[0].count);result.lowCapacity=Number(capacity[0].count);
 }
 if(can(actor,'requests.read')){await allowed(db,actor,'requests.read');const rows=await db.select({status:orderRequest.status,count:sql<number>`count(*)`}).from(orderRequest).groupBy(orderRequest.status);result.requestCounts=Object.fromEntries(REQUEST_STATUSES.map(status=>[status,Number(rows.find(row=>row.status===status)?.count??0)]));}
 return result;
}
export const AUDIT_PAGE_SIZE=25;
export async function listAuditEvents(db:AppDb,actor:Actor,page=1){
 await allowed(db,actor,'audit.read');if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger((page-1)*AUDIT_PAGE_SIZE))throw new ServiceError('VALIDATION','Invalid audit page.');
 const rows=await db.select({id:auditEvent.id,action:auditEvent.action,entityType:auditEvent.entityType,createdAt:auditEvent.createdAt,metadata:auditEvent.metadata}).from(auditEvent).orderBy(desc(auditEvent.createdAt),desc(auditEvent.id)).limit(AUDIT_PAGE_SIZE+1).offset((page-1)*AUDIT_PAGE_SIZE);
 // Metadata is field-name/enum/number allowlisted in appendAudit. Never return entity ids or contact data.
 return {rows:rows.slice(0,AUDIT_PAGE_SIZE),hasMore:rows.length>AUDIT_PAGE_SIZE};
}
