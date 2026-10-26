import Link from 'next/link';
import {requirePageActor} from '../../modules/auth/page-actor';
import {can,type Permission} from '../../modules/auth/permissions';
import {getAuthRuntime} from '../../modules/auth/runtime';
import {getDashboardCounts} from '../../modules/reports/queries';
import {getLaunchGates} from '../../modules/content/launch-gates';
import {LogoutButton} from '../../modules/auth/logout-button';
const areas:{href:string;label:string;permission:Permission}[]=[{href:'/admin/products',label:'Catalog',permission:'catalog.read'},{href:'/admin/inventory',label:'Inventory',permission:'inventory.read'},{href:'/admin/requests',label:'Requests',permission:'requests.read'},{href:'/admin/settings',label:'Settings',permission:'settings.read'},{href:'/admin/mail',label:'Mail delivery',permission:'staff.write'},{href:'/admin/content',label:'Content',permission:'settings.read'},{href:'/admin/audit',label:'Audit history',permission:'audit.read'}];
const launchLabels:Record<string,string>={CONTACT_EMAIL:'Add a public contact email',PRIVACY_POLICY:'Publish the privacy policy',TERMS_POLICY:'Publish the terms policy',SHIPPING_POLICY:'Publish the shipping policy',DAMAGE_RETURNS_POLICY:'Publish the damage and returns policy',SHIPPING_CONFIGURATION:'Shipping configuration requires review',TAX_CONFIGURATION:'Tax configuration requires review'};
const readable=(value:string)=>value.charAt(0).toUpperCase()+value.slice(1).toLowerCase().replaceAll('_',' ');
export default async function AdminPage(){
 const actor=await requirePageActor();const db=getAuthRuntime().db;
 const [counts,gates]=await Promise.all([getDashboardCounts(db,actor),can(actor,'settings.read')?getLaunchGates(db):Promise.resolve(null)]);
 return <main>
  <div className="cc-page-heading"><div><span className="eyebrow">Staff workspace</span><h1>Administration</h1></div><LogoutButton/></div>
  <nav aria-label="Staff navigation"><ul>{areas.filter(area=>can(actor,area.permission)).map(area=><li key={area.href}><Link href={area.href}>{area.label}</Link></li>)}{can(actor,'staff.write')&&<li><Link href="/admin/staff">Staff access</Link></li>}</ul></nav>
  <p className="cc-context">Signed in as {actor.roles.map(readable).join(', ')}. Requests are not confirmed or paid orders.</p>
  <section aria-labelledby="activity-heading">
   <h2 id="activity-heading">Actual activity</h2>
   <dl className="cc-stats">
    {counts.publishedProducts!==undefined&&<div><dt>Published products</dt><dd>{counts.publishedProducts}</dd></div>}
    {counts.lowStock!==undefined&&<div><dt>Low stock</dt><dd>{counts.lowStock}</dd></div>}
    {counts.lowCapacity!==undefined&&<div><dt>Low capacity</dt><dd>{counts.lowCapacity}</dd></div>}
   </dl>
   {counts.requestCounts&&<><h3>Requests by status</h3><dl className="cc-stats">{Object.entries(counts.requestCounts).map(([status,count])=><div key={status}><dt>{readable(status)}</dt><dd>{count}</dd></div>)}</dl></>}
   {Object.keys(counts).length===0&&<p>No report permissions assigned.</p>}
  </section>
  {gates&&<section className="cc-launch" aria-labelledby="launch-heading">
   <h2 id="launch-heading">Launch configuration</h2>
   <p>{gates.ready?'Configuration checks complete. Public release still requires explicit approval.':'Public launch is blocked until missing inputs are reviewed.'}</p>
   <ul className="cc-blockers">{gates.missing.map(reason=><li key={reason}>{launchLabels[reason]??readable(reason)}</li>)}</ul>
   <Link href="/admin/settings">Configure settings</Link>
  </section>}
 </main>;
}
