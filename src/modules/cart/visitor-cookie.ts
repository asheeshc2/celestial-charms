import {createHmac,timingSafeEqual} from 'node:crypto';
import {ServiceError} from '../../lib/errors';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function signature(id:string):Buffer{
 const secret=process.env.REVIEW_TOKEN_SECRET;
 if(!secret||Buffer.byteLength(secret,'utf8')<32)throw new ServiceError('CONFIGURATION','Missing review secret');
 return createHmac('sha256',secret).update(`cart-visitor-v1:${id}`).digest();
}
export function signVisitorCookie(id:string):string{
 if(!uuid.test(id))throw new ServiceError('CART_CHANGED','Invalid visitor');
 return `${id}.${signature(id).toString('base64url')}`;
}
export function verifyVisitorCookie(value:string|undefined):string|null{
 if(!value)return null;
 const [id,mac,...rest]=value.split('.');
 if(rest.length||!id||!uuid.test(id)||!mac||! /^[A-Za-z0-9_-]{43}$/.test(mac))return null;
 const expected=signature(id);const actual=Buffer.from(mac,'base64url');
 return actual.length===expected.length&&actual.toString('base64url')===mac&&timingSafeEqual(actual,expected)?id:null;
}
