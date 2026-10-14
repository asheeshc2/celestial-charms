import { sql } from 'drizzle-orm';
import {
  mysqlTable,
  varchar,
  text,
  mysqlEnum,
  int,
  json,
  check,
} from 'drizzle-orm/mysql-core';
import { key, updatedAt } from './common';
import { PUBLICATION_STATES } from '../../modules/shared/types';
export const contentPage = mysqlTable(
  'content_page',
  {
    id: key('id').primaryKey(),
    slug: key('slug', 128).notNull().unique(),
    title: varchar('title', { length: 255 }).notNull(),
    body: text('body').notNull(),
    version: key('version', 64).notNull(),
    status: mysqlEnum('status', PUBLICATION_STATES).default('DRAFT').notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [
    check(
      'content_slug_valid',
      sql`${t.slug} REGEXP '^[a-z0-9]+(-[a-z0-9]+)*$'`,
    ),
  ],
);
export const businessSetting = mysqlTable(
  'business_setting',
  {
    key: key('key', 64).primaryKey(),
    value: json('value').$type<unknown>().notNull(),
    version: int('version').default(1).notNull(),
    updatedAt: updatedAt(),
  },
  (t) => [check('setting_version_positive', sql`${t.version} >= 1`)],
);
