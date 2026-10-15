'use client';
import { useState, type FormEvent } from 'react';
import type { getInventory } from './service';
type Row = Awaited<ReturnType<typeof getInventory>>[number];
export function InventoryPanel({ initial, editable, page }: { initial: Row[]; editable: boolean; page: number }) {
  const [rows, setRows] = useState(initial);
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
      setInputs(current => ({ ...current, [row.variantId]: { delta: '', reason: '' } }));
      setMessage('Adjustment recorded.');
    } catch { setError('Connection failed. Check the inventory before retrying.'); }
    finally { setPending(false); }
  }
  return <div>{!editable && <p>Read-only access</p>}{error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}
    {rows.length === 0 && <p>No variants yet. Add a product in the catalog first.</p>}
    {rows.map(row => <section key={row.variantId} aria-label={`${row.productName} ${row.sku}`}><h2>{row.productName} — {row.sku}</h2><p>{row.availability.label}</p><p>Mode: {row.mode}; balance: {row.quantity ?? 'not configured'}{row.version ? ` (version ${row.version})` : ''}</p>
      {editable && row.kind && <form onSubmit={event => void submit(event, row)}><label>Quantity change<input type="number" step="1" required value={inputs[row.variantId]?.delta ?? ''} onChange={event => setInputs(current => ({ ...current, [row.variantId]: { delta: event.target.value, reason: current[row.variantId]?.reason ?? '' } }))} /></label><label>Reason<textarea required maxLength={2000} value={inputs[row.variantId]?.reason ?? ''} onChange={event => setInputs(current => ({ ...current, [row.variantId]: { delta: current[row.variantId]?.delta ?? '', reason: event.target.value } }))} /></label><button disabled={pending} type="submit">Record adjustment</button></form>}
      <h3>Recent adjustment history</h3><p>Showing up to 500 latest adjustments across this inventory page.</p>{row.history.length ? <ol>{row.history.map(entry => <li key={entry.id}><time dateTime={new Date(entry.createdAt).toISOString()}>{new Date(entry.createdAt).toLocaleString('en-IN', { timeZone: 'UTC' })} UTC</time> — {entry.beforeQuantity} → {entry.afterQuantity} ({entry.delta > 0 ? '+' : ''}{entry.delta}), {entry.reason}</li>)}</ol> : <p>No recent adjustments shown.</p>}
    </section>)}
  </div>;
}
