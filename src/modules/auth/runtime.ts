import { createDb } from '../../db/client';
import { readEnv } from '../../lib/env';
import { createAuth } from './config';
let runtime:ReturnType<typeof initialize>|undefined;
function initialize() {
 const env=readEnv(process.env);
 if(process.env.NODE_ENV==='production' && new URL(env.APP_URL).protocol!=='https:') throw new Error('HTTPS is required for staff authentication.');
 const db=createDb(env.DATABASE_URL);
 return {db,auth:createAuth(db,{secret:env.AUTH_SECRET,baseURL:env.APP_URL}),origin:new URL(env.APP_URL).origin};
}
export function getAuthRuntime() {return runtime??=initialize();}
