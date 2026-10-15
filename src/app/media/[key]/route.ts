import {getAuthRuntime} from '../../../modules/auth/runtime';
import {readEnv} from '../../../lib/env';
import {FileStorage} from '../../../modules/media/storage';
import {readPublicMedia} from '../../../modules/media/service';
export const dynamic='force-dynamic';
const headers={'Cache-Control':'no-store, max-age=0','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; sandbox",'X-Robots-Tag':'noindex'};
export async function GET(_request:Request,{params}:{params:Promise<{key:string}>}){
 try{
  const {key}=await params;
  const env=readEnv(process.env);
  const bytes=await readPublicMedia(getAuthRuntime().db,new FileStorage(env.MEDIA_ROOT,env.PRIVATE_STAGING_ROOT),key);
  if(!bytes)return new Response(null,{status:404,headers});
  return new Response(Buffer.from(bytes),{status:200,headers:{...headers,'Content-Type':'image/webp','Content-Length':String(bytes.length)}});
 }catch{return new Response(null,{status:404,headers});}
}
