import { TokenForm } from '../../../../modules/customer-auth/components/AccountForms';
export default async function VerifyPage({searchParams}:{searchParams:Promise<{token?:string}>}){const {token}=await searchParams;return <main id="main"><TokenForm action="verify-email" token={typeof token==='string'?token:''}/></main>}
