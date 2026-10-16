import { afterEach, describe, expect, it } from 'vitest';
import { encryptPassword, decryptPassword } from '../../src/modules/mail/crypto';
import { parseMailSettings, resolvePublicSmtp, type MailInput } from '../../src/modules/mail/validation';
import { smtpOptions } from '../../src/modules/mail/transport';
const key = Buffer.alloc(32, 7).toString('base64');
const valid: MailInput = { host: 'smtp.example.com', port: 587, tlsMode: 'starttls', username: 'operator', senderAddress: 'sender@example.com', senderName: 'Celestial Charms', password: 'app-pass', removePassword: false };
afterEach(() => { delete process.env.SMTP_CONFIG_KEY; });
describe('SMTP secret and network boundary', () => {
 it('requires an independent exact 32-byte base64 key and detects ciphertext alteration', () => {
  expect(() => encryptPassword('secret')).toThrow();
  process.env.SMTP_CONFIG_KEY = 'malformed';
  expect(() => encryptPassword('secret')).toThrow();
  process.env.SMTP_CONFIG_KEY = key;
  const encrypted = encryptPassword('secret');
  expect(encrypted).not.toContain('secret');
  expect(decryptPassword(encrypted)).toBe('secret');
  expect(() => decryptPassword(encrypted.slice(0, -2) + 'AA')).toThrow();
 });
 it('restricts port/TLS pair, field lengths, credentials and mailbox syntax', () => {
  expect(parseMailSettings(valid)).toMatchObject({ host: 'smtp.example.com', port: 587 });
  for (const input of [{ ...valid, port: 25 }, { ...valid, tlsMode: 'implicit' }, { ...valid, host: '127.0.0.1' }, { ...valid, host: 'localhost' }, { ...valid, username: 'x'.repeat(256) }, { ...valid, password: 'x\r\nBcc: a@b.com' }, { ...valid, senderAddress: 'x\n@example.com' }]) expect(() => parseMailSettings(input)).toThrow();
 });
 it('rejects private, mapped, mixed DNS and rebinding instead of choosing a public answer', async () => {
  const lookup = async () => [{ address: '93.184.215.14', family: 4 }, { address: '10.0.0.1', family: 4 }];
  await expect(resolvePublicSmtp('smtp.example.com', lookup)).rejects.toThrow();
  for (const address of ['127.0.0.1', '169.254.169.254', '::1', '::ffff:10.0.0.1', '2001:db8::1', '100.64.0.1']) {
   await expect(resolvePublicSmtp('smtp.example.com', async () => [{ address, family: address.includes(':') ? 6 : 4 }])).rejects.toThrow();
  }
  await expect(resolvePublicSmtp('smtp.example.com', async () => [{ address: '93.184.215.14', family: 4 }])).resolves.toBe('93.184.215.14');
 });
 it('connects only to the pinned public IP with original host TLS identity and mandatory STARTTLS', () => {
  const options = smtpOptions({ ...valid, password: 'secret' }, '93.184.215.14');
  expect(options).toMatchObject({ host: '93.184.215.14', port: 587, secure: false, requireTLS: true, opportunisticTLS: false, tls: { servername: 'smtp.example.com', rejectUnauthorized: true }, connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000 });
  expect(smtpOptions({ ...valid, port: 465, tlsMode: 'implicit', password: 'secret' }, '93.184.215.14')).toMatchObject({ secure: true, port: 465 });
 });
});
