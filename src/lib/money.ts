import { ServiceError } from './errors';
import { LIMITS } from '../modules/shared/types';
const invalid = (): never => { throw new ServiceError('VALIDATION', 'Enter a valid INR amount.'); };
export function formatInr(amountMinor: number): string {
  if (!Number.isSafeInteger(amountMinor) || amountMinor < 0) invalid();
  const amount = BigInt(amountMinor);
  const whole = (amount / 100n).toString();
  const tail = whole.slice(-3); const head = whole.slice(0, -3).replace(/\B(?=(\d{2})+(?!\d))/g, ',');
  return `₹${head ? head + ',' : ''}${tail}.${(amount % 100n).toString().padStart(2, '0')}`;
}
export function parseInrAmount(text: string): number {
  if (text.length > 32 || !/^[0-9]+(?:\.[0-9]{1,2})?$/.test(text)) invalid();
  const [whole, fraction = ''] = text.split('.');
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (amount > BigInt(LIMITS.priceMinorMax)) invalid();
  return Number(amount);
}
