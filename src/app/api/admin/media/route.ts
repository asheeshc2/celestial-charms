import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {authorizeAdminRequest,assertMutationOrigin,privateResult,readPrivateJson} from '../../../../modules/auth/http';
import {readEnv} from '../../../../lib/env';
import {ServiceError} from '../../../../lib/errors';
import {FileStorage} from '../../../../modules/media/storage';
import {attachProductMedia,uploadImage} from '../../../../modules/media/service';
import {LIMITS} from '../../../../modules/shared/types';
export const dynamic='force-dynamic';
function storage(){const env=readEnv(process.env);return new FileStorage(env.MEDIA_ROOT,env.PRIVATE_STAGING_ROOT);}
export async function POST(request:Request){return privateResult(async()=>{
 const actor=await authorizeAdminRequest(request,'catalog.write');assertMutationOrigin(request);
 if(!request.headers.get('content-type')?.startsWith('multipart/form-data;')||!request.body)throw new ServiceError('VALIDATION','An image is required.',{file:'Choose an image.'});
 const limit=LIMITS.imageBytesMax+64*1024,reader=request.body.getReader();let size=0;const chunks:Uint8Array[]=[];
 for(;;){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new ServiceError('VALIDATION','Image request is too large.',{file:'Choose an image under 10 MiB.'});}chunks.push(value);}
 const bounded=new Request(request.url,{method:'POST',headers:{'content-type':request.headers.get('content-type')!},body:Buffer.concat(chunks)});
 let form:FormData;try{form=await bounded.formData();}catch{throw new ServiceError('VALIDATION','Invalid image form.',{file:'Choose an image.'});}
 const file=form.get('file');if(!(file instanceof File)||form.has('productId'))throw new ServiceError('VALIDATION','An image is required.',{file:'Choose an image.'});
 return uploadImage(getAuthRuntime().db,storage(),actor,{bytes:new Uint8Array(await file.arrayBuffer()),filename:file.name,claimedMime:file.type});
});}
export async function PATCH(request:Request){return privateResult(async()=>{
 const actor=await authorizeAdminRequest(request,'catalog.write');assertMutationOrigin(request);
 // 50 UUIDs + 50 alt texts of 500 UTF-16 units; JSON may escape each unit as six ASCII bytes.
 // The worst-case payload is under 155 KiB including IDs/field names; keep a bounded 160 KiB envelope.
 const data=await readPrivateJson(request,160*1024);
 if(!data||typeof data!=='object'||Array.isArray(data))throw new ServiceError('VALIDATION','Invalid attachment.');
 const value=data as Record<string,unknown>;
 await attachProductMedia(getAuthRuntime().db,actor,{productId:value.productId as string,assetIds:value.assetIds as string[],coverAssetId:value.coverAssetId as string|null,altTexts:value.altTexts as Record<string,string>|undefined},value.version as number);
 return {saved:true};
});}
