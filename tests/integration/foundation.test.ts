import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { sql } from 'drizzle-orm';
import type { RowDataPacket } from 'mysql2';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import { withTransaction } from '../../src/db/transaction';
import { user } from '../../src/db/schema/auth';
import type { AppDb } from '../../src/db/client';
let db: AppDb;
beforeAll(async () => {
  db = await getTestDb();
  await resetTestDatabase(db);
  const [rows] = await db.$client.query<RowDataPacket[]>('SELECT VERSION() version, @@default_storage_engine engine');
  expect(rows[0].version).toMatch(/^8\.4\./);
  expect(rows[0].engine).toBe('InnoDB');
});
afterAll(async () => { await db.$client.end(); });
afterEach(() => { vi.unstubAllEnvs(); });
// Breaks caught: omitted test-target guard, missing transaction boundary,
// missing unique/check constraints, drift in migration engines/collations.
describe('foundation', () => {
  it('rejects_non_test_database', async () => {
    vi.stubEnv('TEST_DATABASE_URL', 'mysql://test.invalid/celestial_charms');
    await expect(getTestDb().then(async connection => { await connection.$client.end(); return 'unexpected acceptance'; })).rejects.toMatchObject({ code: 'CONFIGURATION' });
  });
  it('rolls_back_all_writes_on_failure', async () => {
    await db.delete(user).where(sql`id = 'rollback-fixture'`);
    await expect(withTransaction(db, async tx => {
      await tx.insert(user).values({ id: 'rollback-fixture', name: 'Synthetic rollback', email: 'rollback@example.invalid' });
      throw new Error('intentional rollback');
    })).rejects.toThrow('intentional rollback');
    const rows = await db.select().from(user).where(sql`id = 'rollback-fixture'`);
    expect(rows).toHaveLength(0);
  });
  it('rejects_duplicate_sku_and_negative_balance', async () => {
    const [tables] = await db.$client.query<RowDataPacket[]>("SELECT TABLE_NAME name FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE()");
    expect(tables.map(row => row.name)).toContain('product_variant');
    // Once migrations exist, execute the actual constraints, not source-text checks.
    await db.$client.execute("INSERT INTO product (id,name,slug,status,fulfillment_mode) VALUES ('constraints-product','Synthetic','constraints-product','DRAFT','READY_STOCK')");
    await db.$client.execute("INSERT INTO product_variant (id,product_id,name,sku,price_minor) VALUES ('constraints-variant','constraints-product','Synthetic','EXACT-SKU',100)");
    await expect(db.$client.execute("INSERT INTO product_variant (id,product_id,name,sku,price_minor) VALUES ('duplicate-variant','constraints-product','Synthetic','EXACT-SKU',100)")).rejects.toMatchObject({ code: 'ER_DUP_ENTRY' });
    await expect(db.$client.execute("INSERT INTO inventory_balance (variant_id,quantity,version) VALUES ('constraints-variant',-1,1)")).rejects.toMatchObject({ code: 'ER_CHECK_CONSTRAINT_VIOLATED' });
  });
  it('uses_innodb_and_expected_collations', async () => {
    const [rows] = await db.$client.query<RowDataPacket[]>('SELECT TABLE_NAME name, ENGINE engine, TABLE_COLLATION collation FROM information_schema.tables WHERE TABLE_SCHEMA = DATABASE()');
    expect(rows.map(r => r.name)).toEqual(expect.arrayContaining(['user','session','account','verification','product','inventory_balance','capacity_balance','order_request','request_item','request_event','request_quote','quote_item','audit_event']));
    for (const row of rows) { expect(row.engine).toBe('InnoDB'); expect(row.collation).toBe('utf8mb4_0900_as_cs'); }
  });
});
