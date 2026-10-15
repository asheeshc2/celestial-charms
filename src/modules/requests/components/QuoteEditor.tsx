'use client';
import { useState, type FormEvent } from 'react';
import type { QuoteInput } from '../quotes';
import { formatInr } from '../../../lib/money';
import type { getRequestDetail } from '../admin-queries';
type Detail = NonNullable<Awaited<ReturnType<typeof getRequestDetail>>>;
export function QuoteEditor({ detail, save, older, newest, hasNewer, editable }: { detail: Detail; save: (quote: QuoteInput) => Promise<void>; older: () => void; newest: () => void; hasNewer: boolean; editable: boolean }) {
  const previous = detail.latestQuote;
  const [prices, setPrices] = useState<Record<string, string>>(() => Object.fromEntries(detail.items.map(item => [item.id, String(previous?.items.find(line => line.requestItemId === item.id)?.unitPriceMinor ?? item.unitPriceMinor ?? '')])));
  const [shipping, setShipping] = useState(previous?.shippingMinor?.toString() ?? '');
  const [tax, setTax] = useState(previous?.taxMinor?.toString() ?? '');
  const [taxReviewed, setTaxReviewed] = useState(previous?.taxMinor !== null && previous?.taxMinor !== undefined);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true);
    try { await save({ lines: detail.items.map(item => ({ requestItemId: item.id, quantity: item.quantity, unitPriceMinor: Number(prices[item.id]) })), shippingMinor: shipping === '' ? null : Number(shipping), taxMinor: taxReviewed ? Number(tax) : null, taxReviewed, note }); }
    finally { setBusy(false); }
  }
  return <section>{editable && <><h2>Propose a quote</h2><p>Review each line price. Sourced-on-request prices must be entered explicitly. A blank shipping amount or unreviewed tax keeps the final total pending.</p><form onSubmit={submit}>{detail.items.map(item => <label key={item.id}>{item.productName} — {item.variantName} · quantity {item.quantity} · Unit price (INR minor units)<input type="number" min="0" max="1000000000" step="1" required value={prices[item.id]} onChange={event => setPrices({ ...prices, [item.id]: event.target.value })} /></label>)}<label>Shipping (INR minor units)<input type="number" min="0" step="1" value={shipping} onChange={event => setShipping(event.target.value)} placeholder="Pending" /></label><label>Tax reviewed<input type="checkbox" checked={taxReviewed} onChange={event => setTaxReviewed(event.target.checked)} /></label>{taxReviewed && <label>Tax (INR minor units)<input type="number" min="0" step="1" required value={tax} onChange={event => setTax(event.target.value)} /></label>}<label>Private quote note<textarea maxLength={2000} value={note} onChange={event => setNote(event.target.value)} /></label><small>{new TextEncoder().encode(note).length}/2000 UTF-8 bytes</small><button disabled={busy || new TextEncoder().encode(note).length > 2000} type="submit">Save quote</button></form></>}<h2>Quote history</h2>{detail.quotes.length ? <ol>{detail.quotes.map(quote => <li key={quote.id}>Version {quote.version}: merchandise {formatInr(quote.merchandiseMinor)} · shipping {quote.shippingMinor === null ? 'Shipping pending' : formatInr(quote.shippingMinor)} · tax {quote.taxMinor === null ? 'Tax pending' : formatInr(quote.taxMinor)} · {quote.totalMinor === null ? 'Final total pending' : `Final total ${formatInr(quote.totalMinor)}`}<ul>{quote.items.map(line => <li key={line.requestItemId}>Item {line.requestItemId}: {line.quantity} × {formatInr(line.unitPriceMinor)}</li>)}</ul>{quote.notes && <p>Private note: {quote.notes}</p>}</li>)}</ol> : <p>No quotes recorded.</p>}{detail.quoteHistory.hasMore && <button type="button" onClick={older}>Older quotes</button>}{hasNewer && <button type="button" onClick={newest}>Newest quotes</button>}</section>;
}
