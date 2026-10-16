'use client';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {useEffect,useRef,useState,type FormEvent} from 'react';
import {readCart,writeCart} from '../../cart/browser-store';
import {removeAcknowledgedCartLines} from '../../cart/validation';
import type {CartLine} from '../../cart/types';
import type {ContactInput,SubmitRequestInput} from '../types';
const empty:ContactInput={name:'',email:'',phone:'',stateCode:'',pinCode:''};
const states=[['','Choose a state'],['AN','Andaman and Nicobar Islands'],['AP','Andhra Pradesh'],['AR','Arunachal Pradesh'],['AS','Assam'],['BR','Bihar'],['CG','Chhattisgarh'],['CH','Chandigarh'],['DD','Daman and Diu'],['DL','Delhi'],['DN','Dadra and Nagar Haveli'],['GA','Goa'],['GJ','Gujarat'],['HR','Haryana'],['HP','Himachal Pradesh'],['JH','Jharkhand'],['JK','Jammu and Kashmir'],['KA','Karnataka'],['KL','Kerala'],['LA','Ladakh'],['LD','Lakshadweep'],['MH','Maharashtra'],['ML','Meghalaya'],['MN','Manipur'],['MP','Madhya Pradesh'],['MZ','Mizoram'],['NL','Nagaland'],['OD','Odisha'],['PB','Punjab'],['PY','Puducherry'],['RJ','Rajasthan'],['SK','Sikkim'],['TN','Tamil Nadu'],['TR','Tripura'],['TS','Telangana'],['UK','Uttarakhand'],['UP','Uttar Pradesh'],['WB','West Bengal']];
export function RequestForm({policyVersion,initialContact}:{policyVersion:string;initialContact?:ContactInput}){
 const router=useRouter();const [contact,setContact]=useState<ContactInput>(initialContact??empty),[accepted,setAccepted]=useState(false),[error,setError]=useState(''),[ready,setReady]=useState(false),[busy,setBusy]=useState(false);
 const [lines,setLines]=useState<CartLine[]>([]);const [reviewToken,setReviewToken]=useState<string|null>(null),[receipt,setReceipt]=useState<string|null>(null);
 const pending=useRef<{signature:string;input:SubmitRequestInput}|null>(null),inFlight=useRef(false),contactNow=useRef(contact);
 useEffect(()=>{queueMicrotask(()=>{setLines(readCart(localStorage));try{setReviewToken(sessionStorage.getItem('celestial-charms-review'));}catch{setReviewToken(null);}setReady(true);});},[]);
 const field=(name:keyof ContactInput,value:string)=>{contactNow.current={...contactNow.current,[name]:value};setContact(contactNow.current);};
 async function send(event:FormEvent<HTMLFormElement>){event.preventDefault();if(inFlight.current)return;
  if(!accepted||!reviewToken||!lines.length){setError('Review your cart and acknowledge the policy before sending. Your cart was kept.');return;}
  const current=readCart(localStorage);
  let currentToken:string|null=null;try{currentToken=sessionStorage.getItem('celestial-charms-review');}catch{}
  if(JSON.stringify(current)!==JSON.stringify(lines)||currentToken!==reviewToken){setLines(current);setReviewToken(currentToken);setError('Your cart changed. Review it again; your cart was kept.');return;}
  const signature=JSON.stringify([lines,contact,reviewToken,policyVersion]);
  if(!pending.current||pending.current.signature!==signature)pending.current={signature,input:{lines,contact,reviewToken,idempotencyKey:crypto.randomUUID(),policyVersion}};
  const submitted=pending.current.input;
  inFlight.current=true;setBusy(true);setError('');let committed=false;
  try{
   const response=await fetch('/api/requests',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(submitted)});
   const body:unknown=await response.json();const result=body as {data?:{reference?:string;status?:string};error?:{code?:string;fieldErrors?:Record<string,string>}};
   if(!response.ok||!result.data||typeof result.data.reference!=='string'||result.data.status!=='AWAITING_REVIEW'){setError(result.error?.code==='CART_CHANGED'?'The cart or policy changed. Review your cart again; your cart was kept.':result.error?.code==='RATE_LIMITED'?'Too many requests. Please try later; your cart was kept.':'Request could not be sent. Check the fields and retry; your cart was kept.');return;}
   // A committed reference is visible even if storage is unavailable. Never treat it as a failed POST.
   const reference=result.data.reference;committed=true;setReceipt(reference);
   let stored=false;try{sessionStorage.setItem('celestial-charms-receipt',reference);stored=true;}catch{}
   const latest=readCart(localStorage);let latestToken:string|null=null;
   try{latestToken=sessionStorage.getItem('celestial-charms-review');}catch{}
   const edited=JSON.stringify(latest)!==JSON.stringify(submitted.lines)||latestToken!==submitted.reviewToken||JSON.stringify(contactNow.current)!==JSON.stringify(submitted.contact);
   if(edited){setLines(latest);setReviewToken(latestToken);pending.current=null;return;}
   // Without a stored receipt, retain the accepted cart and the original retry key.
   if(!stored)return;
   try{writeCart(localStorage,removeAcknowledgedCartLines(latest,submitted.lines));}catch{ /* Receipt is already durable in this session. */ }
   try{sessionStorage.removeItem('celestial-charms-review');}catch{}
   pending.current=null;router.push('/request/received');
  }catch{setError(committed?'Request received. Your reference is shown above; keep it for your records.':'Network unavailable. Your cart was kept; retry this request.');}
  finally{inFlight.current=false;setBusy(false);}
 }
 if(!ready)return <p>Loading your reviewed cart…</p>;
 const receiptNotice=receipt&&<p role="status">Reference: {receipt}. Request received, unpaid and awaiting review. No stock is reserved. Shipping and tax remain pending. You can keep editing your cart; if you leave this page, keep this reference.</p>;
 if(!lines.length||!reviewToken)return <>{receiptNotice}<p role="alert">Your accepted cart review is missing. <Link href="/cart">Review your cart</Link> before requesting.</p></>;
 return <>{receiptNotice}<form onSubmit={event=>void send(event)} style={{maxWidth:620,display:'grid',gap:16,marginBlock:28}}>
 <p>Requesting {lines.length} option{lines.length===1?'':'s'}. Current prices and availability will be checked again on submission.</p>
 <label>Name <input required autoComplete="name" maxLength={255} value={contact.name} onChange={e=>field('name',e.target.value)}/></label>
 <label>Email <input required type="email" autoComplete="email" maxLength={254} readOnly={Boolean(initialContact)} value={contact.email} onChange={e=>field('email',e.target.value)}/></label>
 <label>Phone <input required type="tel" autoComplete="tel" placeholder="+919876543210" value={contact.phone} onChange={e=>field('phone',e.target.value)}/></label>
 <label>Indian state <select required value={contact.stateCode} onChange={e=>field('stateCode',e.target.value)}>{states.map(([code,name])=><option key={code} value={code}>{name}</option>)}</select></label>
 <label>PIN code <input required inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6} autoComplete="postal-code" value={contact.pinCode} onChange={e=>field('pinCode',e.target.value)}/></label>
 <label>Product note (optional; no sensitive personal details) <textarea maxLength={2000} value={contact.note??''} onChange={e=>field('note',e.target.value)}/></label>
 <label><input type="checkbox" required checked={accepted} onChange={e=>setAccepted(e.target.checked)}/> I acknowledge the published privacy policy (version {policyVersion}).</label>
 <p>This is unpaid and awaiting human review. Shipping, tax, final price and availability are not confirmed. No stock is reserved.</p>
 <button type="submit" disabled={busy}>{busy?'Sending…':'Send order request'}</button>{error&&<p role="alert">{error}</p>}
 </form></>;
}
