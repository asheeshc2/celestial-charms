import {headers} from 'next/headers';
import {redirect} from 'next/navigation';
import {requireVerifiedCustomer} from '../../../../modules/customer-auth/session';
import {getCustomerAuthRuntime} from '../../../../modules/customer-auth/runtime';
import {getCustomerProfile} from '../../../../modules/customer/profile';
import {ProfileForm} from '../../../../modules/customer/ProfileForm';
import styles from '../../../../modules/customer-auth/components/AccountForms.module.css';
export const dynamic='force-dynamic';
export default async function ProfilePage(){let customer;try{customer=await requireVerifiedCustomer(await headers());}catch{redirect('/account');}const profile=await getCustomerProfile(getCustomerAuthRuntime().db,customer.id);return <main id="main" className={`container ${styles.shell}`}><h1>Your contact profile</h1><p>This prefills future requests; each sent request retains its own contact snapshot. No shipping address is stored.</p><ProfileForm initial={profile}/></main>}
