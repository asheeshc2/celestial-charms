import { describe, expect, it } from 'vitest';
import {
  COMMERCE_ELIGIBILITY_ENABLED,
  CommerceEligibilityInputError,
  classifyCommerceLine,
  projectCommerceCart,
} from '../../src/modules/cart/commerce-eligibility';
import type { CommerceEligibilityInput } from '../../src/modules/cart/commerce-eligibility';

const base = (overrides: Partial<CommerceEligibilityInput> = {}): CommerceEligibilityInput => ({
  variantId: '11111111-1111-4111-8111-111111111111',
  requestedQuantity: 3,
  publicationState: 'PUBLISHED',
  mode: 'READY_STOCK',
  currency: 'INR',
  priceMinor: 10_000,
  priceIsCurrent: true,
  priceIndicative: false,
  availableStock: 2,
  availableCapacity: null,
  variantLeadTime: null,
  productLeadTime: null,
  ...overrides,
});

describe('disabled commerce eligibility preview', () => {
  it('remains disabled and isolated from the public cart flow', () => {
    expect(COMMERCE_ELIGIBILITY_ENABLED).toBe(false);
    expect(projectCommerceCart([])).toEqual({
      enabled: false,
      classifications: [],
      buy: { lines: [], merchandiseSubtotalMinor: 0 },
      request: { lines: [] },
    });
  });

  it('splits a short ready-stock line without changing the original quantity', () => {
    const projection = projectCommerceCart([base()]);
    expect(projection.classifications[0]).toMatchObject({
      originalRequestedQuantity: 3,
      action: 'BUY_AND_REQUEST',
      maxPayableQuantity: 2,
      requestQuantity: 1,
      reason: 'PARTIAL_STOCK',
      staffConfirmationRequired: true,
    });
    expect(projection.buy).toEqual({
      lines: [{
        variantId: base().variantId,
        originalRequestedQuantity: 3,
        quantity: 2,
        reason: 'PARTIAL_STOCK',
        staffConfirmationRequired: false,
        unitPriceMinor: 10_000,
        lineTotalMinor: 20_000,
      }],
      merchandiseSubtotalMinor: 20_000,
    });
    expect(projection.request.lines).toEqual([{
      variantId: base().variantId,
      originalRequestedQuantity: 3,
      quantity: 1,
      reason: 'PARTIAL_STOCK',
      staffConfirmationRequired: true,
    }]);
  });

  it('never makes sourced-on-request units payable, even with a displayed price and stock', () => {
    const projection = projectCommerceCart([base({ mode: 'SOURCED_ON_REQUEST', priceMinor: 50_000, availableStock: 8 })]);
    expect(projection.buy).toEqual({ lines: [], merchandiseSubtotalMinor: 0 });
    expect(projection.request.lines[0]).toMatchObject({ quantity: 3, reason: 'SOURCED_REQUIRES_REVIEW' });
  });

  it('uses finite production capacity, never physical stock, for made-to-order', () => {
    const projection = projectCommerceCart([base({
      mode: 'MADE_TO_ORDER',
      availableStock: 10,
      availableCapacity: 1,
      variantLeadTime: '7 days',
    })]);
    expect(projection.buy.lines[0]).toMatchObject({ quantity: 1, lineTotalMinor: 10_000 });
    expect(projection.request.lines[0]).toMatchObject({ quantity: 2, originalRequestedQuantity: 3 });
  });

  it('keeps zero stock and zero production capacity request-only', () => {
    expect(classifyCommerceLine(base({ availableStock: 0 })))
      .toMatchObject({ action: 'REQUEST', maxPayableQuantity: 0, requestQuantity: 3, reason: 'STOCK_UNAVAILABLE' });
    expect(classifyCommerceLine(base({ mode: 'MADE_TO_ORDER', availableStock: 10, availableCapacity: 0, variantLeadTime: '7 days' })))
      .toMatchObject({ action: 'REQUEST', maxPayableQuantity: 0, requestQuantity: 3, reason: 'CAPACITY_UNAVAILABLE' });
  });

  it('keeps made-to-order request-only without configured capacity or lead time', () => {
    expect(classifyCommerceLine(base({ mode: 'MADE_TO_ORDER', availableStock: 10, availableCapacity: null, variantLeadTime: '7 days' })))
      .toMatchObject({ action: 'REQUEST', maxPayableQuantity: 0, requestQuantity: 3, reason: 'CAPACITY_NOT_CONFIGURED' });
    expect(classifyCommerceLine(base({ mode: 'MADE_TO_ORDER', availableStock: 10, availableCapacity: 4 })))
      .toMatchObject({ action: 'REQUEST', maxPayableQuantity: 0, requestQuantity: 3, reason: 'LEAD_TIME_REQUIRED' });
  });

  it('uses product lead time only as the documented fallback', () => {
    expect(classifyCommerceLine(base({ mode: 'MADE_TO_ORDER', availableCapacity: 3, productLeadTime: '10 days' })))
      .toMatchObject({ action: 'BUY', maxPayableQuantity: 3, requestQuantity: 0, reason: 'CAPACITY_AVAILABLE' });
  });

  it('fails closed for stale, indicative, missing, invalid, or unsupported prices', () => {
    const cases: Array<[Partial<CommerceEligibilityInput>, string]> = [
      [{ priceIsCurrent: false }, 'PRICE_NOT_CURRENT'],
      [{ priceIndicative: true }, 'PRICE_INDICATIVE'],
      [{ priceMinor: null }, 'PRICE_MISSING'],
      [{ priceMinor: 0 }, 'PRICE_INVALID'],
      [{ priceMinor: -1 }, 'PRICE_INVALID'],
      [{ priceMinor: 1.5 }, 'PRICE_INVALID'],
      [{ priceMinor: 1_000_000_001 }, 'PRICE_INVALID'],
      [{ currency: 'USD' }, 'CURRENCY_UNSUPPORTED'],
    ];
    for (const [overrides, reason] of cases) {
      expect(classifyCommerceLine(base(overrides))).toMatchObject({
        action: 'REQUEST', maxPayableQuantity: 0, requestQuantity: 3, reason,
      });
    }
  });

  it('blocks unpublished and archived items from both groups', () => {
    for (const publicationState of ['DRAFT', 'ARCHIVED'] as const) {
      const projection = projectCommerceCart([base({ publicationState })]);
      expect(projection.classifications[0]).toMatchObject({ action: 'BLOCKED', reason: 'NOT_PUBLISHED' });
      expect(projection.buy.lines).toHaveLength(0);
      expect(projection.request.lines).toHaveLength(0);
    }
  });

  it('fails closed for missing or corrupt stock/capacity balances', () => {
    expect(classifyCommerceLine(base({ availableStock: null }))).toMatchObject({ action: 'REQUEST', reason: 'STOCK_NOT_CONFIGURED' });
    for (const availableStock of [-1, 1.2, 1_000_001, Number.NaN]) {
      expect(classifyCommerceLine(base({ availableStock }))).toMatchObject({ action: 'REQUEST', maxPayableQuantity: 0, reason: 'STOCK_BALANCE_INVALID' });
    }
    expect(classifyCommerceLine(base({ mode: 'MADE_TO_ORDER', availableCapacity: -1, variantLeadTime: '5 days' })))
      .toMatchObject({ action: 'REQUEST', maxPayableQuantity: 0, reason: 'CAPACITY_BALANCE_INVALID' });
  });

  it('excludes all request-only lines from a mixed-cart payable total', () => {
    const ready = base({ requestedQuantity: 2, availableStock: 2 });
    const sourced = base({
      variantId: '22222222-2222-4222-8222-222222222222',
      mode: 'SOURCED_ON_REQUEST',
      priceMinor: 50_000,
      availableStock: 9,
    });
    const stale = base({
      variantId: '33333333-3333-4333-8333-333333333333',
      priceIsCurrent: false,
      availableStock: 9,
    });
    const projection = projectCommerceCart([ready, sourced, stale]);
    expect(projection.buy.lines.map((line) => line.variantId)).toEqual([ready.variantId]);
    expect(projection.buy.merchandiseSubtotalMinor).toBe(20_000);
    expect(projection.request.lines.map((line) => line.variantId)).toEqual([sourced.variantId, stale.variantId]);
  });

  it('rejects malformed quantities and malformed cart containers rather than converting them to enquiries', () => {
    for (const requestedQuantity of [0, -1, 1.5, 100, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(() => classifyCommerceLine(base({ requestedQuantity }))).toThrow(CommerceEligibilityInputError);
    }
    expect(() => projectCommerceCart(null as unknown as CommerceEligibilityInput[])).toThrow(CommerceEligibilityInputError);
    expect(() => projectCommerceCart(Array.from({ length: 51 }, () => base()))).toThrow(CommerceEligibilityInputError);
  });

  it('keeps the bounded maximum cart subtotal as a safe integer', () => {
    const lines = Array.from({ length: 50 }, (_, index) => base({
      variantId: `${String(index + 1).padStart(8, '0')}-4444-4444-8444-444444444444`,
      requestedQuantity: 99,
      availableStock: 99,
      priceMinor: 1_000_000_000,
    }));
    const projection = projectCommerceCart(lines);
    expect(projection.buy.merchandiseSubtotalMinor).toBe(4_950_000_000_000);
    expect(Number.isSafeInteger(projection.buy.merchandiseSubtotalMinor)).toBe(true);
  });
});
