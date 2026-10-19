import {getAuthRuntime} from '../../../../../modules/auth/runtime';
import {authorizeAdminRequest,assertMutationOrigin,privateResult} from '../../../../../modules/auth/http';
import {checkOwnerSmtp} from '../../../../../modules/mail/service';
import {SmtpCheckError} from '../../../../../modules/mail/transport';
export const dynamic='force-dynamic';
export async function POST(request:Request){return privateResult(async()=>{
 const actor=await authorizeAdminRequest(request,'staff.write');
 assertMutationOrigin(request);
 try {await checkOwnerSmtp(getAuthRuntime().db,actor);return {verified:true as const};}
 catch(error){if(error instanceof SmtpCheckError)return {verified:false as const,category:error.category};throw error;}
});}
