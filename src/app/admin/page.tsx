import Link from 'next/link';
import { requirePageActor } from '../../modules/auth/page-actor';
import { can,type Permission } from '../../modules/auth/permissions';
import { getAuthRuntime } from '../../modules/auth/runtime';
import { getDashboardCounts } from '../../modules/reports/queries';
import { getLaunchGates } from '../../modules/content/launch-gates';
import { LogoutButton } from '../../modules/auth/logout-button';
const areas:{href:string;label:string;permission:Permission}[]=[{href:'/admin/products',label:'Catalog',permission:'catalog.read'},{href:'/admin/inventory',label:'Inventory',permission:'inventory.read'},{href:'/admin/requests',label:'Requests',permission:'requests.read'},{href:'/admin/settings',label:'Settings',permission:'settings.read'},{href:'/admin/mail',label:'Mail delivery',permission:'staff.write'},{href:'/admin/content',label:'Content',permission:'settings.read'},{href:'/admin/audit',label:'Audit history',permission:'audit.read'}];
export default async function AdminPage(){
 const actor=await requirePageActor();const db=getAuthRuntime().db;
 const [counts,gates]=await Promise.all([getDashboardCounts(db,actor),can(actor,'settings.read')?getLaunchGates(db):Promise.resolve(null)]);
 return <main><h1>Administration</h1><LogoutButton/><nav aria-label="Staff navigation"><ul>{areas.filter(area=>can(actor,area.permission)).map(area=><li key={area.href}><Link href={area.href}>{area.label}</Link></li>)}{can(actor,'staff.write')&&<li><Link href="/admin/staff">Staff access</Link></li>}</ul></nav><p>Signed in as {actor.roles.join(', ')}. Requests are not confirmed or paid orders.</p><section><h2>Actual activity</h2>{counts.publishedProducts!==undefined&&<p>Published products: {counts.publishedProducts}</p>}{counts.lowStock!==undefined&&<p>Low stock: {counts.lowStock}</p>}{counts.lowCapacity!==undefined&&<p>Low capacity: {counts.lowCapacity}</p>}{counts.requestCounts&&<><h3>Requests by status</h3>{Object.entries(counts.requestCounts).map(([status,count])=><p key={status}>{status}: {count}</p>)}</>}{Object.keys(counts).length===0&&<p>No report permissions assigned.</p>}</section>{gates&&<section><h2>Launch configuration</h2><p>Public launch is blocked until missing inputs are reviewed.</p><ul>{gates.missing.map(reason=><li key={reason}>{reason}</li>)}</ul><Link href="/admin/settings">Configure settings</Link></section>}</main>;
}
