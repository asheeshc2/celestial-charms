import { isIP } from 'node:net';
import { ServiceError } from '../../lib/errors';

export function readSmtpClientHostname(source: Record<string, string | undefined>): string | undefined {
  const hostname = source.SMTP_CLIENT_HOSTNAME;
  if (hostname === undefined || hostname === '') return undefined;

  const labels = hostname.split('.');
  if (
    hostname.length > 253 || /[^A-Za-z0-9.-]/.test(hostname) || isIP(hostname) ||
    labels.length < 2 || labels.at(-1)?.toLowerCase() === 'localhost' ||
    labels.some(label => !/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(label))
  ) {
    throw new ServiceError('CONFIGURATION', 'SMTP client hostname is invalid.');
  }
  return hostname;
}
