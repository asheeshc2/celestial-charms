import {createHmac,timingSafeEqual} from 'node:crypto';
import {ServiceError} from '../../lib/errors';
import type {CartReview,ReviewedLine,ReviewSnapshotLine} from './types';
import {normalizeCart} from './validation';
const duration=15*60*1000;
const modes=['READY_STOCK','MADE_TO_ORDER','SOURCED_ON_REQUEST'] as const;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function secret():string{const value=process.env.REVIEW_TOKEN_SECRET;if(!value||Buffer.byteLength(value,'utf8')<32)throw new ServiceError('CONFIGURATION','Missing review secret');return value;}
const invalid=()=>new ServiceError('CART_CHANGED','Review expired or invalid');
type CompactLine=[string,string,number,number|null,number,number,number];
function snapshot(line:ReviewedLine):CompactLine{return [line.variantId,line.productId,line.quantity,line.priceMinor,modes.indexOf(line.mode),line.variantVersion,line.productVersion];}
export function signCartReview(review:CartReview,visitorId:string,now:number):string{
 if(!visitorId||!Number.isSafeInteger(now)||review.changes.length||!review.lines.length||normalizeCart(review.lines).length!==review.lines.length)throw invalid();
 // Catalog labels are returned in the HTTP review, not repeated in the signed immutable snapshot.
 const payload=Buffer.from(JSON.stringify([2,visitorId,now,review.lines.map(snapshot)])).toString('base64url');
 const mac=createHmac('sha256',secret()).update(payload).digest('base64url');
 const token=`${payload}.${mac}`;
 if(token.length>12000)throw invalid();
 return token;
}
export function verifyCartReview(token:string,visitorId:string,now:number):ReviewSnapshotLine[]{
 const key=secret();
 if(typeof token!=='string'||token.length>12000||!visitorId||!Number.isSafeInteger(now))throw invalid();
 const parts=token.split('.');if(parts.length!==2||!parts[0]||!parts[1])throw invalid();
 const actual=Buffer.from(parts[1],'base64url');const expected=createHmac('sha256',key).update(parts[0]).digest();
 if(actual.length!==expected.length||actual.toString('base64url')!==parts[1]||!timingSafeEqual(actual,expected))throw invalid();
 try{
  const data:unknown=JSON.parse(Buffer.from(parts[0],'base64url').toString('utf8'));
  if(!Array.isArray(data)||data.length!==4||data[0]!==2||data[1]!==visitorId||!Number.isSafeInteger(data[2])||now<data[2]||now-data[2]>=duration||!Array.isArray(data[3])||data[3].length<1||data[3].length>50)throw invalid();
  const lines:ReviewSnapshotLine[]=data[3].map((row:unknown)=>{
   if(!Array.isArray(row)||row.length!==7||typeof row[0]!=='string'||!uuid.test(row[0])||typeof row[1]!=='string'||!uuid.test(row[1])||!Number.isInteger(row[2])||row[2]<1||row[2]>99||row[3]!==null&&(!Number.isSafeInteger(row[3])||row[3]<0||row[3]>1000000000)||!Number.isInteger(row[4])||row[4]<0||row[4]>=modes.length||!Number.isSafeInteger(row[5])||row[5]<1||!Number.isSafeInteger(row[6])||row[6]<1)throw invalid();
   return {variantId:row[0],productId:row[1],quantity:row[2],priceMinor:row[3],mode:modes[row[4]],variantVersion:row[5],productVersion:row[6]};
  });
  if(normalizeCart(lines).length!==lines.length)throw invalid();
  return lines;
 }catch{throw invalid();}
}
