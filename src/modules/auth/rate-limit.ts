import { createHash } from 'node:crypto';
import { eq } from 'drizzle-orm';
import type { AppDb,AppTx } from '../../db/client';
import { rateLimitRecord } from '../../db/schema';
export function persistentAuthLimiter(db:AppDb|AppTx) {
 return {consume:async(rawKey:string,rule:{window:number;max:number})=>{
  const key='auth:'+createHash('sha256').update(rawKey).digest('hex');
  return db.transaction(async tx=>{
   const now=new Date();
   await tx.insert(rateLimitRecord).values({key,count:0,windowStart:now,expiresAt:new Date(now.getTime()+rule.window*1000)}).onDuplicateKeyUpdate({set:{key}});
   const [row]=await tx.select().from(rateLimitRecord).where(eq(rateLimitRecord.key,key)).for('update');
   const expired=now.getTime()>=row.expiresAt.getTime();
   const count=expired?0:row.count;
   const expiresAt=expired?new Date(now.getTime()+rule.window*1000):row.expiresAt;
   if(count>=rule.max) return {allowed:false,retryAfter:Math.max(1,Math.ceil((expiresAt.getTime()-now.getTime())/1000))};
   await tx.update(rateLimitRecord).set({count:count+1,windowStart:expired?now:row.windowStart,expiresAt}).where(eq(rateLimitRecord.key,key));
   return {allowed:true,retryAfter:null};
  });
 }};
}
