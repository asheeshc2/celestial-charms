import { describe, expect, it } from 'vitest';
import { getAvailability } from '../../src/modules/inventory/availability';

describe('honest finite availability', () => {
  it('ready_stock_zero_is_not_requestable', () => {
    expect(getAvailability({ mode: 'READY_STOCK', leadTime: null }, { kind: 'STOCK', quantity: 0 })).toEqual({ requestable: false, quantity: 0, label: 'Sold out' });
  });
  it('ready stock requires a matching finite balance', () => {
    expect(getAvailability({ mode: 'READY_STOCK', leadTime: null }, null).requestable).toBe(false);
    expect(getAvailability({ mode: 'READY_STOCK', leadTime: null }, { kind: 'CAPACITY', quantity: 5 }).requestable).toBe(false);
    expect(getAvailability({ mode: 'READY_STOCK', leadTime: null }, { kind: 'STOCK', quantity: 5 })).toEqual({ requestable: true, quantity: 5, label: '5 in stock' });
  });
  it('made to order requires positive configured capacity and lead time', () => {
    const item = { mode: 'MADE_TO_ORDER' as const, leadTime: '7 days' };
    expect(getAvailability(item, null).requestable).toBe(false);
    expect(getAvailability(item, { kind: 'CAPACITY', quantity: 0 }).requestable).toBe(false);
    expect(getAvailability({ ...item, leadTime: null }, { kind: 'CAPACITY', quantity: 3 }).requestable).toBe(false);
    expect(getAvailability(item, { kind: 'CAPACITY', quantity: 3 })).toEqual({ requestable: true, quantity: 3, label: '3 made-to-order places remaining · 7 days' });
  });
  it('sourced items require review, never claim stock or a final price', () => {
    expect(getAvailability({ mode: 'SOURCED_ON_REQUEST', leadTime: '2 weeks' }, { kind: 'STOCK', quantity: 8 })).toEqual({ requestable: true, quantity: null, label: 'Availability and price require review · 2 weeks' });
  });
});
