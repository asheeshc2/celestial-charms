import { randomUUID } from 'node:crypto';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import type { RowDataPacket } from 'mysql2';
import { createDb } from '../src/db/client';
import { loadTestEnv } from './test-env';
import { assertOwnedContainer, configurationError } from './test-target';
import { readFileSync } from 'node:fs';

// One-shot rehearsal on the owned integration schema BEFORE preparing it with
// the new migration. Never accept a caller-supplied URL or touch the preview.
const env = loadTestEnv();
assertOwnedContainer();
const url = new URL(env.TEST_DATABASE_URL);
if (url.pathname !== '/celestial_charms_integration_test') configurationError();
const db = createDb(url.href);
try {
  const expected = JSON.parse(readFileSync('.tools/test-target.json', 'utf8')) as { serverUuid: string };
  const [identity] = await db.$client.query<RowDataPacket[]>('SELECT DATABASE() db, @@server_uuid uuid');
  if (identity[0]?.db !== 'celestial_charms_integration_test' || identity[0]?.uuid !== expected.serverUuid) configurationError();
  const [existing] = await db.$client.query<RowDataPacket[]>("SELECT TABLE_NAME FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='customer_user'");
  if (existing.length) throw new Error('Rehearsal requires the guarded pre-0009 integration schema.');
  const staffId = randomUUID(), guestId = randomUUID();
  await db.$client.execute('INSERT INTO user (id,name,email) VALUES (?,?,?)', [staffId, 'Migration synthetic staff', `${staffId}@example.invalid`]);
  await db.$client.execute('INSERT INTO order_request (id,reference,submission_key,fingerprint,contact_name,email,phone,state,pin_code,policy_version) VALUES (?,?,?,?,?,?,?,?,?,?)', [guestId, `REF-${guestId}`, `KEY-${guestId}`, 'migration-fixture', 'Migration synthetic guest', `${staffId}@example.invalid`, '9999999999', 'Delhi', '110001', 'fixture-v1']);
  const [before] = await db.$client.query<RowDataPacket[]>('SELECT id,reference,email,status,policy_version FROM order_request WHERE id=?', [guestId]);
  await migrate(db, { migrationsFolder: './drizzle' });
  const [after] = await db.$client.query<RowDataPacket[]>('SELECT id,reference,email,status,policy_version,customer_id FROM order_request WHERE id=?', [guestId]);
  const [staff] = await db.$client.query<RowDataPacket[]>('SELECT id,email FROM user WHERE id=?', [staffId]);
  const [index] = await db.$client.query<RowDataPacket[]>("SELECT COLUMN_NAME name,SEQ_IN_INDEX position FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_request' AND INDEX_NAME='request_customer_history_idx' ORDER BY SEQ_IN_INDEX");
  if (before.length !== 1 || after.length !== 1 || after[0].customer_id !== null || ['id','reference','email','status','policy_version'].some(k => before[0][k] !== after[0][k]) || staff.length !== 1 || staff[0].id !== staffId || staff[0].email !== `${staffId}@example.invalid` || index.map(row => row.name).join(',') !== 'customer_id,created_at,id') throw new Error('Nonempty migration failed preservation/index checks.');
  console.log('Guarded nonempty 0008→0009 migration: 1 guest preserved unowned, 1 staff preserved, ownership index verified.');
} finally { await db.$client.end(); }
