import nodemailer from 'nodemailer';
import type { MailInput } from './validation';
import { resolvePublicSmtp } from './validation';
import { readSmtpClientHostname } from './client-hostname';
import { ServiceError } from '../../lib/errors';
export type DeliveryConfig = Omit<MailInput,'removePassword'>;
export type SmtpCheckCategory = 'DNS'|'CONNECT'|'TLS'|'AUTH'|'UNKNOWN';
export class SmtpCheckError extends ServiceError {
 constructor(public readonly category:SmtpCheckCategory){super('CONFIGURATION',`SMTP ${category.toLowerCase()} check failed.`);}
}
function checkCategory(error:unknown):SmtpCheckCategory {
 const value=error && typeof error==='object'?error as {code?:unknown;reason?:unknown}:{};
 if(value.code==='EAUTH')return 'AUTH';
 if(['ETLS','ECERT','CERT_HAS_EXPIRED','UNABLE_TO_VERIFY_LEAF_SIGNATURE','ERR_TLS_CERT_ALTNAME_INVALID'].includes(String(value.code)) || (value.code==='ESOCKET' && /cert|tls|ssl/i.test(String(value.reason))))return 'TLS';
 if(['ENOTFOUND','EAI_AGAIN','ENODATA'].includes(String(value.code)))return 'DNS';
 if(['ECONNECTION','ECONNREFUSED','ETIMEDOUT','ECONNRESET','EHOSTUNREACH','ENETUNREACH','ESOCKET'].includes(String(value.code)))return 'CONNECT';
 return 'UNKNOWN';
}
export function smtpOptions(config: DeliveryConfig, pinnedAddress: string) {
 return {
  name: readSmtpClientHostname(process.env),
  host: pinnedAddress, port: config.port, secure: config.port === 465,
  requireTLS: config.port === 587, opportunisticTLS: false,
  auth: { user: config.username, pass: config.password },
  tls: { servername: config.host, rejectUnauthorized: true, minVersion: 'TLSv1.2' as const },
  connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
  pool: false, disableFileAccess: true, disableUrlAccess: true,
 };
}
export async function deliverSmtp(config: DeliveryConfig,to: string,subject: string,text: string): Promise<void> {
 const pinned = await resolvePublicSmtp(config.host);
 const transport = nodemailer.createTransport(smtpOptions(config,pinned));
 try {
  const result = await transport.sendMail({from:{name:config.senderName,address:config.senderAddress},to,subject,text});
  if (!result.accepted.includes(to) || result.rejected.length) throw Error('not accepted');
 } catch { throw new ServiceError('CONFIGURATION','Mail delivery is unavailable.'); }
 finally { transport.close(); }
}
export async function verifySmtp(
 config:DeliveryConfig,
 resolve:typeof resolvePublicSmtp=resolvePublicSmtp,
 create:typeof nodemailer.createTransport=nodemailer.createTransport,
):Promise<void>{
 let pinned:string;
 try {pinned=await resolve(config.host);}catch{throw new SmtpCheckError('DNS');}
 let transport:ReturnType<typeof nodemailer.createTransport>;
 try {transport=create({...smtpOptions(config,pinned),forceAuth:true});}
 catch(error){throw new SmtpCheckError(checkCategory(error));}
 try {await transport.verify();}
 catch(error){throw new SmtpCheckError(checkCategory(error));}
 finally{transport.close();}
}
