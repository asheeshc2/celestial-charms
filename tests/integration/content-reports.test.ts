import {beforeAll,beforeEach,afterAll,it,expect} from 'vitest';
import {eq} from 'drizzle-orm';
import type {AppDb} from '../../src/db/client';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedActor,seedCatalog,seedPolicy} from '../helpers/fixtures';
import {contentPage,policyPublication,orderRequest,auditEvent,businessSetting} from '../../src/db/schema';
import {randomUUID} from 'node:crypto';
import {getPublicSettings,getSettings,saveSettings,saveContent} from '../../src/modules/content/service';
import {getPublishedContent,listContent} from '../../src/modules/content/queries';
import {getLaunchGates} from '../../src/modules/content/launch-gates';
import {getDashboardCounts,listAuditEvents} from '../../src/modules/reports/queries';
import {publishedSitemapPaths} from '../../src/modules/content/seo';
let db:AppDb;
beforeAll(async()=>{db=await getTestDb();});beforeEach(async()=>{await resetTestDatabase(db);});afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
it('missing contact is not a guessed email and launch is blocked',async()=>{
 const settings=await getPublicSettings(db);expect(settings.contactEmail).toBeNull();expect(settings.requestMode).toBe(true);
 const gate=await getLaunchGates(db);expect(gate.ready).toBe(false);expect(gate.missing).toContain('CONTACT_EMAIL');expect(gate.missing).toContain('PRIVACY_POLICY');
});
it('owner alone saves validated versioned settings and content with audit and stale version conflict',async()=>{
 const owner=await seedActor(db,['OWNER']);const manager=await seedActor(db,['CATALOG_MANAGER']);
 await expect(saveSettings(db,manager,{brandName:'Test',contactEmail:null},undefined)).rejects.toMatchObject({code:'FORBIDDEN'});
 expect(await saveSettings(db,owner,{brandName:'Celestial Test',contactEmail:'owner@example.test'},undefined)).toEqual({version:1});
 await expect(saveSettings(db,owner,{brandName:'Other',contactEmail:null},undefined)).rejects.toMatchObject({code:'CONFLICT'});
 expect(await saveSettings(db,owner,{brandName:'Celestial Test',contactEmail:null},1)).toEqual({version:2});
 expect((await getPublicSettings(db)).contactEmail).toBeNull();expect((await getSettings(db,owner)).version).toBe(2);
 await expect(saveContent(db,manager,{slug:'about',title:'About',markdown:'Hello',status:'DRAFT'},undefined)).rejects.toMatchObject({code:'FORBIDDEN'});
 const first=await saveContent(db,owner,{slug:'about',title:'About',markdown:'**Hello**',status:'DRAFT'},undefined);
 expect(await getPublishedContent(db,'about')).toBeNull();
 await expect(saveContent(db,owner,{slug:'about',title:'About',markdown:'Hello',status:'PUBLISHED'},'wrong')).rejects.toMatchObject({code:'CONFLICT'});
 const second=await saveContent(db,owner,{slug:'about',title:'About',markdown:'**Hello**',status:'PUBLISHED'},first.version);
 expect(second.version).not.toBe(first.version);expect((await getPublishedContent(db,'about'))?.markdown).toBe('**Hello**');
 expect((await listContent(db,owner))).toHaveLength(1);
 expect((await db.select().from(auditEvent)).map(e=>e.action).sort()).toEqual(['SETTINGS_UPDATE','SETTINGS_UPDATE','CONTENT_CREATE','CONTENT_PUBLISH'].sort());
});
it('concurrent initial creation cannot create two pages or expose a raw database error',async()=>{
 const owner=await seedActor(db,['OWNER']);const input={slug:'faq',title:'FAQ',markdown:'Synthetic',status:'DRAFT' as const};
 const results=await Promise.allSettled([saveContent(db,owner,input,undefined),saveContent(db,owner,input,undefined)]);
 expect(results.filter(r=>r.status==='fulfilled')).toHaveLength(1);
 expect(results.filter(r=>r.status==='rejected').map(r=>(r as PromiseRejectedResult).reason.code)).toEqual(['CONFLICT']);
 expect((await listContent(db,owner))).toHaveLength(1);
});
it('published approved policy version is explicit and archives immediately block requests',async()=>{
 const owner=await seedActor(db,['OWNER']);
 await expect(saveContent(db,owner,{slug:'privacy',title:'Privacy',markdown:'Text',status:'PUBLISHED'},undefined)).rejects.toMatchObject({code:'VALIDATION'});
 const draft=await saveContent(db,owner,{slug:'privacy',title:'Privacy',markdown:'Draft',status:'DRAFT'},undefined);
 const published=await saveContent(db,owner,{slug:'privacy',title:'Privacy',markdown:'Approved synthetic test policy',status:'PUBLISHED',policyVersion:'test-approved-v1'},draft.version);
 expect(published.version).toBe('test-approved-v1');expect((await getPublicSettings(db)).publishedPolicyVersions.privacy).toBe('test-approved-v1');
 await saveContent(db,owner,{slug:'privacy',title:'Privacy',markdown:'Approved synthetic test policy',status:'ARCHIVED'},published.version);
 expect(await getPublishedContent(db,'privacy')).toBeNull();expect((await getLaunchGates(db)).missing).toContain('PRIVACY_POLICY');
 expect((await db.select().from(contentPage).where(eq(contentPage.slug,'privacy')))[0].status).toBe('ARCHIVED');
});
it('retains publications and rejects reuse after draft editing, including a historical request version',async()=>{
 const owner=await seedActor(db,['OWNER']);
 const v1=await saveContent(db,owner,{slug:'privacy',title:'Privacy v1',markdown:'Synthetic original policy',status:'PUBLISHED',policyVersion:'v1'},undefined);
 const draft=await saveContent(db,owner,{slug:'privacy',title:'Privacy draft',markdown:'Synthetic revised policy',status:'DRAFT'},v1.version);
 await expect(saveContent(db,owner,{slug:'privacy',title:'Privacy v2',markdown:'Synthetic revised policy',status:'PUBLISHED',policyVersion:'v1'},draft.version)).rejects.toMatchObject({code:'VALIDATION'});
 const v2=await saveContent(db,owner,{slug:'privacy',title:'Privacy v2',markdown:'Synthetic revised policy',status:'PUBLISHED',policyVersion:'v2'},draft.version);
 expect(v2.version).toBe('v2');
 expect(await db.select({version:policyPublication.version,body:policyPublication.body}).from(policyPublication)).toEqual(expect.arrayContaining([{version:'v1',body:'Synthetic original policy'},{version:'v2',body:'Synthetic revised policy'}]));
 const oldId=randomUUID();await db.insert(orderRequest).values({id:oldId,reference:`CC-${oldId}`,submissionKey:oldId,fingerprint:oldId,contactName:'Historical test',email:'history@example.invalid',phone:'9999999999',state:'KA',pinCode:'560001',policyVersion:'old-unknown'});
 await expect(saveContent(db,owner,{slug:'privacy',title:'Privacy',markdown:'Synthetic other policy',status:'PUBLISHED',policyVersion:'old-unknown'},v2.version)).rejects.toMatchObject({code:'VALIDATION'});
 expect((await db.select().from(orderRequest).where(eq(orderRequest.id,oldId)))[0].policySnapshotId).toBeNull();
});
it('legacy current policy is retained as unverified and historical requests remain unlinked, never recertified',async()=>{
 const owner=await seedActor(db,['OWNER']);
 await db.insert(contentPage).values({id:randomUUID(),slug:'privacy',title:'Legacy synthetic',body:'Legacy synthetic body',version:'legacy-v1',status:'PUBLISHED'});
 const oldId=randomUUID();await db.insert(orderRequest).values({id:oldId,reference:`CC-${oldId}`,submissionKey:oldId,fingerprint:oldId,contactName:'Historical test',email:'history@example.invalid',phone:'9999999999',state:'KA',pinCode:'560001',policyVersion:'legacy-v1'});
 await db.insert(policyPublication).values({id:randomUUID(),slug:'privacy',title:'Legacy synthetic',body:'Legacy synthetic body',version:'legacy-v1',provenance:'LEGACY_CURRENT_UNVERIFIED'});
 expect((await getPublicSettings(db)).publishedPolicyVersions.privacy).toBeUndefined();
 expect((await db.select().from(orderRequest).where(eq(orderRequest.id,oldId)))[0].policySnapshotId).toBeNull();
 await expect(saveContent(db,owner,{slug:'privacy',title:'Revised',markdown:'Synthetic revised',status:'PUBLISHED',policyVersion:'legacy-v1'},'legacy-v1')).rejects.toMatchObject({code:'VALIDATION'});
 const newVersion=await saveContent(db,owner,{slug:'privacy',title:'Revised',markdown:'Synthetic revised',status:'PUBLISHED',policyVersion:'legacy-v2'},'legacy-v1');
 expect(newVersion.version).toBe('legacy-v2');expect((await db.select().from(orderRequest).where(eq(orderRequest.id,oldId)))[0].policySnapshotId).toBeNull();
});
it('empty dashboard is real zeros and role-scoped; audit is paged and redacted',async()=>{
 const owner=await seedActor(db,['OWNER']);const catalog=await seedActor(db,['CATALOG_MANAGER']);const requests=await seedActor(db,['REQUEST_MANAGER']);
 expect(await getDashboardCounts(db,owner)).toEqual({publishedProducts:0,lowStock:0,lowCapacity:0,requestCounts:{AWAITING_REVIEW:0,IN_REVIEW:0,QUOTED:0,DECLINED:0,CANCELLED:0}});
 expect(await getDashboardCounts(db,catalog)).not.toHaveProperty('requestCounts');expect(await getDashboardCounts(db,requests)).toHaveProperty('lowStock',0);
 await seedCatalog(db,{status:'PUBLISHED',quantity:2});await seedCatalog(db,{mode:'MADE_TO_ORDER',status:'PUBLISHED',quantity:1});
 expect(await getDashboardCounts(db,catalog)).toMatchObject({publishedProducts:2,lowStock:1,lowCapacity:1});
 await seedPolicy(db,'test-version');
 for(let i=0;i<27;i++)await saveSettings(db,owner,{brandName:`Brand ${i}`,contactEmail:null},i===0?undefined:i);
 const page=await listAuditEvents(db,owner,1);expect(page.rows).toHaveLength(25);expect(page.hasMore).toBe(true);expect((await listAuditEvents(db,owner,2)).rows).toHaveLength(2);
 expect(JSON.stringify(page)).not.toContain('example.test');
 await expect(listAuditEvents(db,catalog,1)).rejects.toMatchObject({code:'FORBIDDEN'});
});
it('unknown shipping and tax cannot become ready through arbitrary settings values',async()=>{
 const owner=await seedActor(db,['OWNER']);await saveSettings(db,owner,{brandName:'Test',contactEmail:'owner@example.test'},undefined);
 for(const slug of ['privacy','terms','shipping','damage-returns'])await saveContent(db,owner,{slug,title:'Synthetic test content',markdown:'Synthetic fixture, not approved production text',status:'PUBLISHED',policyVersion:`test-${slug}`},undefined);
 await db.insert(businessSetting).values([{key:'shipping_configuration',value:{placeholder:true}},{key:'tax_configuration',value:{placeholder:true}}]);
 const gate=await getLaunchGates(db);expect(gate.ready).toBe(false);expect(gate.missing).toContain('SHIPPING_CONFIGURATION');expect(gate.missing).toContain('TAX_CONFIGURATION');
});
it('configured public contact is discoverable without putting email in sitemap',async()=>{
 const owner=await seedActor(db,['OWNER']);await saveSettings(db,owner,{brandName:'Test',contactEmail:'owner@example.test'},undefined);
 const paths=await publishedSitemapPaths(db);expect(paths).toContain('/contact');expect(paths.join(' ')).not.toContain('owner@example.test');
});
it('sitemap only exposes currently published products and pages, never private routes',async()=>{
 const owner=await seedActor(db,['OWNER']);const published=await seedCatalog(db,{status:'PUBLISHED'});await seedCatalog(db,{status:'DRAFT'});
 await saveContent(db,owner,{slug:'about',title:'About',markdown:'Hello',status:'DRAFT'},undefined);
 const paths=await publishedSitemapPaths(db);expect(paths).toContain(`/products/${published.slug}`);expect(paths).not.toContain('/about');expect(paths.join(' ')).not.toMatch(/admin|request|privacy.*test-version/);
});
