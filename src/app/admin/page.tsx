import Link from 'next/link';
import { requirePageActor } from '../../modules/auth/page-actor';
import { can,type Permission } from '../../modules/auth/permissions';
import { LogoutButton } from '../../modules/auth/logout-button';
const areas:{id:string;label:string;permission:Permission}[]=[{id:'catalog',label:'Catalog',permission:'catalog.read'},{id:'inventory',label:'Inventory',permission:'inventory.read'},{id:'requests',label:'Requests',permission:'requests.read'},{id:'settings',label:'Settings',permission:'settings.read'},{id:'audit',label:'Audit history',permission:'audit.read'}];
export default async function AdminPage(){
 const actor=await requirePageActor();
 const visible=areas.filter(area=>can(actor,area.permission));
 return <main><h1>Administration</h1><LogoutButton /><nav aria-label="Staff navigation"><ul>{visible.map(area=><li key={area.id}><a href={area.id==='catalog'?'/admin/products':area.id==='inventory'?'/admin/inventory':area.id==='requests'?'/admin/requests':'#'+area.id}>{area.label}</a></li>)}{can(actor,'staff.write')&&<li><Link href="/admin/staff">Staff access</Link></li>}</ul></nav><p>Signed in as {actor.roles.join(', ')}. Business tools beyond the catalog are being delivered in separate milestones.</p>{visible.map(area=><section id={area.id} key={area.id}><h2>{area.label}</h2><p>{area.id==='catalog'?<Link href="/admin/products">Manage products and taxonomy</Link>:area.id==='inventory'?<Link href="/admin/inventory">View balances and adjustment history</Link>:area.id==='requests'?<Link href="/admin/requests">Review guest requests and quotes</Link>:'This tool will be delivered in its separate implementation task.'}</p>{area.id==='catalog'&&!can(actor,'catalog.write')&&<p>Your access is read-only.</p>}{area.id==='inventory'&&!can(actor,'inventory.write')&&<p>Your access is read-only.</p>}</section>)}</main>;
}
