export type ErrorCode = 'UNAUTHENTICATED' | 'VALIDATION' | 'FORBIDDEN' | 'NOT_FOUND' | 'CONFLICT' | 'CART_CHANGED' | 'RATE_LIMITED' | 'CONFIGURATION' | 'INTERNAL';
export class ServiceError extends Error {
  constructor(public readonly code: ErrorCode, message: string, public readonly fieldErrors?: Record<string,string>) { super(message); this.name = 'ServiceError'; }
}
