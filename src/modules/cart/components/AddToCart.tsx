'use client';
import Link from 'next/link';
import {useState} from 'react';
import type {PublicVariant} from '../../catalog/public-types';
import {readCart,writeCart} from '../browser-store';
import {normalizeCart} from '../validation';
export function AddToCart({variant}:{variant:PublicVariant}){
 const [message,setMessage]=useState('');
 if(!variant.availability.requestable)return null;
 return <div><button type="button" onClick={()=>{try{const lines=readCart(localStorage);writeCart(localStorage,normalizeCart([...lines,{variantId:variant.id,quantity:1}]));try{sessionStorage.removeItem('celestial-charms-review');}catch{}setMessage('Added to cart.');}catch{setMessage('Cart could not be saved. Please try again.');}}}>{variant.mode==='READY_STOCK'?'Add to cart':'Add to request cart'}</button> <Link href="/cart">View cart</Link><span role="status">{message}</span></div>;
}
