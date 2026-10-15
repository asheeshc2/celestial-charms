import { asc, desc, eq, inArray } from 'drizzle-orm';
import type { AppDb } from '../../db/client';
import { capacityBalance, inventoryBalance, orderRequest, product, productVariant, quoteItem, requestEvent, requestItem, requestQuote, userRole } from '../../db/schema';
import { ServiceError } from '../../lib/errors';
import { assertPermission } from '../auth/permissions';
import { parseId } from '../catalog/validation';
import { getAvailability } from '../inventory/availability';
import { REQUEST_STATUSES, type Actor, type RequestStatus } from '../shared/types';

async function authorize(db: AppDb, actor: Actor) {
  assertPermission(actor, 'requests.read');
  const roles = await db.select({ role: userRole.roleName }).from(userRole).where(eq(userRole.userId, actor.id));
  assertPermission({ id: actor.id, roles: roles.map(row => row.role) }, 'requests.read');
}
export const REQUEST_PAGE_SIZE = 25;
export async function listRequests(db: AppDb, actor: Actor, page = 1, status?: RequestStatus) {
  await authorize(db, actor);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger((page - 1) * REQUEST_PAGE_SIZE)) throw new ServiceError('VALIDATION', 'Invalid request page.');
  if (status !== undefined && !REQUEST_STATUSES.includes(status)) throw new ServiceError('VALIDATION', 'Invalid request status.');
  const rows = await db.select({ id: orderRequest.id, reference: orderRequest.reference, contactName: orderRequest.contactName, status: orderRequest.status, version: orderRequest.version, createdAt: orderRequest.createdAt }).from(orderRequest).where(status ? eq(orderRequest.status, status) : undefined).orderBy(desc(orderRequest.createdAt), desc(orderRequest.id)).limit(REQUEST_PAGE_SIZE + 1).offset((page - 1) * REQUEST_PAGE_SIZE);
  return { rows: rows.slice(0, REQUEST_PAGE_SIZE), hasMore: rows.length > REQUEST_PAGE_SIZE };
}
export async function getRequestDetail(db: AppDb, actor: Actor, id: string) {
  await authorize(db, actor); parseId(id);
  const [row] = await db.select({ id: orderRequest.id, reference: orderRequest.reference, contactName: orderRequest.contactName, email: orderRequest.email, phone: orderRequest.phone, state: orderRequest.state, pinCode: orderRequest.pinCode, note: orderRequest.note, status: orderRequest.status, version: orderRequest.version, merchandiseMinor: orderRequest.merchandiseMinor, createdAt: orderRequest.createdAt }).from(orderRequest).where(eq(orderRequest.id, id));
  if (!row) return null;
  const [snapshot, quotes, events] = await Promise.all([
    db.select({ id: requestItem.id, productName: requestItem.productName, variantName: requestItem.variantName, sku: requestItem.sku, variantId: requestItem.variantId, quantity: requestItem.quantity, unitPriceMinor: requestItem.unitPriceMinor, fulfillmentMode: requestItem.fulfillmentMode, leadTime: requestItem.leadTime }).from(requestItem).where(eq(requestItem.requestId, id)).orderBy(asc(requestItem.id)),
    db.select({ id: requestQuote.id, version: requestQuote.version, merchandiseMinor: requestQuote.merchandiseMinor, shippingMinor: requestQuote.shippingMinor, taxMinor: requestQuote.taxMinor, totalMinor: requestQuote.totalMinor, notes: requestQuote.notes, createdAt: requestQuote.createdAt }).from(requestQuote).where(eq(requestQuote.requestId, id)).orderBy(desc(requestQuote.version)),
    db.select({ id: requestEvent.id, actorId: requestEvent.actorId, fromStatus: requestEvent.fromStatus, toStatus: requestEvent.toStatus, requestVersion: requestEvent.requestVersion, notes: requestEvent.notes, createdAt: requestEvent.createdAt }).from(requestEvent).where(eq(requestEvent.requestId, id)).orderBy(asc(requestEvent.requestVersion), asc(requestEvent.id)),
  ]);
  const variantIds = snapshot.map(item => item.variantId);
  const quoteIds = quotes.map(quote => quote.id);
  const [variants, stock, capacity, prices] = await Promise.all([
    variantIds.length ? db.select({ id: productVariant.id, mode: productVariant.mode, leadTime: productVariant.leadTime, priceMinor: productVariant.priceMinor, productStatus: product.status }).from(productVariant).innerJoin(product, eq(product.id, productVariant.productId)).where(inArray(productVariant.id, variantIds)) : [],
    variantIds.length ? db.select().from(inventoryBalance).where(inArray(inventoryBalance.variantId, variantIds)) : [],
    variantIds.length ? db.select().from(capacityBalance).where(inArray(capacityBalance.variantId, variantIds)) : [],
    quoteIds.length ? db.select({ quoteId: quoteItem.quoteId, requestItemId: quoteItem.requestItemId, quantity: quoteItem.quantity, unitPriceMinor: quoteItem.unitPriceMinor }).from(quoteItem).where(inArray(quoteItem.quoteId, quoteIds)) : [],
  ]);
  const items = snapshot.map(item => {
    const variant = variants.find(v => v.id === item.variantId);
    const balance = variant?.mode === 'READY_STOCK' ? stock.find(s => s.variantId === item.variantId) : capacity.find(c => c.variantId === item.variantId);
    const kind = variant?.mode === 'READY_STOCK' ? 'STOCK' : variant?.mode === 'MADE_TO_ORDER' ? 'CAPACITY' : null;
    const availability = variant ? getAvailability(variant, kind && balance ? { kind, quantity: balance.quantity } : null) : { requestable: false, quantity: null, label: 'Option no longer exists' };
    return { ...item, currentPriceMinor: variant?.priceMinor ?? null, availability: variant?.productStatus === 'PUBLISHED' ? availability : { requestable: false, quantity: availability.quantity, label: 'Product is not published' } };
  });
  return { ...row, items, quotes: quotes.map(quote => ({ ...quote, items: prices.filter(price => price.quoteId === quote.id) })), events };
}
