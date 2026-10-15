import Link from 'next/link';
import type { listRequests } from '../admin-queries';
type Queue = Awaited<ReturnType<typeof listRequests>>;
export function RequestQueue({ queue, page, status }: { queue: Queue; page: number; status?: string }) {
  const query = (next: number) => `/admin/requests?page=${next}${status ? `&status=${status}` : ''}`;
  return <><div><Link href="/admin/requests">All</Link>{(['AWAITING_REVIEW', 'IN_REVIEW', 'QUOTED', 'DECLINED', 'CANCELLED'] as const).map(value => <span key={value}> · <Link href={`/admin/requests?status=${value}`}>{value.replaceAll('_', ' ')}</Link></span>)}</div>{queue.rows.length ? <table><thead><tr><th scope="col">Reference</th><th scope="col">Contact</th><th scope="col">Status</th><th scope="col">Opened</th><th scope="col">Action</th></tr></thead><tbody>{queue.rows.map(row => <tr key={row.id}><td>{row.reference}</td><td>{row.contactName}</td><td>{row.status}</td><td>{new Date(row.createdAt).toLocaleDateString('en-IN')}</td><td><Link href={`/admin/requests/${row.id}`} aria-label={`Review ${row.id}`}>Review</Link></td></tr>)}</tbody></table> : <p>No requests in this view.</p>}<nav aria-label="Request pages">{page > 1 && <Link href={query(page - 1)}>Previous requests</Link>}{queue.hasMore && <Link href={query(page + 1)}>Next requests</Link>}</nav></>;
}
