import { getAuthRuntime } from '../../../../../modules/auth/runtime';
import { authorizeAdminRequest, privateResult } from '../../../../../modules/auth/http';
import { getRequestDetail } from '../../../../../modules/requests/admin-queries';
import { ServiceError } from '../../../../../lib/errors';
export const dynamic = 'force-dynamic';
export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  return privateResult(async () => {
    const actor = await authorizeAdminRequest(request, 'requests.read');
    const detail = await getRequestDetail(getAuthRuntime().db, actor, (await context.params).id);
    if (!detail) throw new ServiceError('NOT_FOUND', 'Request not found.');
    return detail;
  });
}
