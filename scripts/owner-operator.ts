import { lstatSync,readFileSync } from 'node:fs';
import { StringDecoder } from 'node:string_decoder';
import { stdin,stdout } from 'node:process';
import { parse } from 'dotenv';
import { createDb,type AppDb } from '../src/db/client';
import { readEnv } from '../src/lib/env';
import { ServiceError } from '../src/lib/errors';
import { bootstrapOwner,recoverOwner } from '../src/modules/auth/provisioning';
import { loadTestEnv } from './test-env';
function operatorFile(path:string):void {
 const file=lstatSync(path);
 if(!file.isFile() || file.isSymbolicLink() || process.getuid?.()!==file.uid || (file.mode&0o077)!==0) throw new ServiceError('CONFIGURATION','Operator file access is invalid.');
}
export async function readTerminal(label:string,masked=false):Promise<string> {
 if(!stdin.isTTY || !stdout.isTTY) throw new ServiceError('CONFIGURATION','An interactive terminal is required.');
 stdout.write(label);
 const previous=stdin.isRaw;
 stdin.setRawMode(true);
 stdin.resume();
 return new Promise((resolve,reject)=>{
  const characters:string[]=[];
  const decoder=new StringDecoder('utf8');
  let ended=false;
  function finish(error?:Error) {
   if(ended)return;
   ended=true;
   stdin.off('data',receive);
   stdin.setRawMode(previous);
   stdin.pause();
   stdout.write('\n');
   if(error)reject(error);else resolve(characters.join(''));
  }
  function receive(chunk:Buffer) {
   for(const character of decoder.write(chunk)) {
    if(ended)break;
    if(character==='\u0003' || character==='\u0004') {finish(new ServiceError('VALIDATION','Operation cancelled.'));break;}
    if(character==='\r' || character==='\n') {finish();break;}
    if(character==='\u007f' || character==='\b') {if(characters.length){characters.pop();stdout.write('\b \b');}continue;}
    if(character<' ')continue;
    if(characters.length>=(masked?128:255)){finish(new ServiceError('VALIDATION','Input is too long.'));break;}
    characters.push(character);stdout.write(masked?'*':character);
   }
  }
  stdin.on('data',receive);
 });
}
export async function runOwnerOperator(action:'bootstrap'|'recover'):Promise<void> {
 let db:AppDb|undefined;
 let password='',confirmation='';
 try {
  if(!stdin.isTTY || !stdout.isTTY) throw new ServiceError('CONFIGURATION','An interactive terminal is required.');
  const args=process.argv.slice(2);
  if(args.length>1 || (args.length===1 && args[0]!=='--test')) throw new ServiceError('VALIDATION','Password arguments are never accepted.');
  const test=args[0]==='--test';
  operatorFile(test?'.env.test.local':'.env.local');
  if(test) {
   const env=loadTestEnv();
   Object.assign(process.env,env,{APP_URL:'http://127.0.0.1:3100'});
   // This helper validates exact owned schemas, purpose, container and UUID.
   const {getTestDb}=await import('../tests/helpers/db');
   db=await getTestDb();
  } else {
   const env=readEnv(parse(readFileSync('.env.local')));
   Object.assign(process.env,env);
   if(process.env.NODE_ENV==='production' && !env.APP_URL.startsWith('https://')) throw new ServiceError('CONFIGURATION','HTTPS is required.');
   db=createDb(env.DATABASE_URL);
  }
  const email=await readTerminal('Owner email: ');
  const approved=await readTerminal('Confirm operation: ');
  if(approved!==(action==='bootstrap'?'BOOTSTRAP OWNER':'RECOVER OWNER')) throw new ServiceError('VALIDATION','Operation not confirmed.');
  password=await readTerminal('New password: ',true);
  confirmation=await readTerminal('Confirm password: ',true);
  if(password!==confirmation) throw new ServiceError('VALIDATION','Passwords do not match.');
  if(action==='bootstrap')await bootstrapOwner(db,{email,password});else await recoverOwner(db,{email,password});
  stdout.write('Owner operation completed.\n');
 } catch(error) {
  process.stderr.write(`Owner operation refused (${error instanceof ServiceError?error.code:'CONFIGURATION'}).\n`);
  process.exitCode=1;
 } finally {password='';confirmation='';if(db)await db.$client.end();}
}
