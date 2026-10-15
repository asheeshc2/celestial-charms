import {describe,it,expect} from 'vitest';
import sharp from 'sharp';
import {validateImage} from '../../src/modules/media/validation';

describe('image decoding and normalization',()=>{
 it('decodes actual PNG JPEG and WebP pixels to metadata-free WebP',async()=>{
  for(const format of ['png','jpeg','webp'] as const){
   const source=await sharp({create:{width:20,height:15,channels:3,background:'#ad3422'}}).withExif({IFD0:{Copyright:'synthetic-private-metadata'}}).toFormat(format).toBuffer();
   const output=await validateImage(source,`synthetic.${format}`,`image/${format}`);
   expect(output).toMatchObject({width:20,height:15,mimeType:'image/webp'});
   expect((await sharp(output.bytes).metadata()).exif).toBeUndefined();
   expect(output.bytes.includes(Buffer.from('synthetic-private-metadata'))).toBe(false);
  }
 });
 it('rejects SVG/script disguised as PNG, forged MIME and oversize input',async()=>{
  await expect(validateImage(Buffer.from('<svg><script/></svg>'),'../../escape.png','image/png')).rejects.toMatchObject({code:'VALIDATION'});
  await expect(validateImage(Buffer.from('<svg><script/></svg>'),'synthetic.png','image/png')).rejects.toMatchObject({code:'VALIDATION'});
  const png=await sharp({create:{width:2,height:2,channels:3,background:'red'}}).png().toBuffer();
  await expect(validateImage(png,'image.png','image/jpeg')).rejects.toMatchObject({code:'VALIDATION'});
  await expect(validateImage(Buffer.alloc(10*1024*1024+1),'large.png','image/png')).rejects.toMatchObject({code:'VALIDATION'});
 });
 it('rejects decoded pixel bombs before allocating output',async()=>{
  const png=await sharp({create:{width:5000,height:4801,channels:3,background:'red'}}).png().toBuffer();
  await expect(validateImage(png,'large.png','image/png')).rejects.toMatchObject({code:'VALIDATION'});
 });
});
