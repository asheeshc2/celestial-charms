import {ServiceError} from '../../lib/errors';
import {normalizeCart} from '../cart/validation';
import {isPolicyVersion} from '../content/policy-version';
import type {ContactInput,SubmitRequestInput} from './types';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const states=new Set('AN AP AR AS BR CG CH DD DL DN GA GJ HR HP JH JK KA KL LA LD MH ML MN MP MZ NL OD PB PY RJ SK TN TR TS UK UP WB'.split(' '));
const fail=(field:string):never=>{throw new ServiceError('VALIDATION','Invalid request data.',{[field]:'Please check this field.'});};
function text(value:unknown,field:string,maxBytes:number,pattern?:RegExp):string{
 if(typeof value!=='string'||!value.trim()||Buffer.byteLength(value,'utf8')>maxBytes||pattern&&!pattern.test(value))return fail(field);
 return value;
}
export function parseRequestInput(value:unknown):SubmitRequestInput{
 if(!value||typeof value!=='object'||Array.isArray(value)||Buffer.byteLength(JSON.stringify(value),'utf8')>20000)fail('request');
 const data=value as Record<string,unknown>;
 if(Object.keys(data).some(key=>!['lines','contact','reviewToken','idempotencyKey','policyVersion'].includes(key)))fail('request');
 const lines=normalizeCart(data.lines);if(!lines.length)fail('lines');
 const raw=data.contact;
 if(!raw||typeof raw!=='object'||Array.isArray(raw))fail('contact');
 const c=raw as Record<string,unknown>;
 if(Object.keys(c).some(key=>!['name','email','phone','stateCode','pinCode','note'].includes(key)))fail('contact');
 const name=text(c.name,'name',255,/^[\p{L}\p{M}\s.'-]+$/u);
 const email=text(c.email,'email',254,/^[^\s@]+@[^\s@]+\.[^\s@]+$/);
 const phone=text(c.phone,'phone',16,/^(?:\+91|0)?[6-9][0-9]{9}$/);
 const stateCode=text(c.stateCode,'stateCode',2,/^[A-Z]{2}$/);if(!states.has(stateCode))fail('stateCode');
 const pinCode=text(c.pinCode,'pinCode',6,/^[1-9][0-9]{5}$/);
 const contact:ContactInput={name,email,phone,stateCode,pinCode};
 if(c.note!==undefined){if(typeof c.note!=='string'||Buffer.byteLength(c.note,'utf8')>2000)fail('note');contact.note=c.note as string;}
 const reviewToken=text(data.reviewToken,'reviewToken',12000,/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/);
 const idempotencyKey=text(data.idempotencyKey,'idempotencyKey',36,uuid);
 const policyVersion=isPolicyVersion(data.policyVersion)?data.policyVersion:fail('policyVersion');
 return {lines,contact,reviewToken,idempotencyKey,policyVersion};
}
