import { betterAuth } from 'better-auth';
import { drizzleAdapter } from '@better-auth/drizzle-adapter';
import { eq } from 'drizzle-orm';
import type { AppDb } from '../../db/client';
import { customerUser,customerSession,customerAccount,customerVerification } from '../../db/schema';
import { persistentAuthLimiter } from '../auth/rate-limit';
import { CLIENT_IP_HEADER } from '../auth/proxy-contract';
import { sendAccountMail } from '../mail/service';
export type CustomerMail = (input:{kind:'verify'|'reset';to:string;url:string})=>Promise<void>;
const senders=new WeakMap<object,CustomerMail>();
export function customerSender(auth:object):CustomerMail {const sender=senders.get(auth);if(!sender)throw new Error('Customer mail is unavailable.');return sender;}
export function createCustomerAuth(db:AppDb,options:{secret:string;baseURL:string;sendMail?:CustomerMail}){
 const origin=new URL(options.baseURL).origin;
 const mail=options.sendMail??(input=>sendAccountMail(db,input));
 const auth=betterAuth({
  database:drizzleAdapter(db,{provider:'mysql',schema:{customerUser,customerSession,customerAccount,customerVerification}}),
  secret:options.secret,baseURL:origin,basePath:'/api/customer-auth',
  user:{modelName:'customerUser',additionalFields:{active:{type:'boolean',required:false,input:false,defaultValue:true}}},
  session:{modelName:'customerSession',cookieCache:{enabled:false},expiresIn:60*60*8,updateAge:60*30},
  account:{modelName:'customerAccount'},verification:{modelName:'customerVerification',storeIdentifier:'hashed'},
  emailAndPassword:{enabled:true,disableSignUp:false,requireEmailVerification:true,autoSignIn:false,minPasswordLength:12,maxPasswordLength:128,resetPasswordTokenExpiresIn:900,revokeSessionsOnPasswordReset:true,
   sendResetPassword:async({user,token})=>{await mail({kind:'reset',to:user.email,url:`${origin}/account/reset?token=${encodeURIComponent(token)}`});},
   onPasswordReset:async({user})=>{await db.delete(customerVerification).where(eq(customerVerification.value,user.id));}},
  databaseHooks:{session:{create:{before:async record=>{const [person]=await db.select({active:customerUser.active,emailVerified:customerUser.emailVerified}).from(customerUser).where(eq(customerUser.id,record.userId)).limit(1);return !!(person?.active&&person.emailVerified);}}}},
  advanced:{cookiePrefix:'customer_auth',ipAddress:{ipAddressHeaders:[CLIENT_IP_HEADER]},database:{generateId:()=>crypto.randomUUID()},useSecureCookies:new URL(origin).protocol==='https:',defaultCookieAttributes:{httpOnly:true,sameSite:'lax'}},
  trustedOrigins:[origin],rateLimit:{enabled:true,window:60,max:60,customRules:{'/sign-in/email':{window:60,max:5},'/sign-up/email':{window:60,max:5},'/request-password-reset':{window:60,max:5},'/reset-password':{window:60,max:5}},customStorage:persistentAuthLimiter(db)},logger:{disabled:true}
 });
 senders.set(auth,mail);
 return auth;
}
