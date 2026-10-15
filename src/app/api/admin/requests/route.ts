import { getAuthRuntime } from '../../../../modules/auth/runtime';
import { authorizeAdminRequest, privateResult } from '../../../../modules/auth/http';
import { listRequests } from '../../../../modules/requests/admin-queries';
import { ServiceError } from '../../../../lib/errors';
import { REQUEST_STATUSES, type RequestStatus } from '../../../../modules/shared/types';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  return privateResult(async () => {
    const actor = await authorizeAdminRequest(request, 'requests.read');
    const params = new URL(request.url).searchParams;
    const raw = params.get('page') ?? '1';
    if (!/^[1-9]\d*$/.test(raw)) throw new ServiceError('VALIDATION', 'Invalid request page.');
    const status = params.get('status');
    if (status !== null && !REQUEST_STATUSES.includes(status as RequestStatus)) throw new ServiceError('VALIDATION', 'Invalid status.');
    return listRequests(getAuthRuntime().db, actor, Number(raw), status as RequestStatus | undefined ?? undefined);
  });
}
