import { describe, expect, it } from 'vitest';
import { readEnv } from '../../src/lib/env';
import { formatInr, parseInrAmount } from '../../src/lib/money';
const valid = {
  DATABASE_URL: 'mysql://local.invalid/development',
  AUTH_SECRET: 'a'.repeat(32),
  REVIEW_TOKEN_SECRET: 'b'.repeat(32),
  APP_URL: 'http://127.0.0.1:3100',
  MEDIA_ROOT: './storage/media',
  PRIVATE_STAGING_ROOT: './storage/staging',
};
describe('environment boundary', () => {
  // Missing validation would expose an unusable runtime instead of failing safely.
  it.each(['DATABASE_URL', 'AUTH_SECRET', 'REVIEW_TOKEN_SECRET'])(
    'rejects missing %s safely',
    (key) => {
      expect(() => readEnv({ ...valid, [key]: undefined })).toThrow(
        expect.objectContaining({ code: 'CONFIGURATION' }),
      );
    },
  );
  it('rejects secrets shorter than 32 UTF-8 bytes', () => {
    expect(() => readEnv({ ...valid, AUTH_SECRET: 'short' })).toThrow(
      expect.objectContaining({ code: 'CONFIGURATION' }),
    );
  });
  it('rejects storage roots that expose private staging inside public media', () => {
    expect(() =>
      readEnv({
        ...valid,
        MEDIA_ROOT: './storage',
        PRIVATE_STAGING_ROOT: './storage/staging',
      }),
    ).toThrow(expect.objectContaining({ code: 'CONFIGURATION' }));
    expect(() =>
      readEnv({
        ...valid,
        MEDIA_ROOT: './storage/staging/media',
        PRIVATE_STAGING_ROOT: './storage/staging',
      }),
    ).toThrow(expect.objectContaining({ code: 'CONFIGURATION' }));
  });
  it.each([
    ['/', '/storage/staging'],
    ['/storage/media', '/'],
    ['/', '/'],
    ['/storage/media', '/storage/media'],
    ['/storage/media/../media', '/storage/media/'],
  ])(
    'rejects overlapping normalized roots %s / %s',
    (MEDIA_ROOT, PRIVATE_STAGING_ROOT) => {
      expect(() =>
        readEnv({ ...valid, MEDIA_ROOT, PRIVATE_STAGING_ROOT }),
      ).toThrow(expect.objectContaining({ code: 'CONFIGURATION' }));
    },
  );
  it('allows sibling names sharing a non-component prefix', () => {
    expect(
      readEnv({
        ...valid,
        MEDIA_ROOT: '/storage/media',
        PRIVATE_STAGING_ROOT: '/storage/media-private',
      }).PRIVATE_STAGING_ROOT,
    ).toBe('/storage/media-private');
  });
  it('returns explicit valid runtime configuration', () => {
    expect(readEnv(valid)).toEqual(valid);
  });
});
describe('integer INR', () => {
  // Floats/lenient parsing would admit exponent, rounding or unsafe integer values.
  it.each([
    [0, '₹0.00'],
    [1, '₹0.01'],
    [100, '₹1.00'],
    [12345678, '₹1,23,456.78'],
  ])('formats %i', (input, want) => {
    expect(formatInr(input as number)).toBe(want);
  });
  it.each([
    ['0', 0],
    ['0.01', 1],
    ['1.2', 120],
    ['123456.78', 12345678],
  ])('parses %s', (input, want) => {
    expect(parseInrAmount(input as string)).toBe(want);
  });
  it.each([
    '-1',
    '1e2',
    '1.001',
    ' 1',
    '1 ',
    '',
    '+1',
    '.1',
    '1.',
    '10000000.01',
  ])('rejects %s', (input) => {
    expect(() => parseInrAmount(input)).toThrow(
      expect.objectContaining({ code: 'VALIDATION' }),
    );
  });
  it.each([-1, 0.1, Number.MAX_SAFE_INTEGER + 1, NaN, Infinity])(
    'rejects non-money %s',
    (input) => {
      expect(() => formatInr(input)).toThrow();
    },
  );
});
