'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
export default function ReceivedPage(){const [reference,setReference]=useState<string|null>(null);useEffect(()=>{queueMicrotask(()=>setReference(sessionStorage.getItem('celestial-charms-receipt')));},[]);return <main className="container"><p className="eyebrow">Order request</p><h1>{reference?'Request received':'No request receipt in this browser session'}</h1>{reference?<><p>Reference: <strong>{reference}</strong></p><p>Awaiting review. This is not a confirmed order. No payment has been collected, and stock is not reserved. Shipping and tax remain pending review.</p></>:<p>No public request details are available here.</p>}<Link href="/shop">Return to shop</Link></main>;}
