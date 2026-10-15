'use client';
import {useRef} from 'react';
import {Field} from '../../../components/Field';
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
export function FilterPanel({query,action='/shop'}:{query:CatalogQuery;action?:string}){
 const minimum=useRef<HTMLInputElement>(null),maximum=useRef<HTMLInputElement>(null),minHidden=useRef<HTMLInputElement>(null),maxHidden=useRef<HTMLInputElement>(null);
 return <form action={action} method="get" className={styles.panel} role="search" aria-label="Filter products" onSubmit={()=>{if(minHidden.current&&minimum.current)minHidden.current.value=rupeesToMinor(minimum.current.value);if(maxHidden.current&&maximum.current)maxHidden.current.value=rupeesToMinor(maximum.current.value)}}>{query.categorySlug&&<input type="hidden" name="category" value={query.categorySlug}/ >}{query.collectionSlug&&<input type="hidden" name="collection" value={query.collectionSlug}/>}<Field id="q" label="Search pieces" type="search" defaultValue={query.q??''} maxLength={120}/><label>Fulfillment<select name="mode" defaultValue={query.mode??''}><option value="">All types</option><option value="READY_STOCK">Ready stock</option><option value="MADE_TO_ORDER">Made to order</option><option value="SOURCED_ON_REQUEST">Sourced on request</option></select></label><label>Availability<select name="availability" defaultValue={query.availability??''}><option value="">All</option><option value="available">Available to request</option><option value="unavailable">Unavailable</option></select></label><label>Minimum price (₹)<input ref={minimum} inputMode="decimal" type="text" defaultValue={rupees(query.minPriceMinor)}/></label><input ref={minHidden} type="hidden" name="minPriceMinor" defaultValue={query.minPriceMinor??''}/><label>Maximum price (₹)<input ref={maximum} inputMode="decimal" type="text" defaultValue={rupees(query.maxPriceMinor)}/></label><input ref={maxHidden} type="hidden" name="maxPriceMinor" defaultValue={query.maxPriceMinor??''}/><label>Sort by<select name="sort" defaultValue={query.sort}><option value="featured">Featured</option><option value="newest">Newest</option><option value="price_asc">Price: low to high</option><option value="price_desc">Price: high to low</option></select></label><button type="submit">Apply filters</button></form>;
}
