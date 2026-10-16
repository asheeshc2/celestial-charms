import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import ipaddr from 'ipaddr.js';
import { ServiceError } from '../../lib/errors';
export type MailInput = { host: string; port: 465 | 587; tlsMode: 'implicit' | 'starttls'; username: string; senderAddress: string; senderName: string; password: string; removePassword: boolean };
const bad = (): never => { throw new ServiceError('VALIDATION', 'Check SMTP settings.'); };
export function parseMailSettings(raw: unknown): MailInput {
 if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return bad();
 const value = raw as Record<string, unknown>;
 if (Object.keys(value).some(k => !['host','port','tlsMode','username','senderAddress','senderName','password','removePassword'].includes(k))) return bad();
 const {host,port,tlsMode,username,senderAddress,senderName,password,removePassword} = value;
 if (typeof host !== 'string' || host.length > 253 || host.length < 4 || !/^(?=.{4,253}$)(?:[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?\.)+[a-zA-Z]{2,63}$/.test(host) || isIP(host) || host.toLowerCase().endsWith('.localhost')) return bad();
 if (!((port === 465 && tlsMode === 'implicit') || (port === 587 && tlsMode === 'starttls'))) return bad();
 if (typeof username !== 'string' || !username || username.length > 255 || /[\x00-\x1f\x7f]/.test(username)) return bad();
 if (typeof senderAddress !== 'string' || senderAddress.length > 255 || !/^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$/.test(senderAddress)) return bad();
 if (typeof senderName !== 'string' || !senderName.trim() || senderName.length > 100 || /[\x00-\x1f\x7f]/.test(senderName)) return bad();
 if (typeof password !== 'string' || password.length > 1024 || /[\x00-\x1f\x7f]/.test(password) || typeof removePassword !== 'boolean' || (password !== '' && removePassword)) return bad();
 return {host:host.toLowerCase(),port:port as 465|587,tlsMode:tlsMode as 'implicit'|'starttls',username,senderAddress,senderName:senderName.trim(),password,removePassword};
}
export function publicIp(address: string): boolean {
 try { const parsed = ipaddr.parse(address); return parsed.kind() === 'ipv4' || parsed.kind() === 'ipv6' ? parsed.range() === 'unicast' : false; } catch { return false; }
}
export async function resolvePublicSmtp(host: string, resolver: (host:string,options:{all:true;verbatim:true})=>Promise<{address:string;family:number}[]> = (name,options)=>lookup(name,options)): Promise<string> {
 // Independently validate persisted DB contents too; never trust historical configuration.
 if (typeof host !== 'string' || !/^(?:[A-Za-z0-9-]+\.)+[A-Za-z]{2,63}$/.test(host) || isIP(host)) throw new ServiceError('CONFIGURATION', 'Mail target is unavailable.');
 try {
  const records = await resolver(host, { all: true, verbatim: true });
  if (!records.length || records.length > 16 || records.some(r => !publicIp(r.address) || isIP(r.address) !== r.family)) throw Error();
  return records[0].address;
 } catch { throw new ServiceError('CONFIGURATION', 'Mail target is unavailable.'); }
}
