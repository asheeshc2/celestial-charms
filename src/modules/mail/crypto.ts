import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { ServiceError } from '../../lib/errors';

function key(): Buffer {
  const raw = process.env.SMTP_CONFIG_KEY;
  if (!raw || !/^[A-Za-z0-9+/]{43}=$/.test(raw)) throw new ServiceError('CONFIGURATION', 'Mail encryption is unavailable.');
  const decoded = Buffer.from(raw, 'base64');
  if (decoded.length !== 32 || decoded.toString('base64') !== raw) throw new ServiceError('CONFIGURATION', 'Mail encryption is unavailable.');
  return decoded;
}
export function mailKeyAvailable(): boolean { try { key(); return true; } catch { return false; } }
export function encryptPassword(secret: string): string {
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key(), iv);
  cipher.setAAD(Buffer.from('celestial-charms:smtp-password:v1'));
  const value = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()]);
  return `v1:${iv.toString('base64')}:${cipher.getAuthTag().toString('base64')}:${value.toString('base64')}`;
}
export function decryptPassword(payload: string): string {
  try {
    const [version, rawIv, rawTag, rawValue, ...extra] = payload.split(':');
    if (version !== 'v1' || extra.length || !rawIv || !rawTag || !rawValue) throw Error();
    const iv = Buffer.from(rawIv, 'base64'), tag = Buffer.from(rawTag, 'base64');
    if (iv.length !== 12 || tag.length !== 16) throw Error();
    const decipher = createDecipheriv('aes-256-gcm', key(), iv);
    decipher.setAAD(Buffer.from('celestial-charms:smtp-password:v1'));
    decipher.setAuthTag(tag);
    return Buffer.concat([decipher.update(Buffer.from(rawValue, 'base64')), decipher.final()]).toString('utf8');
  } catch { throw new ServiceError('CONFIGURATION', 'Mail credentials are unavailable.'); }
}
