import { randomUUID } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import mysql from 'mysql2/promise';
import type { RowDataPacket } from 'mysql2';
import { createDb } from '../src/db/client';
import { assertLegacyMigrationTarget } from './customer-migration-target';
import { assertOwnedContainer, configurationError } from './test-target';

// Fresh, randomly named schema on the independent recovery server. Never
// downgrade/reset either shared integration schema or preview. Failures leave
// the isolated schema in place for diagnosis; no caller-supplied target URL.
let diagnosticSchema: string | undefined;
async function run() {
  assertOwnedContainer('mysql-restore');
  const expected = JSON.parse(readFileSync('.tools/restore-target.json', 'utf8')) as { serverUuid: string };
  const integration = JSON.parse(readFileSync('.tools/test-target.json', 'utf8')) as { serverUuid: string };
  const secret = readFileSync('.tools/secrets/mysql-root', 'utf8').trim();
  if (!expected.serverUuid || !secret || expected.serverUuid === integration.serverUuid) configurationError();
  const journal = JSON.parse(readFileSync('drizzle/meta/_journal.json', 'utf8')) as { entries: { tag: string; when: number }[] };
  const baseline = journal.entries.slice(0, 9);
  if (journal.entries.length < 11 || baseline.length !== 9 || baseline.some((entry, index) => !entry.tag.startsWith(`000${index}_`)) || !journal.entries[9].tag.startsWith('0009_') || !process.env.TMPDIR) configurationError();
  const root = await mysql.createConnection({ host: '127.0.0.1', port: 3319, user: 'root', password: secret });
  try {
    const schema = `cc_${randomUUID().replaceAll('-', '')}_migration_test`;
    diagnosticSchema = schema;
    const dir = mkdtempSync(join(process.env.TMPDIR!, 'cc-customer-migration-'));
    try {
    const [identity] = await root.query<RowDataPacket[]>('SELECT @@server_uuid uuid, @@default_storage_engine engine');
    if (identity[0]?.uuid !== expected.serverUuid || identity[0]?.engine !== 'InnoDB') configurationError();
    const [found] = await root.query<RowDataPacket[]>('SELECT COUNT(*) n FROM information_schema.schemata WHERE schema_name=?', [schema]);
    if (found[0]?.n !== 0) configurationError();
    mkdirSync(join(dir, 'meta'));
    writeFileSync(join(dir, 'meta/_journal.json'), JSON.stringify({ ...journal, entries: baseline }));
    for (const entry of baseline) copyFileSync(`drizzle/${entry.tag}.sql`, join(dir, `${entry.tag}.sql`));
    await root.query(`CREATE DATABASE \`${schema}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs`);
    const db = createDb(`mysql://root:${encodeURIComponent(secret)}@127.0.0.1:3319/${schema}`);
    try {
      await migrate(db, { migrationsFolder: dir });
      await assertLegacyMigrationTarget(db, schema, expected.serverUuid, baseline.map(entry => entry.when));
      const staffId = randomUUID(), guestId = randomUUID();
      await db.$client.execute('INSERT INTO user (id,name,email) VALUES (?,?,?)', [staffId, 'Migration synthetic staff', `${staffId}@example.invalid`]);
      await db.$client.execute('INSERT INTO order_request (id,reference,submission_key,fingerprint,contact_name,email,phone,state,pin_code,policy_version) VALUES (?,?,?,?,?,?,?,?,?,?)', [guestId, `REF-${guestId}`, `KEY-${guestId}`, 'migration-fixture', 'Migration synthetic guest', `${staffId}@example.invalid`, '9999999999', 'Delhi', '110001', 'fixture-v1']);
      const [before] = await db.$client.query<RowDataPacket[]>('SELECT * FROM order_request WHERE id=?', [guestId]);
      const [staffBefore] = await db.$client.query<RowDataPacket[]>('SELECT * FROM user WHERE id=?', [staffId]);
      if (before.length !== 1 || staffBefore.length !== 1) throw new Error('Synthetic fixture missing');
      await migrate(db, { migrationsFolder: './drizzle' });
      const [after] = await db.$client.query<RowDataPacket[]>('SELECT * FROM order_request WHERE id=?', [guestId]);
      const [staffAfter] = await db.$client.query<RowDataPacket[]>('SELECT * FROM user WHERE id=?', [staffId]);
      const [index] = await db.$client.query<RowDataPacket[]>("SELECT COLUMN_NAME name FROM information_schema.statistics WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='order_request' AND INDEX_NAME='request_customer_history_idx' ORDER BY SEQ_IN_INDEX");
      const [history] = await db.$client.query<RowDataPacket[]>('SELECT created_at FROM __drizzle_migrations ORDER BY created_at');
      const { customer_id: owner, ...remaining } = after[0] ?? {};
      const ownershipIndex = index.map(row => row.name).join(',') === 'customer_id,created_at,id';
      const guestPreserved = after.length === 1 && owner === null && isDeepStrictEqual(remaining, before[0]);
      const staffPreserved = staffAfter.length === 1 && isDeepStrictEqual(staffAfter[0], staffBefore[0]);
      if (!guestPreserved || !staffPreserved || !ownershipIndex || history.length !== journal.entries.length || history.some((row, i) => Number(row.created_at) !== journal.entries[i].when)) throw new Error('Migration preservation check failed');
      // Prove the same preflight rejects the now-migrated target and a wrong UUID.
      for (const uuid of [expected.serverUuid, 'wrong-server-uuid']) {
        try { await assertLegacyMigrationTarget(db, schema, uuid, baseline.map(entry => entry.when)); throw new Error('Unsafe target accepted'); }
        catch (error) { if ((error as { code?: string }).code !== 'CONFIGURATION') throw error; }
      }
      console.log(JSON.stringify({ schema, staffId, guestId, guestPreserved, staffPreserved, ownershipIndex, migrations: history.length, wrongServerRefused: true, premigratedRefused: true }));
    } finally { await db.$client.end(); }
    } finally { rmSync(dir, { recursive: true, force: true }); }
  } finally { await root.end(); }
}
run().catch(() => { console.error(`Migration rehearsal failed; isolated target ${diagnosticSchema ?? '(not created)'} retained for diagnosis.`); process.exitCode = 1; });
