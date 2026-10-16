import {getAuthRuntime} from '../../../modules/auth/runtime';
import {listPublishedProducts} from '../../../modules/catalog/public-queries';
import {parseCatalogParams} from '../../../modules/catalog/params';
export const dynamic='force-dynamic';
export const revalidate=0;
const headers={'Cache-Control':'no-store, max-age=0','X-Content-Type-Options':'nosniff'};
export async function GET(request:Request){
 try{const items=await listPublishedProducts(getAuthRuntime().db,parseCatalogParams(new URL(request.url).searchParams));return Response.json(items,{headers});}
 catch(error){if(error instanceof RangeError)return Response.json({error:'Invalid catalog filters'},{status:400,headers});return Response.json({error:'Catalog unavailable'},{status:503,headers});}
}
