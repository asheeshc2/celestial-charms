import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {authorizeAdminRequest,assertMutationOrigin,privateResult,readPrivateJson} from '../../../../modules/auth/http';
import {listTaxonomy} from '../../../../modules/catalog/admin-queries';
import {saveTaxonomy} from '../../../../modules/catalog/service';
import {parseTaxonomyInput,parseVersion} from '../../../../modules/catalog/validation';
import {ServiceError} from '../../../../lib/errors';
export const dynamic='force-dynamic';
export async function GET(request:Request){return privateResult(async()=>listTaxonomy(getAuthRuntime().db,await authorizeAdminRequest(request,'catalog.read'),'collection'));}
export async function POST(request:Request){return privateResult(async()=>{const actor=await authorizeAdminRequest(request,'catalog.write');assertMutationOrigin(request);const value=await readPrivateJson(request);if(!value||typeof value!=='object'||Array.isArray(value))throw new ServiceError('VALIDATION','Check the submitted fields.');const {expectedVersion,...rest}=value as Record<string,unknown>;return saveTaxonomy(getAuthRuntime().db,actor,parseTaxonomyInput({...rest,kind:'collection'}),expectedVersion===undefined?undefined:parseVersion(expectedVersion));});}
