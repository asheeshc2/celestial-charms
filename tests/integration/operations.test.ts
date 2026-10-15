import {afterAll, beforeAll, beforeEach, expect, test} from 'vitest';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomUUID, createHash} from 'node:crypto';
import type {RowDataPacket} from 'mysql2';
import type {AppDb} from '../../src/db/client';
import {getTestDb, resetTestDatabase} from '../helpers/db';
import {seedCatalog} from '../helpers/fixtures';
import {getHealth} from '../../src/modules/operations/health';
import {backupTo} from '../../scripts/backup';
import {restoreFrom} from '../../scripts/restore';
let db:AppDb;
beforeAll(async()=>{db=await getTestDb();});
beforeEach(async()=>{await resetTestDatabase(db);});
afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
test('readiness degrades without leaking connection errors',async()=>{
 expect(await getHealth(db)).toEqual({status:'ok'});
 const broken={execute:async()=>{throw new Error('mysql://secret@private-host:3306/hidden');}} as unknown as AppDb;
 expect(await getHealth(broken)).toEqual({status:'degraded'});
});
test('snapshot backup restores row counts and media checksums only into a fresh isolated schema',async()=>{
 const dir=await mkdtemp(join(tmpdir(),'cc-ops-'));
 const media=join(dir,'media'),backup=join(dir,'backup'),target=join(dir,'restored-media');
 const targetDatabase='cc_'+randomUUID().replaceAll('-','')+'_restore_test';
 try{
  await mkdir(media);await writeFile(join(media,`${randomUUID()}.webp`),Buffer.from('synthetic fixture bytes'));
  await seedCatalog(db,{status:'PUBLISHED',quantity:5});
  const [sourceRows]=await db.$client.query<RowDataPacket[]>('SELECT COUNT(*) AS count FROM product');
  const {manifestPath}=await backupTo(backup,{db,mediaRoot:media});
  const secret=(await readFile('.tools/secrets/mysql-root','utf8')).trim();
  process.env.RESTORE_DATABASE_URL=`mysql://root:${encodeURIComponent(secret)}@127.0.0.1:3318/celestial_charms_integration_test`;
  const manifest=JSON.parse(await readFile(manifestPath,'utf8'));
  expect(manifest.files.length).toBe(1);
  const protectedRoot=join(dir,'protected-media');await mkdir(protectedRoot);
  process.env.MEDIA_ROOT=protectedRoot;
  await expect(restoreFrom(manifestPath,{targetDatabase,mediaRoot:protectedRoot,confirmIsolated:true})).rejects.toThrow();
  delete process.env.MEDIA_ROOT;
  await expect(restoreFrom(manifestPath,{targetDatabase:'celestial_charms_development',mediaRoot:target,confirmIsolated:true})).rejects.toThrow();
  await restoreFrom(manifestPath,{targetDatabase,mediaRoot:target,confirmIsolated:true});
  const root=(await import('mysql2/promise')).default;
  const verify=await root.createConnection({uri:process.env.RESTORE_DATABASE_URL});
  const [rows]=await verify.query<RowDataPacket[]>('SELECT COUNT(*) AS count FROM `'+targetDatabase+'`.`product`');
  await verify.end();
  expect(rows[0].count).toBe(sourceRows[0].count);
  const [file]=manifest.files;
  expect(createHash('sha256').update(await readFile(join(target,file.name))).digest('hex')).toBe(file.sha256);
  await expect(restoreFrom(manifestPath,{targetDatabase,mediaRoot:target,confirmIsolated:true})).rejects.toThrow();
  await expect(restoreFrom(manifestPath,{targetDatabase:'cc_other_restore_test',mediaRoot:target,confirmIsolated:false as unknown as true})).rejects.toThrow();
 }finally{
  // Only the freshly named, test-purpose schema is dropped; never touch an existing schema.
  const secret=(await readFile('.tools/secrets/mysql-root','utf8')).trim();
  const root=(await import('mysql2/promise')).default;
  const connection=await root.createConnection({uri:`mysql://root:${encodeURIComponent(secret)}@127.0.0.1:3318/celestial_charms_integration_test`});
  try{
   const [rows]=await connection.query<RowDataPacket[]>('SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?',[targetDatabase]);
   if(rows.length)await connection.query('DROP DATABASE `'+targetDatabase+'`');
  }finally{await connection.end();}
  delete process.env.RESTORE_DATABASE_URL;
  delete process.env.MEDIA_ROOT;
  await rm(dir,{recursive:true,force:true});
 }
},120000);
