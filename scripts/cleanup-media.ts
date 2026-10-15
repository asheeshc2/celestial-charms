import {config} from 'dotenv';
import {createDb} from '../src/db/client';
import {readEnv} from '../src/lib/env';
import {FileStorage} from '../src/modules/media/storage';
import {cleanupStagedMedia} from '../src/modules/media/cleanup';
config({path:'.env.local',quiet:true});
if(process.argv.slice(2).join(' ')!=='--execute')throw new Error('Pass --execute to remove staged assets older than 24 hours.');
const env=readEnv(process.env),db=createDb(env.DATABASE_URL);
try{const count=await cleanupStagedMedia(db,new FileStorage(env.MEDIA_ROOT,env.PRIVATE_STAGING_ROOT),new Date());console.log(`Removed ${count} stale staged media record(s).`);}finally{await db.$client.end();}
