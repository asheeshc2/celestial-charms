import { getAuthRuntime } from '../../../../modules/auth/runtime';
import { authorizeAdminRequest,assertMutationOrigin,privateResult,readPrivateJson } from '../../../../modules/auth/http';
import { ADMIN_PRODUCT_PAGE_SIZE,listAdminProducts } from '../../../../modules/catalog/admin-queries';
import { saveProduct } from '../../../../modules/catalog/service';
import { parseProductInput } from '../../../../modules/catalog/validation';
export const dynamic='force-dynamic';
export async function GET(request:Request){return privateResult(async()=>{const actor=await authorizeAdminRequest(request,'catalog.read');const requested=new URL(request.url).searchParams.get('page');const page=requested&&/^[1-9]\d*$/.test(requested)?Number(requested):1;const rows=await listAdminProducts(getAuthRuntime().db,actor,Number.isSafeInteger(page)?page:1);return rows.slice(0,ADMIN_PRODUCT_PAGE_SIZE);});}
export async function POST(request:Request){return privateResult(async()=>{const actor=await authorizeAdminRequest(request,'catalog.write');assertMutationOrigin(request);return saveProduct(getAuthRuntime().db,actor,parseProductInput(await readPrivateJson(request,128*1024)));});}
