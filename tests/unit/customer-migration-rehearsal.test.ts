import { expect, it } from 'vitest';
import { assertLegacyMigrationTarget } from '../../scripts/customer-migration-target';

// Break caught: a migration rehearsal accepts the wrong server/schema, or an
// already migrated schema, and writes synthetic rows into existing data.
const baseline = Array.from({ length: 9 }, (_, index) => 1000 + index);
function target(overrides: Partial<{ db: string; uuid: string; engine: string; migrations: number[]; customerTables: number }> = {}) {
  const state = {
    db: 'cc_0123456789abcdef0123456789abcdef_migration_test',
    uuid: 'owned-restore-server',
    engine: 'InnoDB',
    migrations: baseline,
    customerTables: 0,
    ...overrides,
  };
  const db = { $client: { query: async (sql: string) => {
    if (sql.includes('@@server_uuid')) return [[{ db: state.db, uuid: state.uuid, engine: state.engine }]];
    if (sql.includes('information_schema.tables')) return [[{ n: state.customerTables }]];
    if (sql.includes('__drizzle_migrations')) return [state.migrations.map(created_at => ({ created_at }))];
    throw new Error('Unexpected query');
  } } };
  return db as never;
}
const name = 'cc_0123456789abcdef0123456789abcdef_migration_test';
it('accepts only exact owned pre-0009 schema and journal', async () => {
  await expect(assertLegacyMigrationTarget(target(), name, 'owned-restore-server', baseline)).resolves.toBeUndefined();
});
it.each([
  ['wrong UUID', { uuid: 'different-server' }],
  ['wrong database', { db: 'celestial_charms_integration_test' }],
  ['wrong engine', { engine: 'MyISAM' }],
  ['pre-migrated journal', { migrations: [...baseline, 1009] }],
  ['customer table with stale journal', { customerTables: 1 }],
  ['empty journal', { migrations: [] }],
  ['unexpected migration order', { migrations: [...baseline].reverse() }],
])('refuses %s before fixture insertion', async (_label, state) => {
  await expect(assertLegacyMigrationTarget(target(state), name, 'owned-restore-server', baseline))
    .rejects.toMatchObject({ code: 'CONFIGURATION' });
});
it('refuses an arbitrary schema name', async () => {
  await expect(assertLegacyMigrationTarget(target(), 'celestial_charms_integration_test', 'owned-restore-server', baseline))
    .rejects.toMatchObject({ code: 'CONFIGURATION' });
});
