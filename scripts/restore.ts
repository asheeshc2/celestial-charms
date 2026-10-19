import {createHash} from 'node:crypto';
import {readFile, lstat, mkdir, readdir, writeFile} from 'node:fs/promises';
import {basename, dirname, join, resolve, relative, isAbsolute, sep, parse} from 'node:path';
import mysql from 'mysql2/promise';
import type {RowDataPacket} from 'mysql2';
import type {BackupManifest} from './backup';
import {assertReferencedMedia} from './media-integrity';
import {assertOwnedContainer,configurationError} from './test-target';
import {assertNoSymlinkComponents,readRegularNoFollow} from './safe-backup-path';
import {publishedKeyPattern} from '../src/modules/media/storage';
const digest=(bytes:Buffer)=>createHash('sha256').update(bytes).digest('hex');
const identifier=(name:string)=>{if(! /^[A-Za-z0-9_]+$/.test(name))throw new Error('Invalid SQL identifier.');return '`'+name+'`';};
/** An intentionally one-shot restore; on failure inspect the partial isolated schema, never overwrite it. */
export async function restoreFrom(manifestPath:string,options:{targetDatabase:string;mediaRoot:string;confirmIsolated:true}):Promise<void>{
 const {targetDatabase,mediaRoot,confirmIsolated}=options;
 if(confirmIsolated!==true||! /^cc_[a-f0-9]{32}_restore_test$/.test(targetDatabase))throw new Error('Restore target must be an explicitly isolated, freshly named test schema.');
 const url=process.env.RESTORE_DATABASE_URL;
 if(!url)throw new Error('RESTORE_DATABASE_URL is required; never reuse application credentials implicitly.');
 const parsed=new URL(url);
 if(parsed.protocol!=='mysql:'||parsed.hostname!=='127.0.0.1'||parsed.port!=='3319'||parsed.username!=='root'||parsed.search||parsed.hash||parsed.pathname!=='/')throw new Error('Restore requires owned isolated server.');
 assertOwnedContainer('mysql-restore');
 const expected=JSON.parse(await readFile('.tools/restore-target.json','utf8')) as {serverUuid:string};
 const root=resolve(dirname(manifestPath));
 if(resolve(manifestPath)!==join(root,'manifest.json'))throw new Error('Invalid manifest location.');
 await assertNoSymlinkComponents(root);
 await assertNoSymlinkComponents(join(root,'media'));
 const manifest=JSON.parse((await readRegularNoFollow(manifestPath)).toString()) as BackupManifest;
 if(!['cc-logical-v1','cc-logical-v2'].includes(manifest.format)||typeof manifest.sourceServerUuid!=='string'||! /^[0-9a-f-]{36}$/.test(manifest.sourceServerUuid)||!Array.isArray(manifest.tables)||!manifest.tables.length||!Array.isArray(manifest.files))throw new Error('Invalid backup source identity or format.');
 const dbBytes=await readRegularNoFollow(join(root,'database.json'));
 if(digest(dbBytes)!==manifest.databaseSha256)throw new Error('Database checksum mismatch.');
 const tables=JSON.parse(dbBytes.toString()) as BackupManifest['tables'];
 if(tables.length!==manifest.tables.length||tables.some((table,index)=>table.name!==manifest.tables[index].name||table.ddl!==manifest.tables[index].ddl||table.rows.length!==manifest.tables[index].count))throw new Error('Database manifest mismatch.');
 assertReferencedMedia(tables,manifest.files);
 const media=resolve(mediaRoot);
 const overlaps=(a:string,b:string)=>{const difference=relative(a,b);return difference===''||!isAbsolute(difference)&&difference!=='..'&&!difference.startsWith('..'+sep);};
 for(const protectedPath of [process.env.MEDIA_ROOT,process.env.PRIVATE_STAGING_ROOT])if(protectedPath&&(overlaps(resolve(protectedPath),media)||overlaps(media,resolve(protectedPath))))throw new Error('Restore media target overlaps active storage.');
 // Refuse a symlink anywhere in the target path, not only at the final directory.
 let component=parse(media).root;
 for(const part of media.slice(component.length).split(sep).filter(Boolean)){
  component=join(component,part);
  const info=await lstat(component).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return null;throw error;});
  if(info&&(!info.isDirectory()||info.isSymbolicLink()))throw new Error('Unsafe restore media path.');
 }
 // Preflight every byte and path before any database or filesystem mutation.
 const known=new Set<string>();
 for(const file of manifest.files){
  if(!publishedKeyPattern.test(file.name)||known.has(file.name))throw new Error('Invalid media key.');known.add(file.name);
  const path=join(root,'media',file.name),stat=await lstat(path);
  if(!stat.isFile()||stat.isSymbolicLink()||stat.size!==file.bytes||digest(await readRegularNoFollow(path))!==file.sha256)throw new Error('Media checksum mismatch.');
 }
 const mediaExisting=await lstat(media).catch((error:NodeJS.ErrnoException)=>{if(error.code==='ENOENT')return null;throw error;});
 if(mediaExisting&&(!mediaExisting.isDirectory()||mediaExisting.isSymbolicLink()||(await readdir(media)).length))throw new Error('Media target must be absent or empty.');
 const names=new Set(tables.map(table=>table.name));
 if(names.size!==tables.length||tables.some(table=>! /^[A-Za-z0-9_]+$/.test(table.name)||typeof table.ddl!=='string'||!table.ddl.startsWith('CREATE TABLE `'+table.name+'`')||!Array.isArray(table.rows)))throw new Error('Unsafe table definition.');
 // Decode and validate every row before the first CREATE DATABASE. Legacy JSON
 // null has two possible meanings and cannot be restored without evidence.
 const prepared=new Map<string,{keys:string[];values:unknown[]}[]>();
 for(const table of tables){
  const columns=new Map([...table.ddl.matchAll(/^[ \t]*`([A-Za-z0-9_]+)`[ \t]+([A-Za-z0-9_]+)/gm)].map(([,column,type])=>[column,type.toLowerCase()]));
  const declared=[...table.ddl.matchAll(/^[ \t]*`([^`]+)`[ \t]+/gm)];
  if(!columns.size||columns.size!==declared.length)throw new Error('Unsupported table columns.');
  prepared.set(table.name,table.rows.map(row=>{
   if(!row||typeof row!=='object'||Array.isArray(row)||Object.getPrototypeOf(row)!==Object.prototype)throw new Error('Invalid backup row.');
   const keys=Object.keys(row);if(!keys.length||keys.some(key=>!columns.has(key)))throw new Error('Invalid backup row columns.');
   const values=keys.map(key=>{
    const value=row[key];
    if(columns.get(key)==='json'){
     if(manifest.format==='cc-logical-v1'){
      if(value===null)throw new Error('Ambiguous legacy JSON null; source evidence required before restore.');
      return JSON.stringify(value);
     }
     if(value===null)return null;
     if(!value||typeof value!=='object'||Array.isArray(value)||Object.keys(value).length!==1||!Object.hasOwn(value,'__cc_json_document__'))throw new Error('Invalid encoded JSON value.');
     return JSON.stringify((value as {__cc_json_document__:unknown}).__cc_json_document__);
    }
    if(value&&typeof value==='object'){
     if(!Array.isArray(value)&&Object.keys(value).length===1&&Object.hasOwn(value,'__buffer')&&typeof (value as {__buffer:unknown}).__buffer==='string'){
      const encoded=(value as {__buffer:string}).__buffer;
      const bytes=Buffer.from(encoded,'base64');
      if(bytes.toString('base64')!==encoded)throw new Error('Invalid binary backup value.');
      return bytes;
     }
     throw new Error('Invalid non-JSON backup value.');
    }
    if(value!==null&&typeof value!=='string'&&typeof value!=='number'&&typeof value!=='boolean')throw new Error('Invalid backup value.');
    return value;
   });
   return {keys,values};
  }));
 }
 const conn=await mysql.createConnection({uri:url,multipleStatements:false,timezone:'Z'});
 try{
  const [identity]=await conn.query<RowDataPacket[]>('SELECT @@server_uuid uuid');
  if(!expected.serverUuid||identity[0]?.uuid!==expected.serverUuid||identity[0]?.uuid===manifest.sourceServerUuid)configurationError();
  const [existing]=await conn.query<RowDataPacket[]>('SELECT schema_name FROM information_schema.schemata WHERE schema_name=?',[targetDatabase]);
  if(existing.length)throw new Error('Restore target already exists; overwrite prohibited.');

  // Parent tables first; never disable foreign key checks to force invalid data through.
  const dependencies=new Map<string,Set<string>>(tables.map(table=>[table.name,new Set([...table.ddl.matchAll(/REFERENCES `([A-Za-z0-9_]+)`/g)].map(match=>match[1]).filter(name=>name!==table.name&&names.has(name)))]));
  const ordered:string[]=[];
  while(ordered.length<tables.length){const ready=[...dependencies].find(([name,parents])=>!ordered.includes(name)&&[...parents].every(parent=>ordered.includes(parent)));if(!ready)throw new Error('Cyclic table dependencies; manual review required.');ordered.push(ready[0]);}
  await conn.query('CREATE DATABASE '+identifier(targetDatabase)+' CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_as_cs');
  await conn.query('USE '+identifier(targetDatabase));
  for(const name of ordered){const table=tables.find(row=>row.name===name)!;
   await conn.query(table.ddl);for(const {keys,values} of prepared.get(name)!){
    await conn.query('INSERT INTO '+identifier(name)+' ('+keys.map(identifier).join(',')+') VALUES ('+keys.map(()=>'?').join(',')+')',values);
   }}
  // Verify counts before copying media. A failed restore leaves an isolated schema for diagnosis.
  for(const table of tables){const [count]=await conn.query<RowDataPacket[]>('SELECT COUNT(*) AS n FROM '+identifier(table.name));if(count[0].n!==table.count)throw new Error('Restored row count mismatch.');}
  if(!mediaExisting)await mkdir(media,{recursive:true,mode:0o700});
  for(const file of manifest.files){
   const bytes=await readRegularNoFollow(join(root,'media',file.name));
   if(bytes.length!==file.bytes||digest(bytes)!==file.sha256)throw new Error('Media changed during restore.');
   await writeFile(join(media,file.name),bytes,{flag:'wx',mode:0o600});
   if(digest(await readRegularNoFollow(join(media,file.name)))!==file.sha256)throw new Error('Copied media checksum mismatch.');
  }
 }finally{await conn.end();}
}
if(process.argv[1]&&basename(process.argv[1])==='restore.ts'){
 const [manifestPath,targetDatabase,mediaRoot,confirmation]=process.argv.slice(2);
 if(!manifestPath||!targetDatabase||!mediaRoot||confirmation!=='--confirm-isolated')throw new Error('Usage: tsx scripts/restore.ts <manifest> <fresh-cc-uuid_restore_test> <empty-media-dir> --confirm-isolated');
 restoreFrom(manifestPath,{targetDatabase,mediaRoot,confirmIsolated:true}).then(()=>console.log('Isolated restore verified.')).catch(error=>{console.error('Restore failed:',error instanceof Error?error.message:'unknown');process.exitCode=1;});
}
