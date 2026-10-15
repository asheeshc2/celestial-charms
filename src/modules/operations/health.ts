import type {AppDb} from '../../db/client';
import {sql} from 'drizzle-orm';
/** Generic, uncached readiness: never return a driver error, hostname or credential. */
export async function getHealth(db:AppDb):Promise<{status:'ok'|'degraded'}>{
 try{await db.execute(sql`SELECT 1`);return {status:'ok'};}catch{return {status:'degraded'};}
}
