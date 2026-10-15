import {it,expect} from 'vitest';
import {mkdtemp,readdir,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {FileStorage} from '../../src/modules/media/storage';
it('stage write failure removes the newly created private file',async()=>{
 const root=await mkdtemp(join(process.env.TMPDIR!,'cc-stage-test-'));
 try{
  const storage=new FileStorage(join(root,'published'),join(root,'staged'));
  await expect(storage.stage({invalid:true} as unknown as Uint8Array)).rejects.toThrow();
  expect(await readdir(join(root,'staged'))).toEqual([]);
 }finally{await rm(root,{recursive:true,force:true});}
});
