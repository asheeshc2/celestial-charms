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
  const result = JSON.parse(output.trim()) as { schema: string; guestPreserved: boolean; staffPreserved: boolean; ownershipIndex: boolean; migrations: number; wrongServerRefused: boolean; premigratedRefused: boolean };
  expect(result).toMatchObject({ guestPreserved: true, staffPreserved: true, ownershipIndex: true, migrations: 11, wrongServerRefused: true, premigratedRefused: true });
  expect(result.schema).toMatch(/^cc_[a-f0-9]{32}_migration_test$/);
  const secret = readFileSync('.tools/secrets/mysql-root', 'utf8').trim();
  const db = createDb(`mysql://root:${encodeURIComponent(secret)}@127.0.0.1:3319/${result.schema}`);
  try {
    const [rows] = await db.$client.query<import('mysql2').RowDataPacket[]>('SELECT COUNT(*) n FROM order_request WHERE customer_id IS NULL');
    expect(rows[0].n).toBeGreaterThan(0);
    const root = await mysql.createConnection({ host: '127.0.0.1', port: 3319, user: 'root', password: secret });
    try {
      const [identity] = await root.query<import('mysql2').RowDataPacket[]>('SELECT @@server_uuid uuid');
      const journal = (await import('../../drizzle/meta/_journal.json')).default.entries.slice(0, 9).map(entry => entry.when);
      await expect(assertLegacyMigrationTarget(db, result.schema, identity[0].uuid, journal)).rejects.toMatchObject({ code: 'CONFIGURATION' });
      await expect(assertLegacyMigrationTarget(db, result.schema, 'wrong-server-uuid', journal)).rejects.toMatchObject({ code: 'CONFIGURATION' });
    } finally { await root.end(); }
  } finally { await db.$client.end(); }
});
