'use client';
import { useState, type FormEvent } from 'react';
import type { getInventory, getInventoryHistory } from './service';
type Row = Awaited<ReturnType<typeof getInventory>>[number];
type History = Awaited<ReturnType<typeof getInventoryHistory>>;
export function InventoryPanel({ initial, editable, page }: { initial: Row[]; editable: boolean; page: number }) {
  const [rows, setRows] = useState(initial);
  const [histories, setHistories] = useState<Record<string, History>>({});
  const [inputs, setInputs] = useState<Record<string, { delta: string; reason: string }>>({});
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [pending, setPending] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>, row: Row) {
    event.preventDefault(); setMessage(''); setError(''); setPending(true);
    try {
      const form = inputs[row.variantId];
      const response = await fetch('/api/admin/inventory', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ variantId: row.variantId, kind: row.kind, delta: Number(form?.delta), expectedVersion: row.version ?? 0, reason: form?.reason }) });
      const result = await response.json();
      if (!response.ok) { setError(result.error?.message ?? 'Unable to record adjustment. Refresh and try again.'); return; }
      const refreshed = await fetch(`/api/admin/inventory?page=${page}`, { cache: 'no-store' });
      if (!refreshed.ok) { setMessage('Adjustment recorded. Reload to view updated history.'); return; }
      setRows((await refreshed.json()).data as Row[]);
      setHistories(current => { const next = { ...current }; delete next[row.variantId]; return next; });
      setInputs(current => ({ ...current, [row.variantId]: { delta: '', reason: '' } }));
      setMessage('Adjustment recorded.');
    } catch { setError('Connection failed. Check the inventory before retrying.'); }
    finally { setPending(false); }
  }
  async function loadHistory(variantId: string, cursor: string | null = null) {
    setError(''); setPending(true);
    try {
      const url = `/api/admin/inventory?variantId=${encodeURIComponent(variantId)}${cursor ? `&cursor=${encodeURIComponent(cursor)}` : ''}`;
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) { setError('Unable to load adjustment history.'); return; }
      const nextPage = (await response.json()).data as History;
      setHistories(current => ({ ...current, [variantId]: cursor && current[variantId] ? { entries: [...current[variantId].entries, ...nextPage.entries], nextCursor: nextPage.nextCursor } : nextPage }));
    } catch { setError('Unable to load adjustment history.'); }
    finally { setPending(false); }
  }
  return <div>{!editable && <p>Read-only access</p>}{error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {rows.length === 0 && <p>No variants yet. Add a product in the catalog first.</p>}
    {rows.map(row => <section key={row.variantId} aria-label={`${row.productName} ${row.sku}`}><h2>{row.productName} — {row.sku}</h2><p>{row.availability.label}</p><p>Mode: {row.mode}; balance: {row.quantity ?? 'not configured'}{row.version ? ` (version ${row.version})` : ''}</p>
      {editable && row.kind && <form onSubmit={event => void submit(event, row)}><label>Quantity change<input type="number" step="1" required value={inputs[row.variantId]?.delta ?? ''} onChange={event => setInputs(current => ({ ...current, [row.variantId]: { delta: event.target.value, reason: current[row.variantId]?.reason ?? '' } }))} /></label><label>Reason<textarea required maxLength={2000} value={inputs[row.variantId]?.reason ?? ''} onChange={event => setInputs(current => ({ ...current, [row.variantId]: { delta: current[row.variantId]?.delta ?? '', reason: event.target.value } }))} /></label><p>Use 0 with a reason to reconcile an existing zero balance before changing modes.</p><button disabled={pending} type="submit">Record adjustment</button></form>}
      <h3>Adjustment history</h3>{histories[row.variantId] ? <><p>Browsing complete history for this variant, 50 entries per page.</p><button disabled={pending} onClick={() => setHistories(current => { const next = { ...current }; delete next[row.variantId]; return next; })}>Back to recent history</button></> : <><p>Recent adjustments across this inventory page; browse to reach older entries.</p><button disabled={pending} onClick={() => void loadHistory(row.variantId)}>Browse full history</button></>}{(histories[row.variantId]?.entries ?? row.history).length ? <ol>{(histories[row.variantId]?.entries ?? row.history).map(entry => <li key={entry.id}><time dateTime={new Date(entry.createdAt).toISOString()}>{new Date(entry.createdAt).toLocaleString('en-IN', { timeZone: 'UTC' })} UTC</time> — {entry.beforeQuantity} → {entry.afterQuantity} ({entry.delta > 0 ? '+' : ''}{entry.delta}), {entry.reason}</li>)}</ol> : <p>No adjustments shown.</p>}{histories[row.variantId]?.nextCursor && <button disabled={pending} onClick={() => void loadHistory(row.variantId, histories[row.variantId].nextCursor)}>Older adjustments</button>}
    </section>)}
  </div>;
}
