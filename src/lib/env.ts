import { isAbsolute, relative, resolve, sep } from 'node:path';
import { ServiceError } from './errors.ts';
export type AppEnv = {
  DATABASE_URL: string;
  AUTH_SECRET: string;
  REVIEW_TOKEN_SECRET: string;
  APP_URL: string;
  MEDIA_ROOT: string;
  PRIVATE_STAGING_ROOT: string;
};
export function readEnv(source: Record<string, string | undefined>): AppEnv {
  const fail = (): never => {
    throw new ServiceError(
      'CONFIGURATION',
      'Runtime configuration is invalid.',
    );
  };
  const keys = [
    'DATABASE_URL',
    'AUTH_SECRET',
    'REVIEW_TOKEN_SECRET',
    'APP_URL',
    'MEDIA_ROOT',
    'PRIVATE_STAGING_ROOT',
  ] as const;
  const result = {} as AppEnv;
  for (const key of keys) {
    const value = source[key];
    if (!value || !value.trim()) fail();
    result[key] = value!;
  }
  if (
    Buffer.byteLength(result.AUTH_SECRET, 'utf8') < 32 ||
    Buffer.byteLength(result.REVIEW_TOKEN_SECRET, 'utf8') < 32
  )
    fail();
  try {
    const db = new URL(result.DATABASE_URL);
    const app = new URL(result.APP_URL);
    if (
      db.protocol !== 'mysql:' ||
      !db.hostname ||
      db.pathname.length < 2 ||
      !['http:', 'https:'].includes(app.protocol) ||
      app.username ||
      app.password
    )
      fail();
  } catch {
    fail();
  }
  // Runtime-only operator paths must not make Turbopack trace the entire repository.
  const media = resolve(/* turbopackIgnore: true */ result.MEDIA_ROOT),
    staging = resolve(/* turbopackIgnore: true */ result.PRIVATE_STAGING_ROOT);
  const contains = (parent: string, child: string): boolean => {
    const difference = relative(parent, child);
    return (
      difference === '' ||
      (!isAbsolute(difference) &&
        difference !== '..' &&
        !difference.startsWith(`..${sep}`))
    );
  };
  if (contains(media, staging) || contains(staging, media)) fail();
  return result;
}
