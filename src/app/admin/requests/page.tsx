import Link from 'next/link';
import { getAuthRuntime } from '../../../modules/auth/runtime';
import { requirePageActor } from '../../../modules/auth/page-actor';
import { listRequests } from '../../../modules/requests/admin-queries';
import { RequestQueue } from '../../../modules/requests/components/RequestQueue';
import { REQUEST_STATUSES, type RequestStatus } from '../../../modules/shared/types';
import { notFound } from 'next/navigation';
export const dynamic = 'force-dynamic';
export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ page?: string; status?: string }> }) {
  const actor = await requirePageActor('requests.read');
  const params = await searchParams;
  const page = params.page && /^[1-9]\d*$/.test(params.page) ? Number(params.page) : 1;
  const status = params.status && REQUEST_STATUSES.includes(params.status as RequestStatus) ? params.status as RequestStatus : undefined;
  if (!Number.isSafeInteger(page) || !Number.isSafeInteger((page - 1) * 25)) notFound();
  const queue = await listRequests(getAuthRuntime().db, actor, page, status);
  return <main><nav><Link href="/admin">Administration</Link></nav><h1>Request queue</h1><p>Private guest requests. Quotes are advisory; no payment or stock reservation occurs here.</p><RequestQueue queue={queue} page={page} status={status} /></main>;
}
