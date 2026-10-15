import {ServiceError} from '../../lib/errors';
import type {CartLine} from './types';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function normalizeCart(lines:unknown):CartLine[]{
 if(!Array.isArray(lines)||lines.length>500)throw new ServiceError('VALIDATION','Invalid cart');
 const quantities=new Map<string,number>();
 for(const line of lines){
  if(!line||typeof line!=='object'||!uuid.test((line as CartLine).variantId)||!Number.isSafeInteger((line as CartLine).quantity)||(line as CartLine).quantity<1||(line as CartLine).quantity>99)throw new ServiceError('VALIDATION','Invalid cart line');
  const {variantId,quantity}=line as CartLine;
  const next=(quantities.get(variantId)??0)+quantity;
  if(next>99)throw new ServiceError('VALIDATION','Too many of one item');
  quantities.set(variantId,next);
  if(quantities.size>50)throw new ServiceError('VALIDATION','Too many cart items');
 }
 return [...quantities].map(([variantId,quantity])=>({variantId,quantity}));
}
export function removeAcknowledgedCartLines(current:CartLine[],submitted:CartLine[]):CartLine[]{
 const submittedQuantities=new Map(normalizeCart(submitted).map(line=>[line.variantId,line.quantity]));
 return normalizeCart(current).filter(line=>submittedQuantities.get(line.variantId)!==line.quantity);
}
