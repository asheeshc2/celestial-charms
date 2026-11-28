import { LIMITS, FULFILLMENT_MODES, PUBLICATION_STATES } from '../shared/types';
import type { FulfillmentMode, PublicationState } from '../shared/types';

/** Preview-only switch. This module is intentionally not wired to a route or UI. */
export const COMMERCE_ELIGIBILITY_ENABLED = false as const;

export type CommerceEligibilityInput = {
  variantId: string;
  requestedQuantity: number;
  publicationState: PublicationState;
  mode: FulfillmentMode;
  currency: string;
  priceMinor: number | null;
  priceIsCurrent: boolean;
  priceIndicative: boolean;
  availableStock: number | null;
  availableCapacity: number | null;
  variantLeadTime: string | null;
  productLeadTime: string | null;
};

export type CommerceEligibilityReason =
  | 'READY_STOCK_AVAILABLE'
  | 'PARTIAL_STOCK'
  | 'STOCK_UNAVAILABLE'
  | 'STOCK_NOT_CONFIGURED'
  | 'STOCK_BALANCE_INVALID'
  | 'CAPACITY_AVAILABLE'
  | 'PARTIAL_CAPACITY'
  | 'CAPACITY_UNAVAILABLE'
  | 'CAPACITY_NOT_CONFIGURED'
  | 'CAPACITY_BALANCE_INVALID'
  | 'LEAD_TIME_REQUIRED'
  | 'SOURCED_REQUIRES_REVIEW'
  | 'PRICE_MISSING'
  | 'PRICE_INVALID'
  | 'PRICE_NOT_CURRENT'
  | 'PRICE_INDICATIVE'
  | 'CURRENCY_UNSUPPORTED'
  | 'NOT_PUBLISHED';

export type CommerceEligibilityAction = 'BUY' | 'REQUEST' | 'BUY_AND_REQUEST' | 'BLOCKED';

export type CommerceLineEligibility = {
  variantId: string;
  mode: FulfillmentMode;
  originalRequestedQuantity: number;
  action: CommerceEligibilityAction;
  maxPayableQuantity: number;
  requestQuantity: number;
  reason: CommerceEligibilityReason;
  staffConfirmationRequired: boolean;
};

export type CommerceProjectionLine = {
  variantId: string;
  originalRequestedQuantity: number;
  quantity: number;
  reason: CommerceEligibilityReason;
  staffConfirmationRequired: boolean;
};

export type CommerceCartProjection = {
  enabled: false;
  classifications: CommerceLineEligibility[];
  buy: {
    lines: Array<CommerceProjectionLine & { unitPriceMinor: number; lineTotalMinor: number }>;
    merchandiseSubtotalMinor: number;
  };
  request: {
    lines: CommerceProjectionLine[];
  };
};

export class CommerceEligibilityInputError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CommerceEligibilityInputError';
  }
}

const isOneOf = <T extends readonly string[]>(value: string, values: T): value is T[number] =>
  (values as readonly string[]).includes(value);

function validateInput(input: CommerceEligibilityInput): void {
  if (!input || typeof input !== 'object' || typeof input.variantId !== 'string' || !input.variantId.trim()) {
    throw new CommerceEligibilityInputError('A variant identifier is required.');
  }
  if (!Number.isSafeInteger(input.requestedQuantity) || input.requestedQuantity < 1 || input.requestedQuantity > 99) {
    throw new CommerceEligibilityInputError('Requested quantity must be an integer from 1 to 99.');
  }
  if (!isOneOf(input.mode, FULFILLMENT_MODES)) {
    throw new CommerceEligibilityInputError('Unknown fulfillment mode.');
  }
  if (!isOneOf(input.publicationState, PUBLICATION_STATES)) {
    throw new CommerceEligibilityInputError('Unknown publication state.');
  }
  if (typeof input.currency !== 'string' || typeof input.priceIsCurrent !== 'boolean' || typeof input.priceIndicative !== 'boolean') {
    throw new CommerceEligibilityInputError('Price metadata is malformed.');
  }
  if (input.priceMinor !== null && typeof input.priceMinor !== 'number') {
    throw new CommerceEligibilityInputError('Price amount is malformed.');
  }
  if (input.availableStock !== null && typeof input.availableStock !== 'number') {
    throw new CommerceEligibilityInputError('Stock balance is malformed.');
  }
  if (input.availableCapacity !== null && typeof input.availableCapacity !== 'number') {
    throw new CommerceEligibilityInputError('Capacity balance is malformed.');
  }
  if (input.variantLeadTime !== null && typeof input.variantLeadTime !== 'string') {
    throw new CommerceEligibilityInputError('Variant lead time is malformed.');
  }
  if (input.productLeadTime !== null && typeof input.productLeadTime !== 'string') {
    throw new CommerceEligibilityInputError('Product lead time is malformed.');
  }
}

function validBalance(value: number | null): value is number {
  return value !== null && Number.isSafeInteger(value) && value >= 0 && value <= LIMITS.balanceMax;
}

function priceFailure(input: CommerceEligibilityInput): CommerceEligibilityReason | null {
  if (input.currency !== 'INR') return 'CURRENCY_UNSUPPORTED';
  if (input.priceMinor === null) return 'PRICE_MISSING';
  if (!Number.isSafeInteger(input.priceMinor) || input.priceMinor <= 0 || input.priceMinor > LIMITS.priceMinorMax) return 'PRICE_INVALID';
  if (input.priceIndicative) return 'PRICE_INDICATIVE';
  if (!input.priceIsCurrent) return 'PRICE_NOT_CURRENT';
  return null;
}

function result(
  input: CommerceEligibilityInput,
  maxPayableQuantity: number,
  reason: CommerceEligibilityReason,
): CommerceLineEligibility {
  const requestQuantity = input.requestedQuantity - maxPayableQuantity;
  const action: CommerceEligibilityAction = maxPayableQuantity === 0
    ? 'REQUEST'
    : requestQuantity === 0 ? 'BUY' : 'BUY_AND_REQUEST';
  return {
    variantId: input.variantId,
    mode: input.mode,
    originalRequestedQuantity: input.requestedQuantity,
    action,
    maxPayableQuantity,
    requestQuantity,
    reason,
    staffConfirmationRequired: requestQuantity > 0,
  };
}

/** Pure, fail-closed classification. It never reads or mutates application state. */
export function classifyCommerceLine(input: CommerceEligibilityInput): CommerceLineEligibility {
  validateInput(input);
  if (input.publicationState !== 'PUBLISHED') {
    return {
      variantId: input.variantId,
      mode: input.mode,
      originalRequestedQuantity: input.requestedQuantity,
      action: 'BLOCKED',
      maxPayableQuantity: 0,
      requestQuantity: 0,
      reason: 'NOT_PUBLISHED',
      staffConfirmationRequired: false,
    };
  }
  if (input.mode === 'SOURCED_ON_REQUEST') {
    return result(input, 0, 'SOURCED_REQUIRES_REVIEW');
  }
  const invalidPrice = priceFailure(input);
  if (invalidPrice) return result(input, 0, invalidPrice);

  if (input.mode === 'READY_STOCK') {
    if (input.availableStock === null) return result(input, 0, 'STOCK_NOT_CONFIGURED');
    if (!validBalance(input.availableStock)) return result(input, 0, 'STOCK_BALANCE_INVALID');
    const quantity = Math.min(input.requestedQuantity, input.availableStock);
    if (quantity === 0) return result(input, 0, 'STOCK_UNAVAILABLE');
    return result(input, quantity, quantity < input.requestedQuantity ? 'PARTIAL_STOCK' : 'READY_STOCK_AVAILABLE');
  }

  const leadTime = input.variantLeadTime?.trim() || input.productLeadTime?.trim();
  if (!leadTime) return result(input, 0, 'LEAD_TIME_REQUIRED');
  if (input.availableCapacity === null) return result(input, 0, 'CAPACITY_NOT_CONFIGURED');
  if (!validBalance(input.availableCapacity)) return result(input, 0, 'CAPACITY_BALANCE_INVALID');
  const quantity = Math.min(input.requestedQuantity, input.availableCapacity);
  if (quantity === 0) return result(input, 0, 'CAPACITY_UNAVAILABLE');
  return result(input, quantity, quantity < input.requestedQuantity ? 'PARTIAL_CAPACITY' : 'CAPACITY_AVAILABLE');
}

/**
 * Builds an internal preview of the two independent customer choices.
 * Request quantities never contribute to the payable merchandise subtotal.
 */
export function projectCommerceCart(inputs: CommerceEligibilityInput[]): CommerceCartProjection {
  if (!Array.isArray(inputs) || inputs.length > LIMITS.cartLinesMax) {
    throw new CommerceEligibilityInputError('Cart must contain no more than 50 lines.');
  }
  const classifications = inputs.map(classifyCommerceLine);
  const buy: CommerceCartProjection['buy']['lines'] = [];
  const request: CommerceProjectionLine[] = [];
  let merchandiseSubtotalMinor = 0;

  for (let index = 0; index < inputs.length; index += 1) {
    const input = inputs[index];
    const classification = classifications[index];
    if (classification.action === 'BLOCKED') continue;

    if (classification.maxPayableQuantity > 0) {
      const lineTotalMinor = classification.maxPayableQuantity * (input.priceMinor as number);
      if (!Number.isSafeInteger(lineTotalMinor) || !Number.isSafeInteger(merchandiseSubtotalMinor + lineTotalMinor)) {
        throw new CommerceEligibilityInputError('Payable subtotal exceeds the safe integer range.');
      }
      buy.push({
        variantId: input.variantId,
        originalRequestedQuantity: input.requestedQuantity,
        quantity: classification.maxPayableQuantity,
        reason: classification.reason,
        staffConfirmationRequired: false,
        unitPriceMinor: input.priceMinor as number,
        lineTotalMinor,
      });
      merchandiseSubtotalMinor += lineTotalMinor;
    }

    if (classification.requestQuantity > 0) {
      request.push({
        variantId: input.variantId,
        originalRequestedQuantity: input.requestedQuantity,
        quantity: classification.requestQuantity,
        reason: classification.reason,
        staffConfirmationRequired: true,
      });
    }
  }

  return {
    enabled: false,
    classifications,
    buy: { lines: buy, merchandiseSubtotalMinor },
    request: { lines: request },
  };
}
