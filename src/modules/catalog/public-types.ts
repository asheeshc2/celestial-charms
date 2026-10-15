import type {FulfillmentMode} from '../shared/types';
export type CatalogQuery={q?:string;categorySlug?:string;collectionSlug?:string;mode?:FulfillmentMode;minPriceMinor?:number;maxPriceMinor?:number;availability?:'available'|'unavailable';sort:'featured'|'price_asc'|'price_desc'|'newest';page:number;pageSize:number};
export type PublicImage={url:string;alt:string};
export type PublicVariant={id:string;name:string;mode:FulfillmentMode;priceMinor:number|null;leadTime:string|null;availability:{requestable:boolean;quantity:number|null;label:string}};
export type PublicProductCard={slug:string;name:string;mode:FulfillmentMode;optionName:string|null;priceMinor:number|null;priceIndicative:boolean;availability:string;image:PublicImage|null};
export type PublicProduct=PublicProductCard&{description:string|null;materials:string|null;care:string|null;safety:string|null;leadTime:string|null;images:PublicImage[];variants:PublicVariant[]};
export type PublicTaxonomy={name:string;slug:string;description:string|null};
