import { sql } from 'drizzle-orm';
import {
  mysqlTable,
  int,
  text,
  mysqlEnum,
  varchar,
  check,
  index,
} from 'drizzle-orm/mysql-core';
import { key, createdAt, updatedAt } from './common';
import { productVariant } from './catalog';
import { user } from './auth';
export const inventoryBalance = mysqlTable(
  'inventory_balance',
  {
    variantId: key('variant_id')
      .primaryKey()
      .references(() => productVariant.id),
    quantity: int('quantity').notNull(),
    version: int('version').default(1).notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('inventory_quantity_bound', sql`${t.quantity} BETWEEN 0 AND 1000000`),
    check('inventory_version_positive', sql`${t.version} >= 1`),
  ],
);
export const capacityBalance = mysqlTable(
  'capacity_balance',
  {
    variantId: key('variant_id')
      .primaryKey()
      .references(() => productVariant.id),
    quantity: int('quantity').notNull(),
    version: int('version').default(1).notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('capacity_quantity_bound', sql`${t.quantity} BETWEEN 0 AND 1000000`),
    check('capacity_version_positive', sql`${t.version} >= 1`),
  ],
);
export const inventoryAdjustment = mysqlTable(
  'inventory_adjustment',
  {
    id: key('id').primaryKey(),
    variantId: key('variant_id')
      .notNull()
      .references(() => productVariant.id),
    kind: mysqlEnum('kind', ['STOCK', 'CAPACITY']).notNull(),
    actorId: varchar('actor_id', { length: 36 })
      .notNull()
      .references(() => user.id),
    beforeQuantity: int('before_quantity').notNull(),
    afterQuantity: int('after_quantity').notNull(),
    delta: int('delta').notNull(),
    balanceVersion: int('balance_version').notNull(),
    reason: text('reason').notNull(),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'adjustment_balances_bound',
      sql`${t.beforeQuantity} BETWEEN 0 AND 1000000 AND ${t.afterQuantity} BETWEEN 0 AND 1000000 AND ${t.delta} = ${t.afterQuantity} - ${t.beforeQuantity} AND ${t.balanceVersion} >= 1`,
    ),
    check(
      'adjustment_reason_bound',
      sql`OCTET_LENGTH(${t.reason}) BETWEEN 1 AND 2000`,
    ),
    index('adjustment_variant_idx').on(t.variantId, t.createdAt),
  ],
);
