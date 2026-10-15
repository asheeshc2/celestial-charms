import {randomUUID} from 'node:crypto';
import {mkdir,open,rename,rm,lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,parse,resolve,sep} from 'node:path';
import {ServiceError} from '../../lib/errors';
import type {Storage} from './types';
const stagePattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export const publishedKeyPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.webp$/;
const unsafe=():never=>{throw new ServiceError('CONFIGURATION','Media storage must use private, regular files under safe directories.');};
export class FileStorage implements Storage {
 private readonly published:string;private readonly staged:string;
 constructor(published:string,staged:string){this.published=resolve(published);this.staged=resolve(staged);if(this.published===this.staged)throw new ServiceError('CONFIGURATION','Storage roots must differ.');}
 private async directory(path:string){
  // Inspect components individually: recursive mkdir would traverse a pre-existing symlink.
  const base=parse(path).root;
  let current=base;
  const rootInfo=await lstat(base);
  if(!rootInfo.isDirectory()||rootInfo.isSymbolicLink()||(rootInfo.mode&0o022))unsafe();
  for(const part of path.slice(base.length).split(sep).filter(Boolean)){
   current=join(current,part);
   try{await mkdir(current,{mode:0o700});}catch(error){if((error as NodeJS.ErrnoException).code!=='EEXIST')throw error;}
   const info=await lstat(current);
   if(!info.isDirectory()||info.isSymbolicLink()||(info.mode&0o022)||current===path&&(info.uid!==process.getuid?.()||(info.mode&0o077)))unsafe();
  }
 }
 async stage(bytes:Uint8Array){await this.directory(this.staged);const key=randomUUID();const path=join(this.staged,key);const handle=await open(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);try{await handle.writeFile(bytes);}catch(error){await handle.close();await rm(path,{force:true});throw error;}await handle.close();return {key};}
 async commit(stageKey:string,key:string){
  if(!stagePattern.test(stageKey)||!publishedKeyPattern.test(key))throw new ServiceError('VALIDATION','Invalid media key.');
  await this.directory(this.published);await this.directory(this.staged);
  const source=join(this.staged,stageKey),target=join(this.published,key),pending=join(this.published,randomUUID());
  const input=await open(source,constants.O_RDONLY|constants.O_NOFOLLOW);
  try{
   const info=await input.stat();
   if(!info.isFile()||info.uid!==process.getuid?.()||(info.mode&0o077)||info.size>10*1024*1024)unsafe();
   const output=await open(pending,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);
   try{await output.writeFile(await input.readFile());}finally{await output.close();}
   await rename(pending,target);await rm(source,{force:true});
  }finally{await input.close();await rm(pending,{force:true});}
 }
 async remove(key:string){let root:string;if(stagePattern.test(key))root=this.staged;else if(publishedKeyPattern.test(key))root=this.published;else throw new ServiceError('VALIDATION','Invalid media key.');await this.directory(root);await rm(join(root,key),{force:true});}
 async readPublished(key:string):Promise<Uint8Array|null>{if(!publishedKeyPattern.test(key))return null;await this.directory(this.published);try{const handle=await open(join(this.published,key),constants.O_RDONLY|constants.O_NOFOLLOW);try{const info=await handle.stat();if(!info.isFile()||info.uid!==process.getuid?.()||(info.mode&0o077))unsafe();return await handle.readFile();}finally{await handle.close();}}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT'||(error as NodeJS.ErrnoException).code==='ELOOP')return null;throw error;}}
}
