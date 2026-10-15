import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { AppDb, AppTx } from '../../db/client';
import { orderRequest, requestEvent, requestQuote, userRole } from '../../db/schema';
import { appendAudit, withTransaction } from '../../db/transaction';
import { ServiceError } from '../../lib/errors';
import { assertPermission, type Permission } from '../auth/permissions';
import { parseId } from '../catalog/validation';
import { REQUEST_STATUSES, type Actor, type RequestStatus } from '../shared/types';

export function invalid(field: string): never { throw new ServiceError('VALIDATION', 'Check the submitted fields.', { [field]: 'Invalid request review.' }); }
export function conflict(): never { throw new ServiceError('CONFLICT', 'Request changed. Refresh before editing.'); }
export function validateVersion(version: number): void { if (!Number.isSafeInteger(version) || version < 1 || version >= 2_147_483_647) invalid('expectedVersion'); }
export function validateNote(note: unknown, required = false): string | null {
  if (note === undefined && !required) return null;
  if (typeof note !== 'string' || (required && !note.trim()) || Buffer.byteLength(note, 'utf8') > 2000) invalid(required ? 'reason' : 'note');
  return note.trim() || null;
}
export async function authorizeReview(tx: AppTx, actor: Actor, permission: Permission): Promise<void> {
  assertPermission(actor, permission);
  const roles = await tx.select({ role: userRole.roleName }).from(userRole).where(eq(userRole.userId, actor.id));
  assertPermission({ id: actor.id, roles: roles.map(row => row.role) }, permission);
}
export async function lockRequest(tx: AppTx, requestId: string, expectedVersion: number) {
  parseId(requestId); validateVersion(expectedVersion);
  const [row] = await tx.select({ id: orderRequest.id, status: orderRequest.status, version: orderRequest.version }).from(orderRequest).where(eq(orderRequest.id, requestId)).for('update');
  if (!row) throw new ServiceError('NOT_FOUND', 'Request not found.');
  if (row.version !== expectedVersion) conflict();
  return row;
}
export function allowedTransition(from: RequestStatus, to: RequestStatus): boolean {
  return (from === 'AWAITING_REVIEW' && to === 'IN_REVIEW') || (from === 'IN_REVIEW' && to === 'QUOTED') || (['AWAITING_REVIEW', 'IN_REVIEW', 'QUOTED'].includes(from) && (to === 'DECLINED' || to === 'CANCELLED'));
}
export async function transitionRequest(db: AppDb, actor: Actor, input: { requestId: string; expectedVersion: number; to: RequestStatus; note?: string }): Promise<{ version: number; status: RequestStatus }> {
  assertPermission(actor, 'requests.write');
  if (!REQUEST_STATUSES.includes(input.to)) invalid('to');
  const note = validateNote(input.note);
  return withTransaction(db, async tx => {
    await authorizeReview(tx, actor, 'requests.write');
    const row = await lockRequest(tx, input.requestId, input.expectedVersion);
    if (!allowedTransition(row.status, input.to)) invalid('to');
    if (input.to === 'QUOTED') {
      const [quote] = await tx.select({ id: requestQuote.id }).from(requestQuote).where(eq(requestQuote.requestId, row.id)).limit(1);
      if (!quote) invalid('to');
    }
    const version = row.version + 1;
    await tx.update(orderRequest).set({ status: input.to, version }).where(eq(orderRequest.id, row.id));
    await tx.insert(requestEvent).values({ id: randomUUID(), requestId: row.id, actorId: actor.id, fromStatus: row.status, toStatus: input.to, requestVersion: version, notes: note });
    await appendAudit(tx, { actorId: actor.id, action: 'REQUEST_TRANSITION', entityType: 'order_request', entityId: row.id, metadata: { reasonCode: 'REQUEST_REVIEW', status: input.to, version } });
    return { version, status: input.to };
  });
}
export async function reopenRequest(db: AppDb, owner: Actor, input: { requestId: string; expectedVersion: number; reason: string }): Promise<{ version: number; status: 'IN_REVIEW' }> {
  assertPermission(owner, 'reopen');
  const reason = validateNote(input.reason, true)!;
  return withTransaction(db, async tx => {
    await authorizeReview(tx, owner, 'reopen');
    const row = await lockRequest(tx, input.requestId, input.expectedVersion);
    if (row.status !== 'DECLINED' && row.status !== 'CANCELLED') invalid('status');
    const version = row.version + 1;
    await tx.update(orderRequest).set({ status: 'IN_REVIEW', version }).where(eq(orderRequest.id, row.id));
    await tx.insert(requestEvent).values({ id: randomUUID(), requestId: row.id, actorId: owner.id, fromStatus: row.status, toStatus: 'IN_REVIEW', requestVersion: version, notes: reason });
    await appendAudit(tx, { actorId: owner.id, action: 'REQUEST_REOPEN', entityType: 'order_request', entityId: row.id, metadata: { reasonCode: 'OWNER_REOPEN', status: 'IN_REVIEW', version } });
    return { version, status: 'IN_REVIEW' };
  });
}
