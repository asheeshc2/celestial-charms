import { getAuthRuntime } from '../../../../../modules/auth/runtime';
import { authorizeAdminRequest, assertMutationOrigin, privateResult, readPrivateJson } from '../../../../../modules/auth/http';
import { confirmOwnerTest } from '../../../../../modules/mail/service';
import { ServiceError } from '../../../../../lib/errors';
export const dynamic='force-dynamic';
export async function POST(request:Request){return privateResult(async()=>{
 const actor=await authorizeAdminRequest(request,'staff.write');assertMutationOrigin(request);
 const body=await readPrivateJson(request,256);
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).some(key=>key!=='challenge')||typeof (body as Record<string,unknown>).challenge!=='string')throw new ServiceError('VALIDATION','Invalid challenge.');
 await confirmOwnerTest(getAuthRuntime().db,actor,(body as {challenge:string}).challenge);return {confirmed:true};
});}
