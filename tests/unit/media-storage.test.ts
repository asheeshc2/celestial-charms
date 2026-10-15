import {it,expect} from 'vitest';
import {mkdtemp,readdir,rm,mkdir,symlink,chmod,writeFile,readFile} from 'node:fs/promises';
import {join} from 'node:path';
import {randomUUID} from 'node:crypto';
import {FileStorage} from '../../src/modules/media/storage';
it('stage write failure removes the newly created private file',async()=>{
 const root=await mkdtemp(join(process.env.TMPDIR!,'cc-stage-test-'));
 try{
  const storage=new FileStorage(join(root,'published'),join(root,'staged'));
  await expect(storage.stage({invalid:true} as unknown as Uint8Array)).rejects.toThrow();
  expect(await readdir(join(root,'staged'))).toEqual([]);
 }finally{await rm(root,{recursive:true,force:true});}
});
it('refuses an existing public root that is not private and does not change its permissions',async()=>{
 const root=await mkdtemp(join(process.env.TMPDIR!,'cc-storage-perms-'));
 try{
  await mkdir(join(root,'published'),{mode:0o755});await chmod(join(root,'published'),0o755);
  const storage=new FileStorage(join(root,'published'),join(root,'staged'));
  const {key}=await storage.stage(Buffer.from('safe'));
  await expect(storage.commit(key,`${randomUUID()}.webp`)).rejects.toMatchObject({code:'CONFIGURATION'});
  expect((await readdir(join(root,'published')))).toEqual([]);
 }finally{await rm(root,{recursive:true,force:true});}
});
it('refuses symlink ancestors and writable ancestors before creating roots',async()=>{
 const root=await mkdtemp(join(process.env.TMPDIR!,'cc-storage-ancestors-'));
 try{
  await mkdir(join(root,'real'),{mode:0o700});await symlink(join(root,'real'),join(root,'link'));
  await expect(new FileStorage(join(root,'published'),join(root,'link','staged')).stage(Buffer.from('safe'))).rejects.toMatchObject({code:'CONFIGURATION'});
  expect(await readdir(join(root,'real'))).toEqual([]);
  await mkdir(join(root,'open'),{mode:0o700});await chmod(join(root,'open'),0o777);
  await expect(new FileStorage(join(root,'published'),join(root,'open','staged')).stage(Buffer.from('safe'))).rejects.toMatchObject({code:'CONFIGURATION'});
  expect(await readdir(join(root,'open'))).toEqual([]);
 }finally{await rm(root,{recursive:true,force:true});}
});
it('does not follow a replaced staged symlink during commit and leaves published bytes absent',async()=>{
 const root=await mkdtemp(join(process.env.TMPDIR!,'cc-storage-source-'));
 try{
  const storage=new FileStorage(join(root,'published'),join(root,'staged'));
  const {key}=await storage.stage(Buffer.from('safe'));const secret=join(root,'secret');
  await writeFile(secret,'unvalidated');await rm(join(root,'staged',key));await symlink(secret,join(root,'staged',key));
  const publishedKey=`${randomUUID()}.webp`;
  await expect(storage.commit(key,publishedKey)).rejects.toThrow();
  expect(await readdir(join(root,'published'))).toEqual([]);
  expect(await readFile(secret,'utf8')).toBe('unvalidated');
 }finally{await rm(root,{recursive:true,force:true});}
});
