import { getAuthRuntime } from '../../../../modules/auth/runtime';
import { authorizeAdminRequest, assertMutationOrigin, privateResult, readPrivateJson } from '../../../../modules/auth/http';
import { adjustAvailability, getInventory } from '../../../../modules/inventory/service';
import type { AdjustmentInput } from '../../../../modules/inventory/types';
export const dynamic = 'force-dynamic';
export async function GET(request: Request) {
  return privateResult(async () => {
    const actor = await authorizeAdminRequest(request, 'inventory.read');
    const requested = new URL(request.url).searchParams.get('page');
    const page = requested && /^[1-9]\d*$/.test(requested) ? Number(requested) : 1;
    return getInventory(getAuthRuntime().db, actor, page);
  });
}
export async function POST(request: Request) {
  return privateResult(async () => {
    const actor = await authorizeAdminRequest(request, 'inventory.write');
    assertMutationOrigin(request);
    const input = await readPrivateJson(request) as AdjustmentInput;
    return adjustAvailability(getAuthRuntime().db, actor, input);
  });
}
