import Link from 'next/link';
import {requirePageActor} from '../../../modules/auth/page-actor';
import {getAuthRuntime} from '../../../modules/auth/runtime';
import {listAuditEvents} from '../../../modules/reports/queries';
import {ServiceError} from '../../../lib/errors';
import {notFound} from 'next/navigation';
export default async function AuditPage({searchParams}:{searchParams:Promise<{page?:string}>}){const actor=await requirePageActor('audit.read');const params=await searchParams;const raw=params.page??'1';if(!/^[1-9]\d*$/.test(raw))notFound();let data;try{data=await listAuditEvents(getAuthRuntime().db,actor,Number(raw));}catch(e){if(e instanceof ServiceError&&e.code==='VALIDATION')notFound();throw e;}
 const page=Number(raw);return <main><Link href="/admin">← Dashboard</Link><h1>Audit history</h1><p>Administrative actions only. No contact details or secret values are displayed.</p>{data.rows.length?<ol>{data.rows.map(row=><li key={row.id}><time dateTime={row.createdAt.toISOString()}>{row.createdAt.toLocaleString('en-IN')}</time> · {row.action} · {row.entityType}</li>)}</ol>:<p>No audit events yet.</p>}<nav aria-label="Audit pages">{page>1&&<Link href={`/admin/audit?page=${page-1}`}>Newer events</Link>}{data.hasMore&&<Link href={`/admin/audit?page=${page+1}`}>Older events</Link>}</nav></main>;}
