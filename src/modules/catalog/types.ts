import type { FulfillmentMode, PublicationState } from '../shared/types';
export type ProductVariantInput={id?:string;sku:string;priceMinor:number|null;mode:FulfillmentMode;leadTime:string|null;shippingWeightGrams:number|null};
export type ProductInput={id?:string;name:string;slug:string;description:string;materials:string;care:string;status:PublicationState;categoryIds:string[];collectionIds:string[];mediaIds:string[];variants:ProductVariantInput[]};
export type TaxonomyInput={kind:'category'|'collection';id?:string;name:string;slug:string;parentId?:string|null;status?:PublicationState};
