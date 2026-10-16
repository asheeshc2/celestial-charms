import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { expect, it } from 'vitest';
import { createDb } from '../../src/db/client';
import { assertLegacyMigrationTarget } from '../../scripts/customer-migration-target';
import { assertOwnedContainer } from '../../scripts/test-target';

// Break caught: the entrypoint reuses the migrated integration schema rather than
// building a new nonempty legacy schema on the owned recovery server.
it('rehearses on fresh isolated 0008 rows and refuses rerun/wrong identity', async () => {
  assertOwnedContainer('mysql-restore');
  const output = execFileSync(process.execPath, ['--import', 'tsx', 'scripts/rehearse-customer-migration.ts'], { encoding: 'utf8' });
  const result = JSON.parse(output.trim()) as { schema: string; staffId: string; guestId: string; guestPreserved: boolean; staffPreserved: boolean; ownershipIndex: boolean; migrations: number; wrongServerRefused: boolean; premigratedRefused: boolean };
  expect(result).toMatchObject({ guestPreserved: true, staffPreserved: true, ownershipIndex: true, migrations: 11, wrongServerRefused: true, premigratedRefused: true });
  expect(result.schema).toMatch(/^cc_[a-f0-9]{32}_migration_test$/);
  expect(result.staffId).toMatch(/^[a-f0-9-]{36}$/);
  expect(result.guestId).toMatch(/^[a-f0-9-]{36}$/);
  const secret = readFileSync('.tools/secrets/mysql-root', 'utf8').trim();
  const db = createDb(`mysql://root:${encodeURIComponent(secret)}@127.0.0.1:3319/${result.schema}`);
  try {
    const [identityOnTarget] = await db.$client.query<import('mysql2').RowDataPacket[]>('SELECT DATABASE() db, @@server_uuid uuid');
    expect(identityOnTarget[0].db).toBe(result.schema);
    const [staff] = await db.$client.query<import('mysql2').RowDataPacket[]>('SELECT * FROM user WHERE id=?', [result.staffId]);
    expect(staff).toEqual([{ id: result.staffId, name: 'Migration synthetic staff', email: `${result.staffId}@example.invalid`, email_verified: 0, image: null, created_at: expect.any(Date), updated_at: expect.any(Date) }]);
    const [guest] = await db.$client.query<import('mysql2').RowDataPacket[]>('SELECT * FROM order_request WHERE id=?', [result.guestId]);
    expect(guest).toEqual([{ id: result.guestId, reference: `REF-${result.guestId}`, submission_key: `KEY-${result.guestId}`, fingerprint: 'migration-fixture', contact_name: 'Migration synthetic guest', email: `${result.staffId}@example.invalid`, phone: '9999999999', state: 'Delhi', pin_code: '110001', note: null, status: 'AWAITING_REVIEW', version: 1, currency: 'INR', merchandise_minor: null, policy_version: 'fixture-v1', policy_acknowledged_at: expect.any(Date), created_at: expect.any(Date), updated_at: expect.any(Date), policy_snapshot_id: null, customer_id: null }]);
    const [index] = await db.$client.query<import('mysql2').RowDataPacket[]>("SELECT COLUMN_NAME name FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_request' AND INDEX_NAME='request_customer_history_idx' ORDER BY SEQ_IN_INDEX");
    expect(index.map(row => row.name)).toEqual(['customer_id', 'created_at', 'id']);
    const [history] = await db.$client.query<import('mysql2').RowDataPacket[]>('SELECT created_at FROM __drizzle_migrations ORDER BY created_at');
    const expectedHistory = (await import('../../drizzle/meta/_journal.json')).default.entries.map(entry => entry.when);
    expect(history.map(row => Number(row.created_at))).toEqual(expectedHistory);
    const root = await mysql.createConnection({ host: '127.0.0.1', port: 3319, user: 'root', password: secret });
    try {
      const [identity] = await root.query<import('mysql2').RowDataPacket[]>('SELECT @@server_uuid uuid');
      expect(identityOnTarget[0].uuid).toBe(identity[0].uuid);
      const journal = (await import('../../drizzle/meta/_journal.json')).default.entries.slice(0, 9).map(entry => entry.when);
      await expect(assertLegacyMigrationTarget(db, result.schema, identity[0].uuid, journal)).rejects.toMatchObject({ code: 'CONFIGURATION' });
      await expect(assertLegacyMigrationTarget(db, result.schema, 'wrong-server-uuid', journal)).rejects.toMatchObject({ code: 'CONFIGURATION' });
    } finally { await root.end(); }
  } finally { await db.$client.end(); }
});
