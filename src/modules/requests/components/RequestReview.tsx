'use client';
import { useState } from 'react';
import Link from 'next/link';
import { formatInr } from '../../../lib/money';
import type { RequestStatus } from '../../shared/types';
import type { getRequestDetail } from '../admin-queries';

import { QuoteEditor } from './QuoteEditor';
type Detail = NonNullable<Awaited<ReturnType<typeof getRequestDetail>>>;
export function RequestReview({ initial, owner }: { initial: Detail; owner: boolean }) {
  const [detail, setDetail] = useState(initial);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [note, setNote] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const base = `/api/admin/requests/${detail.id}`;
  async function refresh() {
    const response = await fetch(base, { cache: 'no-store' });
    if (response.ok) { const result = await response.json(); setDetail(result.data as Detail); setError(''); }
    else setError('Could not refresh this request.');
  }
  async function mutate(path: string, value: object) {
    setBusy(true); setError(''); setMessage('');
    try {
      const response = await fetch(`${base}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ expectedVersion: detail.version, ...value }) });
      if (!response.ok) {
        const result = await response.json();
        setError(result.error?.code === 'CONFLICT' ? 'Request changed. Refresh request before editing again.' : result.error?.message ?? 'Review could not be saved.');
        return;
      }
      await refresh(); setMessage(path === 'quote' ? 'Quote saved.' : 'Review updated.');
    } catch { setError('Network unavailable; nothing was confirmed. Refresh request before retrying.'); }
    finally { setBusy(false); }
  }
  const transition = (to: RequestStatus) => mutate('transition', { to, note });
  return <main><nav><Link href="/admin/requests">Request queue</Link></nav><h1>Review {detail.reference}</h1><p>State: <strong>{detail.status}</strong> · Version {detail.version}</p><p>Quotes here are advisory, not an invoice, payment request, reservation or confirmed order.</p><div role="status" aria-live="polite">{message}</div>{error && <div role="alert">{error} <button type="button" onClick={refresh}>Refresh request</button></div>}<section><h2>Private contact</h2><p>{detail.contactName} · {detail.email} · {detail.phone}</p><p>{detail.state}, {detail.pinCode}</p>{detail.note && <p>Private note: {detail.note}</p>}</section><section><h2>Requested items</h2><ul>{detail.items.map(item => <li key={item.id}><strong>{item.productName} — {item.variantName}</strong> · {item.sku} · quantity {item.quantity} · snapshot price {item.unitPriceMinor === null ? 'Pending' : formatInr(item.unitPriceMinor)} · current price {item.currentPriceMinor === null ? 'Pending' : formatInr(item.currentPriceMinor)} · current availability: {item.availability.label}</li>)}</ul></section><section><h2>Review state</h2><label>Private review note<textarea maxLength={2000} value={note} onChange={event => setNote(event.target.value)} /></label>{detail.status === 'AWAITING_REVIEW' && <button disabled={busy} onClick={() => transition('IN_REVIEW')}>Begin review</button>}{detail.status === 'IN_REVIEW' && <button disabled={busy} onClick={() => transition('QUOTED')}>Mark quoted</button>}{['AWAITING_REVIEW', 'IN_REVIEW', 'QUOTED'].includes(detail.status) && <><button disabled={busy} onClick={() => transition('DECLINED')}>Decline</button><button disabled={busy} onClick={() => transition('CANCELLED')}>Cancel request</button></>}{owner && ['DECLINED', 'CANCELLED'].includes(detail.status) && <><label>Reason to reopen<input required value={reason} onChange={event => setReason(event.target.value)} /></label><button disabled={busy || !reason.trim()} onClick={() => mutate('transition', { action: 'REOPEN', reason })}>Reopen for review</button></>}</section>{['IN_REVIEW', 'QUOTED'].includes(detail.status) && <QuoteEditor key={detail.quotes[0]?.id ?? 'new'} detail={detail} save={quote => mutate('quote', { quote })} />}<section><h2>Review events</h2>{detail.events.length ? <ol>{detail.events.map(event => <li key={event.id}>Version {event.requestVersion}: {event.fromStatus ?? 'New'} → {event.toStatus}{event.notes && <> · Private note: {event.notes}</>}</li>)}</ol> : <p>No review events yet.</p>}</section></main>;
}
