import { randomUUID } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import type { RowDataPacket } from 'mysql2';
import type { AppDb } from '../../src/db/client';
import { customerAccount, customerProfile, customerSession, customerUser, customerVerification, orderRequest, smtpConfig, smtpTestChallenge } from '../../src/db/schema';
import { backupTo } from '../../scripts/backup';
import { getTestDb, resetTestDatabase } from '../helpers/db';

let db: AppDb;
beforeAll(async () => { db = await getTestDb(); });
beforeEach(async () => { await resetTestDatabase(db); });
afterAll(async () => { if (db) { await resetTestDatabase(db); await db.$client.end(); } });

const id = () => randomUUID();
async function addCustomer(email: string) {
  const userId = id();
  await db.insert(customerUser).values({ id: userId, name: 'Synthetic customer', email, emailVerified: true });
  return userId;
}
async function addRequest(requestId: string, email = 'guest@example.invalid', customerId?: string) {
  await db.insert(orderRequest).values({ id: requestId, reference: `REF-${requestId}`, submissionKey: `KEY-${requestId}`, fingerprint: 'fixture', contactName: 'Synthetic contact', email, phone: '9999999999', state: 'Delhi', pinCode: '110001', policyVersion: 'fixture-v1', ...(customerId ? { customerId } : {}) });
}

it('keeps preexisting guest requests unowned and permits only explicit new ownership', async () => {
  const guestId = id();
  await addRequest(guestId, 'same@example.invalid');
  const owner = await addCustomer('same@example.invalid');
  const other = await addCustomer('other@example.invalid');
  const linkedId = id();
  await addRequest(linkedId, 'another-contact@example.invalid', owner);
  const [rows] = await db.$client.query<RowDataPacket[]>('SELECT id, customer_id FROM order_request ORDER BY id');
  expect(rows.find(row => row.id === guestId)?.customer_id).toBeNull();
  expect(rows.filter(row => row.customer_id === owner).map(row => row.id)).toEqual([linkedId]);
  expect(rows.filter(row => row.customer_id === other)).toHaveLength(0);
});

it('rejects ownership by an absent customer and never treats staff identity as a customer FK', async () => {
  const staffId = id();
  await db.$client.execute('INSERT INTO user (id,name,email) VALUES (?, ?, ?)', [staffId, 'Synthetic staff', 'staff@example.invalid']);
  await expect(addRequest(id(), 'staff@example.invalid', staffId)).rejects.toMatchObject({ cause: { code: 'ER_NO_REFERENCED_ROW_2' } });
  await expect(addRequest(id(), 'guest@example.invalid', id())).rejects.toMatchObject({ cause: { code: 'ER_NO_REFERENCED_ROW_2' } });
  const [rows] = await db.$client.query<RowDataPacket[]>('SELECT id FROM order_request');
  expect(rows).toHaveLength(0);
});

it('accepts an existing unrelated customer ID at the FK boundary; authenticated linking must reject it later', async () => {
  const customerA = await addCustomer('a@example.invalid');
  const customerB = await addCustomer('b@example.invalid');
  const requestId = id();
  // Raw DB writes have no authenticated actor; contact email does not confer ownership.
  await addRequest(requestId, 'a@example.invalid', customerB);
  const [rows] = await db.$client.query<RowDataPacket[]>(
    'SELECT id, customer_id FROM order_request WHERE id = ?', [requestId],
  );
  expect(rows).toMatchObject([{ id: requestId, customer_id: customerB }]);
  expect(rows[0].customer_id).not.toBe(customerA);
});

it('isolates same-email customer and staff tables without staff role inheritance', async () => {
  const email = 'shared@example.invalid';
  const staffId = id();
  await db.$client.execute('INSERT INTO user (id,name,email) VALUES (?, ?, ?)', [staffId, 'Synthetic staff', email]);
  const customerId = await addCustomer(email);
  const [staff] = await db.$client.query<RowDataPacket[]>('SELECT id FROM user WHERE email = ?', [email]);
  const [customer] = await db.$client.query<RowDataPacket[]>('SELECT id FROM customer_user WHERE email = ?', [email]);
  expect(staff.map(row => row.id)).toEqual([staffId]);
  expect(customer.map(row => row.id)).toEqual([customerId]);
  const [roles] = await db.$client.query<RowDataPacket[]>('SELECT * FROM user_role WHERE user_id = ?', [customerId]);
  expect(roles).toHaveLength(0);
});

it('cleans customer and SMTP dependent rows in FK order without deleting staff outside the test reset', async () => {
  const customerId = await addCustomer('cleanup@example.invalid');
  await db.insert(customerSession).values({ id: id(), token: id(), expiresAt: new Date(Date.now() + 60_000), userId: customerId });
  await db.insert(customerAccount).values({ id: id(), accountId: customerId, providerId: 'credential', userId: customerId, password: 'synthetic-hash' });
  await db.insert(customerVerification).values({ id: id(), identifier: 'cleanup@example.invalid', value: 'synthetic-digest', expiresAt: new Date(Date.now() + 60_000) });
  await db.insert(customerProfile).values({ customerId });
  const actorId = id();
  await db.$client.execute('INSERT INTO user (id,name,email) VALUES (?, ?, ?)', [actorId, 'Synthetic operator', 'operator@example.invalid']);
  await db.insert(smtpConfig).values({ id: 'primary' });
  await db.insert(smtpTestChallenge).values({ id: id(), configId: 'primary', actorId, configVersion: 1, challengeHash: 'synthetic-digest', expiresAt: new Date(Date.now() + 60_000) });
  await addRequest(id(), 'cleanup@example.invalid', customerId);
  await resetTestDatabase(db);
  for (const table of ['customer_user', 'customer_session', 'customer_account', 'customer_verification', 'customer_profile', 'smtp_config', 'smtp_test_challenge', 'order_request']) {
    const [rows] = await db.$client.query<RowDataPacket[]>(`SELECT COUNT(*) count FROM ${table}`);
    expect(rows[0].count).toBe(0);
  }
});

it('includes new identity, ownership and encrypted SMTP records in logical backup', async () => {
  const customerId = await addCustomer('backup@example.invalid');
  await addRequest(id(), 'backup@example.invalid', customerId);
  await db.insert(smtpConfig).values({ id: 'primary' });
  const dir = await mkdtemp(join(tmpdir(), 'cc-customer-backup-'));
  try {
    await mkdir(join(dir, 'media'));
    const { manifestPath } = await backupTo(join(dir, 'backup'), { db, mediaRoot: join(dir, 'media') });
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8')) as { tables: { name: string; count: number }[] };
    expect(manifest.tables.filter(t => t.name === 'customer_user')).toMatchObject([{ name: 'customer_user', count: 1 }]);
    expect(manifest.tables.filter(t => t.name === 'smtp_config')).toMatchObject([{ name: 'smtp_config', count: 1 }]);
    expect(manifest.tables.filter(t => t.name === 'order_request')).toMatchObject([{ name: 'order_request', count: 1 }]);
  } finally { await rm(dir, { recursive: true, force: true }); }
});
