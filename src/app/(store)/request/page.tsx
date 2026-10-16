import {eq,and} from 'drizzle-orm';
import {getAuthRuntime} from '../../../modules/auth/runtime';
import {contentPage} from '../../../db/schema';
import {RequestForm} from '../../../modules/requests/components/RequestForm';
import {renderSafeMarkdown} from '../../../modules/content/validation';
import {headers} from 'next/headers';
import {requireVerifiedCustomer} from '../../../modules/customer-auth/session';
import {getCustomerProfile} from '../../../modules/customer/profile';
import {ServiceError} from '../../../lib/errors';
export const dynamic='force-dynamic';
export const revalidate=0;
export const metadata={robots:{index:false,follow:false}};
export default async function RequestPage(){
 const [policy]=await getAuthRuntime().db.select({version:contentPage.version,body:contentPage.body}).from(contentPage).where(and(eq(contentPage.slug,'privacy'),eq(contentPage.status,'PUBLISHED')));
 let profile=null;
 try{const customer=await requireVerifiedCustomer(await headers());profile=await getCustomerProfile(getAuthRuntime().db,customer.id);}catch(error){if(!(error instanceof ServiceError&&error.code==='UNAUTHENTICATED'))throw error;}
 const initial=profile?{name:profile.name??'',email:profile.email,phone:profile.phone??'',stateCode:profile.stateCode??'',pinCode:profile.pinCode??''}:undefined;
 return <main id="main" className="container"><p className="eyebrow">Order request</p><h1>Send an order request</h1><p>No payment is collected. A request does not reserve stock or confirm a sale. Shipping and tax are pending review.</p>{policy&&policy.body.trim()?<><section aria-label="Published privacy policy"><h2>Privacy policy</h2><div dangerouslySetInnerHTML={{__html:renderSafeMarkdown(policy.body)}}/></section><RequestForm policyVersion={policy.version} initialContact={initial}/></>:<p role="alert">The privacy policy is not configured. Requests are unavailable until it is published.</p>}</main>;
}
