import {getCustomerAuthRuntime} from '../../../../../modules/customer-auth/runtime';
import {requireVerifiedCustomer} from '../../../../../modules/customer-auth/session';
import {getCustomerRequest} from '../../../../../modules/customer/queries';
import {privateResult} from '../../../../../modules/auth/http';
import {ServiceError} from '../../../../../lib/errors';
export const dynamic='force-dynamic';
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){return privateResult(async()=>{const customer=await requireVerifiedCustomer(request.headers);const {id}=await params;const detail=await getCustomerRequest(getCustomerAuthRuntime().db,customer.id,id);if(!detail)throw new ServiceError('NOT_FOUND','Request not found');return detail;});}
