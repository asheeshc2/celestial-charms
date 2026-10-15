import type {AppDb} from '../src/db/client';
import {createDb} from '../src/db/client';
import {readEnv} from '../src/lib/env';
import {getLaunchGates} from '../src/modules/content/launch-gates';
import {getHealth} from '../src/modules/operations/health';
export async function launchCheck(db?:AppDb):Promise<string[]>{
 const unresolved:string[]=[];
 let config:ReturnType<typeof readEnv>|null=null;
 try{config=readEnv(process.env);}catch{unresolved.push('RUNTIME_ENVIRONMENT');}
 if(config){
  if(!config.APP_URL.startsWith('https://'))unresolved.push('PUBLIC_HTTPS_ORIGIN');
  if(process.env.AUTH_PROXY_CONTRACT!=='private-overwriting-proxy-v1')unresolved.push('AUTH_PROXY_CONTRACT');
 }
 const owned=db??(config?createDb(config.DATABASE_URL):null);
 if(owned)try{
  if((await getHealth(owned)).status==='degraded'){unresolved.push('DATABASE_READINESS','PUBLICATION_GATES_UNVERIFIED');}
  else unresolved.push(...(await getLaunchGates(owned)).missing);
 }catch{unresolved.push('DATABASE_READINESS','PUBLICATION_GATES_UNVERIFIED');}finally{if(!db)await owned.$client.end();}
 else unresolved.push('DATABASE_READINESS','PUBLICATION_GATES_UNVERIFIED');
 // Human/operator gates cannot be auto-passed by a JSON value or a test fixture.
 unresolved.push('LEGAL_BUSINESS_TAX_REVIEW','SHIPPING_POLICY_AND_RATES_REVIEW','REAL_CATALOG_AND_MEDIA_REVIEW','BACKUP_RESTORE_REHEARSAL','MANUAL_ACCESSIBILITY_REVIEW','HOST_PROXY_AND_MONITORING_APPROVAL','PRODUCTION_DEPLOYMENT_AUTHORIZATION');
 return [...new Set(unresolved)];
}
if(process.argv[1]?.endsWith('/launch-check.ts'))launchCheck().then(missing=>{console.log(JSON.stringify({ready:false,unresolved:missing},null,2));process.exitCode=1;}).catch(()=>{console.error('Launch check unavailable; no approval inferred.');process.exitCode=1;});
