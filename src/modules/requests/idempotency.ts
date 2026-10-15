import {createHash,createHmac} from 'node:crypto';
import {ServiceError} from '../../lib/errors';
import type {SubmitRequestInput} from './types';
function secret():string{const value=process.env.REVIEW_TOKEN_SECRET;if(!value||Buffer.byteLength(value,'utf8')<32)throw new ServiceError('CONFIGURATION','Missing request secret');return value;}
export function scopedHash(scope:string,value:string):string{return createHmac('sha256',secret()).update(`${scope}:${value}`).digest('hex');}
export function fingerprintSubmission(input:SubmitRequestInput):string{
 const lines=[...input.lines].sort((a,b)=>a.variantId.localeCompare(b.variantId)).map(({variantId,quantity})=>[variantId,quantity]);
 return createHash('sha256').update(JSON.stringify([lines,input.contact.name,input.contact.email,input.contact.phone,input.contact.stateCode,input.contact.pinCode,input.contact.note??null,input.reviewToken,input.policyVersion])).digest('hex');
}
