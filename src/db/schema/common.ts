import { customType, timestamp, bigint } from 'drizzle-orm/mysql-core';
// NO PAD binary collation: opaque identifiers and SKUs remain exact/case-sensitive.
const exact = customType<{
  data: string;
  driverData: string;
  config: { length: number };
}>({
  dataType: (config) =>
    `varchar(${config!.length}) CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_bin`,
});
export const key = (name: string, length = 36) => exact(name, { length });
export const createdAt = () =>
  timestamp('created_at', { fsp: 3 }).defaultNow().notNull();
export const updatedAt = () =>
  timestamp('updated_at', { fsp: 3 })
    .defaultNow()
    .notNull()
    .$onUpdate(() => new Date());
// SQL checks on each consumer bound bigint values below JS MAX_SAFE_INTEGER.
export const minor = (name: string) => bigint(name, { mode: 'number' });
