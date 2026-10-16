import { sql } from 'drizzle-orm';
import {
  mysqlTable,
  varchar,
  text,
  mysqlEnum,
  int,
  timestamp,
  check,
  unique,
  index,
  foreignKey,
} from 'drizzle-orm/mysql-core';
import { key, minor, createdAt, updatedAt } from './common';
import { product, productVariant } from './catalog';
import { user } from './auth';
import { customerUser } from './customer';
import {policyPublication} from './content';
import {
  FULFILLMENT_MODES,
  REQUEST_STATUSES,
} from '../../modules/shared/types';
export const orderRequest = mysqlTable(
  'order_request',
  {
    id: key('id').primaryKey(),
    reference: key('reference', 64).notNull().unique(),
    submissionKey: key('submission_key', 128).notNull().unique(),
    fingerprint: key('fingerprint', 128).notNull(),
    contactName: varchar('contact_name', { length: 255 }).notNull(),
    email: varchar('email', { length: 255 }).notNull(),
    // Never backfill by email: historical and future guest rows remain NULL.
    customerId: key('customer_id').references(() => customerUser.id),
    phone: varchar('phone', { length: 32 }).notNull(),
    state: varchar('state', { length: 64 }).notNull(),
    pinCode: varchar('pin_code', { length: 6 }).notNull(),
    note: text('note'),
    status: mysqlEnum('status', REQUEST_STATUSES)
      .default('AWAITING_REVIEW')
      .notNull(),
    version: int('version').default(1).notNull(),
    currency: mysqlEnum('currency', ['INR']).default('INR').notNull(),
    merchandiseMinor: minor('merchandise_minor'),
    policyVersion: key('policy_version', 64).notNull(),
    // NULL identifies pre-migration requests whose accepted body cannot be proven.
    policySnapshotId: key('policy_snapshot_id').references(() => policyPublication.id),
    policyAcknowledgedAt: timestamp('policy_acknowledged_at', { fsp: 3 })
      .defaultNow()
      .notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check('request_version_positive', sql`${t.version} >= 1`),
    check(
      'request_note_bound',
      sql`${t.note} IS NULL OR OCTET_LENGTH(${t.note}) <= 2000`,
    ),
    check(
      'request_subtotal_safe',
      sql`${t.merchandiseMinor} IS NULL OR ${t.merchandiseMinor} BETWEEN 0 AND 9007199254740991`,
    ),
    index('request_queue_idx').on(t.status, t.createdAt),
    index('request_customer_history_idx').on(t.customerId, t.createdAt, t.id),
  ],
);
export const requestItem = mysqlTable(
  'request_item',
  {
    id: key('id').primaryKey(),
    requestId: key('request_id')
      .notNull()
      .references(() => orderRequest.id),
    productId: key('product_id')
      .notNull()
      .references(() => product.id),
    variantId: key('variant_id').notNull(),
    productName: varchar('product_name', { length: 255 }).notNull(),
    variantName: varchar('variant_name', { length: 255 }).notNull(),
    sku: key('sku', 64).notNull(),
    quantity: int('quantity').notNull(),
    unitPriceMinor: minor('unit_price_minor'),
    currency: mysqlEnum('currency', ['INR']).default('INR').notNull(),
    fulfillmentMode: mysqlEnum('fulfillment_mode', FULFILLMENT_MODES).notNull(),
    leadTime: varchar('lead_time', { length: 500 }),
  },
  (t) => [
    foreignKey({
      columns: [t.productId, t.variantId],
      foreignColumns: [productVariant.productId, productVariant.id],
      name: 'request_item_variant_fk',
    }),
    check('request_item_quantity_bound', sql`${t.quantity} BETWEEN 1 AND 99`),
    check(
      'request_item_price_bound',
      sql`${t.unitPriceMinor} IS NULL OR ${t.unitPriceMinor} BETWEEN 0 AND 1000000000`,
    ),
    index('request_item_request_idx').on(t.requestId),
  ],
);
export const requestEvent = mysqlTable(
  'request_event',
  {
    id: key('id').primaryKey(),
    requestId: key('request_id')
      .notNull()
      .references(() => orderRequest.id),
    actorId: varchar('actor_id', { length: 36 }).references(() => user.id),
    fromStatus: mysqlEnum('from_status', REQUEST_STATUSES),
    toStatus: mysqlEnum('to_status', REQUEST_STATUSES).notNull(),
    requestVersion: int('request_version').notNull(),
    notes: text('notes'),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'event_note_bound',
      sql`${t.notes} IS NULL OR OCTET_LENGTH(${t.notes}) <= 2000`,
    ),
    check('event_version_positive', sql`${t.requestVersion} >= 1`),
    index('request_event_history_idx').on(t.requestId, t.createdAt),
    index('request_event_cursor_idx').on(t.requestId, t.requestVersion, t.id),
  ],
);
export const requestQuote = mysqlTable(
  'request_quote',
  {
    id: key('id').primaryKey(),
    requestId: key('request_id')
      .notNull()
      .references(() => orderRequest.id),
    version: int('version').notNull(),
    actorId: varchar('actor_id', { length: 36 }).references(() => user.id),
    currency: mysqlEnum('currency', ['INR']).default('INR').notNull(),
    merchandiseMinor: minor('merchandise_minor').notNull(),
    shippingMinor: minor('shipping_minor'),
    taxMinor: minor('tax_minor'),
    totalMinor: minor('total_minor'),
    notes: text('notes'),
    createdAt: createdAt(),
  },
  (t) => [
    unique('request_quote_version_unique').on(t.requestId, t.version),
    check('quote_version_positive', sql`${t.version} >= 1`),
    check(
      'quote_money_safe',
      sql`${t.merchandiseMinor} BETWEEN 0 AND 9007199254740991 AND (${t.shippingMinor} IS NULL OR ${t.shippingMinor} BETWEEN 0 AND 9007199254740991) AND (${t.taxMinor} IS NULL OR ${t.taxMinor} BETWEEN 0 AND 9007199254740991) AND (${t.totalMinor} IS NULL OR ${t.totalMinor} BETWEEN 0 AND 9007199254740991)`,
    ),
    check(
      'quote_total_known',
      sql`(${t.totalMinor} IS NULL AND (${t.shippingMinor} IS NULL OR ${t.taxMinor} IS NULL)) OR (${t.shippingMinor} IS NOT NULL AND ${t.taxMinor} IS NOT NULL AND ${t.totalMinor} IS NOT NULL AND ${t.totalMinor} = ${t.merchandiseMinor} + ${t.shippingMinor} + ${t.taxMinor})`,
    ),
    check(
      'quote_note_bound',
      sql`${t.notes} IS NULL OR OCTET_LENGTH(${t.notes}) <= 2000`,
    ),
  ],
);
// These independent FKs do not prove same-request ownership. Task9 MUST validate
// all request-item ownership inside the quote transaction; see the mandatory
// cross-request regression and rollback gate in docs/runbooks/development.md.
export const quoteItem = mysqlTable(
  'quote_item',
  {
    id: key('id').primaryKey(),
    quoteId: key('quote_id')
      .notNull()
      .references(() => requestQuote.id),
    requestItemId: key('request_item_id')
      .notNull()
      .references(() => requestItem.id),
    quantity: int('quantity').notNull(),
    unitPriceMinor: minor('unit_price_minor').notNull(),
  },
  (t) => [
    unique('quote_request_item_unique').on(t.quoteId, t.requestItemId),
    check('quote_item_quantity_bound', sql`${t.quantity} BETWEEN 1 AND 99`),
    check(
      'quote_item_price_bound',
      sql`${t.unitPriceMinor} BETWEEN 0 AND 1000000000`,
    ),
  ],
);
