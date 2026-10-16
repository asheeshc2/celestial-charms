import { check, index, int, mysqlTable, text, timestamp, varchar } from 'drizzle-orm/mysql-core';
import { sql } from 'drizzle-orm';
import { key, createdAt, updatedAt } from './common';
import { user } from './auth';

// A singleton configuration. Ciphertext is authenticated-encrypted with an
// operator-held key outside the database; no plaintext or key column exists.
export const smtpConfig = mysqlTable('smtp_config', {
  id: key('id', 32).primaryKey(),
  host: varchar('host', { length: 255 }),
  port: int('port'),
  tlsMode: varchar('tls_mode', { length: 16 }),
  username: varchar('username', { length: 255 }),
  senderAddress: varchar('sender_address', { length: 255 }),
  senderName: varchar('sender_name', { length: 255 }),
  passwordCiphertext: text('password_ciphertext'),
  version: int('version').default(1).notNull(),
  deliveryConfirmedAt: timestamp('delivery_confirmed_at', { fsp: 3 }),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
}, t => [
  check('smtp_config_version_positive', sql`${t.version} >= 1`),
  check('smtp_config_port_allowed', sql`${t.port} IS NULL OR ${t.port} IN (465, 587)`),
  check('smtp_config_tls_allowed', sql`${t.tlsMode} IS NULL OR ${t.tlsMode} IN ('implicit', 'starttls')`),
]);

export const smtpTestChallenge = mysqlTable('smtp_test_challenge', {
  id: key('id').primaryKey(),
  configId: key('config_id', 32).notNull().references(() => smtpConfig.id, { onDelete: 'cascade' }),
  actorId: varchar('actor_id', { length: 36 }).notNull().references(() => user.id),
  configVersion: int('config_version').notNull(),
  recipientHash: varchar('recipient_hash', { length: 64 }),
  challengeHash: varchar('challenge_hash', { length: 128 }).notNull(),
  expiresAt: timestamp('expires_at', { fsp: 3 }).notNull(),
  consumedAt: timestamp('consumed_at', { fsp: 3 }),
  createdAt: createdAt(),
}, t => [index('smtp_test_challenge_config_idx').on(t.configId, t.expiresAt)]);
