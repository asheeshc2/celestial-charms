import { drizzle } from 'drizzle-orm/mysql2';
import mysql, { type Pool } from 'mysql2/promise';
import { ServiceError } from '../lib/errors';
import * as schema from './schema';

function createPool(url: string) {
  return mysql.createPool({ uri: url, timezone: 'Z', connectionLimit: 5, multipleStatements: false });
}

// Owned callers (health probes, scripts) must remain free to end their pool.
export function createDb(url: string) {
  return drizzle(createPool(url), { schema, mode: 'default' });
}

const runtimePoolKey = Symbol.for('celestial-charms.runtime-db-pool');
const runtimeGlobal = globalThis as typeof globalThis & {
  [runtimePoolKey]?: { url: string; pool: Pool };
};

// The worker owns this pool: requests and module reloads must not end it.
export function getRuntimeDb(url: string): AppDb {
  let cached = runtimeGlobal[runtimePoolKey];
  if (cached && cached.url !== url) {
    throw new ServiceError('CONFIGURATION', 'Runtime database configuration changed; restart required.');
  }
  if (!cached) {
    cached = { url, pool: createPool(url) };
    runtimeGlobal[runtimePoolKey] = cached;
  }
  // Keep schema/auth state local to the current module graph, not the worker.
  return drizzle(cached.pool, { schema, mode: 'default' });
}
export type AppDb = ReturnType<typeof createDb>;
export type AppTx = Parameters<Parameters<AppDb['transaction']>[0]>[0];
