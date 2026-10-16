import {getCustomerAuthRuntime} from '../../../../modules/customer-auth/runtime';
import {requireVerifiedCustomer} from '../../../../modules/customer-auth/session';
import {getCustomerProfile,saveCustomerProfile} from '../../../../modules/customer/profile';
import {assertMutationOrigin,privateResult,readPrivateJson} from '../../../../modules/auth/http';
export const dynamic='force-dynamic';
export async function GET(request:Request){return privateResult(async()=>{const customer=await requireVerifiedCustomer(request.headers);return getCustomerProfile(getCustomerAuthRuntime().db,customer.id);});}
export async function POST(request:Request){return privateResult(async()=>{const customer=await requireVerifiedCustomer(request.headers);assertMutationOrigin(request);return saveCustomerProfile(getCustomerAuthRuntime().db,customer.id,await readPrivateJson(request,2048));});}
