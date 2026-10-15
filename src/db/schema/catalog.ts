import { sql } from 'drizzle-orm';
import {
  mysqlTable,
  varchar,
  text,
  mysqlEnum,
  int,
  check,
  primaryKey,
  unique,
  index,
} from 'drizzle-orm/mysql-core';
import { key, minor, createdAt, updatedAt } from './common';
import {
  FULFILLMENT_MODES,
  PUBLICATION_STATES,
} from '../../modules/shared/types';
export const product = mysqlTable(
  'product',
  {
    id: key('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: key('slug', 128).notNull().unique(),
    description: text('description'),
    materials: text('materials'),
    care: text('care'),
    safety: text('safety'),
    status: mysqlEnum('status', PUBLICATION_STATES).default('DRAFT').notNull(),
    fulfillmentMode: mysqlEnum('fulfillment_mode', FULFILLMENT_MODES).notNull(),
    leadTime: varchar('lead_time', { length: 500 }),
    version: int('version').default(1).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      'product_slug_valid',
      sql`${t.slug} REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
    check('product_version_positive', sql`${t.version} >= 1`),
    index('product_publication_idx').on(t.status, t.fulfillmentMode),
  ],
);
export const productVariant = mysqlTable(
  'product_variant',
  {
    id: key('id').primaryKey(),
    productId: key('product_id')
      .notNull()
      .references(() => product.id),
    name: varchar('name', { length: 255 }).notNull(),
    sku: key('sku', 64).notNull().unique(),
    currency: mysqlEnum('currency', ['INR']).default('INR').notNull(),
    priceMinor: minor('price_minor'),
    mode: mysqlEnum('mode', FULFILLMENT_MODES).default('READY_STOCK').notNull(),
    leadTime: varchar('lead_time', { length: 500 }),
    position: int('position').default(0).notNull(),
    weightGrams: int('weight_grams'),
    lengthMm: int('length_mm'),
    widthMm: int('width_mm'),
    heightMm: int('height_mm'),
    taxClassification: varchar('tax_classification', { length: 64 }),
    version: int('version').default(1).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    unique('variant_product_id_unique').on(t.productId, t.id),
    check('variant_sku_valid', sql`${t.sku} REGEXP '^[A-Za-z0-9._-]{1,64}$'`),
    check(
      'variant_price_bound',
      sql`${t.priceMinor} IS NULL OR ${t.priceMinor} BETWEEN 0 AND 1000000000`,
    ),
    check('variant_version_positive', sql`${t.version} >= 1`),
    check(
      'variant_dimensions_bound',
      sql`(${t.weightGrams} IS NULL OR ${t.weightGrams} >= 0) AND (${t.lengthMm} IS NULL OR ${t.lengthMm} >= 0) AND (${t.widthMm} IS NULL OR ${t.widthMm} >= 0) AND (${t.heightMm} IS NULL OR ${t.heightMm} >= 0)`,
    ),
  ],
);
export const category = mysqlTable(
  'category',
  {
    id: key('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: key('slug', 128).notNull().unique(),
    description: text('description'),
    status: mysqlEnum('status', PUBLICATION_STATES).default('DRAFT').notNull(),
    parentId: key('parent_id'),
    version: int('version').default(1).notNull(),
  },
  (t) => [
    check(
      'category_slug_valid',
      sql`${t.slug} REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
  ],
);
export const collection = mysqlTable(
  'collection',
  {
    id: key('id').primaryKey(),
    name: varchar('name', { length: 255 }).notNull(),
    slug: key('slug', 128).notNull().unique(),
    description: text('description'),
    status: mysqlEnum('status', PUBLICATION_STATES).default('DRAFT').notNull(),
    version: int('version').default(1).notNull(),
  },
  (t) => [
    check(
      'collection_slug_valid',
      sql`${t.slug} REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
  ],
);
export const productCategory = mysqlTable(
  'product_category',
  {
    productId: key('product_id')
      .notNull()
      .references(() => product.id),
    categoryId: key('category_id')
      .notNull()
      .references(() => category.id),
    position: int('position').default(0).notNull(),
  },
  (t) => [primaryKey({ columns: [t.productId, t.categoryId] })],
);
export const productCollection = mysqlTable(
  'product_collection',
  {
    productId: key('product_id')
      .notNull()
      .references(() => product.id),
    collectionId: key('collection_id')
      .notNull()
      .references(() => collection.id),
    position: int('position').default(0).notNull(),
  },
  (t) => [primaryKey({ columns: [t.productId, t.collectionId] })],
);
export const mediaAsset = mysqlTable(
  'media_asset',
  {
    id: key('id').primaryKey(),
    state: mysqlEnum('state', ['STAGED', 'PROCESSED', 'ATTACHED', 'PUBLISHED'])
      .default('STAGED')
      .notNull(),
    stagingKey: key('staging_key', 255),
    processedKey: key('processed_key', 255).unique(),
    mimeType: varchar('mime_type', { length: 64 }),
    byteSize: int('byte_size'),
    width: int('width'),
    height: int('height'),
    createdAt: createdAt(),
  },
  (t) => [
    check(
      'media_size_bound',
      sql`(${t.byteSize} IS NULL OR ${t.byteSize} BETWEEN 1 AND 10485760) AND (${t.width} IS NULL OR ${t.width} > 0) AND (${t.height} IS NULL OR ${t.height} > 0) AND (${t.width} IS NULL OR ${t.height} IS NULL OR CAST(${t.width} AS SIGNED) * CAST(${t.height} AS SIGNED) <= 24000000)`,
    ),
    check(
      'media_processed_requires_key',
      sql`${t.state} = 'STAGED' OR (${t.processedKey} IS NOT NULL AND ${t.mimeType} IS NOT NULL AND ${t.width} IS NOT NULL AND ${t.height} IS NOT NULL)`,
    ),
  ],
);
export const productMedia = mysqlTable(
  'product_media',
  {
    productId: key('product_id')
      .notNull()
      .references(() => product.id),
    mediaId: key('media_id')
      .notNull()
      .references(() => mediaAsset.id),
    altText: varchar('alt_text', { length: 500 }).notNull(),
    position: int('position').notNull(),
  },
  (t) => [
    primaryKey({ columns: [t.productId, t.mediaId] }),
    unique('product_media_media_id_unique').on(t.mediaId),
    unique('product_media_position_unique').on(t.productId, t.position),
    check('media_position_bound', sql`${t.position} >= 0`),
  ],
);
