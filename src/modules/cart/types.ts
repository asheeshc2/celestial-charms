import type {FulfillmentMode} from '../shared/types';
export type CartLine={variantId:string;quantity:number};
export type ReviewedLine={variantId:string;productId:string;sku:string;productName:string;variantName:string;quantity:number;priceMinor:number|null;mode:FulfillmentMode;variantVersion:number;productVersion:number};
export type ReviewSnapshotLine=Pick<ReviewedLine,'variantId'|'productId'|'quantity'|'priceMinor'|'mode'|'variantVersion'|'productVersion'>;
export type CartChange={variantId:string;kind:'UNAVAILABLE'|'PRICE_CHANGED'|'VERSION_CHANGED'|'MODE_CHANGED'|'QUANTITY_CHANGED';message:string};
export type CartReview={lines:ReviewedLine[];merchandiseSubtotalMinor:number|null;priceIndicative:boolean;changes:CartChange[]};
