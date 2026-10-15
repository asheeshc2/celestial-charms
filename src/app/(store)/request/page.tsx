import {eq,and} from 'drizzle-orm';
import {getAuthRuntime} from '../../../modules/auth/runtime';
import {contentPage} from '../../../db/schema';
import {RequestForm} from '../../../modules/requests/components/RequestForm';
export const dynamic='force-dynamic';
export const revalidate=0;
export default async function RequestPage(){
 const [policy]=await getAuthRuntime().db.select({version:contentPage.version,body:contentPage.body}).from(contentPage).where(and(eq(contentPage.slug,'privacy'),eq(contentPage.status,'PUBLISHED')));
 return <main className="container"><p className="eyebrow">Guest request</p><h1>Send an order request</h1><p>No payment is collected. A request does not reserve stock or confirm a sale. Shipping and tax are pending review.</p>{policy&&policy.body.trim()?<><section aria-label="Published privacy policy"><h2>Privacy policy</h2><p style={{whiteSpace:'pre-wrap'}}>{policy.body}</p></section><RequestForm policyVersion={policy.version}/></>:<p role="alert">The privacy policy is not configured. Requests are unavailable until it is published.</p>}</main>;
}
