import sharp from 'sharp';
import {ServiceError} from '../../lib/errors';
import {LIMITS} from '../shared/types';

const mime:Record<string,string>={jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};
const invalid=():never=>{throw new ServiceError('VALIDATION','Choose a JPEG, PNG or WebP image within the upload limits.',{file:'Choose a valid image (10 MiB maximum, 24 million pixels maximum).'});};
export async function validateImage(bytes:Uint8Array,filename:string,claimedMime:string){
 if(!bytes.length||bytes.length>LIMITS.imageBytesMax||typeof filename!=='string'||filename.length>255||/[\\/\x00-\x1f]/.test(filename)||!['image/jpeg','image/png','image/webp'].includes(claimedMime))invalid();
 try{
  const input=sharp(Buffer.from(bytes),{limitInputPixels:24_000_000,failOn:'error',pages:1});
  const meta=await input.metadata();
  if(!meta.format||mime[meta.format]!==claimedMime||!meta.width||!meta.height||meta.width*meta.height>24_000_000||meta.pages&&meta.pages!==1)invalid();
  // Decode, auto-orient, and re-encode without withMetadata: no original bytes or EXIF survive.
  const output=await input.rotate().webp({quality:82}).toBuffer({resolveWithObject:true});
  if(!output.info.width||!output.info.height||output.data.length>LIMITS.imageBytesMax)invalid();
  return {bytes:output.data,width:output.info.width,height:output.info.height,mimeType:'image/webp' as const};
 }catch(error){if(error instanceof ServiceError)throw error;return invalid();}
}
