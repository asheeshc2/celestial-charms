import {afterAll, beforeAll, beforeEach, expect, test} from 'vitest';
import {mkdtemp, mkdir, readFile, rm, writeFile, symlink} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID, createHash} from 'node:crypto';
import type {RowDataPacket} from 'mysql2';
import mysql from 'mysql2/promise';
import type {AppDb} from '../../src/db/client';
import {getTestDb, resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';
import {getHealth} from '../../src/modules/operations/health';
import {customerUser,customerSession,customerProfile,smtpConfig,smtpTestChallenge} from '../../src/db/schema';
import {backupTo} from '../../scripts/backup';
import {restoreFrom} from '../../scripts/restore';
import {assertOwnedContainer} from '../../scripts/test-target';
import {encryptPassword,decryptPassword} from '../../src/modules/mail/crypto';
let db:AppDb;
beforeAll(async()=>{db=await getTestDb();});
beforeEach(async()=>{await resetTestDatabase(db);});
afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
const restoreUrl=async()=>{
 const secret=(await readFile('.tools/secrets/mysql-root','utf8')).trim();
 return `mysql://root:${encodeURIComponent(secret)}@127.0.0.1:3319/`;
};
async function attachImage(itemId:string,key:string){
 const id=randomUUID();
 await db.$client.query("INSERT INTO media_asset (id,state,processed_key,mime_type,byte_size,width,height) VALUES (?,'PUBLISHED',?,'image/webp',16,1,1)",[id,key]);
 await db.$client.query('INSERT INTO product_media (product_id,media_id,alt_text,position) VALUES (?,?,?,0)',[itemId,id,'Synthetic image']);
}

test('readiness degrades without leaking connection errors',async()=>{
 expect(await getHealth(db)).toEqual({status:'ok'});
 const broken={execute:async()=>{throw new Error('mysql://secret@private-host:3306/hidden');}} as unknown as AppDb;
 expect(await getHealth(broken)).toEqual({status:'degraded'});
});
test('backup refuses a published attached processed image missing on disk',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cc-ops-missing-'));
 try{
  const item=await seedCatalog(db,{status:'PUBLISHED'});
  await attachImage(item.productId,`${randomUUID()}.webp`);
  await mkdir(join(dir,'media'));
  await expect(backupTo(join(dir,'backup'),{db,mediaRoot:join(dir,'media')})).rejects.toThrow(/media|image/i);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('backup rejects symlinked media root and destination ancestor',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cc-ops-path-'));
 try{
  await mkdir(join(dir,'real-media'));
  await symlink(join(dir,'real-media'),join(dir,'linked-media'));
  await expect(backupTo(join(dir,'backup'),{db,mediaRoot:join(dir,'linked-media')})).rejects.toThrow(/unsafe|symlink/i);
  await mkdir(join(dir,'real-output'));
  await symlink(join(dir,'real-output'),join(dir,'linked-output'));
  await expect(backupTo(join(dir,'linked-output','backup'),{db,mediaRoot:join(dir,'real-media')})).rejects.toThrow(/unsafe|symlink/i);
 }finally{await rm(dir,{recursive:true,force:true});}
});
test('restore refuses the source server even with a fresh test suffix before creating a schema',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cc-ops-source-'));
 const targetDatabase='cc_'+randomUUID().replaceAll('-','')+'_restore_test';
 try{
  await mkdir(join(dir,'media'));
  const {manifestPath}=await backupTo(join(dir,'backup'),{db,mediaRoot:join(dir,'media')});
  const sourceUrl=new URL(await restoreUrl());sourceUrl.port='3318';
  process.env.RESTORE_DATABASE_URL=sourceUrl.href;
  await expect(restoreFrom(manifestPath,{targetDatabase,mediaRoot:join(dir,'restored'),confirmIsolated:true})).rejects.toThrow(/isolated|source|target/i);
  const [rows]=await db.$client.query<RowDataPacket[]>('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?',[targetDatabase]);
  expect(rows).toHaveLength(0);
 }finally{delete process.env.RESTORE_DATABASE_URL;await rm(dir,{recursive:true,force:true});}
});
test('unambiguous v1 JSON document remains restorable on owned server',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cc-ops-legacy-'));
 const targetDatabase='cc_'+randomUUID().replaceAll('-','')+'_restore_test';
 let created=false;
 try{
  await mkdir(join(dir,'media'));
  await db.$client.execute('INSERT INTO business_setting (`key`,`value`) VALUES (?,?)',['legacy',JSON.stringify({__buffer:'literal'})]);
  const {manifestPath}=await backupTo(join(dir,'backup'),{db,mediaRoot:join(dir,'media')});
  const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
  const tables=JSON.parse(await readFile(join(dir,'backup','database.json'),'utf8'));
  const setting=tables.find((table:{name:string})=>table.name==='business_setting');
  setting.rows[0].value={__buffer:'literal'};
  const data=JSON.stringify(tables);
  await writeFile(join(dir,'backup','database.json'),data);
  await writeFile(manifestPath,JSON.stringify({...manifest,format:'cc-logical-v1',databaseSha256:createHash('sha256').update(data).digest('hex')}));
  process.env.RESTORE_DATABASE_URL=await restoreUrl();
  await restoreFrom(manifestPath,{targetDatabase,mediaRoot:join(dir,'restored'),confirmIsolated:true});created=true;
  const connection=await mysql.createConnection({uri:await restoreUrl()});
  try{const [rows]=await connection.query<RowDataPacket[]>('SELECT `value` FROM `'+targetDatabase+'`.`business_setting`');expect(rows[0].value).toEqual({__buffer:'literal'});}finally{await connection.end();}
 }finally{
  if(created){
   assertOwnedContainer('mysql-restore');
   const expected=JSON.parse(await readFile('.tools/restore-target.json','utf8')) as {serverUuid:string};
   const connection=await mysql.createConnection({uri:await restoreUrl()});
   try{const [identity]=await connection.query<RowDataPacket[]>('SELECT @@server_uuid uuid');if(identity[0]?.uuid!==expected.serverUuid)throw new Error('Unsafe restore cleanup target.');await connection.query('DROP DATABASE `'+targetDatabase+'`');}finally{await connection.end();}
  }
  delete process.env.RESTORE_DATABASE_URL;
  await rm(dir,{recursive:true,force:true});
 }
},120000);
test('snapshot backup restores attached image on distinct owned server, rejecting missing manifest entry',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cc-ops-'));
 const media=join(dir,'media'),backup=join(dir,'backup'),target=join(dir,'restored-media');
 const targetDatabase='cc_'+randomUUID().replaceAll('-','')+'_restore_test';
 let created=false;
 const priorKey=process.env.SMTP_CONFIG_KEY;
 try{
  await mkdir(media);
  const key=`${randomUUID()}.webp`,bytes=Buffer.from('synthetic fixture bytes');
  await writeFile(join(media,key),bytes);
  const item=await seedCatalog(db,{status:'PUBLISHED',quantity:5});
  await attachImage(item.productId,key);
  const customerId=randomUUID(),actorId=randomUUID();
  const originalKey=Buffer.from(randomUUID().replaceAll('-','').slice(0,32)).toString('base64');
  const replacementKey=Buffer.from(randomUUID().replaceAll('-','').slice(0,32)).toString('base64');
  process.env.SMTP_CONFIG_KEY=originalKey;
  const encrypted=encryptPassword('synthetic-only');
  await db.insert(customerUser).values({id:customerId,name:'Synthetic customer',email:'restore@example.invalid',emailVerified:true});
  await db.insert(customerProfile).values({customerId,name:'Synthetic customer',pinCode:'110001'});
  await db.insert(customerSession).values({id:randomUUID(),userId:customerId,token:randomUUID(),expiresAt:new Date(Date.now()+60000)});
  await db.$client.execute('INSERT INTO user (id,name,email) VALUES (?,?,?)',[actorId,'Synthetic operator','restore-operator@example.invalid']);
  const auditMetadata={__buffer:'json-key-not-binary'};
  const auditId=randomUUID();
  await db.$client.execute('INSERT INTO audit_event (id,actor_id,action,entity_type,entity_id,metadata) VALUES (?,?,?,?,?,?)',[auditId,actorId,'RESTORE_TEST','user',actorId,JSON.stringify(auditMetadata)]);
  const variants:unknown[]=[null,['new',2], 'text', 3, true];
  const variantIds:string[]=[];
  for(const value of variants){const id=randomUUID();variantIds.push(id);await db.$client.execute('INSERT INTO audit_event (id,actor_id,action,entity_type,entity_id,metadata) VALUES (?,?,?,?,?,?)',[id,actorId,'RESTORE_TEST','user',actorId,JSON.stringify(value)]);}
  const sqlNullId=randomUUID();
  await db.$client.execute('INSERT INTO audit_event (id,actor_id,action,entity_type,entity_id,metadata) VALUES (?,?,?,?,?,NULL)',[sqlNullId,actorId,'RESTORE_TEST','user',actorId]);
  await db.$client.execute('INSERT INTO business_setting (`key`,`value`) VALUES (?,?)',['json-null', 'null']);
  await db.insert(smtpConfig).values({id:'primary',host:'smtp.example.invalid',port:465,tlsMode:'implicit',version:1,passwordCiphertext:encrypted,deliveryConfirmedAt:new Date()});
  await db.insert(smtpTestChallenge).values({id:randomUUID(),configId:'primary',actorId,configVersion:1,challengeHash:'synthetic-digest',expiresAt:new Date(Date.now()+60000)});
  const [sourceRows]=await db.$client.query<RowDataPacket[]>('SELECT COUNT(*) AS count FROM product');
  const {manifestPath}=await backupTo(backup,{db,mediaRoot:media});
  process.env.RESTORE_DATABASE_URL=await restoreUrl();
  const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
  expect(manifest.files.map((file:{name:string})=>file.name)).toEqual([key]);
  const protectedRoot=join(dir,'protected-media');await mkdir(protectedRoot);
  process.env.MEDIA_ROOT=protectedRoot;
  await expect(restoreFrom(manifestPath,{targetDatabase,mediaRoot:protectedRoot,confirmIsolated:true})).rejects.toThrow();
  delete process.env.MEDIA_ROOT;
  await expect(restoreFrom(manifestPath,{targetDatabase:'celestial_charms_development',mediaRoot:target,confirmIsolated:true})).rejects.toThrow();
  await writeFile(manifestPath,JSON.stringify({...manifest,files:[]}));
  await expect(restoreFrom(manifestPath,{targetDatabase,mediaRoot:target,confirmIsolated:true})).rejects.toThrow(/media/i);
  await writeFile(manifestPath,JSON.stringify(manifest));
  await writeFile(manifestPath,JSON.stringify({...manifest,sourceServerUuid:null}));
  await expect(restoreFrom(manifestPath,{targetDatabase,mediaRoot:target,confirmIsolated:true})).rejects.toThrow(/source|format|identity/i);
  await writeFile(manifestPath,JSON.stringify(manifest));
  await rm(join(backup,'media',key));
  await expect(restoreFrom(manifestPath,{targetDatabase,mediaRoot:target,confirmIsolated:true})).rejects.toThrow();
  await writeFile(join(backup,'media',key),bytes);
  const originalBytes=await readFile(join(backup,'database.json'));
  const originalTables=JSON.parse(originalBytes.toString()) as {name:string;rows:Record<string,unknown>[];count:number;ddl:string}[];

  const legacyTables=structuredClone(originalTables);
  const legacyAudit=legacyTables.find(table=>table.name==='audit_event')!;
  legacyAudit.rows.find(row=>row.id===variantIds[0])!.metadata=null;
  await writeFile(join(backup,'database.json'),JSON.stringify(legacyTables));
  const legacyManifest={...manifest,format:'cc-logical-v1',databaseSha256:createHash('sha256').update(await readFile(join(backup,'database.json'))).digest('hex')};
  await writeFile(manifestPath,JSON.stringify(legacyManifest));
  await expect(restoreFrom(manifestPath,{targetDatabase,mediaRoot:target,confirmIsolated:true})).rejects.toThrow(/ambiguous|legacy/i);
  let probe=await mysql.createConnection({uri:await restoreUrl()});
  try{const [schemas]=await probe.query<RowDataPacket[]>('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?',[targetDatabase]);expect(schemas).toHaveLength(0);}finally{await probe.end();}
  await writeFile(join(backup,'database.json'),originalBytes);
  await writeFile(manifestPath,JSON.stringify(manifest));
  const malformed=structuredClone(originalTables);
  malformed.find(table=>table.name==='audit_event')!.rows[0].unknown_column='bad';
  await writeFile(join(backup,'database.json'),JSON.stringify(malformed));
  await writeFile(manifestPath,JSON.stringify({...manifest,databaseSha256:createHash('sha256').update(await readFile(join(backup,'database.json'))).digest('hex')}));
  await expect(restoreFrom(manifestPath,{targetDatabase,mediaRoot:target,confirmIsolated:true})).rejects.toThrow(/row columns/i);
  probe=await mysql.createConnection({uri:await restoreUrl()});
  try{const [schemas]=await probe.query<RowDataPacket[]>('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?',[targetDatabase]);expect(schemas).toHaveLength(0);}finally{await probe.end();}
  await writeFile(join(backup,'database.json'),originalBytes);
  await writeFile(manifestPath,JSON.stringify(manifest));
  const withProbe=structuredClone(originalTables);
  const probeDdl='CREATE TABLE `restore_codec_probe` (\n  `id` varchar(16) NOT NULL,\n  `left_json` json DEFAULT NULL,\n  `right_json` json NOT NULL,\n  `binary_value` varbinary(16) NOT NULL,\n  PRIMARY KEY (`id`)\n) ENGINE=InnoDB';
  withProbe.push({name:'restore_codec_probe',ddl:probeDdl,count:1,rows:[{id:'probe',left_json:{__cc_json_document__:{__buffer:'literal'}},right_json:{__cc_json_document__:null},binary_value:{__buffer:Buffer.from([0,255,12]).toString('base64')}}]});
  await writeFile(join(backup,'database.json'),JSON.stringify(withProbe));
  await writeFile(manifestPath,JSON.stringify({...manifest,tables:[...manifest.tables,{name:'restore_codec_probe',ddl:probeDdl,count:1,rows:[]}],databaseSha256:createHash('sha256').update(await readFile(join(backup,'database.json'))).digest('hex')}));
  await restoreFrom(manifestPath,{targetDatabase,mediaRoot:target,confirmIsolated:true});created=true;
  const verify=await mysql.createConnection({uri:process.env.RESTORE_DATABASE_URL});
  try{
   const [rows]=await verify.query<RowDataPacket[]>('SELECT COUNT(*) AS count FROM `'+targetDatabase+'`.`product`');
   expect(rows[0].count).toBe(sourceRows[0].count);
   const [customers]=await verify.query<RowDataPacket[]>('SELECT COUNT(*) count FROM `'+targetDatabase+'`.`customer_user`');
   const [mail]=await verify.query<RowDataPacket[]>('SELECT COUNT(*) count FROM `'+targetDatabase+'`.`smtp_config`');
   expect(customers[0].count).toBe(1);
   expect(mail[0].count).toBe(1);
   const [restoredMail]=await verify.query<RowDataPacket[]>('SELECT password_ciphertext,delivery_confirmed_at FROM `'+targetDatabase+'`.`smtp_config`');
   expect(restoredMail[0].password_ciphertext).toBe(encrypted);
   expect(restoredMail[0].delivery_confirmed_at).not.toBeNull();
   const [restoredAudit]=await verify.query<RowDataPacket[]>('SELECT metadata FROM `'+targetDatabase+'`.`audit_event` WHERE id=?',[auditId]);
   expect(restoredAudit).toHaveLength(1);
   expect(restoredAudit[0].metadata).toEqual(auditMetadata);
   const [semantic]=await verify.query<RowDataPacket[]>('SELECT id, metadata, metadata IS NULL AS sql_null, JSON_TYPE(metadata) AS json_type FROM `'+targetDatabase+'`.`audit_event` WHERE id IN (?)',[variantIds.concat(sqlNullId)]);
   for(let index=0;index<variants.length;index++){
    const row=semantic.find(row=>row.id===variantIds[index])!;expect(row).toBeDefined();expect(row.metadata).toEqual(variants[index]);expect(row.sql_null).toBe(0);expect(row.json_type).toBe(index===0?'NULL':['ARRAY','STRING','INTEGER','BOOLEAN'][index-1]);
   }
   const sqlNullRow=semantic.find(row=>row.id===sqlNullId)!;expect(sqlNullRow.sql_null).toBe(1);
   const [setting]=await verify.query<RowDataPacket[]>('SELECT `value` IS NULL AS sql_null, JSON_TYPE(`value`) AS json_type FROM `'+targetDatabase+'`.`business_setting` WHERE `key`=?',['json-null']);
   expect(setting[0]).toMatchObject({sql_null:0,json_type:'NULL'});
   const [codec]=await verify.query<RowDataPacket[]>('SELECT left_json,right_json,HEX(binary_value) AS binary_hex,JSON_TYPE(right_json) AS right_type FROM `'+targetDatabase+'`.`restore_codec_probe`');
   expect(codec[0]).toMatchObject({left_json:{__buffer:'literal'},right_json:null,binary_hex:'00FF0C',right_type:'NULL'});
   process.env.SMTP_CONFIG_KEY=replacementKey;
   expect(()=>decryptPassword(restoredMail[0].password_ciphertext)).toThrow();
   process.env.SMTP_CONFIG_KEY=originalKey;
   expect(decryptPassword(restoredMail[0].password_ciphertext)).toBe('synthetic-only');
   for(const table of ['customer_profile','customer_session','smtp_test_challenge']){
    const [restored]=await verify.query<RowDataPacket[]>('SELECT COUNT(*) count FROM `'+targetDatabase+'`.`'+table+'`');
    expect(restored[0].count).toBe(1);
   }
  }finally{await verify.end();}
  expect(createHash('sha256').update(await readFile(join(target,key))).digest('hex')).toBe(manifest.files[0].sha256);
  await expect(restoreFrom(manifestPath,{targetDatabase,mediaRoot:target,confirmIsolated:true})).rejects.toThrow();
 }finally{
  // Drop only the schema this invocation successfully created on the verified recovery server.
  if(created){
   assertOwnedContainer('mysql-restore');
   const expected=JSON.parse(await readFile('.tools/restore-target.json','utf8')) as {serverUuid:string};
   const connection=await mysql.createConnection({uri:await restoreUrl()});
   try{
    const [identity]=await connection.query<RowDataPacket[]>('SELECT @@server_uuid uuid');
    if(identity[0]?.uuid!==expected.serverUuid)throw new Error('Unsafe restore cleanup target.');
    await connection.query('DROP DATABASE `'+targetDatabase+'`');
   }finally{await connection.end();}
  }
  delete process.env.RESTORE_DATABASE_URL;
  delete process.env.MEDIA_ROOT;
  if(priorKey===undefined)delete process.env.SMTP_CONFIG_KEY;else process.env.SMTP_CONFIG_KEY=priorKey;
  await rm(dir,{recursive:true,force:true});
 }
},120000);
