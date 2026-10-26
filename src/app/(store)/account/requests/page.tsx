import Link from 'next/link';
import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {requireVerifiedCustomer} from '../../../../modules/customer-auth/session';
import {getCustomerAuthRuntime} from '../../../../modules/customer-auth/runtime';
import {listCustomerRequests} from '../../../../modules/customer/queries';
import {ServiceError} from '../../../../lib/errors';
import styles from '../../../../modules/customer-auth/components/AccountForms.module.css';
export const dynamic='force-dynamic';
export default async function RequestsPage({searchParams}:{searchParams:Promise<{cursor?:string}>}){let customer;try{customer=await requireVerifiedCustomer(await headers());}catch{redirect('/account');}const {cursor}=await searchParams;let page;try{page=await listCustomerRequests(getCustomerAuthRuntime().db,customer.id,cursor);}catch(error){if(error instanceof ServiceError&&error.code==='VALIDATION')redirect('/account/requests');throw error;}return <main id="main" className={`container ${styles.shell}`}><h1>Your order requests</h1><p>Requests are unpaid and do not reserve stock. Quotes are advisory; shipping and tax require review.</p>{!page.requests.length?<p>No requests in this page.</p>:<ul className={styles.history}>{page.requests.map(row=><li key={row.id}><Link href={`/account/requests/${row.id}`}>{row.reference}</Link> — {row.status.replaceAll('_',' ')} — <time dateTime={row.createdAt.toISOString()}>{row.createdAt.toLocaleDateString('en-IN')}</time></li>)}</ul>}{page.nextCursor&&<Link href={`/account/requests?cursor=${encodeURIComponent(page.nextCursor)}`}>Older requests</Link>}<p><Link href="/account">Back to account</Link></p></main>}
