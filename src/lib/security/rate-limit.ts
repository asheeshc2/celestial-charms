import {eq} from 'drizzle-orm';
import type {AppDb,AppTx} from '../../db/client';
import {rateLimitRecord} from '../../db/schema';
import {ServiceError} from '../errors';
export type LimitInput={scope:string;keyHash:string;max:number;windowSeconds:number};
export async function limitAction(db:AppDb|AppTx,input:LimitInput,now:Date):Promise<void>{
 if('$client' in db)return db.transaction(tx=>limitAction(tx,input,now));
 if(!/^[a-z-]{1,32}$/.test(input.scope)||! /^[0-9a-f]{64}$/.test(input.keyHash)||!Number.isSafeInteger(input.max)||input.max<1||!Number.isSafeInteger(input.windowSeconds)||input.windowSeconds<1)throw new ServiceError('CONFIGURATION','Invalid rate limit configuration');
 const key=`${input.scope}:${input.keyHash}`;
 await db.insert(rateLimitRecord).values({key,count:0,windowStart:now,expiresAt:new Date(now.getTime()+input.windowSeconds*1000)}).onDuplicateKeyUpdate({set:{key}});
 const [row]=await db.select().from(rateLimitRecord).where(eq(rateLimitRecord.key,key)).for('update');
 const expired=now.getTime()>=row.expiresAt.getTime();
 if(!expired&&row.count>=input.max)throw new ServiceError('RATE_LIMITED','Submission limit reached');
 await db.update(rateLimitRecord).set({count:expired?1:row.count+1,windowStart:expired?now:row.windowStart,expiresAt:expired?new Date(now.getTime()+input.windowSeconds*1000):row.expiresAt}).where(eq(rateLimitRecord.key,key));
}
