'use client';
import {useSyncExternalStore} from 'react';
import {CART_KEY,CART_CHANGED_EVENT,readCart} from './browser-store';
function snapshot():number{
 try{return readCart(window.localStorage).reduce((total,line)=>total+line.quantity,0);}catch{return 0;}
}
function subscribe(notify:()=>void){
 const onStorage=(event:StorageEvent)=>{
  try{if((event.key===null||event.key===CART_KEY)&&event.storageArea===window.localStorage)notify();}catch{/* Storage access may be denied by the browser. */}
 };
 window.addEventListener(CART_CHANGED_EVENT,notify);
 window.addEventListener('storage',onStorage);
 return()=>{window.removeEventListener(CART_CHANGED_EVENT,notify);window.removeEventListener('storage',onStorage);};
}
const serverSnapshot=()=>0;
export function useCartCount(){return useSyncExternalStore(subscribe,snapshot,serverSnapshot);}
