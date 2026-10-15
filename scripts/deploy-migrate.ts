import {migrate} from 'drizzle-orm/mysql2/migrator';
import {createDb} from '../src/db/client';
import {readEnv} from '../src/lib/env';
if(process.env.DEPLOY_MIGRATION_CONFIRMED!=='reviewed-backup-and-rehearsal')throw new Error('Deployment migration requires explicit reviewed-backup-and-rehearsal attestation.');
const env=readEnv(process.env);
if(new URL(env.APP_URL).protocol!=='https:')throw new Error('HTTPS public origin required.');
const db=createDb(env.DATABASE_URL);
try{await migrate(db,{migrationsFolder:'./drizzle'});console.log('Migration command completed; inspect schema and application health before opening access.');}
finally{await db.$client.end();}
