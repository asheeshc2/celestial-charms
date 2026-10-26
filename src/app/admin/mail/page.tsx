import Link from 'next/link';
import { requirePageActor } from '../../../modules/auth/page-actor';
import { getAuthRuntime } from '../../../modules/auth/runtime';
import { readMailSettings } from '../../../modules/mail/service';
import { MailSettingsForm } from './MailSettingsForm';
export const dynamic='force-dynamic';
export default async function MailPage(){
 const actor=await requirePageActor('staff.write');
 const settings=await readMailSettings(getAuthRuntime().db,actor);
 return <main><Link href="/admin">← Dashboard</Link><h1>SMTP delivery</h1><p className="cc-context">Only the OWNER may configure mail. Set up the sender, send a test to your OWNER login mailbox, then confirm the code received there. A connection check or accepted send is not proof of mailbox receipt. These steps do not enable public signup.</p><MailSettingsForm initial={settings}/></main>;
}
