import { getAuthRuntime } from '../../../../../../modules/auth/runtime';
import { authorizeAdminRequest, assertMutationOrigin, privateResult, readPrivateJson } from '../../../../../../modules/auth/http';
import { transitionRequest, reopenRequest } from '../../../../../../modules/requests/review';
import type { RequestStatus } from '../../../../../../modules/shared/types';
export const dynamic = 'force-dynamic';
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return privateResult(async () => {
    const actor = await authorizeAdminRequest(request, 'requests.write');
    assertMutationOrigin(request);
    const body = await readPrivateJson(request, 4096) as { expectedVersion: number; to?: RequestStatus; note?: string; action?: string; reason?: string };
    const { id } = await context.params;
    if (body?.action === 'REOPEN') return reopenRequest(getAuthRuntime().db, actor, { requestId: id, expectedVersion: body.expectedVersion, reason: body.reason! });
    return transitionRequest(getAuthRuntime().db, actor, { requestId: id, expectedVersion: body?.expectedVersion, to: body?.to as RequestStatus, note: body?.note });
  });
}
