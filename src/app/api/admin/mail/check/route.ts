import {getAuthRuntime} from '../../../../../modules/auth/runtime';
import {authorizeAdminRequest,assertMutationOrigin,privateResult} from '../../../../../modules/auth/http';
import {checkOwnerSmtp} from '../../../../../modules/mail/service';
import {SmtpCheckError} from '../../../../../modules/mail/transport';
import {ServiceError} from '../../../../../lib/errors';
import {readPrivateJson} from '../../../../../modules/auth/http';
export const dynamic='force-dynamic';
export async function POST(request:Request){return privateResult(async()=>{
 const actor=await authorizeAdminRequest(request,'staff.write');
 assertMutationOrigin(request);
 const body=await readPrivateJson(request,128);
 if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).length!==1||!Number.isSafeInteger((body as {expectedVersion?:unknown}).expectedVersion)||Number((body as {expectedVersion:number}).expectedVersion)<0)throw new ServiceError('VALIDATION','Invalid version.');
 const expectedVersion=(body as {expectedVersion:number}).expectedVersion;
 try {await checkOwnerSmtp(getAuthRuntime().db,actor,expectedVersion);return {verified:true as const};}
 catch(error){if(error instanceof SmtpCheckError)return {verified:false as const,category:error.category};throw error;}
});}
