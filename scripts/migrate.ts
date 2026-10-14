import { config } from 'dotenv';
import { migrate } from 'drizzle-orm/mysql2/migrator';
import { createDb } from '../src/db/client';
import { readEnv } from '../src/lib/env';
import { assertOwnedContainer, configurationError } from './test-target';
config({path:'.env.local',override:true,quiet:true});
const env=readEnv(process.env);
const url=new URL(env.DATABASE_URL);
if(url.hostname!=='127.0.0.1'||url.port!=='3318'||url.username!=='cc_dev'||url.pathname!=='/celestial_charms_development'||url.search||url.hash) configurationError();
assertOwnedContainer();
const db=createDb(url.href);
try { await migrate(db,{migrationsFolder:'./drizzle'}); console.log('Local development migrations applied; no data seeded.'); }
finally { await db.$client.end(); }
