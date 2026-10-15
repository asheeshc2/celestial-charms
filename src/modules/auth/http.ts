import { toApiResult } from '../../lib/http';
import { ServiceError } from '../../lib/errors';
import { getAuthRuntime } from './runtime';
import { requireActor } from './session';
import { assertPermission,type Permission } from './permissions';
export function assertMutationOrigin(request:Request,origin=getAuthRuntime().origin):void {
 if(request.headers.get('origin')!==origin || request.headers.get('sec-fetch-site')==='cross-site') throw new ServiceError('FORBIDDEN','This origin is not permitted.');
}
export async function authorizeAdminRequest(request:Request,permission:Permission) {
 const actor=await requireActor(request.headers);
 assertPermission(actor,permission);
 return actor;
}
export async function readPrivateJson(request:Request,maxBytes=8192):Promise<unknown> {
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json' || !request.body) throw new ServiceError('VALIDATION','JSON is required.');
 const reader=request.body.getReader();
 const chunks:Uint8Array[]=[];
 let size=0;
 try {
  for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>maxBytes){await reader.cancel();throw new ServiceError('VALIDATION','The request is too large.');}chunks.push(value);}
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
 } catch {throw new ServiceError('VALIDATION','Check the submitted fields.');}
}
export const PRIVATE_HEADERS={'Cache-Control':'private, no-store, max-age=0','X-Robots-Tag':'noindex, nofollow','Vary':'Cookie','Pragma':'no-cache'};
export async function privateResult<T>(work:()=>Promise<T>):Promise<Response> {
 const result=await toApiResult(work);
 return Response.json(result.body,{status:result.status,headers:PRIVATE_HEADERS});
}
