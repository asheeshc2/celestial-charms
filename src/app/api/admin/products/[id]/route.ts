import {getAuthRuntime} from '../../../../../modules/auth/runtime';
import {authorizeAdminRequest,assertMutationOrigin,privateResult,readPrivateJson} from '../../../../../modules/auth/http';
import {getAdminProduct} from '../../../../../modules/catalog/admin-queries';
import {saveProduct,publishProduct,archiveProduct} from '../../../../../modules/catalog/service';
import {parseProductInput,parseVersion} from '../../../../../modules/catalog/validation';
import {ServiceError} from '../../../../../lib/errors';
export const dynamic='force-dynamic';
type Context={params:Promise<{id:string}>};
export async function GET(request:Request,context:Context){return privateResult(async()=>{const actor=await authorizeAdminRequest(request,'catalog.read');const result=await getAdminProduct(getAuthRuntime().db,actor,(await context.params).id);if(!result)throw new ServiceError('NOT_FOUND','Product not found.');return result;});}
export async function PATCH(request:Request,context:Context){return privateResult(async()=>{const actor=await authorizeAdminRequest(request,'catalog.write');assertMutationOrigin(request);const id=(await context.params).id;const value=await readPrivateJson(request,128*1024);if(!value||typeof value!=='object'||Array.isArray(value))throw new ServiceError('VALIDATION','Check the submitted fields.');const data=value as Record<string,unknown>;const version=parseVersion(data.version);if(data.action==='PUBLISH'){if(Object.keys(data).length!==2)throw new ServiceError('VALIDATION','Check the submitted fields.');await publishProduct(getAuthRuntime().db,actor,id,version);return {id,version:version+1};}if(data.action==='ARCHIVE'){if(Object.keys(data).length!==2)throw new ServiceError('VALIDATION','Check the submitted fields.');await archiveProduct(getAuthRuntime().db,actor,id,version);return {id,version:version+1};}const {version:unused,...rest}=data;void unused;return saveProduct(getAuthRuntime().db,actor,parseProductInput({...rest,id}),version);});}
