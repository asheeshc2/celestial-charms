import { sql } from 'drizzle-orm';
import {
  mysqlTable,
  varchar,
  mysqlEnum,
  json,
  int,
  timestamp,
  primaryKey,
  check,
  index,
} from 'drizzle-orm/mysql-core';
import { key, createdAt } from './common';
import { user } from './auth';
import { ROLES } from '../../modules/shared/types';
export const role = mysqlTable('role', {
  name: mysqlEnum('name', ROLES).primaryKey(),
});
export const userRole = mysqlTable(
  'user_role',
  {
    userId: varchar('user_id', { length: 36 })
      .notNull()
      .references(() => user.id),
    roleName: mysqlEnum('role_name', ROLES)
      .notNull()
      .references(() => role.name),
  },
  (t) => [primaryKey({ columns: [t.userId, t.roleName] })],
);
export type AuditMetadata = Partial<
  Record<
    | 'changedFields'
    | 'reasonCode'
    | 'version'
    | 'beforeQuantity'
    | 'afterQuantity'
    | 'delta'
    | 'fulfillmentMode'
    | 'status',
    string | number | string[]
  >
>;
export const auditEvent = mysqlTable(
  'audit_event',
  {
    id: key('id').primaryKey(),
    actorId: varchar('actor_id', { length: 36 })
      .notNull()
      .references(() => user.id),
    action: key('action', 64).notNull(),
    entityType: key('entity_type', 64).notNull(),
    entityId: key('entity_id', 128).notNull(),
    metadata: json('metadata').$type<AuditMetadata>(),
    createdAt: createdAt(),
  },
  (t) => [index('audit_entity_idx').on(t.entityType, t.entityId, t.createdAt)],
);
export const rateLimitRecord = mysqlTable(
  'rate_limit_record',
  {
    key: key('key', 128).primaryKey(),
    count: int('count').notNull(),
    windowStart: timestamp('window_start', { fsp: 3 }).notNull(),
    expiresAt: timestamp('expires_at', { fsp: 3 }).notNull(),
  },
  (t) => [
    check('rate_limit_count_bound', sql`${t.count} BETWEEN 0 AND 1000000`),
    index('rate_limit_expiry_idx').on(t.expiresAt),
  ],
);
