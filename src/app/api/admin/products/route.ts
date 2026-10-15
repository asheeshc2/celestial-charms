import { getAuthRuntime } from '../../../../modules/auth/runtime';
import { authorizeAdminRequest,assertMutationOrigin,privateResult,readPrivateJson } from '../../../../modules/auth/http';
import { listAdminProducts } from '../../../../modules/catalog/admin-queries';
import { saveProduct } from '../../../../modules/catalog/service';
import { parseProductInput } from '../../../../modules/catalog/validation';
export const dynamic='force-dynamic';
export async function GET(request:Request){return privateResult(async()=>listAdminProducts(getAuthRuntime().db,await authorizeAdminRequest(request,'catalog.read')));}
export async function POST(request:Request){return privateResult(async()=>{const actor=await authorizeAdminRequest(request,'catalog.write');assertMutationOrigin(request);return saveProduct(getAuthRuntime().db,actor,parseProductInput(await readPrivateJson(request,128*1024)));});}
