import Link from 'next/link';
import { requirePageActor } from '../../../modules/auth/page-actor';
import { getAuthRuntime } from '../../../modules/auth/runtime';
import { readMailSettings } from '../../../modules/mail/service';
import { MailSettingsForm } from './MailSettingsForm';
export const dynamic='force-dynamic';
export default async function MailPage(){
 const actor=await requirePageActor('staff.write');
 const settings=await readMailSettings(getAuthRuntime().db,actor);
 return <main><Link href="/admin">← Dashboard</Link><h1>SMTP delivery</h1><p>Only the OWNER may configure mail. A successful SMTP send is not proof of delivery; enter the challenge from the verified owner mailbox. This does not enable public signup.</p><MailSettingsForm initial={settings}/></main>;
}
