import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import { seedActor, seedCatalog } from '../helpers/fixtures';
import { seedStaff } from '../helpers/auth';
import { createAuth } from '../../src/modules/auth/config';
import { getAuthRuntime } from '../../src/modules/auth/runtime';
import { inventoryBalance, capacityBalance, inventoryAdjustment, auditEvent, product, productVariant } from '../../src/db/schema';
import { getInventory, adjustAvailability } from '../../src/modules/inventory/service';
import { saveProduct } from '../../src/modules/catalog/service';
import { GET, POST } from '../../src/app/api/admin/inventory/route';
import type { AppDb } from '../../src/db/client';
import type { Actor } from '../../src/modules/shared/types';
let db: AppDb, actor: Actor;
const origin = 'http://127.0.0.1:3100';
const fail = async (promise: Promise<unknown>, code: string) => {
  await expect(promise).rejects.toMatchObject({ code });
};
const edit = (variantId: string, kind: 'STOCK' | 'CAPACITY' = 'STOCK', delta = -3, expectedVersion = 1, reason = 'Synthetic recount') => ({ variantId, kind, delta, expectedVersion, reason });
beforeAll(async () => { process.env.APP_URL = origin; process.env.MEDIA_ROOT = './storage/test-media'; process.env.PRIVATE_STAGING_ROOT = './storage/test-staging'; db = await getTestDb(); });
afterAll(async () => { await db?.$client.end(); await getAuthRuntime().db.$client.end(); });
beforeEach(async () => { await resetTestDatabase(db); actor = await seedActor(db, ['CATALOG_MANAGER']); });
describe('audited inventory on InnoDB', () => {
  it('quantity five minus three persists two and one matching history/audit event', async () => {
    const item = await seedCatalog(db, { quantity: 5 });
    expect(await adjustAvailability(db, actor, edit(item.variantId))).toEqual({ quantity: 2, version: 2 });
    expect(await db.select().from(inventoryBalance).where(eq(inventoryBalance.variantId, item.variantId))).toMatchObject([{ quantity: 2, version: 2 }]);
    expect(await db.select().from(inventoryAdjustment)).toMatchObject([{ variantId: item.variantId, kind: 'STOCK', beforeQuantity: 5, afterQuantity: 2, delta: -3, balanceVersion: 2, reason: 'Synthetic recount', actorId: actor.id }]);
    expect(await db.select().from(auditEvent)).toMatchObject([{ action: 'INVENTORY_ADJUST', entityId: item.variantId, actorId: actor.id }]);
  });
  it('denies negative, invalid delta/reason, wrong mode/kind, and stale version without side effects', async () => {
    const item = await seedCatalog(db, { quantity: 5 });
    await fail(adjustAvailability(db, actor, edit(item.variantId, 'STOCK', -6)), 'VALIDATION');
    await fail(adjustAvailability(db, actor, edit(item.variantId, 'CAPACITY')), 'VALIDATION');
    await fail(adjustAvailability(db, actor, edit(item.variantId, 'STOCK', -1, 1, '   ')), 'VALIDATION');
    await fail(adjustAvailability(db, actor, edit(item.variantId, 'STOCK', Number.NaN)), 'VALIDATION');
    await fail(adjustAvailability(db, actor, edit(item.variantId, 'STOCK', 1, 2)), 'CONFLICT');
    expect(await db.select().from(inventoryBalance).where(eq(inventoryBalance.variantId, item.variantId))).toMatchObject([{ quantity: 5, version: 1 }]);
    expect(await db.select().from(inventoryAdjustment)).toHaveLength(0);
    expect(await db.select().from(auditEvent)).toHaveLength(0);
  });
  it('uses capacity, disallows adjustments on sourced and absent balances', async () => {
    const item = await seedCatalog(db, { mode: 'MADE_TO_ORDER', quantity: 5 });
    expect(await adjustAvailability(db, actor, edit(item.variantId, 'CAPACITY', -3))).toEqual({ quantity: 2, version: 2 });
    expect(await db.select().from(capacityBalance).where(eq(capacityBalance.variantId, item.variantId))).toMatchObject([{ quantity: 2, version: 2 }]);
    const sourced = await seedCatalog(db, { mode: 'SOURCED_ON_REQUEST' });
    await fail(adjustAvailability(db, actor, edit(sourced.variantId)), 'VALIDATION');
    await db.delete(capacityBalance).where(eq(capacityBalance.variantId, item.variantId));
    await fail(adjustAvailability(db, actor, edit(item.variantId, 'CAPACITY', 1, 2)), 'CONFLICT');
  });
  it('initializes a missing finite balance through a version-zero audited adjustment', async () => {
    const item = await seedCatalog(db, { mode: 'MADE_TO_ORDER' });
    await db.delete(capacityBalance).where(eq(capacityBalance.variantId, item.variantId));
    expect(await adjustAvailability(db, actor, edit(item.variantId, 'CAPACITY', 4, 0))).toEqual({ quantity: 4, version: 1 });
    expect(await db.select().from(capacityBalance)).toMatchObject([{ variantId: item.variantId, quantity: 4, version: 1 }]);
    expect(await db.select().from(inventoryAdjustment)).toMatchObject([{ beforeQuantity: 0, afterQuantity: 4, balanceVersion: 1 }]);
    expect(await db.select().from(auditEvent)).toHaveLength(1);
  });
  it('can explicitly initialize zero stock rather than implying unlimited availability', async () => {
    const item = await seedCatalog(db);
    await db.delete(inventoryBalance).where(eq(inventoryBalance.variantId, item.variantId));
    expect(await adjustAvailability(db, actor, edit(item.variantId, 'STOCK', 0, 0, 'Synthetic opening count'))).toEqual({ quantity: 0, version: 1 });
    expect(await db.select().from(inventoryBalance)).toMatchObject([{ quantity: 0, version: 1 }]);
    expect(await db.select().from(inventoryAdjustment)).toMatchObject([{ beforeQuantity: 0, afterQuantity: 0, delta: 0 }]);
  });
  it('paginates beyond one hundred variants so later stock remains adjustable', async () => {
    const productId = randomUUID();
    await db.insert(product).values({ id: productId, name: 'Synthetic batch', slug: 'synthetic-batch', fulfillmentMode: 'READY_STOCK' });
    const ids = Array.from({ length: 101 }, () => randomUUID());
    await db.insert(productVariant).values(ids.map((id, position) => ({ id, productId, name: `Synthetic ${position}`, sku: `SYNTH-${position}`, priceMinor: 100, position })));
    await db.insert(inventoryBalance).values(ids.map(variantId => ({ variantId, quantity: 1 })));
    const first = await getInventory(db, actor, 1);
    const second = await getInventory(db, actor, 2);
    expect(first).toHaveLength(100);
    expect(second).toHaveLength(1);
    expect(new Set([...first, ...second].map(row => row.variantId)).size).toBe(101);
  });
  it('checks persisted roles, not a forged actor role', async () => {
    const item = await seedCatalog(db);
    const requestManager = await seedActor(db, ['REQUEST_MANAGER']);
    await fail(adjustAvailability(db, { id: requestManager.id, roles: ['OWNER'] }, edit(item.variantId)), 'FORBIDDEN');
    expect(await getInventory(db, requestManager)).toMatchObject([{ variantId: item.variantId, quantity: 5, version: 1, history: [] }]);
    expect(await db.select().from(inventoryAdjustment)).toHaveLength(0);
  });
  it('two independent connections racing one version produce one winner, one CONFLICT and coherent audit', async () => {
    const item = await seedCatalog(db);
    const second = await getTestDb();
    try {
      const results = await Promise.allSettled([
        adjustAvailability(db, actor, edit(item.variantId, 'STOCK', -3)),
        adjustAvailability(second, actor, edit(item.variantId, 'STOCK', -2)),
      ]);
      expect(results.filter(r => r.status === 'fulfilled')).toHaveLength(1);
      expect(results.filter(r => r.status === 'rejected').map(r => (r as PromiseRejectedResult).reason)).toMatchObject([{ code: 'CONFLICT' }]);
      const [balance] = await db.select().from(inventoryBalance).where(eq(inventoryBalance.variantId, item.variantId));
      const history = await db.select().from(inventoryAdjustment);
      const audits = await db.select().from(auditEvent);
      expect(balance.version).toBe(2);
      expect(history).toHaveLength(1);
      expect(audits).toHaveLength(1);
      expect(history[0]).toMatchObject({ beforeQuantity: 5, afterQuantity: balance.quantity, balanceVersion: balance.version, delta: balance.quantity - 5 });
    } finally { await second.$client.end(); }
  });
  it('rejects mode change with incompatible existing balance, retaining variant and history', async () => {
    const item = await seedCatalog(db, { mode: 'READY_STOCK', quantity: 5 });
    const [variant] = await db.select().from(productVariant).where(eq(productVariant.id, item.variantId));
    const input = { id: item.productId, name: 'Synthetic test product', slug: item.slug, description: '', materials: '', care: '', status: 'DRAFT' as const, categoryIds: [], collectionIds: [], mediaIds: [], variants: [{ id: item.variantId, sku: variant.sku, priceMinor: 100, mode: 'MADE_TO_ORDER' as const, leadTime: '7 days', shippingWeightGrams: null }] };
    await fail(saveProduct(db, actor, input, 1), 'VALIDATION');
    expect(await db.select().from(productVariant).where(eq(productVariant.id, item.variantId))).toMatchObject([{ mode: 'READY_STOCK', version: 1 }]);
    expect(await db.select().from(inventoryBalance)).toMatchObject([{ quantity: 5, version: 1 }]);
    expect(await db.select().from(inventoryAdjustment)).toHaveLength(0);
  });
  it('permits a mode transition only after a reasoned adjustment empties the old balance', async () => {
    const item = await seedCatalog(db, { quantity: 5 });
    await adjustAvailability(db, actor, edit(item.variantId, 'STOCK', -5, 1, 'Synthetic mode conversion review'));
    const [variant] = await db.select().from(productVariant).where(eq(productVariant.id, item.variantId));
    const input = { id: item.productId, name: 'Synthetic test product', slug: item.slug, description: '', materials: '', care: '', status: 'DRAFT' as const, categoryIds: [], collectionIds: [], mediaIds: [], variants: [{ id: item.variantId, sku: variant.sku, priceMinor: 100, mode: 'MADE_TO_ORDER' as const, leadTime: '7 days', shippingWeightGrams: null }] };
    expect(await saveProduct(db, actor, input, 1)).toMatchObject({ version: 2 });
    expect(await db.select().from(productVariant).where(eq(productVariant.id, item.variantId))).toMatchObject([{ mode: 'MADE_TO_ORDER' }]);
    expect(await db.select().from(inventoryBalance)).toHaveLength(0);
    expect(await db.select().from(inventoryAdjustment)).toMatchObject([{ afterQuantity: 0, reason: 'Synthetic mode conversion review' }]);
    expect(await db.select().from(auditEvent)).toHaveLength(2);
    expect((await db.select().from(auditEvent)).find(row => row.action === 'PRODUCT_UPDATE')?.metadata?.changedFields).toContain('fulfillmentMode');
    expect((await getInventory(db, actor))[0].availability.requestable).toBe(false);
  });
});

describe('private inventory API', () => {
  const cookie = async (roles: Actor['roles']) => {
    const staff = await seedStaff(db, roles);
    const auth = createAuth(db, { baseURL: origin, secret: process.env.AUTH_SECRET! });
    const login = await auth.handler(new Request(origin + '/api/auth/sign-in/email', { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify({ email: staff.email, password: staff.password }) }));
    expect(login.status).toBe(200);
    return login.headers.getSetCookie().map(v => v.split(';')[0]).join('; ');
  };
  const request = (cookieValue: string, method = 'GET', body?: unknown, requestOrigin = origin) => new Request(origin + '/api/admin/inventory', { method, headers: { cookie: cookieValue, origin: requestOrigin, 'content-type': 'application/json' }, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
  it('unauthenticated writes fail and REQUEST_MANAGER sees read-only balances/history', async () => {
    const item = await seedCatalog(db);
    expect((await GET(new Request(origin + '/api/admin/inventory'))).status).toBe(401);
    expect((await POST(request('', 'POST', edit(item.variantId)))).status).toBe(401);
    const manager = await cookie(['REQUEST_MANAGER']);
    const visible = await GET(request(manager));
    expect(visible.status).toBe(200);
    expect(visible.headers.get('cache-control')).toContain('no-store');
    expect((await visible.json()).data).toMatchObject([{ variantId: item.variantId, quantity: 5, history: [] }]);
    expect((await POST(request(manager, 'POST', edit(item.variantId)))).status).toBe(403);
    expect(await db.select().from(inventoryAdjustment)).toHaveLength(0);
  });
  it('authorized same-origin adjustment appears in private history and cross-origin write fails', async () => {
    const item = await seedCatalog(db);
    const staff = await cookie(['CATALOG_MANAGER']);
    expect((await POST(request(staff, 'POST', edit(item.variantId), 'https://evil.example.invalid'))).status).toBe(403);
    expect((await POST(request(staff, 'POST', edit(item.variantId)))).status).toBe(200);
    expect((await GET(request(staff)).then(r => r.json())).data).toMatchObject([{ variantId: item.variantId, quantity: 2, version: 2, history: [{ beforeQuantity: 5, afterQuantity: 2, reason: 'Synthetic recount' }] }]);
  });
});
