import type { Availability, AvailabilityBalance, AvailabilityVariant } from './types';
export function getAvailability(variant: AvailabilityVariant, balance: AvailabilityBalance): Availability {
  if (variant.mode === 'SOURCED_ON_REQUEST') return { requestable: true, quantity: null, label: `Availability and price require review${variant.leadTime?.trim() ? ` · ${variant.leadTime}` : ''}` };
  const kind = variant.mode === 'READY_STOCK' ? 'STOCK' : 'CAPACITY';
  if (!balance || balance.kind !== kind || !Number.isSafeInteger(balance.quantity) || balance.quantity < 0 || balance.quantity > 1_000_000) return { requestable: false, quantity: null, label: kind === 'STOCK' ? 'Stock not configured' : 'Production capacity not configured' };
  if (variant.mode === 'READY_STOCK') return { requestable: balance.quantity > 0, quantity: balance.quantity, label: balance.quantity ? `${balance.quantity} in stock` : 'Sold out' };
  if (!variant.leadTime?.trim()) return { requestable: false, quantity: balance.quantity, label: 'Lead time not configured' };
  return { requestable: balance.quantity > 0, quantity: balance.quantity, label: balance.quantity ? `${balance.quantity} made-to-order places remaining · ${variant.leadTime}` : 'Production capacity filled' };
}
