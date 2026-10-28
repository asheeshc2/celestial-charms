'use client';
import Link from 'next/link';
import Image from 'next/image';
import {usePathname} from 'next/navigation';
import {useEffect,useRef,useState} from 'react';
import {useCartCount} from '../modules/cart/use-cart-count';
import styles from './Header.module.css';
import {useHydrated} from './use-hydrated';
type CategoryLink={name:string;slug:string};
export function Header({brandName='Celestial Charms',categories=[],accountAvailable=false}:{brandName?:string;categories?:CategoryLink[];accountAvailable?:boolean}){
 const [open,setOpen]=useState(false);
 const hydrated=useHydrated();
 const toggle=useRef<HTMLButtonElement>(null),count=useCartCount(),pathname=usePathname();
 useEffect(()=>{
  const close=()=>{if(window.innerWidth>900)setOpen(false);};
  window.addEventListener('resize',close);
  return()=>window.removeEventListener('resize',close);
 },[]);
 useEffect(()=>{let active=true;queueMicrotask(()=>{if(active)setOpen(false);});return()=>{active=false;};},[pathname]);
 const categoryLinks=<><Link href="/shop">Shop all</Link>{categories.slice(0,6).map(category=><Link key={category.slug} href={`/categories/${category.slug}`}>{category.name}</Link>)}{categories.length>6&&<Link href="/shop#categories">All categories</Link>}</>;
 return <>
  <a className="skip" href="#main">Skip to content</a>
  <header className={styles.header} onKeyDown={event=>{if(event.key==='Escape'&&open){event.preventDefault();setOpen(false);toggle.current?.focus();}}}>
   <div className={styles.announcement}>Objects for everyday rituals · India</div>
   <div className={`container ${styles.navRow}`}>
    <Link href="/" className={styles.brand} aria-label={`${brandName} home`} onClick={()=>setOpen(false)}>
     <Image src="/brand/cc-lunar.svg" alt="" width={44} height={44} unoptimized priority/>
     <span><strong>{brandName}</strong><small>For your everyday wonder</small></span>
    </Link>
    <form className={styles.search} role="search" aria-label="Search catalog" action="/shop" method="get" onSubmit={()=>setOpen(false)}>
     <label className={styles.srOnly} htmlFor="catalog-search">Search catalog</label>
     <input id="catalog-search" name="q" type="search" placeholder="Search crystals, candles & more" maxLength={120}/>
     <button type="submit" aria-label="Search"><svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></svg></button>
    </form>
    <div className={styles.utilities}>
     {accountAvailable&&<Link className={styles.account} href="/account" onClick={()=>setOpen(false)}>Account</Link>}
     <button className={styles.menuToggle} disabled={!hydrated} ref={toggle} type="button" aria-label={open?'Close navigation':'Open navigation'} aria-expanded={open} aria-controls="mobile-navigation" onClick={()=>setOpen(!open)}>{open?'Close':'Menu'}</button>
     <Link href="/cart" className={styles.cart} aria-label={`Cart, ${count} ${count===1?'item':'items'}`} onClick={()=>setOpen(false)}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M5 7h14l1 14H4L5 7Z"/><path d="M8 8V6a4 4 0 0 1 8 0v2"/></svg><span>Cart</span><span className={styles.count} aria-hidden="true">{count}</span>
     </Link>
    </div>
   </div>
   <nav className={`container ${styles.nav}`} aria-label="Shop by category">{categoryLinks}</nav>
   {open&&<nav className={styles.mobileNav} id="mobile-navigation" aria-label="Mobile navigation" onClick={()=>setOpen(false)}>{categoryLinks}{accountAvailable&&<Link className={styles.mobileAccount} href="/account">Account</Link>}</nav>}
  </header>
 </>;
}
