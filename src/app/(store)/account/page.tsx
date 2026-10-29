import { getCustomerAuthRuntime } from '../../../modules/customer-auth/runtime';
import { canStartCustomerRegistration } from '../../../modules/customer-auth/gates';
import { AccountForms } from '../../../modules/customer-auth/components/AccountForms';
export const dynamic='force-dynamic';
export default async function AccountPage(){const {db}=getCustomerAuthRuntime();return <main id="main"><AccountForms registration={await canStartCustomerRegistration(db)}/></main>}
