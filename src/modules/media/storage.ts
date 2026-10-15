import {randomUUID} from 'node:crypto';
import {mkdir,open,rename,rm,copyFile,lstat} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,resolve} from 'node:path';
import {ServiceError} from '../../lib/errors';
import type {Storage} from './types';
const stagePattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/;
export const publishedKeyPattern=/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}\.webp$/;
export class FileStorage implements Storage {
 private readonly published:string;private readonly staged:string;
 constructor(published:string,staged:string){this.published=resolve(published);this.staged=resolve(staged);if(this.published===this.staged)throw new ServiceError('CONFIGURATION','Storage roots must differ.');}
 private async directory(path:string){await mkdir(path,{recursive:true,mode:0o700});if((await lstat(path)).isSymbolicLink())throw new ServiceError('CONFIGURATION','Storage directory cannot be a symlink.');}
 async stage(bytes:Uint8Array){await this.directory(this.staged);const key=randomUUID();const path=join(this.staged,key);const handle=await open(path,constants.O_WRONLY|constants.O_CREAT|constants.O_EXCL|constants.O_NOFOLLOW,0o600);try{await handle.writeFile(bytes);}catch(error){await handle.close();await rm(path,{force:true});throw error;}await handle.close();return {key};}
 async commit(stageKey:string,key:string){if(!stagePattern.test(stageKey)||!publishedKeyPattern.test(key))throw new ServiceError('VALIDATION','Invalid media key.');await this.directory(this.published);await this.directory(this.staged);const source=join(this.staged,stageKey),target=join(this.published,key);const pending=join(this.published,randomUUID());try{await copyFile(source,pending,constants.COPYFILE_EXCL);await rename(pending,target);await rm(source,{force:true});}finally{await rm(pending,{force:true});}}
 async remove(key:string){if(stagePattern.test(key))await rm(join(this.staged,key),{force:true});else if(publishedKeyPattern.test(key))await rm(join(this.published,key),{force:true});else throw new ServiceError('VALIDATION','Invalid media key.');}
 async readPublished(key:string):Promise<Uint8Array|null>{if(!publishedKeyPattern.test(key))return null;try{const handle=await open(join(this.published,key),constants.O_RDONLY|constants.O_NOFOLLOW);try{return await handle.readFile();}finally{await handle.close();}}catch(error){if((error as NodeJS.ErrnoException).code==='ENOENT'||(error as NodeJS.ErrnoException).code==='ELOOP')return null;throw error;}}
}
