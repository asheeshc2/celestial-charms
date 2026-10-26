import { once } from 'node:events';
import { createServer, type Socket } from 'node:net';
import os from 'node:os';
import nodemailer from 'nodemailer';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { smtpOptions, verifySmtp, type DeliveryConfig } from '../../src/modules/mail/transport';

const config: DeliveryConfig = {
  host: 'smtp.example.com', port: 587, tlsMode: 'starttls',
  username: 'fixture-user', password: 'fixture-password',
  senderAddress: 'sender@example.com', senderName: 'Fixture Sender',
};

// Only the external endpoint is replaced: the installed Nodemailer transport
// performs the handshake/authentication. This fixture never accepts a message.
async function greetingFixture() {
  const greetings: string[] = [];
  const commands: string[] = [];
  const sockets = new Set<Socket>();
  const server = createServer((socket) => {
    sockets.add(socket);
    socket.once('close', () => sockets.delete(socket));
    socket.setTimeout(2_000, () => socket.destroy());
    socket.setEncoding('utf8');
    socket.write('220 fixture.example.com ESMTP\r\n');
    let buffer = '';
    socket.on('data', (chunk: string) => {
      buffer += chunk;
      let end: number;
      while ((end = buffer.indexOf('\r\n')) !== -1) {
        const line = buffer.slice(0, end);
        buffer = buffer.slice(end + 2);
        const command = line.split(' ', 1)[0];
        commands.push(command);
        if (command === 'EHLO' || command === 'HELO') {
          greetings.push(line);
          if (line !== `${command} Mail-01.Example.COM`) {
            socket.write('550 Invalid HELO name\r\n');
          } else {
            socket.write('250-fixture.example.com\r\n250 AUTH PLAIN\r\n');
          }
        } else if (command === 'AUTH') {
          const expected = Buffer.from('\0fixture-user\0fixture-password').toString('base64');
          socket.write(line === `AUTH PLAIN ${expected}` ? '235 Authenticated\r\n' : '535 Bad fixture credentials\r\n');
        } else if (command === 'QUIT') {
          socket.end('221 Bye\r\n');
        } else {
          socket.end('550 This fixture does not accept mail\r\n');
        }
      }
    });
  });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  const address = server.address();
  if (!address || typeof address === 'string') throw new Error('Missing fixture listener');
  const port = address.port;
  const create = ((options: ReturnType<typeof smtpOptions>) => nodemailer.createTransport({
    ...options,
    // Test-only loopback redirect and plaintext protocol fixture. Production
    // TLS/servername options remain asserted independently in the unit suite.
    host: '127.0.0.1', port, secure: false, requireTLS: false, ignoreTLS: true,
    connectionTimeout: 2_000, greetingTimeout: 2_000, socketTimeout: 2_000,
  })) as typeof nodemailer.createTransport;
  return {
    greetings, commands, create,
    async close() {
      for (const socket of sockets) socket.destroy();
      await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve()));
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllEnvs();
});

describe('installed SMTP transport greeting', () => {
  it('authenticates with the exact configured FQDN on the wire without sending mail', async () => {
    vi.stubEnv('SMTP_CLIENT_HOSTNAME', 'Mail-01.Example.COM');
    vi.spyOn(os, 'hostname').mockReturnValue('synthetic-container');
    const fixture = await greetingFixture();
    try {
      await expect(verifySmtp(config, async () => '93.184.215.14', fixture.create)).resolves.toBeUndefined();
      expect(fixture.greetings).toEqual(['EHLO Mail-01.Example.COM']);
      expect(fixture.commands).toContain('AUTH');
      expect(fixture.commands).not.toContain('MAIL');
      expect(fixture.commands).not.toContain('RCPT');
      expect(fixture.commands).not.toContain('DATA');
    } finally {
      await fixture.close();
    }
  });

  it('reproduces rejection of the fallback loopback EHLO and HELO before authentication', async () => {
    vi.stubEnv('SMTP_CLIENT_HOSTNAME', undefined);
    vi.spyOn(os, 'hostname').mockReturnValue('synthetic-container');
    const fixture = await greetingFixture();
    try {
      await expect(verifySmtp(config, async () => '93.184.215.14', fixture.create)).rejects.toMatchObject({
        code: 'CONFIGURATION', category: 'UNKNOWN', message: 'SMTP unknown check failed.',
      });
      expect(fixture.greetings).toEqual(['EHLO [127.0.0.1]', 'HELO [127.0.0.1]']);
      expect(fixture.commands).not.toContain('AUTH');
      expect(fixture.commands).not.toContain('MAIL');
      expect(fixture.commands).not.toContain('RCPT');
      expect(fixture.commands).not.toContain('DATA');
    } finally {
      await fixture.close();
    }
  });
});
