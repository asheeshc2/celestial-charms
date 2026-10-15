import { it, expect } from 'vitest';
import { calculateQuoteTotals } from '../../src/modules/requests/quotes';
import { allowedTransition } from '../../src/modules/requests/review';

it('unknown shipping and tax never become a final total', () => {
  expect(calculateQuoteTotals({ lines: [{ requestItemId: 'fixture-item', quantity: 2, unitPriceMinor: 12345 }], shippingMinor: null, taxMinor: null, taxReviewed: false })).toEqual({ merchandiseMinor: 24690, shippingMinor: null, taxMinor: null, knownTotalMinor: 24690, finalTotalMinor: null, currency: 'INR' });
});
it('reviewed shipping and tax form a final total, but either pending component prevents it', () => {
  const base = { lines: [{ requestItemId: 'fixture-item', quantity: 2, unitPriceMinor: 12345 }] };
  expect(calculateQuoteTotals({ ...base, shippingMinor: 500, taxMinor: 1000, taxReviewed: true }).finalTotalMinor).toBe(26190);
  expect(calculateQuoteTotals({ ...base, shippingMinor: null, taxMinor: 1000, taxReviewed: true }).finalTotalMinor).toBeNull();
  expect(calculateQuoteTotals({ ...base, shippingMinor: 500, taxMinor: null, taxReviewed: false }).finalTotalMinor).toBeNull();
  expect(() => calculateQuoteTotals({ ...base, shippingMinor: 500, taxMinor: 1000, taxReviewed: false })).toThrow();
});
it('only approved forward and terminal transitions are permitted', () => {
  expect(allowedTransition('AWAITING_REVIEW', 'IN_REVIEW')).toBe(true);
  expect(allowedTransition('IN_REVIEW', 'QUOTED')).toBe(true);
  for (const status of ['AWAITING_REVIEW', 'IN_REVIEW', 'QUOTED'] as const) {
    expect(allowedTransition(status, 'DECLINED')).toBe(true);
    expect(allowedTransition(status, 'CANCELLED')).toBe(true);
  }
  expect(allowedTransition('AWAITING_REVIEW', 'QUOTED')).toBe(false);
  expect(allowedTransition('DECLINED', 'IN_REVIEW')).toBe(false);
  expect(allowedTransition('CANCELLED', 'IN_REVIEW')).toBe(false);
  expect(allowedTransition('QUOTED', 'IN_REVIEW')).toBe(false);
  expect(allowedTransition('IN_REVIEW', 'IN_REVIEW')).toBe(false);
});
