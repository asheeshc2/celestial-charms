import Link from 'next/link';
import { getAuthRuntime } from '../../../modules/auth/runtime';
import { requirePageActor } from '../../../modules/auth/page-actor';
import { can } from '../../../modules/auth/permissions';
import { getInventory } from '../../../modules/inventory/service';
import { InventoryPanel } from '../../../modules/inventory/InventoryPanel';
export default async function InventoryPage({ searchParams }: { searchParams: Promise<{ page?: string }> }) {
  const actor = await requirePageActor('inventory.read');
  const requested = (await searchParams).page;
  const parsed = requested && /^[1-9]\d*$/.test(requested) ? Number(requested) : 1;
  const page = Number.isSafeInteger(parsed) && Number.isSafeInteger((parsed - 1) * 100) ? parsed : 1;
  const rows = await getInventory(getAuthRuntime().db, actor, page);
  return <main><nav aria-label="Inventory navigation"><Link href="/admin">Administration</Link> · <Link href="/admin/products">Products</Link></nav><h1>Inventory adjustments</h1><p>Stock and production capacity are finite. Customer requests do not reserve or decrement either quantity.</p><InventoryPanel initial={rows} editable={can(actor, 'inventory.write')} page={page} /><nav aria-label="Inventory pages">{page > 1 && <Link href={`/admin/inventory?page=${page - 1}`}>Previous inventory</Link>}{rows.length === 100 && <Link href={`/admin/inventory?page=${page + 1}`}>Next inventory</Link>}</nav></main>;
}
