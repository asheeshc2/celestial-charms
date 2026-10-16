import { sql } from 'drizzle-orm';
import { readFileSync } from 'node:fs';
import type { RowDataPacket } from 'mysql2';
import { createDb, type AppDb } from '../../src/db/client';
import {
  assertOwnedContainer,
  configurationError,
  TEST_SCHEMAS,
} from '../../scripts/test-target';
function testUrl(): URL {
  if (process.env.TEST_PURPOSE !== 'celestial-charms-foundation')
    configurationError();
  let url: URL;
  try {
    url = new URL(process.env.TEST_DATABASE_URL!);
  } catch {
    return configurationError();
  }
  if (
    url.protocol !== 'mysql:' ||
    url.hostname !== '127.0.0.1' ||
    url.port !== '3318' ||
    url.username !== 'cc_test' ||
    !TEST_SCHEMAS.some((name) => url.pathname === '/' + name) ||
    url.search ||
    url.hash
  )
    configurationError();
  assertOwnedContainer();
  return url;
}
export async function assertTestDb(db: AppDb): Promise<void> {
  const url = testUrl();
  const expected = JSON.parse(
    readFileSync('.tools/test-target.json', 'utf8'),
  ) as { serverUuid: string };
  const [rows] = await db.$client.query<RowDataPacket[]>(
    'SELECT DATABASE() db, @@server_uuid uuid, @@default_storage_engine engine',
  );
  if (
    rows[0].db !== url.pathname.slice(1) ||
    rows[0].uuid !== expected.serverUuid ||
    rows[0].engine !== 'InnoDB'
  )
    configurationError();
}
export async function getTestDb(): Promise<AppDb> {
  const db = createDb(testUrl().href);
  try {
    await assertTestDb(db);
    return db;
  } catch {
    await db.$client.end();
    return configurationError();
  }
}
export async function resetTestDatabase(db: AppDb): Promise<void> {
  await assertTestDb(db);
  // DELETE in FK dependency order; never DROP, disable FKs or mutate migration history.
  const tables = [
    'quote_item',
    'smtp_test_challenge',
    'request_quote',
    'request_event',
    'request_item',
    'order_request',
    'customer_session',
    'customer_account',
    'customer_profile',
    'customer_verification',
    'customer_user',
    'smtp_config',
    'inventory_adjustment',
    'inventory_balance',
    'capacity_balance',
    'product_media',
    'product_category',
    'product_collection',
    'media_asset',
    'product_variant',
    'product',
    'category',
    'collection',
    'audit_event',
    'user_role',
    'role',
    'session',
    'account',
    'verification',
    'user',
    'content_page',
    'policy_publication',
    'business_setting',
    'rate_limit_record',
  ];
  await db.transaction(async (tx) => {
    for (const table of tables)
      await tx.execute(sql`DELETE FROM ${sql.identifier(table)}`);
  });
}
