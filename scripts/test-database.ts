import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { loadTestEnv } from './test-env';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { createDb } from '../src/db/client';
import {
  assertOwnedContainer,
  CONTAINER,
  configurationError,
  TEST_SCHEMAS,
} from './test-target';
const testEnv = loadTestEnv();
assertOwnedContainer();
if (testEnv.TEST_PURPOSE !== 'celestial-charms-foundation')
  configurationError();
let url: URL;
try {
  url = new URL(testEnv.TEST_DATABASE_URL);
} catch {
  configurationError();
}
if (
  url.protocol !== 'mysql:' ||
  url.search ||
  url.hash ||
  url.hostname !== '127.0.0.1' ||
  url.port !== '3318' ||
  url.username !== 'cc_test' ||
  url.pathname !== '/celestial_charms_integration_test'
)
  configurationError();
// Recreate only the two exact disposable schemas in this worktree's container.
const sql = TEST_SCHEMAS.map(
  (name) =>
    `DROP DATABASE IF EXISTS \`${name}\`; CREATE DATABASE \`${name}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs; GRANT ALL ON \`${name}\`.* TO 'cc_test'@'%';`,
).join('\n');
execFileSync(
  'docker',
  [
    'exec',
    '-i',
    CONTAINER,
    'sh',
    '-c',
    'read -r MYSQL_PWD < /run/secrets/mysql-root; export MYSQL_PWD; exec mysql -uroot',
  ],
  { input: sql, stdio: ['pipe', 'pipe', 'pipe'] },
);
let serverUuid = '';
for (const name of TEST_SCHEMAS) {
  url.pathname = '/' + name;
  const db = createDb(url.href);
  try {
    await migrate(db, { migrationsFolder: './drizzle' });
    const [rows] = await db.$client.query<import('mysql2').RowDataPacket[]>(
      'SELECT @@server_uuid uuid',
    );
    serverUuid = rows[0].uuid;
    console.log(`Migrated guarded ${name}.`);
  } finally {
    await db.$client.end();
  }
}
writeFileSync('.tools/test-target.json', JSON.stringify({ serverUuid }), {
  mode: 0o600,
});
// Both URLs and fixture secrets were validated before any Docker/DB access.
