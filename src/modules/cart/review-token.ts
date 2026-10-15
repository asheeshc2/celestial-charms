import {createHmac,timingSafeEqual} from 'node:crypto';
import {ServiceError} from '../../lib/errors';
import type {CartReview,ReviewedLine} from './types';
import {normalizeCart} from './validation';
const duration=15*60*1000;
function secret():string{const value=process.env.REVIEW_TOKEN_SECRET;if(!value||Buffer.byteLength(value,'utf8')<32)throw new ServiceError('CONFIGURATION','Missing review secret');return value;}
const invalid=()=>new ServiceError('CART_CHANGED','Review expired or invalid');
export function signCartReview(review:CartReview,visitorId:string,now:number):string{
 if(!visitorId||!Number.isSafeInteger(now)||review.changes.length||!review.lines.length||normalizeCart(review.lines).length!==review.lines.length)throw invalid();
 const payload=Buffer.from(JSON.stringify({v:1,visitorId,issued:now,lines:review.lines})).toString('base64url');
 const mac=createHmac('sha256',secret()).update(payload).digest('base64url');
 return `${payload}.${mac}`;
}
export function verifyCartReview(token:string,visitorId:string,now:number):ReviewedLine[]{
 const key=secret();
 if(typeof token!=='string'||token.length>32000||!visitorId||!Number.isSafeInteger(now))throw invalid();
 const parts=token.split('.');if(parts.length!==2||!parts[0]||!parts[1])throw invalid();
 const actual=Buffer.from(parts[1],'base64url');const expected=createHmac('sha256',key).update(parts[0]).digest();
 if(actual.length!==expected.length||!timingSafeEqual(actual,expected))throw invalid();
 try{const data:unknown=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));const p=data as {v:unknown;visitorId:unknown;issued:unknown;lines:unknown};if(!p||p.v!==1||p.visitorId!==visitorId||typeof p.issued!=='number'||!Number.isSafeInteger(p.issued)||now<p.issued||now-p.issued>=duration||!Array.isArray(p.lines)||p.lines.length===0||normalizeCart(p.lines).length!==p.lines.length)throw invalid();return p.lines as ReviewedLine[];}catch{throw invalid();}
}
