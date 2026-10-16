import { getCustomerAuthRuntime } from '../../../modules/customer-auth/runtime';
import { canRegisterCustomers } from '../../../modules/customer-auth/gates';
import { AccountForms } from '../../../modules/customer-auth/components/AccountForms';
export const dynamic='force-dynamic';
export default async function AccountPage(){const {db}=getCustomerAuthRuntime();return <main id="main"><AccountForms registration={await canRegisterCustomers(db)}/></main>}
