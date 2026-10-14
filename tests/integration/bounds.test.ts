import { afterAll, beforeAll, beforeEach, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import { seedCatalog } from '../helpers/fixtures';
import { productVariant, requestQuote } from '../../src/db/schema';
import type { AppDb } from '../../src/db/client';
let db: AppDb;
beforeAll(async () => {
  db = await getTestDb();
});
beforeEach(async () => {
  await resetTestDatabase(db);
  await db.$client.execute(
    "INSERT INTO order_request (id,reference,submission_key,fingerprint,contact_name,email,phone,state,pin_code,policy_version) VALUES ('quote-bounds','QUOTE-BOUNDS','quote-bounds-key','synthetic','Synthetic','guest@example.invalid','9999999999','Delhi','110001','synthetic')",
  );
});
afterAll(async () => {
  await db.$client.end();
});
// Binary uniqueness, bounded integer decoding, CHECK NULL semantics and FKs.
it('preserves exact case-sensitive SKUs and rejects invalid literal SKUs', async () => {
  const a = await seedCatalog(db, { sku: 'Exact.SKU_1' });
  await seedCatalog(db, { sku: 'exact.sku_1' });
  expect(
    await db
      .select()
      .from(productVariant)
      .where(eq(productVariant.id, a.variantId)),
  ).toMatchObject([{ sku: 'Exact.SKU_1' }]);
  for (const sku of ['wrong sku', 'trailing ', 'é', 'a'.repeat(65)]) {
    await expect(seedCatalog(db, { sku })).rejects.toMatchObject({
      cause:
        sku.length > 64
          ? { code: 'ER_DATA_TOO_LONG' }
          : {
              code: 'ER_CHECK_CONSTRAINT_VIOLATED',
              sqlMessage: expect.stringContaining('variant_sku_valid'),
            },
    });
  }
});
it('round-trips bounded price and rejects overflow and negative values', async () => {
  const f = await seedCatalog(db, { priceMinor: 1_000_000_000 });
  expect(
    (
      await db
        .select()
        .from(productVariant)
        .where(eq(productVariant.id, f.variantId))
    )[0].priceMinor,
  ).toBe(1_000_000_000);
  for (const priceMinor of [-1, 1_000_000_001])
    await expect(seedCatalog(db, { priceMinor })).rejects.toMatchObject({
      cause: { code: 'ER_CHECK_CONSTRAINT_VIOLATED' },
    });
});
it('rejects null or inconsistent total when both quote fees are known', async () => {
  await expect(
    db
      .insert(requestQuote)
      .values({
        id: 'null-total',
        requestId: 'quote-bounds',
        version: 1,
        merchandiseMinor: 100,
        shippingMinor: 20,
        taxMinor: 10,
        totalMinor: null,
      }),
  ).rejects.toMatchObject({ cause: { code: 'ER_CHECK_CONSTRAINT_VIOLATED' } });
  await expect(
    db
      .insert(requestQuote)
      .values({
        id: 'wrong-total',
        requestId: 'quote-bounds',
        version: 2,
        merchandiseMinor: 100,
        shippingMinor: 20,
        taxMinor: 10,
        totalMinor: 100,
      }),
  ).rejects.toMatchObject({ cause: { code: 'ER_CHECK_CONSTRAINT_VIOLATED' } });
});
it('round-trips safe bigint quote amounts and null unknowns without precision loss', async () => {
  const [fixture] = await db.$client.query<import('mysql2').RowDataPacket[]>(
    "SELECT id FROM order_request WHERE id = 'quote-bounds'",
  );
  expect(
    fixture,
    'the quote request must be seeded independently of other tests',
  ).toHaveLength(1);
  await db
    .insert(requestQuote)
    .values({
      id: 'safe-bigint',
      requestId: 'quote-bounds',
      version: 3,
      merchandiseMinor: 9_007_199_254_740_991,
    });
  expect(
    (
      await db
        .select()
        .from(requestQuote)
        .where(eq(requestQuote.id, 'safe-bigint'))
    )[0],
  ).toMatchObject({
    merchandiseMinor: 9_007_199_254_740_991,
    shippingMinor: null,
    taxMinor: null,
    totalMinor: null,
  });
  await expect(
    db
      .insert(requestQuote)
      .values({
        id: 'unsafe-bigint',
        requestId: 'quote-bounds',
        version: 4,
        merchandiseMinor: 9_007_199_254_740_992,
      }),
  ).rejects.toMatchObject({ cause: { code: 'ER_CHECK_CONSTRAINT_VIOLATED' } });
});
