import { TokenForm } from '../../../../modules/customer-auth/components/AccountForms';
export default async function ResetPage({searchParams}:{searchParams:Promise<{token?:string}>}){const {token}=await searchParams;return <main id="main"><TokenForm action="reset-password" token={typeof token==='string'?token:''}/></main>}
