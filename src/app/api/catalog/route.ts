import {getAuthRuntime} from '../../../modules/auth/runtime';
import {listPublishedProducts} from '../../../modules/catalog/public-queries';
import type {CatalogQuery} from '../../../modules/catalog/public-types';
export const dynamic='force-dynamic';
export const revalidate=0;
const headers={'Cache-Control':'no-store, max-age=0','X-Content-Type-Options':'nosniff'};
export function parseCatalogParams(params:URLSearchParams):CatalogQuery{
 const number=(key:string)=>{const value=params.get(key);return value===null||value===''?undefined:/^(0|[1-9][0-9]*)$/.test(value)?Number(value):NaN;};
 return {q:params.get('q')||undefined,categorySlug:params.get('category')||undefined,collectionSlug:params.get('collection')||undefined,mode:params.get('mode') as CatalogQuery['mode']||undefined,minPriceMinor:number('minPriceMinor'),maxPriceMinor:number('maxPriceMinor'),availability:params.get('availability') as CatalogQuery['availability']||undefined,sort:params.get('sort') as CatalogQuery['sort']||'featured',page:number('page')??1,pageSize:number('pageSize')??12};
}
export async function GET(request:Request){
 try{const items=await listPublishedProducts(getAuthRuntime().db,parseCatalogParams(new URL(request.url).searchParams));return Response.json(items,{headers});}
 catch(error){if(error instanceof RangeError)return Response.json({error:'Invalid catalog filters'},{status:400,headers});return Response.json({error:'Catalog unavailable'},{status:503,headers});}
}
