import { afterEach, describe, expect, it, vi } from 'vitest';
import { ServiceError } from '../../src/lib/errors';
import { readSmtpClientHostname } from '../../src/modules/mail/client-hostname';
import { smtpOptions, type DeliveryConfig } from '../../src/modules/mail/transport';

const config: DeliveryConfig = {
  host: 'smtp.example.com', port: 587, tlsMode: 'starttls',
  username: 'fixture-user', password: 'fixture-password',
  senderAddress: 'sender@example.com', senderName: 'Fixture Sender',
};

afterEach(() => vi.unstubAllEnvs());

describe('SMTP client hostname configuration', () => {
  it.each([undefined, ''])('leaves the transport default unchanged for %s', (value) => {
    vi.stubEnv('SMTP_CLIENT_HOSTNAME', value);
    vi.stubEnv('APP_URL', 'https://unrelated.example.com');
    expect(readSmtpClientHostname({})).toBeUndefined();
    expect(readSmtpClientHostname({ SMTP_CLIENT_HOSTNAME: value })).toBeUndefined();
    expect(smtpOptions(config, '93.184.215.14').name).toBeUndefined();
  });

  it.each([
    'mail.example.com',
    'Mail-01.Example.COM',
    'a.b',
    '123.example.com',
    'xn--bcher-kva.example',
    `${'a'.repeat(63)}.example.com`,
    `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(61)}`,
  ])('uses the exact valid ASCII FQDN %s without normalizing it', (hostname) => {
    vi.stubEnv('SMTP_CLIENT_HOSTNAME', hostname);
    expect(readSmtpClientHostname({ SMTP_CLIENT_HOSTNAME: hostname })).toBe(hostname);
    expect(smtpOptions(config, '93.184.215.14').name).toBe(hostname);
  });

  it.each([
    ' ', '\t', '\r\n',
    ' mail.example.com', 'mail.example.com ',
    'mail.example.com\n', 'mail.example.com\r', 'mail.example.com\t',
    'mail.example.com\r\nAUTH PLAIN injected',
    'mail.\u0000example.com', 'mail.\u007fexample.com',
    'mail.\u00a0example.com', 'máil.example.com',
    '127.0.0.1', '93.184.215.14', '[127.0.0.1]',
    '::1', '[IPv6:2001:db8::1]', '2001:db8::1',
    'container', 'localhost', 'mail.localhost', 'mail.LOCALHOST',
    '.example.com', 'mail.example.com.', 'mail..example.com',
    '-mail.example.com', 'mail-.example.com', 'mail_example.com',
    'mail.exa_mple.com', 'https://mail.example.com', 'mail.example.com:587',
    `${'a'.repeat(64)}.example.com`,
    `${'a'.repeat(63)}.${'b'.repeat(63)}.${'c'.repeat(63)}.${'d'.repeat(62)}`,
  ])('rejects invalid nonempty input %j with a fixed safe configuration error', (hostname) => {
    vi.stubEnv('SMTP_CLIENT_HOSTNAME', hostname);
    expect(() => readSmtpClientHostname({ SMTP_CLIENT_HOSTNAME: hostname })).toThrowError(
      new ServiceError('CONFIGURATION', 'SMTP client hostname is invalid.'),
    );
    expect(() => smtpOptions(config, '93.184.215.14')).toThrowError(
      new ServiceError('CONFIGURATION', 'SMTP client hostname is invalid.'),
    );
    expect(() => smtpOptions(config, '93.184.215.14')).toThrowError(
      expect.objectContaining({ code: 'CONFIGURATION' }),
    );
  });

  it.each([
    { port: 587, tlsMode: 'starttls', secure: false, requireTLS: true },
    { port: 465, tlsMode: 'implicit', secure: true, requireTLS: false },
  ] as const)('keeps the existing TLS, credential and network boundaries on port $port', ({ port, tlsMode, secure, requireTLS }) => {
    vi.stubEnv('SMTP_CLIENT_HOSTNAME', 'outbound.example.com');
    expect(smtpOptions({ ...config, port, tlsMode }, '93.184.215.14')).toEqual({
      name: 'outbound.example.com',
      host: '93.184.215.14', port, secure, requireTLS,
      opportunisticTLS: false,
      auth: { user: 'fixture-user', pass: 'fixture-password' },
      tls: { servername: 'smtp.example.com', rejectUnauthorized: true, minVersion: 'TLSv1.2' },
      connectionTimeout: 10_000, greetingTimeout: 10_000, socketTimeout: 15_000,
      pool: false, disableFileAccess: true, disableUrlAccess: true,
    });
  });
});
