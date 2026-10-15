import { getAuthRuntime } from '../../../../../../modules/auth/runtime';
import { authorizeAdminRequest, assertMutationOrigin, privateResult, readPrivateJson } from '../../../../../../modules/auth/http';
import { saveQuote, type QuoteInput } from '../../../../../../modules/requests/quotes';
export const dynamic = 'force-dynamic';
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  return privateResult(async () => {
    const actor = await authorizeAdminRequest(request, 'requests.write');
    assertMutationOrigin(request);
    const body = await readPrivateJson(request, 20000) as { expectedVersion: number; quote: QuoteInput };
    return saveQuote(getAuthRuntime().db, actor, { requestId: (await context.params).id, expectedVersion: body?.expectedVersion, quote: body?.quote });
  });
}
