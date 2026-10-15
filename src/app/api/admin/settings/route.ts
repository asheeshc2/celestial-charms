import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {authorizeAdminRequest,assertMutationOrigin,privateResult,readPrivateJson} from '../../../../modules/auth/http';
import {getSettings,saveSettings} from '../../../../modules/content/service';
import {ServiceError} from '../../../../lib/errors';
export const dynamic='force-dynamic';
export async function GET(request:Request){return privateResult(async()=>getSettings(getAuthRuntime().db,await authorizeAdminRequest(request,'settings.read')));}
export async function POST(request:Request){return privateResult(async()=>{const actor=await authorizeAdminRequest(request,'settings.write');assertMutationOrigin(request);const body=await readPrivateJson(request);if(!body||typeof body!=='object'||Array.isArray(body))throw new ServiceError('VALIDATION','Invalid settings.');const {expectedVersion,...input}=body as Record<string,unknown>;if(expectedVersion!==null&&expectedVersion!==undefined&&(!Number.isSafeInteger(expectedVersion)||Number(expectedVersion)<1))throw new ServiceError('VALIDATION','Invalid version.');return saveSettings(getAuthRuntime().db,actor,input as never,expectedVersion===null||expectedVersion===undefined?undefined:Number(expectedVersion));});}
