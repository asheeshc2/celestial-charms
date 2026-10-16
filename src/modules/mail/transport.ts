import nodemailer from 'nodemailer';
import type { MailInput } from './validation';
import { resolvePublicSmtp } from './validation';
import { ServiceError } from '../../lib/errors';
export type DeliveryConfig = Omit<MailInput,'removePassword'>;
export function smtpOptions(config: DeliveryConfig, pinnedAddress: string) {
 return {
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
