import { and, asc, desc, eq, inArray, lt, or } from 'drizzle-orm';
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
export const HISTORY_PAGE_SIZE = 25;
export async function listRequests(db: AppDb, actor: Actor, page = 1, status?: RequestStatus) {
  await authorize(db, actor);
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger((page - 1) * REQUEST_PAGE_SIZE)) throw new ServiceError('VALIDATION', 'Invalid request page.');
  if (status !== undefined && !REQUEST_STATUSES.includes(status)) throw new ServiceError('VALIDATION', 'Invalid request status.');
  const rows = await db.select({ id: orderRequest.id, reference: orderRequest.reference, contactName: orderRequest.contactName, status: orderRequest.status, version: orderRequest.version, createdAt: orderRequest.createdAt }).from(orderRequest).where(status ? eq(orderRequest.status, status) : undefined).orderBy(desc(orderRequest.createdAt), desc(orderRequest.id)).limit(REQUEST_PAGE_SIZE + 1).offset((page - 1) * REQUEST_PAGE_SIZE);
  return { rows: rows.slice(0, REQUEST_PAGE_SIZE), hasMore: rows.length > REQUEST_PAGE_SIZE };
}
type HistoryCursor = { quoteBefore?: number; eventBefore?: string };
function parseEventCursor(cursor?: string) {
  if (cursor === undefined) return null;
  const match = /^(\d+):([0-9a-f-]{36})$/.exec(cursor);
  if (!match || !Number.isSafeInteger(Number(match[1])) || Number(match[1]) < 1) throw new ServiceError('VALIDATION', 'Invalid event cursor.');
  return { version: Number(match[1]), id: parseId(match[2]) };
}
function page<T extends { id: string }, C extends string | number>(rows: T[], cursor: (row: T) => C) {
  const bounded = rows.slice(0, HISTORY_PAGE_SIZE);
  return { hasMore: rows.length > HISTORY_PAGE_SIZE, nextCursor: rows.length > HISTORY_PAGE_SIZE ? cursor(bounded[bounded.length - 1]) : null };
}
export async function getRequestDetail(db: AppDb, actor: Actor, id: string, cursor: HistoryCursor = {}) {
  await authorize(db, actor); parseId(id);
  if (cursor.quoteBefore !== undefined && (!Number.isSafeInteger(cursor.quoteBefore) || cursor.quoteBefore < 1)) throw new ServiceError('VALIDATION', 'Invalid quote cursor.');
  const eventCursor = parseEventCursor(cursor.eventBefore);
  const [row] = await db.select({ id: orderRequest.id, reference: orderRequest.reference, contactName: orderRequest.contactName, email: orderRequest.email, phone: orderRequest.phone, state: orderRequest.state, pinCode: orderRequest.pinCode, note: orderRequest.note, status: orderRequest.status, version: orderRequest.version, merchandiseMinor: orderRequest.merchandiseMinor, createdAt: orderRequest.createdAt }).from(orderRequest).where(eq(orderRequest.id, id));
  if (!row) return null;
  const quoteFields = { id: requestQuote.id, version: requestQuote.version, merchandiseMinor: requestQuote.merchandiseMinor, shippingMinor: requestQuote.shippingMinor, taxMinor: requestQuote.taxMinor, totalMinor: requestQuote.totalMinor, notes: requestQuote.notes, createdAt: requestQuote.createdAt };
  const eventFields = { id: requestEvent.id, actorId: requestEvent.actorId, fromStatus: requestEvent.fromStatus, toStatus: requestEvent.toStatus, requestVersion: requestEvent.requestVersion, notes: requestEvent.notes, createdAt: requestEvent.createdAt };
  const [snapshot, quoteRows, eventRows, latestRows] = await Promise.all([
    db.select({ id: requestItem.id, productName: requestItem.productName, variantName: requestItem.variantName, sku: requestItem.sku, variantId: requestItem.variantId, quantity: requestItem.quantity, unitPriceMinor: requestItem.unitPriceMinor, fulfillmentMode: requestItem.fulfillmentMode, leadTime: requestItem.leadTime }).from(requestItem).where(eq(requestItem.requestId, id)).orderBy(asc(requestItem.id)),
    db.select(quoteFields).from(requestQuote).where(and(eq(requestQuote.requestId, id), cursor.quoteBefore === undefined ? undefined : lt(requestQuote.version, cursor.quoteBefore))).orderBy(desc(requestQuote.version)).limit(HISTORY_PAGE_SIZE + 1),
    db.select(eventFields).from(requestEvent).where(and(eq(requestEvent.requestId, id), eventCursor ? or(lt(requestEvent.requestVersion, eventCursor.version), and(eq(requestEvent.requestVersion, eventCursor.version), lt(requestEvent.id, eventCursor.id))) : undefined)).orderBy(desc(requestEvent.requestVersion), desc(requestEvent.id)).limit(HISTORY_PAGE_SIZE + 1),
    db.select(quoteFields).from(requestQuote).where(eq(requestQuote.requestId, id)).orderBy(desc(requestQuote.version)).limit(1),
  ]);
  const quotes = quoteRows.slice(0, HISTORY_PAGE_SIZE);
  const events = eventRows.slice(0, HISTORY_PAGE_SIZE);
  const latest = latestRows[0];
  const variantIds = snapshot.map(item => item.variantId);
  const quoteIds = [...new Set([...quotes.map(quote => quote.id), ...(latest ? [latest.id] : [])])];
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
  const pricesByQuote = new Map<string, typeof prices>();
  for (const price of prices) {
    const lines = pricesByQuote.get(price.quoteId) ?? [];
    lines.push(price);
    pricesByQuote.set(price.quoteId, lines);
  }
  const withItems = (quote: typeof latest) => quote ? { ...quote, items: pricesByQuote.get(quote.id) ?? [] } : null;
  return {
    ...row, items, latestQuote: withItems(latest), quotes: quotes.map(quote => ({ ...quote, items: pricesByQuote.get(quote.id) ?? [] })), events,
    quoteHistory: page(quoteRows, quote => quote.version),
    eventHistory: page(eventRows, event => `${event.requestVersion}:${event.id}`),
  };
}
