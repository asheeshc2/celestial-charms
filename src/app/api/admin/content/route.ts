import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {authorizeAdminRequest,assertMutationOrigin,privateResult,readPrivateJson} from '../../../../modules/auth/http';
import {listContent} from '../../../../modules/content/queries';
import {saveContent} from '../../../../modules/content/service';
import {ServiceError} from '../../../../lib/errors';
export const dynamic='force-dynamic';
export async function GET(request:Request){return privateResult(async()=>listContent(getAuthRuntime().db,await authorizeAdminRequest(request,'settings.read')));}
export async function POST(request:Request){return privateResult(async()=>{const actor=await authorizeAdminRequest(request,'settings.write');assertMutationOrigin(request);const body=await readPrivateJson(request,310000);if(!body||typeof body!=='object'||Array.isArray(body))throw new ServiceError('VALIDATION','Invalid content.');const {expectedVersion,...input}=body as Record<string,unknown>;if(expectedVersion!==null&&expectedVersion!==undefined&&(typeof expectedVersion!=='string'||! /^[A-Za-z0-9._-]{1,64}$/.test(expectedVersion)))throw new ServiceError('VALIDATION','Invalid version.');return saveContent(getAuthRuntime().db,actor,input as never,expectedVersion===null||expectedVersion===undefined?undefined:expectedVersion as string);});}
