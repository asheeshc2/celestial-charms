import { betterAuth } from 'better-auth';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import type { AppDb, AppTx } from '../../db/client';
import * as schema from '../../db/schema';
import { credentialPlugin } from './credentials';
import { persistentAuthLimiter } from './rate-limit';
import { eq } from 'drizzle-orm';
import { CLIENT_IP_HEADER } from './proxy-contract';
export function createAuth(db: AppDb | AppTx, options: {secret:string; baseURL:string}) {
 return betterAuth({ database: drizzleAdapter(db,{provider:'mysql',schema}), secret:options.secret, baseURL:options.baseURL, emailAndPassword:{enabled:true,disableSignUp:true,minPasswordLength:12,maxPasswordLength:128}, databaseHooks:{session:{create:{before:async record=>{const roles=await db.select().from(schema.userRole).where(eq(schema.userRole.userId,record.userId));return roles.length>0;}}}}, session:{cookieCache:{enabled:false},expiresIn:60*60*8,updateAge:60*30}, advanced:{ipAddress:{ipAddressHeaders:[CLIENT_IP_HEADER]},database:{generateId:()=>crypto.randomUUID()},useSecureCookies:new URL(options.baseURL).protocol==='https:',defaultCookieAttributes:{httpOnly:true,sameSite:'lax'}}, trustedOrigins:[new URL(options.baseURL).origin], plugins:[credentialPlugin], rateLimit:{enabled:true,window:60,max:60,customRules:{'/sign-in/email':{window:60,max:5}},customStorage:persistentAuthLimiter(db)}, logger:{disabled:true} });
}
