import {existsSync,lstatSync} from 'node:fs';
import {resolve,relative,isAbsolute,sep} from 'node:path';
const fail=()=>{console.error('Invalid runtime environment.');process.exit(1);};
const env=process.env;
const required=['DATABASE_URL','AUTH_SECRET','REVIEW_TOKEN_SECRET','APP_URL','MEDIA_ROOT','PRIVATE_STAGING_ROOT'];
if(required.some(key=>!env[key]?.trim()))fail();
if(Buffer.byteLength(env.AUTH_SECRET,'utf8')<32||Buffer.byteLength(env.REVIEW_TOKEN_SECRET,'utf8')<32)fail();
try{
 const db=new URL(env.DATABASE_URL),app=new URL(env.APP_URL);
 if(db.protocol!=='mysql:'||!db.hostname||db.pathname.length<2||!['http:','https:'].includes(app.protocol)||app.username||app.password)fail();
 if(env.NODE_ENV==='production'&&app.protocol!=='https:')fail();
 const media=resolve(env.MEDIA_ROOT),staging=resolve(env.PRIVATE_STAGING_ROOT);
 for(const [a,b] of [[media,staging],[staging,media]]){const path=relative(a,b);if(!path||!isAbsolute(path)&&path!=='..'&&!path.startsWith('..'+sep))fail();}
 for(const path of [media,staging])if(existsSync(path)){const info=lstatSync(path);if(!info.isDirectory()||info.isSymbolicLink())fail();}
}catch{fail();}
