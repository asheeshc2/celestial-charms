import type { RowDataPacket } from 'mysql2';
import type { AppDb } from '../src/db/client';
import { configurationError } from './test-target';

const rehearsalName = /^cc_[a-f0-9]{32}_migration_test$/;

/** Preflight before fixture writes: never accept a shared or partly migrated target. */
export async function assertLegacyMigrationTarget(db: AppDb, name: string, expectedUuid: string, baseline: number[]): Promise<void> {
  if (!rehearsalName.test(name) || !expectedUuid || baseline.length !== 9) configurationError();
  const [identity] = await db.$client.query<RowDataPacket[]>('SELECT DATABASE() db, @@server_uuid uuid, @@default_storage_engine engine');
  if (identity[0]?.db !== name || identity[0]?.uuid !== expectedUuid || identity[0]?.engine !== 'InnoDB') configurationError();
  const [tables] = await db.$client.query<RowDataPacket[]>("SELECT COUNT(*) n FROM information_schema.tables WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('customer_user','customer_account','customer_session','customer_verification','customer_profile','smtp_config','smtp_test_challenge')");
  if (tables[0]?.n !== 0) configurationError();
  const [migrations] = await db.$client.query<RowDataPacket[]>('SELECT created_at FROM __drizzle_migrations ORDER BY created_at');
  if (migrations.length !== baseline.length || migrations.some((row, i) => Number(row.created_at) !== baseline[i])) configurationError();
}
