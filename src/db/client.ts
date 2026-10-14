import { drizzle } from 'drizzle-orm/mysql2';
import mysql from 'mysql2/promise';
import * as schema from './schema';
export function createDb(url: string) {
  const pool = mysql.createPool({ uri: url, timezone: 'Z', connectionLimit: 5, multipleStatements: false });
  return drizzle(pool, { schema, mode: 'default' });
}
export type AppDb = ReturnType<typeof createDb>;
export type AppTx = Parameters<Parameters<AppDb['transaction']>[0]>[0];
