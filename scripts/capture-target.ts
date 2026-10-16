import { readFileSync } from 'node:fs';
import type { RowDataPacket } from 'mysql2';
import { createDb } from '../src/db/client';
import { loadTestEnv } from './test-env';
import { assertOwnedContainer, configurationError } from './test-target';

// Both compile-time aliasing and runtime delivery must use the same owned E2E
// connection, not merely a pair of environment flags. Never include URLs in errors.
export function assertCaptureTarget(): string {
  try {
    if (
      process.env.NODE_ENV !== 'development' ||
      process.env.TEST_PURPOSE !== 'celestial-charms-foundation' ||
      process.env.PLAYWRIGHT_CAPTURE_SMTP !== 'true' ||
      process.env.APP_URL !== 'http://127.0.0.1:3101' ||
      !process.env.DATABASE_URL ||
      process.env.DATABASE_URL !== process.env.E2E_DATABASE_URL
    ) configurationError();
    const env = loadTestEnv();
    if (process.env.DATABASE_URL !== env.E2E_DATABASE_URL) configurationError();
    assertOwnedContainer();
    return env.E2E_DATABASE_URL;
  } catch {
    return configurationError();
  }
}

export async function assertCaptureRuntimeTarget(): Promise<void> {
  const url = assertCaptureTarget();
  const db = createDb(url);
  try {
    const expected = JSON.parse(readFileSync('.tools/test-target.json', 'utf8')) as { serverUuid: string };
    const [rows] = await db.$client.query<RowDataPacket[]>(
      'SELECT DATABASE() db, @@server_uuid uuid, @@default_storage_engine engine',
    );
    if (
      rows[0]?.db !== 'celestial_charms_e2e_test' ||
      rows[0]?.uuid !== expected.serverUuid ||
      rows[0]?.engine !== 'InnoDB'
    ) configurationError();
  } catch {
    configurationError();
  } finally {
    await db.$client.end();
  }
}
