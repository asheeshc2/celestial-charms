import { randomUUID } from 'node:crypto';
import { desc, eq } from 'drizzle-orm';
import type { AppDb } from '../../db/client';
import { orderRequest, quoteItem, requestEvent, requestItem, requestQuote } from '../../db/schema';
import { appendAudit, withTransaction } from '../../db/transaction';
import { assertPermission } from '../auth/permissions';
import type { Actor } from '../shared/types';
import { authorizeReview, conflict, invalid, lockRequest, validateNote } from './review';

export type QuoteInput = { lines: { requestItemId: string; unitPriceMinor: number; quantity: number }[]; shippingMinor: number | null; taxMinor: number | null; taxReviewed: boolean; note?: string };
export type QuoteTotals = { merchandiseMinor: number; shippingMinor: number | null; taxMinor: number | null; knownTotalMinor: number; finalTotalMinor: number | null; currency: 'INR' };
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function amount(value: unknown, max: number, field: string): asserts value is number {
  if (!Number.isSafeInteger(value) || (value as number) < 0 || (value as number) > max) invalid(field);
}
export function calculateQuoteTotals(quote: QuoteInput): QuoteTotals {
  if (!quote || !Array.isArray(quote.lines) || !quote.lines.length || quote.lines.length > 50) invalid('lines');
  const ids = new Set<string>();
  let merchandiseMinor = 0;
  for (const line of quote.lines) {
    if (!line || typeof line.requestItemId !== 'string' || !line.requestItemId || ids.has(line.requestItemId)) invalid('lines');
    ids.add(line.requestItemId);
    amount(line.quantity, 99, 'lines');
    if (line.quantity < 1) invalid('lines');
    amount(line.unitPriceMinor, 1_000_000_000, 'lines');
    merchandiseMinor += line.quantity * line.unitPriceMinor;
    if (!Number.isSafeInteger(merchandiseMinor)) invalid('lines');
  }
  if (quote.shippingMinor !== null) amount(quote.shippingMinor, Number.MAX_SAFE_INTEGER, 'shippingMinor');
  if (typeof quote.taxReviewed !== 'boolean') invalid('taxReviewed');
  if (quote.taxReviewed) amount(quote.taxMinor, Number.MAX_SAFE_INTEGER, 'taxMinor');
  else if (quote.taxMinor !== null) invalid('taxMinor');
  const knownTotalMinor = merchandiseMinor + (quote.shippingMinor ?? 0) + (quote.taxMinor ?? 0);
  if (!Number.isSafeInteger(knownTotalMinor)) invalid('lines');
  return { merchandiseMinor, shippingMinor: quote.shippingMinor, taxMinor: quote.taxMinor, knownTotalMinor, finalTotalMinor: quote.shippingMinor !== null && quote.taxReviewed ? knownTotalMinor : null, currency: 'INR' };
}
export async function saveQuote(db: AppDb, actor: Actor, input: { requestId: string; expectedVersion: number; quote: QuoteInput }): Promise<{ quoteVersion: number; requestVersion: number; totals: QuoteTotals }> {
  assertPermission(actor, 'requests.write');
  const totals = calculateQuoteTotals(input.quote);
  const note = validateNote(input.quote.note);
  if (input.quote.lines.some(line => !uuid.test(line.requestItemId))) invalid('lines');
  return withTransaction(db, async tx => {
    await authorizeReview(tx, actor, 'requests.write');
    const row = await lockRequest(tx, input.requestId, input.expectedVersion);
    if (row.status !== 'IN_REVIEW' && row.status !== 'QUOTED') invalid('status');
    const items = await tx.select({ id: requestItem.id, quantity: requestItem.quantity }).from(requestItem).where(eq(requestItem.requestId, row.id));
    if (items.length !== input.quote.lines.length || items.some(item => !input.quote.lines.some(line => line.requestItemId === item.id && line.quantity === item.quantity))) invalid('lines');
    const [previous] = await tx.select({ version: requestQuote.version }).from(requestQuote).where(eq(requestQuote.requestId, row.id)).orderBy(desc(requestQuote.version)).limit(1);
    const quoteVersion = (previous?.version ?? 0) + 1, requestVersion = row.version + 1;
    if (!Number.isSafeInteger(quoteVersion) || quoteVersion >= 2_147_483_647) conflict();
    const quoteId = randomUUID();
    await tx.update(orderRequest).set({ version: requestVersion }).where(eq(orderRequest.id, row.id));
    await tx.insert(requestQuote).values({ id: quoteId, requestId: row.id, version: quoteVersion, actorId: actor.id, merchandiseMinor: totals.merchandiseMinor, shippingMinor: totals.shippingMinor, taxMinor: totals.taxMinor, totalMinor: totals.finalTotalMinor, notes: note });
    await tx.insert(quoteItem).values(input.quote.lines.map(line => ({ id: randomUUID(), quoteId, requestItemId: line.requestItemId, quantity: line.quantity, unitPriceMinor: line.unitPriceMinor })));
    await tx.insert(requestEvent).values({ id: randomUUID(), requestId: row.id, actorId: actor.id, fromStatus: row.status, toStatus: row.status, requestVersion, notes: note });
    await appendAudit(tx, { actorId: actor.id, action: 'REQUEST_QUOTE', entityType: 'order_request', entityId: row.id, metadata: { reasonCode: 'REQUEST_REVIEW', version: requestVersion, changedFields: ['priceMinor', 'shippingMinor', 'taxMinor'] } });
    return { quoteVersion, requestVersion, totals };
  });
}
