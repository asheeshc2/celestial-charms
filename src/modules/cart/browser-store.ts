import type {CartLine} from './types';
import {normalizeCart} from './validation';
export const CART_KEY='celestial-charms-cart';
type StorageLike=Pick<Storage,'getItem'|'setItem'>;
export function readCart(storage:StorageLike):CartLine[]{
 try{const raw=storage.getItem(CART_KEY);if(raw===null)return [];if(raw.length>32000)return [];const parsed:unknown=JSON.parse(raw);if(!parsed||typeof parsed!=='object'||(parsed as {version?:unknown}).version!==1)return [];return normalizeCart((parsed as {lines?:unknown}).lines);}catch{return [];}
}
export function writeCart(storage:StorageLike,lines:CartLine[]):void{storage.setItem(CART_KEY,JSON.stringify({version:1,lines:normalizeCart(lines)}));}
