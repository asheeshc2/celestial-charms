import { getAuthRuntime } from '../../../../modules/auth/runtime';
import { PRIVATE_HEADERS,assertMutationOrigin,readPrivateJson,privateResult } from '../../../../modules/auth/http';
import { assertProxyContract, hasProxyClientIp } from '../../../../modules/auth/proxy-contract';
export const dynamic='force-dynamic';
async function handle(request:Request):Promise<Response> {
 const path=new URL(request.url).pathname;
 const permitted=request.method==='GET'?path==='/api/auth/get-session':['/api/auth/sign-in/email','/api/auth/sign-out'].includes(path);
 if(!permitted) return Response.json({error:{code:'NOT_FOUND',message:'The resource was not found.'}},{status:404,headers:PRIVATE_HEADERS});
 try {
  if (assertProxyContract(process.env) && !hasProxyClientIp(request.headers)) {
   return Response.json({error:{code:'SERVICE_UNAVAILABLE',message:'Authentication is temporarily unavailable.'}},{status:503,headers:PRIVATE_HEADERS});
  }
  let bounded=request;
  if(request.method==='POST'){
   assertMutationOrigin(request);
   const body=await readPrivateJson(request);
   bounded=new Request(request.url,{method:'POST',headers:request.headers,body:JSON.stringify(body)});
  }
  const response=await getAuthRuntime().auth.handler(bounded);
  const headers=new Headers(response.headers);
  for(const [key,value] of Object.entries(PRIVATE_HEADERS))headers.set(key,value);
  return new Response(response.body,{status:response.status,headers});
 } catch(error) {return privateResult(async()=>{throw error;});}
}
export const GET=handle;
export const POST=handle;
