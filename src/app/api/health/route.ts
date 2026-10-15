import {NextResponse} from 'next/server';
import {createDb} from '../../../db/client';
import {readEnv} from '../../../lib/env';
import {getHealth} from '../../../modules/operations/health';
export const dynamic='force-dynamic';
export async function GET(){
 let status:'ok'|'degraded'='degraded';
 try{
  const db=createDb(readEnv(process.env).DATABASE_URL);
  try{status=(await getHealth(db)).status;}finally{await db.$client.end();}
 }catch{/* Never expose configuration, driver errors or internal addresses. */}
 return NextResponse.json({status},{status:status==='ok'?200:503,headers:{'Cache-Control':'no-store, max-age=0'}});
}
