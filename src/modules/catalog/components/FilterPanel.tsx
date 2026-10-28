'use client';
import {useId,useRef,useState} from 'react';
import Link from 'next/link';
import {useHydrated} from '../../../components/use-hydrated';
import type {CatalogQuery} from '../public-types';
import styles from './FilterPanel.module.css';
export function rupeesToMinor(value:string):string{
 if(value==='')return '';
 if(!/^(0|[1-9]\d*)(?:\.(\d{1,2}))?$/.test(value))return 'invalid';
 const [whole,fraction='']=value.split('.');
 const minor=Number(whole)*100+Number(fraction.padEnd(2,'0'));
 return Number.isSafeInteger(minor)&&minor<=1000000000?String(minor):'invalid';
}
const rupees=(minor?:number)=>minor===undefined?'':(minor/100).toFixed(2);
const modeLabels={READY_STOCK:'Ready stock',MADE_TO_ORDER:'Made to order',SOURCED_ON_REQUEST:'Sourced on request'};
const sortLabels={featured:'Featured',newest:'Newest',price_asc:'Price: low to high',price_desc:'Price: high to low'};
export function FilterPanel({query,action='/shop',routeScope}:{query:CatalogQuery;action?:string;routeScope?:{kind:'category'|'collection';slug:string}}){
 const minimum=useRef<HTMLInputElement>(null),maximum=useRef<HTMLInputElement>(null),minHidden=useRef<HTMLInputElement>(null),maxHidden=useRef<HTMLInputElement>(null);
 const [open,setOpen]=useState(false);
 const id=useId(),hydrated=useHydrated();
 // Only the taxonomy represented by the route heading is implicit.
 const active=[query.categorySlug&&!(routeScope?.kind==='category'&&routeScope.slug===query.categorySlug)&&`Category: ${query.categorySlug}`,query.collectionSlug&&!(routeScope?.kind==='collection'&&routeScope.slug===query.collectionSlug)&&`Collection: ${query.collectionSlug}`,query.q&&`“${query.q}”`,query.mode&&modeLabels[query.mode],query.availability&&(query.availability==='available'?'Available to request':'Unavailable'),query.minPriceMinor!==undefined&&`From ₹${rupees(query.minPriceMinor)}`,query.maxPriceMinor!==undefined&&`Up to ₹${rupees(query.maxPriceMinor)}`,query.sort!=='featured'&&sortLabels[query.sort]].filter(Boolean);
 return <div className={styles.filters}>
  <form id={`${id}-filters`} action={action} method="get" role="search" aria-label="Filter products" onSubmit={()=>{
   if(minHidden.current&&minimum.current)minHidden.current.value=rupeesToMinor(minimum.current.value);
   if(maxHidden.current&&maximum.current)maxHidden.current.value=rupeesToMinor(maximum.current.value);
  }}>
   <div className={styles.toolbar}>
    <button className={styles.toggle} disabled={!hydrated} type="button" aria-controls={`${id}-advanced`} aria-expanded={open} onClick={()=>setOpen(!open)}>{open?'Hide filters':'Show filters'}{active.length>0&&` (${active.length} active)`}<span aria-hidden="true">{open?'−':'+'}</span></button>
    <label className={styles.sort}>Sort by<select disabled={!hydrated} name="sort" defaultValue={query.sort} onChange={event=>event.currentTarget.form?.requestSubmit()}><option value="featured">Featured</option><option value="newest">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select></label>
   </div>
   {active.length>0&&<p className={styles.summary}>Active filters: {active.join(' · ')} <Link href={action}>Clear filters</Link></p>}
   <div id={`${id}-advanced`} hidden={!open} className={styles.panel}>
   {query.categorySlug&&<input type="hidden" name="category" value={query.categorySlug}/>}
   {query.collectionSlug&&<input type="hidden" name="collection" value={query.collectionSlug}/>}
   {query.q&&<input type="hidden" name="q" value={query.q}/> }
   <label>Fulfillment<select name="mode" defaultValue={query.mode??''}><option value="">All types</option><option value="READY_STOCK">Ready stock</option><option value="MADE_TO_ORDER">Made to order</option><option value="SOURCED_ON_REQUEST">Sourced on request</option></select></label>
   <label>Availability<select name="availability" defaultValue={query.availability??''}><option value="">All</option><option value="available">Available to request</option><option value="unavailable">Unavailable</option></select></label>
   <label>Minimum price (₹)<input ref={minimum} inputMode="decimal" type="text" defaultValue={rupees(query.minPriceMinor)}/></label>
   <input ref={minHidden} type="hidden" name="minPriceMinor" defaultValue={query.minPriceMinor??''}/>
   <label>Maximum price (₹)<input ref={maximum} inputMode="decimal" type="text" defaultValue={rupees(query.maxPriceMinor)}/></label>
   <input ref={maxHidden} type="hidden" name="maxPriceMinor" defaultValue={query.maxPriceMinor??''}/>
   <button type="submit">Apply filters</button>
   </div>
  </form>
 </div>;
}
