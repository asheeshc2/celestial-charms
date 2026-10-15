import { notFound } from 'next/navigation';
import { getAuthRuntime } from '../../../../modules/auth/runtime';
import { requirePageActor } from '../../../../modules/auth/page-actor';
import { can } from '../../../../modules/auth/permissions';
import { getRequestDetail } from '../../../../modules/requests/admin-queries';
import { RequestReview } from '../../../../modules/requests/components/RequestReview';
export const dynamic = 'force-dynamic';
export default async function RequestDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const actor = await requirePageActor('requests.read');
  const detail = await getRequestDetail(getAuthRuntime().db, actor, (await params).id);
  if (!detail) notFound();
  return <RequestReview initial={detail} owner={can(actor, 'reopen')} />;
}
