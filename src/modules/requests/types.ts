import type {CartLine} from '../cart/types';
export type ContactInput={name:string;email:string;phone:string;stateCode:string;pinCode:string;note?:string};
export type SubmitRequestInput={lines:CartLine[];contact:ContactInput;reviewToken:string;idempotencyKey:string;policyVersion:string};
export type RequestReceipt={reference:string;status:'AWAITING_REVIEW'};
