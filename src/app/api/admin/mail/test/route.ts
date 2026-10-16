import { getAuthRuntime } from '../../../../../modules/auth/runtime';
import { authorizeAdminRequest, assertMutationOrigin, privateResult } from '../../../../../modules/auth/http';
import { sendOwnerTest } from '../../../../../modules/mail/service';
export const dynamic='force-dynamic';
export async function POST(request:Request){return privateResult(async()=>{
 const actor=await authorizeAdminRequest(request,'staff.write');assertMutationOrigin(request);
 await sendOwnerTest(getAuthRuntime().db,actor);return {sent:true};
});}
