import { getRuntimeDb } from '../../db/client';
import { readEnv } from '../../lib/env';
import { createAuth } from './config';
import { assertProxyContract } from './proxy-contract';
let runtime:ReturnType<typeof initialize>|undefined;
function initialize() {
 const env=readEnv(process.env);
 if(process.env.NODE_ENV==='production' && new URL(env.APP_URL).protocol!=='https:') throw new Error('HTTPS is required for staff authentication.');
 assertProxyContract(process.env);
 const db=getRuntimeDb(env.DATABASE_URL);
 return {db,auth:createAuth(db,{secret:env.AUTH_SECRET,baseURL:env.APP_URL}),origin:new URL(env.APP_URL).origin};
}
export function getAuthRuntime() {return runtime??=initialize();}
