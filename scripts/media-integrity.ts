import {publishedKeyPattern} from '../src/modules/media/storage';
import type {BackupManifest} from './backup';

/** Match every processed asset referenced by the database snapshot to copied bytes. */
export function assertReferencedMedia(tables:BackupManifest['tables'],files:BackupManifest['files']):void{
 const assets=tables.find(table=>table.name==='media_asset');
 const attachments=tables.find(table=>table.name==='product_media');
 if(!assets||!attachments)throw new Error('Backup lacks media relationship tables.');
 const available=new Set(files.map(file=>file.name));
 if(available.size!==files.length)throw new Error('Duplicate media manifest entry.');
 const byId=new Map(assets.rows.map(row=>[row.id,row]));
 for(const row of assets.rows){
  if(row.state!=='STAGED'){
   if(typeof row.processed_key!=='string'||!publishedKeyPattern.test(row.processed_key)||!available.has(row.processed_key))throw new Error('Referenced processed media missing from backup.');
  }
 }
 for(const attachment of attachments.rows){
  const asset=byId.get(attachment.media_id);
  if(!asset||typeof asset.processed_key!=='string'||!available.has(asset.processed_key))throw new Error('Attached media missing from backup.');
 }
}
