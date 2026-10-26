import { getRuntimeDb } from '../../db/client';
import { readEnv } from '../../lib/env';
import { assertProxyContract } from '../auth/proxy-contract';
import { createCustomerAuth } from './config';
let runtime:ReturnType<typeof initialize>|undefined;
function initialize(){const env=readEnv(process.env);if(process.env.NODE_ENV==='production'&&new URL(env.APP_URL).protocol!=='https:')throw new Error('HTTPS required for customer authentication.');assertProxyContract(process.env);const db=getRuntimeDb(env.DATABASE_URL);return {db,auth:createCustomerAuth(db,{secret:env.AUTH_SECRET,baseURL:env.APP_URL})};}
export function getCustomerAuthRuntime(){return runtime??=initialize();}
