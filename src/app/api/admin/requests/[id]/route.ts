import { getAuthRuntime } from '../../../../../modules/auth/runtime';
import { authorizeAdminRequest, privateResult } from '../../../../../modules/auth/http';
import { getRequestDetail } from '../../../../../modules/requests/admin-queries';
import { ServiceError } from '../../../../../lib/errors';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return privateResult(async () => {
    const actor = await authorizeAdminRequest(request, 'requests.read');
    const params = new URL(request.url).searchParams;
    const quoteBefore = params.get('quoteBefore');
    if (quoteBefore !== null && !/^\d+$/.test(quoteBefore)) throw new ServiceError('VALIDATION', 'Invalid quote cursor.');
    const detail = await getRequestDetail(getAuthRuntime().db, actor, (await context.params).id, {
      quoteBefore: quoteBefore === null ? undefined : Number(quoteBefore),
      eventBefore: params.get('eventBefore') ?? undefined,
    });
    if (!detail) throw new ServiceError('NOT_FOUND', 'Request not found.');
    return detail;
  });
}
