import {createHash} from 'node:crypto';
import {mkdir, readdir, lstat, writeFile} from 'node:fs/promises';
import {basename, join, resolve} from 'node:path';
import type {RowDataPacket} from 'mysql2';
import {createDb, type AppDb} from '../src/db/client';
import {readEnv} from '../src/lib/env';
import {publishedKeyPattern} from '../src/modules/media/storage';
import {assertReferencedMedia} from './media-integrity';
import {assertNoSymlinkComponents,readRegularNoFollow} from './safe-backup-path';

export type BackupManifest={format:'cc-logical-v1'|'cc-logical-v2';source:string;sourceServerUuid:string;tables:{name:string;ddl:string;rows:Record<string,unknown>[];count:number}[];files:{name:string;sha256:string;bytes:number}[];databaseSha256:string};
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
/** Offline/frozen-write logical snapshot. Never points at or modifies a target database. */
export async function backupTo(outputDir:string,options?:{db:AppDb;mediaRoot:string}):Promise<{manifestPath:string}>{
 const env=options?null:readEnv(process.env);
 const db=options?.db??createDb(env!.DATABASE_URL);
 const mediaRoot=options?.mediaRoot??env!.MEDIA_ROOT;
 const root=resolve(outputDir);
 await assertNoSymlinkComponents(root);
 await assertNoSymlinkComponents(mediaRoot);
 await mkdir(root,{mode:0o700});
 const info=await lstat(root);
 if(!info.isDirectory()||info.isSymbolicLink()||(info.mode&0o077)|| (await readdir(root)).length)throw new Error('Backup destination must be private and empty.');
 const conn=await db.$client.getConnection();
 const tables:BackupManifest['tables']=[];let source='',sourceServerUuid='';
 try{
  const [identity]=await conn.query<RowDataPacket[]>('SELECT DATABASE() AS name, @@server_uuid AS uuid');source=identity[0]?.name;sourceServerUuid=identity[0]?.uuid;
  if(!source||! /^[A-Za-z0-9_]+$/.test(source))throw new Error('Invalid source schema.');
  await conn.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
  await conn.query('START TRANSACTION WITH CONSISTENT SNAPSHOT');
  const [listed]=await conn.query<RowDataPacket[]>("SELECT table_name AS name,ENGINE AS storage_engine FROM information_schema.tables WHERE table_schema = DATABASE() AND table_type = 'BASE TABLE' ORDER BY table_name");
  if(!listed.length||listed.some(row=>row.storage_engine!=='InnoDB'||! /^[A-Za-z0-9_]+$/.test(row.name)))throw new Error('Backup requires InnoDB tables.');
  for(const {name} of listed){
   const [create]=await conn.query<RowDataPacket[]>('SHOW CREATE TABLE `'+name+'`');
   // Preserve the wire distinction: JSON document `null` is text "null";
   // SQL NULL has no text. mysql2's default JSON.parse erases it.
   const [rows]=await conn.query<RowDataPacket[]>({sql:'SELECT * FROM `'+name+'`',dateStrings:true,typeCast:(field,next)=>field.type==='JSON'?field.string('utf8'):next()});
   const ddl=create[0]['Create Table'] as string;
   const jsonColumns=new Set([...ddl.matchAll(/^[ \t]*`([A-Za-z0-9_]+)`[ \t]+json\b/gmi)].map(match=>match[1]));
   tables.push({name,ddl,rows:rows.map(row=>Object.fromEntries(Object.entries(row).map(([key,value])=>[key,jsonColumns.has(key)?(value===null?null:{__cc_json_document__:JSON.parse(value as string)}):Buffer.isBuffer(value)?{__buffer:value.toString('base64')}:value]))),count:rows.length});
  }
  await conn.query('COMMIT');
 }catch(error){await conn.query('ROLLBACK');throw error;}finally{conn.release();if(!options)await db.$client.end();}
 const files:BackupManifest['files']=[];
 await mkdir(mediaRoot,{recursive:true,mode:0o700});
 for(const name of (await readdir(mediaRoot)).sort()){
  if(!publishedKeyPattern.test(name))throw new Error('Unexpected media path; freeze and inspect before backup.');
  const path=join(mediaRoot,name),stat=await lstat(path);
  if(!stat.isFile()||stat.isSymbolicLink()||(stat.mode&0o077))throw new Error('Unsafe media file.');
  const bytes=await readRegularNoFollow(path);
  await mkdir(join(root,'media'),{mode:0o700});
  await writeFile(join(root,'media',name),bytes,{flag:'wx',mode:0o600});
  files.push({name,sha256:digest(bytes),bytes:bytes.length});
 }
 assertReferencedMedia(tables,files);
 const database=Buffer.from(JSON.stringify(tables));
 await writeFile(join(root,'database.json'),database,{flag:'wx',mode:0o600});
 const manifest:BackupManifest={format:'cc-logical-v2',source,sourceServerUuid,tables:tables.map(({name,ddl,count})=>({name,ddl,count,rows:[]})),files,databaseSha256:digest(database)};
 const manifestPath=join(root,'manifest.json');
 await writeFile(manifestPath,JSON.stringify(manifest,null,2),{flag:'wx',mode:0o600});
 return {manifestPath};
}
if(process.argv[1]&&basename(process.argv[1])==='backup.ts'){
 const dir=process.argv[2];
 if(!dir)throw new Error('Usage: tsx scripts/backup.ts <new-private-output-dir>');
 backupTo(dir).then(({manifestPath})=>console.log(manifestPath)).catch(error=>{console.error('Backup failed:',error instanceof Error?error.message:'unknown');process.exitCode=1;});
}
