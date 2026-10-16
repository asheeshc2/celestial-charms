import { eq } from 'drizzle-orm';
import type { AppDb } from '../../db/client';
import { smtpConfig } from '../../db/schema';
import { decryptPassword,mailKeyAvailable } from '../mail/crypto';
export type CustomerReleaseEnv = Partial<Record<'CUSTOMER_AUTH_RELEASE_ENABLED'|'CUSTOMER_PRIVACY_APPROVED'|'CUSTOMER_ABUSE_CONTROLS_APPROVED',string>>;
export async function canRegisterCustomers(db:AppDb,env:CustomerReleaseEnv=process.env as CustomerReleaseEnv):Promise<boolean>{
 if(env.CUSTOMER_AUTH_RELEASE_ENABLED!=='true'||env.CUSTOMER_PRIVACY_APPROVED!=='true'||env.CUSTOMER_ABUSE_CONTROLS_APPROVED!=='true'||!mailKeyAvailable())return false;
 const [row]=await db.select().from(smtpConfig).where(eq(smtpConfig.id,'primary')).limit(1);
 if(!(row?.deliveryConfirmedAt&&row.passwordCiphertext&&row.host&&row.username&&row.senderAddress&&((row.port===465&&row.tlsMode==='implicit')||(row.port===587&&row.tlsMode==='starttls'))))return false;
 try{return decryptPassword(row.passwordCiphertext).length>0;}catch{return false;}
}
