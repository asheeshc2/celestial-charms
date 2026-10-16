import { getAuthRuntime } from '../../../../modules/auth/runtime';
import { authorizeAdminRequest, assertMutationOrigin, privateResult, readPrivateJson } from '../../../../modules/auth/http';
import { readMailSettings, saveMailSettings } from '../../../../modules/mail/service';
import { ServiceError } from '../../../../lib/errors';
export const dynamic='force-dynamic';
export async function GET(request:Request){return privateResult(async()=>readMailSettings(getAuthRuntime().db,await authorizeAdminRequest(request,'staff.write')));}
export async function POST(request:Request){return privateResult(async()=>{
 const actor=await authorizeAdminRequest(request,'staff.write');assertMutationOrigin(request);
 const body=await readPrivateJson(request,4096);
 if(!body||typeof body!=='object'||Array.isArray(body))throw new ServiceError('VALIDATION','Invalid settings.');
 const {expectedVersion,...input}=body as Record<string,unknown>;
 if(!Number.isSafeInteger(expectedVersion)||Number(expectedVersion)<0)throw new ServiceError('VALIDATION','Invalid version.');
 return saveMailSettings(getAuthRuntime().db,actor,input,Number(expectedVersion));
});}
