import {randomUUID} from 'node:crypto';
import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {normalizeCart} from '../../../../modules/cart/validation';
import {reviewCart,compareCartReviews} from '../../../../modules/cart/review';
import {signCartReview,verifyCartReview} from '../../../../modules/cart/review-token';
import {ServiceError} from '../../../../lib/errors';
import {toApiResult} from '../../../../lib/http';
export const dynamic='force-dynamic';
export const revalidate=0;
const visitorPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers={'Cache-Control':'private, no-store, max-age=0','X-Content-Type-Options':'nosniff'};
export async function POST(request:Request):Promise<Response>{
 const cookies=Object.fromEntries((request.headers.get('cookie')??'').split(';').map(part=>part.trim().split('=').slice(0,2) as [string,string]));
 const visitorId=visitorPattern.test(cookies.cc_visitor??'')?cookies.cc_visitor:randomUUID();
 const origin=new URL(request.url).origin;
 const result=await toApiResult(async()=>{
  if(request.headers.get('origin')!==(process.env.APP_URL?new URL(process.env.APP_URL).origin:origin))throw new ServiceError('FORBIDDEN','Origin mismatch');
  if(!request.headers.get('content-type')?.startsWith('application/json'))throw new ServiceError('VALIDATION','JSON required');
  if(Number(request.headers.get('content-length')??0)>16384)throw new ServiceError('VALIDATION','Cart too large');
  const raw=await request.text();if(raw.length>16384)throw new ServiceError('VALIDATION','Cart too large');
  let data:unknown;try{data=JSON.parse(raw);}catch{throw new ServiceError('VALIDATION','Invalid JSON');}
  if(!data||typeof data!=='object')throw new ServiceError('VALIDATION','Invalid cart');
  const body=data as {lines?:unknown;previousToken?:unknown;acceptChanges?:unknown};
  if(body.acceptChanges!==undefined&&typeof body.acceptChanges!=='boolean'||body.previousToken!==undefined&&typeof body.previousToken!=='string')throw new ServiceError('VALIDATION','Invalid review request');
  const lines=normalizeCart(body.lines);if(!lines.length)throw new ServiceError('VALIDATION','Cart is empty');
  const previous=body.previousToken?verifyCartReview(body.previousToken,visitorId,Date.now()):[];
  const review=await reviewCart(getAuthRuntime().db,lines);
  review.changes.push(...compareCartReviews(previous,review.lines));
  const token=body.acceptChanges===true&&!review.changes.some(change=>change.kind==='UNAVAILABLE')?signCartReview({...review,changes:[]},visitorId,Date.now()):null;
  return {review,token};
 });
 const response=Response.json(result.body,{status:result.status,headers});
 if(result.status===200&&!visitorPattern.test(cookies.cc_visitor??''))response.headers.append('Set-Cookie',`cc_visitor=${visitorId}; Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000${process.env.NODE_ENV==='production'?'; Secure':''}`);
 return response;
}
