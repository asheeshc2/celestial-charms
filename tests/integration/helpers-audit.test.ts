import { afterAll, afterEach, beforeAll, expect, it, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import { seedActor, seedCatalog, seedPolicy } from '../helpers/fixtures';
import { appendAudit, withTransaction } from '../../src/db/transaction';
import { auditEvent, userRole, product, productVariant, inventoryBalance, capacityBalance, contentPage } from '../../src/db/schema';
import type { AppDb } from '../../src/db/client';
let db: AppDb;
beforeAll(async()=>{db=await getTestDb(); await resetTestDatabase(db);});
afterAll(async()=>{await db.$client.end();});
afterEach(()=>vi.unstubAllEnvs());
// Missing strict allowlist/purpose or in-transaction audit write is the break.
it.each([
 ['TEST_PURPOSE','other'],
 ['TEST_DATABASE_URL','mysql://cc_test@127.0.0.1:3318/arbitrary_test'],
 ['TEST_DATABASE_URL','mysql://cc_test@localhost:3318/celestial_charms_integration_test'],
 ['TEST_DATABASE_URL','mysql://cc_test@127.0.0.1:3306/celestial_charms_integration_test'],
])('rejects unsafe %s %s before connecting',async(key,value)=>{
 vi.stubEnv(key,value);
 await expect(getTestDb().then(async d=>{await d.$client.end();})).rejects.toMatchObject({code:'CONFIGURATION'});
});
it('seeds server-owned actor roles without login credentials',async()=>{
 const actor=await seedActor(db,['OWNER','REQUEST_MANAGER']);
 expect(actor.id).not.toBe('');
 expect(actor.roles).toEqual(['OWNER','REQUEST_MANAGER']);
 expect((await db.select().from(userRole).where(eq(userRole.userId,actor.id))).map(r=>r.roleName).sort()).toEqual(['OWNER','REQUEST_MANAGER']);
});
it.each(['READY_STOCK','MADE_TO_ORDER','SOURCED_ON_REQUEST'] as const)('seeds a guarded %s catalog fixture with exact SKU',async mode=>{
 const sku='Synthetic-'+mode;
 const fixture=await seedCatalog(db,{mode,quantity:7,priceMinor:12345,status:'PUBLISHED',sku});
 expect(fixture.productId).not.toBe(''); expect(fixture.balanceVersion).toBe(1);
 expect(await db.select().from(product).where(eq(product.id,fixture.productId))).toMatchObject([{status:'PUBLISHED',fulfillmentMode:mode,slug:fixture.slug}]);
 expect(await db.select().from(productVariant).where(eq(productVariant.id,fixture.variantId))).toMatchObject([{sku,priceMinor:12345}]);
 const stock=await db.select().from(inventoryBalance).where(eq(inventoryBalance.variantId,fixture.variantId));
 const capacity=await db.select().from(capacityBalance).where(eq(capacityBalance.variantId,fixture.variantId));
 expect(stock).toHaveLength(mode==='READY_STOCK'?1:0); expect(capacity).toHaveLength(mode==='MADE_TO_ORDER'?1:0);
 if(mode!=='SOURCED_ON_REQUEST') expect((mode==='READY_STOCK'?stock:capacity)[0].quantity).toBe(7);
});
it('publishes only a clearly synthetic policy version in tests',async()=>{
 await seedPolicy(db,'synthetic-fixture-v1');
 expect(await db.select().from(contentPage).where(eq(contentPage.version,'synthetic-fixture-v1'))).toMatchObject([{status:'PUBLISHED',body:expect.stringContaining('Synthetic test fixture')}]);
});
it('commits audit metadata and rolls audit back with mutation',async()=>{
 const actor=await seedActor(db,['OWNER']);
 await withTransaction(db,tx=>appendAudit(tx,{actorId:actor.id,action:'TEST_CHANGE',entityType:'product',entityId:'synthetic',metadata:{version:2,changedFields:['name']}}));
 expect(await db.select().from(auditEvent).where(eq(auditEvent.actorId,actor.id))).toMatchObject([{metadata:{version:2,changedFields:['name']}}]);
 await expect(withTransaction(db,async tx=>{await appendAudit(tx,{actorId:actor.id,action:'TEST_ROLLBACK',entityType:'product',entityId:'synthetic'});throw new Error('rollback audit');})).rejects.toThrow('rollback audit');
 expect(await db.select().from(auditEvent).where(eq(auditEvent.actorId,actor.id))).toHaveLength(1);
});
it('rejects PII and arbitrary strings in audit metadata before writes',async()=>{
 for(const metadata of [{email:'private@example.invalid'},{reasonCode:'private@example.invalid'},{changedFields:['private@example.invalid']}]) {
  await expect(withTransaction(db,tx=>appendAudit(tx,{actorId:'unused',action:'TEST',entityType:'product',entityId:'synthetic',metadata:metadata as never}))).rejects.toMatchObject({code:'VALIDATION'});
 }
});
it('reset refuses a different schema even on the owned test server',async()=>{
 const original=process.env.TEST_DATABASE_URL!;
 vi.stubEnv('TEST_DATABASE_URL',process.env.E2E_DATABASE_URL!);
 const e2e=await getTestDb();
 try {
  await e2e.$client.execute("INSERT INTO business_setting (`key`,value) VALUES ('guard-marker','{}') ON DUPLICATE KEY UPDATE value='{}'");
  vi.stubEnv('TEST_DATABASE_URL',original);
  await expect(resetTestDatabase(e2e)).rejects.toMatchObject({code:'CONFIGURATION'});
  const [rows]=await e2e.$client.query<import('mysql2').RowDataPacket[]>("SELECT COUNT(*) n FROM business_setting WHERE `key`='guard-marker'");
  expect(rows[0].n).toBe(1);
 } finally { await e2e.$client.end(); }
});
it('reset removes only fixture rows and retains the migrated schema',async()=>{
 await db.$client.execute("INSERT INTO business_setting (`key`,value) VALUES ('reset-synthetic','{}')");
 await resetTestDatabase(db);
 const [rows]=await db.$client.query<import('mysql2').RowDataPacket[]>("SELECT COUNT(*) n FROM business_setting");
 expect(rows[0].n).toBe(0);
 const [migrations]=await db.$client.query<import('mysql2').RowDataPacket[]>('SELECT COUNT(*) n FROM __drizzle_migrations');
 expect(migrations[0].n).toBeGreaterThan(0);
});
