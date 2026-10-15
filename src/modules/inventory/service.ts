import { randomUUID } from 'node:crypto';
import { and, asc, desc, eq, inArray, lt, or } from 'drizzle-orm';
import type { AppDb, AppTx } from '../../db/client';
import { capacityBalance, inventoryAdjustment, inventoryBalance, product, productVariant, userRole } from '../../db/schema';
import { appendAudit, withTransaction } from '../../db/transaction';
import { ServiceError } from '../../lib/errors';
import { assertPermission } from '../auth/permissions';
import { parseId } from '../catalog/validation';
import type { Actor } from '../shared/types';
import { getAvailability } from './availability';
import type { AdjustmentInput, BalanceKind } from './types';

function invalid(field: string): never { throw new ServiceError('VALIDATION', 'Check the submitted fields.', { [field]: 'Invalid inventory adjustment.' }); }
function conflict(): never { throw new ServiceError('CONFLICT', 'Inventory changed. Refresh and retry.'); }
function validate(input: AdjustmentInput): void {
  if (!input || typeof input !== 'object') invalid('form');
  parseId(input.variantId);
  if (input.kind !== 'STOCK' && input.kind !== 'CAPACITY') invalid('kind');
  if (!Number.isSafeInteger(input.expectedVersion) || input.expectedVersion < 0) invalid('expectedVersion');
  if (!Number.isSafeInteger(input.delta) || Math.abs(input.delta) > 1_000_000) invalid('delta');
  if (typeof input.reason !== 'string' || !input.reason.trim() || Buffer.byteLength(input.reason, 'utf8') > 2000) invalid('reason');
}

async function authorize(tx: AppTx, actor: Actor): Promise<void> {
  const roles = await tx.select({ role: userRole.roleName }).from(userRole).where(eq(userRole.userId, actor.id));
  assertPermission({ id: actor.id, roles: roles.map(row => row.role) }, 'inventory.write');
}

// All inventory writers lock parent product, variant, then one existing balance row.
// Callers touching multiple variants must visit variant IDs in lexical order.
async function lockBalance(tx: AppTx, variantId: string, kind: BalanceKind) {
  const [candidate] = await tx.select({ productId: productVariant.productId }).from(productVariant).where(eq(productVariant.id, variantId));
  if (!candidate) throw new ServiceError('NOT_FOUND', 'Variant not found.');
  await tx.select({ id: product.id }).from(product).where(eq(product.id, candidate.productId)).for('update');
  const [variant] = await tx.select().from(productVariant).where(eq(productVariant.id, variantId)).for('update');
  if (!variant || variant.productId !== candidate.productId) conflict();
  if (variant.mode === 'SOURCED_ON_REQUEST' || kind !== (variant.mode === 'READY_STOCK' ? 'STOCK' : 'CAPACITY')) invalid('kind');
  const table = kind === 'STOCK' ? inventoryBalance : capacityBalance;
  const [balance] = await tx.select().from(table).where(eq(table.variantId, variantId)).for('update');
  return { balance, table };
}

function retryable(error: unknown): boolean {
  let current = error;
  for (let depth = 0; depth < 3 && current && typeof current === 'object'; depth++) {
    if ('code' in current && ['ER_LOCK_DEADLOCK', 'ER_LOCK_WAIT_TIMEOUT'].includes(String(current.code))) return true;
    current = 'cause' in current ? current.cause : null;
  }
  return false;
}

export async function adjustAvailability(db: AppDb, actor: Actor, input: AdjustmentInput): Promise<{ quantity: number; version: number }> {
  validate(input);
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return await withTransaction(db, async tx => {
        await authorize(tx, actor);
        const { balance, table } = await lockBalance(tx, input.variantId, input.kind);
        if ((balance?.version ?? 0) !== input.expectedVersion) conflict();
        const beforeQuantity = balance?.quantity ?? 0;
        if (input.delta === 0 && beforeQuantity !== 0) invalid('delta');
        const quantity = beforeQuantity + input.delta;
        if (!Number.isSafeInteger(quantity) || quantity < 0 || quantity > 1_000_000) invalid('delta');
        // Versions are monotone per variant/kind across deleted balance rows. A new
        // balance must never reuse an old epoch's adjustment version.
        const [previous] = balance ? [] : await tx.select({ balanceVersion: inventoryAdjustment.balanceVersion }).from(inventoryAdjustment).where(and(eq(inventoryAdjustment.variantId, input.variantId), eq(inventoryAdjustment.kind, input.kind))).orderBy(desc(inventoryAdjustment.balanceVersion)).limit(1);
        const version = (balance?.version ?? previous?.balanceVersion ?? 0) + 1;
        if (!Number.isSafeInteger(version) || version > 2_147_483_647) conflict();
        if (balance) {
          const updated = await tx.update(table).set({ quantity, version }).where(eq(table.variantId, input.variantId));
          if (updated[0].affectedRows !== 1) conflict();
        } else {
          await tx.insert(table).values({ variantId: input.variantId, quantity, version });
        }
        await tx.insert(inventoryAdjustment).values({ id: randomUUID(), variantId: input.variantId, kind: input.kind, actorId: actor.id, beforeQuantity, afterQuantity: quantity, delta: input.delta, balanceVersion: version, reason: input.reason.trim() });
        await appendAudit(tx, { actorId: actor.id, action: 'INVENTORY_ADJUST', entityType: 'product_variant', entityId: input.variantId, metadata: { reasonCode: 'MANUAL_ADJUSTMENT', beforeQuantity, afterQuantity: quantity, delta: input.delta, version } });
        return { quantity, version };
      });
    } catch (error) {
      if (!retryable(error)) throw error;
      if (attempt === 2) conflict();
      await new Promise(resolve => setTimeout(resolve, 20 * (attempt + 1)));
    }
  }
  return conflict();
}

export async function getInventory(db: AppDb, actor: Actor, page = 1) {
  if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger((page - 1) * 100)) throw new ServiceError('VALIDATION', 'Invalid inventory page.');
  assertPermission(actor, 'inventory.read');
  const roles = await db.select({ role: userRole.roleName }).from(userRole).where(eq(userRole.userId, actor.id));
  assertPermission({ id: actor.id, roles: roles.map(row => row.role) }, 'inventory.read');
  const variants = await db.select({ variantId: productVariant.id, sku: productVariant.sku, mode: productVariant.mode, leadTime: productVariant.leadTime, productName: product.name, productId: product.id }).from(productVariant).innerJoin(product, eq(product.id, productVariant.productId)).orderBy(asc(product.name), asc(productVariant.id)).limit(100).offset((page - 1) * 100);
  const ids = variants.map(row => row.variantId);
  if (!ids.length) return [];
  const [stock, capacity, adjustments] = await Promise.all([
    db.select().from(inventoryBalance).where(inArray(inventoryBalance.variantId, ids)),
    db.select().from(capacityBalance).where(inArray(capacityBalance.variantId, ids)),
    db.select({ id: inventoryAdjustment.id, variantId: inventoryAdjustment.variantId, kind: inventoryAdjustment.kind, beforeQuantity: inventoryAdjustment.beforeQuantity, afterQuantity: inventoryAdjustment.afterQuantity, delta: inventoryAdjustment.delta, balanceVersion: inventoryAdjustment.balanceVersion, reason: inventoryAdjustment.reason, createdAt: inventoryAdjustment.createdAt, actorId: inventoryAdjustment.actorId }).from(inventoryAdjustment).where(inArray(inventoryAdjustment.variantId, ids)).orderBy(desc(inventoryAdjustment.createdAt), desc(inventoryAdjustment.id)).limit(500),
  ]);
  return variants.map(variant => {
    const balance = variant.mode === 'READY_STOCK' ? stock.find(row => row.variantId === variant.variantId) : capacity.find(row => row.variantId === variant.variantId);
    const kind = variant.mode === 'READY_STOCK' ? 'STOCK' : variant.mode === 'MADE_TO_ORDER' ? 'CAPACITY' : null;
    return { ...variant, kind, quantity: kind && balance ? balance.quantity : null, version: kind && balance ? balance.version : null, availability: getAvailability(variant, kind && balance ? { kind, quantity: balance.quantity } : null), history: adjustments.filter(row => row.variantId === variant.variantId) };
  });
}

// A cursor must belong to this variant; its database timestamp and ID form a
// stable ordering boundary even when many adjustments share one timestamp.
export async function getInventoryHistory(db: AppDb, actor: Actor, variantId: string, cursor: string | null = null) {
  parseId(variantId);
  if (cursor !== null) parseId(cursor);
  assertPermission(actor, 'inventory.read');
  const roles = await db.select({ role: userRole.roleName }).from(userRole).where(eq(userRole.userId, actor.id));
  assertPermission({ id: actor.id, roles: roles.map(row => row.role) }, 'inventory.read');
  const [variant] = await db.select({ id: productVariant.id }).from(productVariant).where(eq(productVariant.id, variantId));
  if (!variant) throw new ServiceError('NOT_FOUND', 'Variant not found.');
  const [boundary] = cursor === null ? [] : await db.select({ id: inventoryAdjustment.id, createdAt: inventoryAdjustment.createdAt }).from(inventoryAdjustment).where(and(eq(inventoryAdjustment.id, cursor), eq(inventoryAdjustment.variantId, variantId)));
  if (cursor !== null && !boundary) invalid('cursor');
  const filter = boundary ? and(eq(inventoryAdjustment.variantId, variantId), or(lt(inventoryAdjustment.createdAt, boundary.createdAt), and(eq(inventoryAdjustment.createdAt, boundary.createdAt), lt(inventoryAdjustment.id, boundary.id)))) : eq(inventoryAdjustment.variantId, variantId);
  const entries = await db.select().from(inventoryAdjustment).where(filter).orderBy(desc(inventoryAdjustment.createdAt), desc(inventoryAdjustment.id)).limit(51);
  return { entries: entries.slice(0, 50), nextCursor: entries.length > 50 ? entries[49].id : null };
}
