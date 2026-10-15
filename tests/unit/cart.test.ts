import {describe,it,expect,afterEach} from 'vitest';
import {normalizeCart,removeAcknowledgedCartLines} from '../../src/modules/cart/validation';
import {readCart,writeCart} from '../../src/modules/cart/browser-store';
import {signCartReview,verifyCartReview} from '../../src/modules/cart/review-token';
import {ServiceError} from '../../src/lib/errors';
const id='11111111-1111-4111-8111-111111111111';
const other='22222222-2222-4222-8222-222222222222';
const line={variantId:id,quantity:2};
const storage=()=>{const data=new Map<string,string>();return {getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v);},removeItem:(k:string)=>{data.delete(k);}};};
describe('cart bounds and recovery',()=>{
 it('combines duplicate quantities before enforcing the bound',()=>{expect(normalizeCart([line,{variantId:id,quantity:3}])).toEqual([{variantId:id,quantity:5}]);expect(()=>normalizeCart([{variantId:id,quantity:99},{variantId:id,quantity:1}])).toThrow(ServiceError);});
 it('rejects fractions, negative, zero and excessive lines',()=>{for(const quantity of [0,-1,1.5,100,NaN])expect(()=>normalizeCart([{variantId:id,quantity}])).toThrow(ServiceError);expect(()=>normalizeCart([{variantId:'not an id',quantity:1}])).toThrow(ServiceError);});
 it('keeps edits after an acknowledged snapshot',()=>{expect(removeAcknowledgedCartLines([line,{variantId:other,quantity:1}],[{variantId:id,quantity:1},{variantId:other,quantity:1}])).toEqual([line]);});
 it('stores only version and opaque IDs/quantities and recovers malformed/obsolete data',()=>{const s=storage();writeCart(s,[line]);expect(readCart(s)).toEqual([line]);expect(JSON.parse(s.getItem('celestial-charms-cart')!)).toEqual({version:1,lines:[line]});for(const value of ['{broken',JSON.stringify({version:0,lines:[line]}),JSON.stringify({version:1,lines:[{variantId:id,quantity:-2}]})]){s.setItem('celestial-charms-cart',value);expect(readCart(s)).toEqual([]);}});
});
describe('signed reviews',()=>{
 const snapshot=[{variantId:id,productId:other,sku:'SYN-1',productName:'Synthetic product',variantName:'Synthetic variant',quantity:2,priceMinor:1200,mode:'READY_STOCK' as const,variantVersion:3,productVersion:2}];
 const previous=process.env.REVIEW_TOKEN_SECRET;
 afterEach(()=>{if(previous===undefined)delete process.env.REVIEW_TOKEN_SECRET;else process.env.REVIEW_TOKEN_SECRET=previous;});
 it('binds signed snapshots to visitor and fifteen minute window',()=>{process.env.REVIEW_TOKEN_SECRET='dedicated-synthetic-review-secret-32-characters';const token=signCartReview({lines:snapshot,merchandiseSubtotalMinor:2400,priceIndicative:false,changes:[]},'visitor-one',100000);expect(verifyCartReview(token,'visitor-one',100000+899999)).toEqual([{variantId:id,productId:other,quantity:2,priceMinor:1200,mode:'READY_STOCK',variantVersion:3,productVersion:2}]); const alphabet='ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
 const mac=token.at(-1)!;const alias=alphabet[alphabet.indexOf(mac)^1];
 expect(()=>verifyCartReview(token.slice(0,-1)+alias,'visitor-one',100000)).toThrow(ServiceError);
 for(const [value,visitor,time] of [[token+'x','visitor-one',100000],[token,'visitor-two',100000],[token,'visitor-one',100000+900000]] as const)expect(()=>verifyCartReview(value,visitor,time)).toThrow(ServiceError);});
 it('fails closed without a dedicated secret',()=>{delete process.env.REVIEW_TOKEN_SECRET;expect(()=>signCartReview({lines:snapshot,merchandiseSubtotalMinor:2400,priceIndicative:false,changes:[]},'visitor-one',100000)).toThrow(ServiceError);});
});
