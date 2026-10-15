import Link from 'next/link';
import {requirePageActor} from '../../../modules/auth/page-actor';
import {getAuthRuntime} from '../../../modules/auth/runtime';
import {getSettings} from '../../../modules/content/service';
import {getLaunchGates} from '../../../modules/content/launch-gates';
import {SettingsEditor} from '../../../modules/content/SettingsEditor';
export default async function SettingsPage(){const actor=await requirePageActor('settings.read');const db=getAuthRuntime().db;const [settings,gates]=await Promise.all([getSettings(db,actor),getLaunchGates(db)]);return <main><Link href="/admin">← Dashboard</Link><h1>Settings &amp; launch readiness</h1><p>Request-only mode. Shipping and tax remain pending review; this is not a payment-ready shop.</p><section><h2>Missing launch inputs</h2>{gates.missing.length?<ul>{gates.missing.map(reason=><li key={reason}>{reason}</li>)}</ul>:<p>All tracked configuration is present. Independent launch approval is still required.</p>}</section><SettingsEditor initial={{brandName:settings.brandName,contactEmail:settings.contactEmail}} version={settings.version}/><p><Link href="/admin/content">Edit content and policies</Link></p></main>;}
