import { beforeAll, beforeEach, afterAll, it, expect } from 'vitest';
import { randomUUID } from 'node:crypto';
import { eq, sql } from 'drizzle-orm';
import type { AppDb } from '../../src/db/client';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import { seedActor, seedCatalog } from '../helpers/fixtures';
import { orderRequest, requestItem, requestEvent, requestQuote, quoteItem, auditEvent, productVariant, inventoryBalance, userRole } from '../../src/db/schema';
import { transitionRequest, reopenRequest } from '../../src/modules/requests/review';
import { saveQuote } from '../../src/modules/requests/quotes';
import { getRequestDetail, listRequests } from '../../src/modules/requests/admin-queries';

let db: AppDb;
beforeAll(async () => { db = await getTestDb(); });
beforeEach(async () => { await resetTestDatabase(db); });
afterAll(async () => { await resetTestDatabase(db); await db.$client.end(); });
async function fixture() {
  const actor = await seedActor(db, ['REQUEST_MANAGER']);
  const owner = await seedActor(db, ['OWNER']);
  const catalog = await seedActor(db, ['CATALOG_MANAGER']);
  const product = await seedCatalog(db, { status: 'PUBLISHED', quantity: 5, priceMinor: 12345 });
  const id = randomUUID(), itemId = randomUUID();
  await db.insert(orderRequest).values({ id, reference: `CC-${id}`, submissionKey: id, fingerprint: id, contactName: 'Private Buyer', email: 'private@example.test', phone: '9999999999', state: 'KA', pinCode: '560001', policyVersion: 'test', note: 'Confidential note', merchandiseMinor: 12345 });
  await db.insert(requestItem).values({ id: itemId, requestId: id, productId: product.productId, variantId: product.variantId, productName: 'Snapshot product', variantName: 'Snapshot variant', sku: 'SNAPSHOT', quantity: 1, unitPriceMinor: 12345, fulfillmentMode: 'READY_STOCK' });
  return { actor, owner, catalog, id, itemId, product, quote: { lines: [{ requestItemId: itemId, quantity: 1, unitPriceMinor: 12345 }], shippingMinor: null, taxMinor: null, taxReviewed: false } };
}
const fails = (work: () => Promise<unknown>, code: string) => expect(work()).rejects.toMatchObject({ code });
it('requires live role and keeps contacts unavailable to catalog staff', async () => {
  const f = await fixture();
  await fails(() => getRequestDetail(db, f.catalog, f.id), 'FORBIDDEN');
  await fails(() => listRequests(db, f.catalog, 1), 'FORBIDDEN');
  await db.delete(userRole).where(eq(userRole.userId, f.actor.id));
  await fails(() => getRequestDetail(db, f.actor, f.id), 'FORBIDDEN');
  await fails(() => transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 1, to: 'IN_REVIEW' }), 'FORBIDDEN');
  expect(await getRequestDetail(db, f.owner, randomUUID())).toBeNull();
});
it('queue pages and filters do not truncate older requests; detail shows snapshot and current availability', async () => {
  const f = await fixture();
  await db.insert(orderRequest).values(Array.from({ length: 51 }, (_, n) => ({ id: randomUUID(), reference: `CC-extra-${n}`, submissionKey: `extra-${n}`, fingerprint: `finger-${n}`, contactName: 'Private Buyer', email: 'private@example.test', phone: '9999999999', state: 'KA', pinCode: '560001', policyVersion: 'test' })));
  const first = await listRequests(db, f.actor, 1);
  expect(first.rows).toHaveLength(25); expect(first.hasMore).toBe(true);
  expect((await listRequests(db, f.actor, 3)).rows).toHaveLength(2);
  expect((await listRequests(db, f.actor, 1, 'QUOTED')).rows).toHaveLength(0);
  await db.update(productVariant).set({ priceMinor: 99999 }).where(eq(productVariant.id, f.product.variantId));
  await db.update(inventoryBalance).set({ quantity: 0 }).where(eq(inventoryBalance.variantId, f.product.variantId));
  const detail = await getRequestDetail(db, f.actor, f.id);
  expect(detail).toMatchObject({ email: 'private@example.test', note: 'Confidential note', items: [{ unitPriceMinor: 12345, currentPriceMinor: 99999, availability: { requestable: false } }] });
});
it('quotes preserve historical line prices, unknown totals, and a coherent event and audit trail', async () => {
  const f = await fixture();
  await transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 1, to: 'IN_REVIEW', note: 'Starting review' });
  await fails(() => transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 2, to: 'QUOTED' }), 'VALIDATION');
  const first = await saveQuote(db, f.actor, { requestId: f.id, expectedVersion: 2, quote: f.quote });
  expect(first).toMatchObject({ quoteVersion: 1, requestVersion: 3, totals: { finalTotalMinor: null, merchandiseMinor: 12345 } });
  await db.update(productVariant).set({ priceMinor: 99999 }).where(eq(productVariant.id, f.product.variantId));
  await transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 3, to: 'QUOTED' });
  const second = await saveQuote(db, f.actor, { requestId: f.id, expectedVersion: 4, quote: { ...f.quote, lines: [{ requestItemId: f.itemId, quantity: 1, unitPriceMinor: 15000 }], shippingMinor: 500, taxMinor: 1000, taxReviewed: true } });
  expect(second.totals.finalTotalMinor).toBe(16500);
  const history = await getRequestDetail(db, f.actor, f.id);
  expect(history?.quotes.map(q => q.items[0].unitPriceMinor)).toEqual([15000, 12345]);
  expect(history?.quotes.map(q => q.version)).toEqual([2, 1]);
  expect(history?.events.map(e => e.requestVersion)).toEqual([5, 4, 3, 2]);
  expect(await db.select().from(auditEvent)).toHaveLength(4);
  expect((await db.select().from(inventoryBalance))[0].quantity).toBe(5);
});
it('bounds quote and event history while every older version remains reachable and editor uses latest', async () => {
  const f = await fixture();
  await transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 1, to: 'IN_REVIEW' });
  for (let version = 1; version <= 57; version++) {
    await saveQuote(db, f.actor, { requestId: f.id, expectedVersion: version + 1, quote: { ...f.quote, lines: [{ requestItemId: f.itemId, quantity: 1, unitPriceMinor: version }], note: `revision ${version}` } });
  }
  const allQuotes: number[] = [], allEvents: number[] = [];
  let quoteBefore: number | undefined, eventBefore: string | undefined;
  for (let page = 0; page < 4; page++) {
    const detail = await getRequestDetail(db, f.actor, f.id, { quoteBefore, eventBefore });
    expect(detail).not.toBeNull();
    expect(detail!.quotes.length).toBeLessThanOrEqual(25);
    expect(detail!.events.length).toBeLessThanOrEqual(25);
    expect(detail!.latestQuote).toMatchObject({ version: page === 0 ? 57 : 58, items: [{ unitPriceMinor: page === 0 ? 57 : 58 }] });
    expect(detail!.quotes.every(q => q.items.length === 1)).toBe(true);
    allQuotes.push(...detail!.quotes.map(q => q.version));
    allEvents.push(...detail!.events.map(e => e.requestVersion));
    quoteBefore = detail!.quoteHistory.nextCursor ?? undefined;
    eventBefore = detail!.eventHistory.nextCursor ?? undefined;
    if (page === 0) await saveQuote(db, f.actor, { requestId: f.id, expectedVersion: 59, quote: { ...f.quote, lines: [{ requestItemId: f.itemId, quantity: 1, unitPriceMinor: 58 }] } });
    if (!detail!.quoteHistory.hasMore && !detail!.eventHistory.hasMore) break;
  }
  expect(allQuotes).toEqual(Array.from({ length: 57 }, (_, index) => 57 - index));
  expect(allEvents).toEqual(Array.from({ length: 58 }, (_, index) => 59 - index));
  await fails(() => getRequestDetail(db, f.catalog, f.id, { quoteBefore: 25 }), 'FORBIDDEN');
  await fails(() => getRequestDetail(db, f.actor, f.id, { eventBefore: 'invalid' }), 'VALIDATION');
});
it('rejects mismatched item, quantity, missing sourced price, invalid tax and stale version without partial writes', async () => {
  const f = await fixture();
  await transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 1, to: 'IN_REVIEW' });
  for (const quote of [
    { ...f.quote, lines: [{ ...f.quote.lines[0], requestItemId: randomUUID() }] },
    { ...f.quote, lines: [{ ...f.quote.lines[0], quantity: 2 }] },
    { ...f.quote, lines: [{ ...f.quote.lines[0], unitPriceMinor: null }] },
    { ...f.quote, taxMinor: 1000 },
  ]) await fails(() => saveQuote(db, f.actor, { requestId: f.id, expectedVersion: 2, quote: quote as typeof f.quote }), 'VALIDATION');
  const other = await fixture();
  await fails(() => saveQuote(db, f.actor, { requestId: f.id, expectedVersion: 2, quote: { ...f.quote, lines: [{ requestItemId: other.itemId, quantity: 1, unitPriceMinor: 100 }] } }), 'VALIDATION');
  await fails(() => saveQuote(db, f.actor, { requestId: f.id, expectedVersion: 1, quote: f.quote }), 'CONFLICT');
  expect(await db.select().from(requestQuote)).toHaveLength(0);
  expect(await db.select().from(quoteItem)).toHaveLength(0);
});
it('same-version simultaneous mutation has one winner and preserves one history sequence', async () => {
  const f = await fixture();
  await transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 1, to: 'IN_REVIEW' });
  const results = await Promise.allSettled([
    saveQuote(db, f.actor, { requestId: f.id, expectedVersion: 2, quote: f.quote }),
    transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 2, to: 'DECLINED', note: 'No longer possible' }),
  ]);
  expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
  expect(results.filter(r => r.status === 'rejected' && (r.reason as { code?: string }).code === 'CONFLICT')).toHaveLength(1);
  expect(await db.select().from(requestEvent)).toHaveLength(2);
  expect((await db.select().from(orderRequest))[0].version).toBe(3);
});
it('terminal reopen is OWNER-only, reasoned and audited; invalid paid or fulfilled paths fail', async () => {
  const f = await fixture();
  await transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 1, to: 'DECLINED' });
  await fails(() => reopenRequest(db, f.actor, { requestId: f.id, expectedVersion: 2, reason: 'New inquiry' }), 'FORBIDDEN');
  await fails(() => transitionRequest(db, f.owner, { requestId: f.id, expectedVersion: 2, to: 'IN_REVIEW' }), 'VALIDATION');
  await fails(() => reopenRequest(db, f.owner, { requestId: f.id, expectedVersion: 2, reason: '  ' }), 'VALIDATION');
  for (const to of ['PAID', 'FULFILLED'] as const) await fails(() => transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 2, to: to as never }), 'VALIDATION');
  expect(await reopenRequest(db, f.owner, { requestId: f.id, expectedVersion: 2, reason: 'Buyer requested revised review' })).toEqual({ version: 3, status: 'IN_REVIEW' });
  expect((await db.select().from(requestEvent)).find(event => event.requestVersion === 3)).toMatchObject({ fromStatus: 'DECLINED', toStatus: 'IN_REVIEW', notes: 'Buyer requested revised review' });
  expect((await db.select().from(auditEvent)).find(event => event.action === 'REQUEST_REOPEN')).toMatchObject({ action: 'REQUEST_REOPEN', actorId: f.owner.id });
});
it('audit failure rolls back both terminal transition and owner reopen', async () => {
  const f = await fixture();
  try {
    await db.execute(sql`ALTER TABLE audit_event ADD CONSTRAINT cc_test_reject_transition CHECK (action <> 'REQUEST_TRANSITION')`);
    await expect(transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 1, to: 'DECLINED' })).rejects.toThrow();
    expect((await db.select().from(orderRequest).where(eq(orderRequest.id, f.id)))[0]).toMatchObject({ version: 1, status: 'AWAITING_REVIEW' });
    expect(await db.select().from(requestEvent)).toHaveLength(0);
  } finally { await db.execute(sql`ALTER TABLE audit_event DROP CHECK cc_test_reject_transition`); }
  await transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 1, to: 'DECLINED' });
  try {
    await db.execute(sql`ALTER TABLE audit_event ADD CONSTRAINT cc_test_reject_reopen CHECK (action <> 'REQUEST_REOPEN')`);
    await expect(reopenRequest(db, f.owner, { requestId: f.id, expectedVersion: 2, reason: 'Buyer returned' })).rejects.toThrow();
    expect((await db.select().from(orderRequest).where(eq(orderRequest.id, f.id)))[0]).toMatchObject({ version: 2, status: 'DECLINED' });
    expect(await db.select().from(requestEvent)).toHaveLength(1);
  } finally { await db.execute(sql`ALTER TABLE audit_event DROP CHECK cc_test_reject_reopen`); }
});
it('audit insertion failure rolls back the version, quote and event', async () => {
  const f = await fixture();
  await transitionRequest(db, f.actor, { requestId: f.id, expectedVersion: 1, to: 'IN_REVIEW' });
  try {
    await db.execute(sql`ALTER TABLE audit_event ADD CONSTRAINT cc_test_reject_quote CHECK (action <> 'REQUEST_QUOTE')`);
    await expect(saveQuote(db, f.actor, { requestId: f.id, expectedVersion: 2, quote: f.quote })).rejects.toThrow();
    expect((await db.select().from(orderRequest))[0].version).toBe(2);
    expect(await db.select().from(requestQuote)).toHaveLength(0);
    expect(await db.select().from(requestEvent)).toHaveLength(1);
  } finally { await db.execute(sql`ALTER TABLE audit_event DROP CHECK cc_test_reject_quote`); }
});
