import { randomUUID } from 'node:crypto';
import type { AppDb } from '../../src/db/client';
import {
  user,
  role,
  userRole,
  product,
  productVariant,
  inventoryBalance,
  capacityBalance,
  contentPage,
  policyPublication,
} from '../../src/db/schema';
import type {
  Role,
  Actor,
  FulfillmentMode,
  PublicationState,
} from '../../src/modules/shared/types';
import { assertTestDb } from './db';
export type CatalogFixture = {
  mode?: FulfillmentMode;
  quantity?: number;
  priceMinor?: number | null;
  status?: PublicationState;
  sku?: string;
};
export async function seedActor(db: AppDb, roles: Role[]): Promise<Actor> {
  await assertTestDb(db);
  const id = randomUUID();
  const uniqueRoles = [...new Set(roles)];
  await db.transaction(async (tx) => {
    await tx
      .insert(user)
      .values({
        id,
        name: 'Synthetic test actor',
        email: `synthetic-${id}@example.invalid`,
      });
    for (const name of uniqueRoles) {
      await tx
        .insert(role)
        .values({ name })
        .onDuplicateKeyUpdate({ set: { name } });
      await tx.insert(userRole).values({ userId: id, roleName: name });
    }
  });
  return { id, roles: uniqueRoles };
}
export async function seedPolicy(db: AppDb, version: string): Promise<void> {
  await assertTestDb(db);
  await db.transaction(async(tx)=>{
  await tx.insert(policyPublication).values({id:randomUUID(),slug:'privacy',version,title:'Synthetic test policy',body:'Synthetic test fixture. Not approved policy text.',provenance:'CAPTURED'});
  await tx
    .insert(contentPage)
    .values({
      id: randomUUID(),
      slug: 'privacy',
      title: 'Synthetic test policy',
      body: 'Synthetic test fixture. Not approved policy text.',
      version,
      status: 'PUBLISHED',
    })
    .onDuplicateKeyUpdate({
      set: {
        version,
        status: 'PUBLISHED',
        body: 'Synthetic test fixture. Not approved policy text.',
      },
    });
  });
}
export async function seedCatalog(db: AppDb, options: CatalogFixture = {}) {
  await assertTestDb(db);
  const productId = randomUUID(),
    variantId = randomUUID(),
    slug = 'synthetic-' + productId;
  const mode = options.mode ?? 'READY_STOCK';
  await db.transaction(async (tx) => {
    await tx
      .insert(product)
      .values({
        id: productId,
        name: 'Synthetic test product',
        slug,
        status: options.status ?? 'DRAFT',
        fulfillmentMode: mode,
        leadTime:
          mode === 'READY_STOCK'
            ? null
            : 'Synthetic lead time; review required',
      });
    await tx
      .insert(productVariant)
      .values({
        id: variantId,
        productId,
        name: 'Synthetic variant',
        sku: options.sku ?? 'SYNTHETIC-' + variantId,
        mode,
        leadTime: mode === 'READY_STOCK' ? null : 'Synthetic lead time; review required',
        priceMinor:
          options.priceMinor === undefined
            ? mode === 'SOURCED_ON_REQUEST'
              ? null
              : 100
            : options.priceMinor,
      });
    if (mode !== 'SOURCED_ON_REQUEST')
      await tx
        .insert(mode === 'READY_STOCK' ? inventoryBalance : capacityBalance)
        .values({ variantId, quantity: options.quantity ?? 5 });
  });
  return { productId, variantId, slug, balanceVersion: 1 };
}
