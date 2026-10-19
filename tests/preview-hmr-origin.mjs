// Run against an owned loopback Next dev preview; no credentials are sent.
import assert from 'node:assert/strict';
import { connect } from 'node:net';
import { randomBytes } from 'node:crypto';

const target = new URL(process.env.PREVIEW_URL ?? 'http://127.0.0.1:3102');
assert.equal(target.hostname, '127.0.0.1', 'Only probe a loopback preview');
assert.equal(target.protocol, 'http:');

function handshake(origin) {
  return new Promise((resolve, reject) => {
    const socket = connect(Number(target.port), target.hostname);
    socket.setTimeout(8000);
    socket.on('connect', () => socket.write([
      'GET /_next/hmr HTTP/1.1',
      `Host: ${target.host}`,
      `Origin: ${origin}`,
      'Connection: Upgrade',
      'Upgrade: websocket',
      'Sec-WebSocket-Version: 13',
      `Sec-WebSocket-Key: ${randomBytes(16).toString('base64')}`,
      '', '',
    ].join('\r\n')));
    socket.once('data', data => {
      const firstLine = data.toString('latin1').split('\r\n', 1)[0];
      socket.destroy();
      resolve(firstLine);
    });
    socket.on('timeout', () => socket.destroy(new Error('WebSocket handshake timed out')));
    socket.on('error', reject);
  });
}

console.log('Probing approved loopback origin');
const accepted = await handshake(target.origin);
console.log('Probing disallowed hostname');
const rejected = await handshake('http://untrusted.example:3102');
console.log(`Browser-style loopback WS: ${accepted}; wrong-origin WS: ${rejected}`);
assert.match(accepted, /^HTTP\/1\.1 101 /, '127.0.0.1 HMR origin must upgrade');
assert.doesNotMatch(rejected, /^HTTP\/1\.1 101 /, 'Untrusted hostname must not upgrade');
