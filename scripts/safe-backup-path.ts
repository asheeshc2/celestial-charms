import {lstat,open} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join,parse,resolve,sep} from 'node:path';

export async function assertNoSymlinkComponents(path:string):Promise<void>{
 const absolute=resolve(path);let component=parse(absolute).root;
 for(const part of absolute.slice(component.length).split(sep).filter(Boolean)){
  component=join(component,part);
  const stat=await lstat(component).catch((error:NodeJS.ErrnoException)=>{
   if(error.code==='ENOENT')return null;
   throw error;
  });
  if(stat&&(stat.isSymbolicLink()||!stat.isDirectory()))throw new Error('Unsafe symlink or path component.');
 }
}
export async function readRegularNoFollow(path:string):Promise<Buffer>{
 const handle=await open(path,constants.O_RDONLY|constants.O_NOFOLLOW);
 try{
  const stat=await handle.stat();
  if(!stat.isFile()||(stat.mode&0o077))throw new Error('Unsafe backup file.');
  return await handle.readFile();
 }finally{await handle.close();}
}
