'use client';
import Link from 'next/link';
import Image from 'next/image';
import {useRef,useState} from 'react';
import styles from './Header.module.css';

export function Header({brandName='Celestial Charms'}:{brandName?:string}){
 const [open,setOpen]=useState(false);
 const toggle=useRef<HTMLButtonElement>(null);
 return <>
  <a className="skip" href="#main">Skip to content</a>
  <header className={styles.header}>
   <div className={styles.announcement}>Ritual materials &amp; meaningful objects · India</div>
   <div className={`container ${styles.navRow}`}>
    <Link href="/" className={styles.brand} aria-label={`${brandName} home`}>
     <Image src="/brand/cc-lunar.svg" alt="" width={54} height={54} unoptimized priority/>
     <span><strong>{brandName}</strong><small>An intentional little universe</small></span>
    </Link>
    <nav className={styles.nav} aria-label="Main navigation">
     <Link href="/shop">Shop</Link><Link href="/shop#categories">Categories</Link><Link href="/shop#collections">Collections</Link><Link href="/cart">Cart</Link><Link href="/account">Account</Link>
    </nav>
    <div className={styles.mobile} onKeyDown={event=>{
     if(event.key==='Escape'&&open){event.preventDefault();setOpen(false);toggle.current?.focus();}
    }}>
     <button ref={toggle} type="button" aria-label={open?'Close navigation':'Open navigation'} aria-expanded={open} aria-controls="mobile-navigation" onClick={()=>setOpen(!open)}>{open?'Close':'Menu'}</button>
     {open&&<nav id="mobile-navigation" aria-label="Mobile navigation" onClick={()=>setOpen(false)}>
      <Link href="/shop">Shop</Link><Link href="/shop#categories">Categories</Link><Link href="/shop#collections">Collections</Link><Link href="/cart">Cart</Link><Link href="/account">Account</Link>
     </nav>}
    </div>
   </div>
  </header>
 </>;
}
