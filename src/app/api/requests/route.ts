import {getAuthRuntime} from '../../../modules/auth/runtime';
import {verifyVisitorCookie} from '../../../modules/cart/visitor-cookie';
import {parseRequestInput} from '../../../modules/requests/validation';
import {submitRequest} from '../../../modules/requests/submission';
import {trustedIpHash} from '../../../lib/security/visitor';
import {assertMutationOrigin} from '../../../lib/security/origin';
import {ServiceError} from '../../../lib/errors';
import {toApiResult} from '../../../lib/http';
import {requireVerifiedCustomer} from '../../../modules/customer-auth/session';
export const dynamic='force-dynamic';
export const revalidate=0;
const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'};
export async function GET():Promise<Response>{return Response.json({error:{code:'NOT_FOUND',message:'Not available.'}},{status:405,headers:{...headers,Allow:'POST'}});}
async function boundedJson(request:Request):Promise<unknown>{
 if(!request.headers.get('content-type')?.startsWith('application/json'))throw new ServiceError('VALIDATION','JSON required');
 const length=Number(request.headers.get('content-length'));if(request.headers.has('content-length')&&(!Number.isSafeInteger(length)||length>20000||length<0))throw new ServiceError('VALIDATION','Body too large');
 if(!request.body)throw new ServiceError('VALIDATION','Missing body');
 const reader=request.body.getReader();const chunks:Uint8Array[]=[];let size=0;
 try{while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>20000)throw new ServiceError('VALIDATION','Body too large');chunks.push(value);}const bytes=new Uint8Array(size);let position=0;for(const chunk of chunks){bytes.set(chunk,position);position+=chunk.byteLength;}try{return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes));}catch{throw new ServiceError('VALIDATION','Invalid JSON');}}
 catch(error){await reader.cancel().catch(()=>{});throw error;}finally{reader.releaseLock();}
}
export async function POST(request:Request):Promise<Response>{
 const result=await toApiResult(async()=>{
  if(!process.env.APP_URL)throw new ServiceError('CONFIGURATION','Application origin missing');
  assertMutationOrigin(request,process.env.APP_URL);
  const cookie=(request.headers.get('cookie')??'').split(';').map(part=>part.trim()).find(part=>part.startsWith('cc_visitor='))?.slice('cc_visitor='.length);
  const visitorId=verifyVisitorCookie(cookie);if(!visitorId)throw new ServiceError('CART_CHANGED','Review visitor changed');
  const input=parseRequestInput(await boundedJson(request));
  const hasCustomerCookie=(request.headers.get('cookie')??'').split(';').some(part=>/^\s*(?:__Secure-)?customer_auth\.session_token=/.test(part));
  const customer=hasCustomerCookie?await requireVerifiedCustomer(request.headers):undefined;
  return submitRequest(getAuthRuntime().db,visitorId,input,{ipHash:trustedIpHash(request),customer});
 });
 return Response.json(result.body,{status:result.status,headers});
}
