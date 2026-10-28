'use client';
import Link from 'next/link';
import {useCallback,useEffect,useRef,useState} from 'react';
import {readCart,writeCart} from '../browser-store';
import {normalizeCart} from '../validation';
import type {CartLine,CartReview} from '../types';
import styles from './Cart.module.css';
const money=(value:number|null)=>value===null?'Price pending review':`₹${(value/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2})}`;
export function Cart(){
 const [lines,setLines]=useState<CartLine[]>([]),[review,setReview]=useState<CartReview|null>(null),[accepted,setAccepted]=useState(false),[error,setError]=useState(''),[busy,setBusy]=useState(false),[ready,setReady]=useState(false);
 // Session-local ordinals keep pending controls distinct even after a removal.
 const [lineNumbers,setLineNumbers]=useState<Record<string,number>>({});
 const current=useRef<CartLine[]>([]),token=useRef<string|null>(null),sequence=useRef(0);
 const request=useCallback(async(snapshot:CartLine[],acceptChanges:boolean)=>{
  const call=++sequence.current;setBusy(true);setError('');setAccepted(false);try{sessionStorage.removeItem('celestial-charms-review');}catch{}
  try{
   const response=await fetch('/api/cart/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lines:snapshot,previousToken:token.current??undefined,acceptChanges})});
   const result=await response.json();if(!response.ok||!result.data){if(response.status===409)token.current=null;throw new Error('Review unavailable. Your cart was kept; please try again.');}
   if(call!==sequence.current||JSON.stringify(current.current)!==JSON.stringify(snapshot))return;
   setReview(result.data.review);if(result.data.token){sessionStorage.setItem('celestial-charms-review',result.data.token);token.current=result.data.token;setAccepted(true);}else setAccepted(false);
  }catch{if(call===sequence.current){setError('Review unavailable. Your cart was kept; please try again.');setAccepted(false);}}
  finally{if(call===sequence.current)setBusy(false);}
 },[]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(!active)return;const saved=readCart(localStorage);current.current=saved;setLines(saved);setLineNumbers(Object.fromEntries(saved.map((line,index)=>[line.variantId,index+1])));setReady(true);if(saved.length)void request(saved,false);});return()=>{active=false;};},[request]);
 const update=(next:CartLine[])=>{try{const normalized=normalizeCart(next);writeCart(localStorage,normalized);current.current=normalized;setLines(normalized);setReview(null);setAccepted(false);try{sessionStorage.removeItem('celestial-charms-review');}catch{}setError('');sequence.current++;setBusy(false);if(!normalized.length)token.current=null;}catch{setError('Cart could not be saved. Your previous items were kept.');}};
 const details=new Map(review?.lines.map(line=>[line.variantId,line])??[]);
 return <section className={`container ${styles.cart}`}><div className={styles.heading}><div><p className="eyebrow">Your selection</p><h1>Your request cart</h1><p>Review your pieces before sending an order request.</p></div><Link className="text-link" href="/shop">Continue browsing ↗</Link></div>
 {!ready?<p>Loading cart…</p>:!lines.length?<div className={styles.empty}><h2>A little room for wonder.</h2><p>Your cart is empty. Find a piece you love and choose an option to get started.</p><Link href="/shop">Shop all pieces ↗</Link></div>:<div className={styles.layout}>
 <ul className={styles.items}>{lines.map(line=>{const detail=details.get(line.variantId);const controlName=detail?`${detail.productName} — ${detail.variantName}`:`item ${lineNumbers[line.variantId]} awaiting review`;return <li key={line.variantId}><div><strong>{detail?.productName??'Option awaiting review'}</strong><p>{detail?.variantName??'Review to see current details'}</p><p>{detail?`${detail.mode==='READY_STOCK'?'Ready stock':detail.mode==='MADE_TO_ORDER'?'Made to order':'Sourced on request'} · ${money(detail.priceMinor)}`:'Current price pending review'}</p></div><div className={styles.controls}><label htmlFor={`qty-${line.variantId}`}>Quantity{' '}<span className={styles.srOnly}>for {controlName}</span></label><input id={`qty-${line.variantId}`} type="number" min="1" max="99" step="1" value={line.quantity} onChange={event=>{const value=Number(event.target.value);if(Number.isSafeInteger(value)&&value>=1&&value<=99)update(lines.map(item=>item.variantId===line.variantId?{...item,quantity:value}:item));}}/><button type="button" aria-label={`Remove ${controlName}`} onClick={()=>update(lines.filter(item=>item.variantId!==line.variantId))}>Remove</button></div></li>})}</ul>
 <aside className={styles.summary} aria-label="Request summary"><span className="eyebrow">Before you send</span><h2>Request summary</h2>
 {review?<div aria-live="polite"><p>Merchandise subtotal: <strong>{money(review.merchandiseSubtotalMinor)}</strong>{review.priceIndicative?' · Indicative; supplier availability and final price require review.':''}</p>{review.changes.length>0&&<ul className={styles.changes}>{review.changes.map((change,index)=><li key={`${change.variantId}-${index}`}>{change.message}</li>)}</ul>}</div>:<p>Review your cart to see current prices and availability.</p>}
 <p>Shipping and tax pending review.</p><p>An order request does not reserve stock.</p><p>No payment is collected here.</p>
 <div className={styles.actions}><button type="button" onClick={()=>void request(current.current,false)} disabled={busy}>{busy?'Reviewing…':'Review cart'}</button>{review&&!accepted&&!review.changes.some(change=>change.kind==='UNAVAILABLE')&&<button type="button" onClick={()=>void request(current.current,true)} disabled={busy}>Accept current review</button>}{accepted&&review&&!review.changes.some(change=>change.kind==='UNAVAILABLE')&&<Link href="/request">Continue to order request</Link>}</div>
 <p className={styles.guest}>No account needed to send a request.</p>{error&&<p role="alert">{error}</p>}
 </aside></div>}
 </section>;
}
