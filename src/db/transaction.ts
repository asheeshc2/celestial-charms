import { randomUUID } from 'node:crypto';
import type { AppDb, AppTx } from './client';
import { auditEvent, type AuditMetadata } from './schema/security';
import { ServiceError } from '../lib/errors';
import { FULFILLMENT_MODES, REQUEST_STATUSES } from '../modules/shared/types';
export async function withTransaction<T>(db: AppDb, work: (tx: AppTx) => Promise<T>): Promise<T> { return db.transaction(work); }
const fields = new Set(['name','slug','description','materials','care','safety','status','fulfillmentMode','leadTime','sku','priceMinor','quantity','capacity','media','categories','collections','shippingMinor','taxMinor','version','smtpHost','smtpPort','smtpTlsMode','smtpUsername','smtpSenderAddress','smtpSenderName','smtpPassword']);
const reasons = new Set(['MANUAL_ADJUSTMENT','CATALOG_EDIT','REQUEST_REVIEW','OWNER_REOPEN','SETTINGS_CHANGE','STAFF_CHANGE','TEST']);
function safeMetadata(metadata: AuditMetadata | undefined): AuditMetadata | undefined {
 if(metadata===undefined) return undefined;
 const fail=():never=>{throw new ServiceError('VALIDATION','Invalid audit metadata.');};
 if(!metadata || typeof metadata!=='object' || Array.isArray(metadata)) fail();
 for(const [key,value] of Object.entries(metadata)) {
  switch(key) {
   case 'changedFields': if(!Array.isArray(value)||value.length>fields.size||value.some(v=>!fields.has(v))) fail(); break;
   case 'reasonCode': if(typeof value!=='string'||!reasons.has(value)) fail(); break;
   case 'fulfillmentMode': if(!FULFILLMENT_MODES.includes(value as never)) fail(); break;
   case 'status': if(!REQUEST_STATUSES.includes(value as never)&&!['DRAFT','PUBLISHED','ARCHIVED'].includes(value as string)) fail(); break;
   case 'version': if(!Number.isSafeInteger(value)||Number(value)<1) fail(); break;
   case 'beforeQuantity': case 'afterQuantity': if(!Number.isSafeInteger(value)||Number(value)<0||Number(value)>1_000_000) fail(); break;
   case 'delta': if(!Number.isSafeInteger(value)||Math.abs(Number(value))>1_000_000) fail(); break;
   default: fail();
  }
 }
 return metadata;
}
export async function appendAudit(tx: AppTx, input: {actorId:string; action:string; entityType:string; entityId:string; metadata?: AuditMetadata}): Promise<void> {
 const metadata=safeMetadata(input.metadata);
 await tx.insert(auditEvent).values({id:randomUUID(),actorId:input.actorId,action:input.action,entityType:input.entityType,entityId:input.entityId,metadata});
}
