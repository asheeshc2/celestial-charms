import {getCustomerAuthRuntime} from '../../../../modules/customer-auth/runtime';
import {requireVerifiedCustomer} from '../../../../modules/customer-auth/session';
import {listCustomerRequests} from '../../../../modules/customer/queries';
import {privateResult} from '../../../../modules/auth/http';
export const dynamic='force-dynamic';
export async function GET(request:Request){return privateResult(async()=>{const customer=await requireVerifiedCustomer(request.headers);const cursor=new URL(request.url).searchParams.get('cursor')??undefined;return listCustomerRequests(getCustomerAuthRuntime().db,customer.id,cursor);});}
