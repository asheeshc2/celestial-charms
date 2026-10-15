import {and,eq,lt} from 'drizzle-orm';
import type {AppDb} from '../../db/client';
import {mediaAsset,productMedia} from '../../db/schema';
import type {Storage} from './types';
// Staged rows older than a day include interrupted copies already present in published storage.
// Never remove a processed or attached asset; recovery is deliberately idempotent.
export async function cleanupStagedMedia(db:AppDb,storage:Storage,now:Date):Promise<number>{
 const cutoff=new Date(now.getTime()-24*60*60*1000);
 const candidates=await db.select({id:mediaAsset.id}).from(mediaAsset).where(and(eq(mediaAsset.state,'STAGED'),lt(mediaAsset.createdAt,cutoff))).limit(100);
 let count=0;
 for(const candidate of candidates){
  await db.transaction(async tx=>{
   const [asset]=await tx.select().from(mediaAsset).where(eq(mediaAsset.id,candidate.id)).for('update');
   if(!asset||asset.state!=='STAGED'||asset.createdAt>=cutoff)return;
   const refs=await tx.select({mediaId:productMedia.mediaId}).from(productMedia).where(eq(productMedia.mediaId,asset.id));
   if(refs.length)return;
   if(asset.processedKey)await storage.remove(asset.processedKey);
   if(asset.stagingKey)await storage.remove(asset.stagingKey);
   await tx.delete(mediaAsset).where(eq(mediaAsset.id,asset.id));count++;
  });
 }
 return count;
}
