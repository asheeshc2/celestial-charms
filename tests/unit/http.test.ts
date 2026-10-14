import { expect, it } from 'vitest';
import { ServiceError } from '../../src/lib/errors';
import { toApiResult } from '../../src/lib/http';
// Missing safe error mapping exposes stack/configuration details to callers.
it('returns successful values', async () => { expect(await toApiResult(async () => ({ ok: true }))).toEqual({ status: 200, body: { data: { ok: true } } }); });
it('redacts unexpected internal details', async () => { expect(await toApiResult(async () => { throw new Error('private-database-details'); })).toEqual({ status: 500, body: { error: { code: 'INTERNAL', message: 'An internal error occurred.' } } }); });
it.each([['VALIDATION',400],['FORBIDDEN',403],['NOT_FOUND',404],['CONFLICT',409],['CART_CHANGED',409],['RATE_LIMITED',429],['CONFIGURATION',500],['INTERNAL',500]] as const)('maps %s safely', async (code,status) => {
  const result = await toApiResult(async () => { throw new ServiceError(code,'private detail', { quantity: 'Choose a valid quantity.' }); });
  expect(result.status).toBe(status);
  expect(JSON.stringify(result.body)).not.toContain('private detail');
  if (code === 'VALIDATION') expect(result.body).toMatchObject({ error: { code, fieldErrors: { quantity: 'Choose a valid quantity.' } } });
});
