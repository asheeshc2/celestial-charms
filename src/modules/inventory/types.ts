import type { FulfillmentMode } from '../shared/types';
export type BalanceKind = 'STOCK' | 'CAPACITY';
export type AvailabilityVariant = { mode: FulfillmentMode; leadTime: string | null };
export type AvailabilityBalance = { kind: BalanceKind; quantity: number } | null;
export type Availability = { requestable: boolean; quantity: number | null; label: string };
export type AdjustmentInput = { variantId: string; kind: BalanceKind; delta: number; expectedVersion: number; reason: string };
