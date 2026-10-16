import { boolean, index, mysqlTable, text, timestamp, varchar } from 'drizzle-orm/mysql-core';
import { key, createdAt, updatedAt } from './common';

// Customer auth is a separate identity namespace; no FK to staff user.
export const customerUser = mysqlTable('customer_user', {
  id: key('id').primaryKey(),
  name: varchar('name', { length: 255 }).notNull(),
  email: varchar('email', { length: 255 }).notNull().unique(),
  emailVerified: boolean('email_verified').default(false).notNull(),
  active: boolean('active').default(true).notNull(),
  image: text('image'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export const customerSession = mysqlTable('customer_session', {
  id: key('id').primaryKey(),
  expiresAt: timestamp('expires_at', { fsp: 3 }).notNull(),
  token: varchar('token', { length: 255 }).notNull().unique(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  ipAddress: text('ip_address'),
  userAgent: text('user_agent'),
  userId: key('user_id').notNull().references(() => customerUser.id, { onDelete: 'cascade' }),
}, t => [index('customer_session_user_idx').on(t.userId)]);

export const customerAccount = mysqlTable('customer_account', {
  id: key('id').primaryKey(),
  accountId: text('account_id').notNull(),
  providerId: text('provider_id').notNull(),
  userId: key('user_id').notNull().references(() => customerUser.id, { onDelete: 'cascade' }),
  accessToken: text('access_token'),
  refreshToken: text('refresh_token'),
  idToken: text('id_token'),
  accessTokenExpiresAt: timestamp('access_token_expires_at', { fsp: 3 }),
  refreshTokenExpiresAt: timestamp('refresh_token_expires_at', { fsp: 3 }),
  scope: text('scope'),
  password: text('password'),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('customer_account_user_idx').on(t.userId)]);

export const customerVerification = mysqlTable('customer_verification', {
  id: key('id').primaryKey(),
  identifier: varchar('identifier', { length: 255 }).notNull(),
  // Only a token digest may be written here by the auth service.
  value: text('value').notNull(),
  expiresAt: timestamp('expires_at', { fsp: 3 }).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [index('customer_verification_identifier_idx').on(t.identifier)]);

export const customerProfile = mysqlTable('customer_profile', {
  customerId: key('customer_id').primaryKey().references(() => customerUser.id, { onDelete: 'cascade' }),
  name: varchar('name', { length: 255 }),
  phone: varchar('phone', { length: 32 }),
  state: varchar('state', { length: 64 }),
  pinCode: varchar('pin_code', { length: 6 }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});
