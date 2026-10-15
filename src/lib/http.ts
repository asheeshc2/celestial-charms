import { ServiceError, type ErrorCode } from './errors';
const statuses: Record<ErrorCode, number> = { UNAUTHENTICATED: 401, VALIDATION: 400, FORBIDDEN: 403, NOT_FOUND: 404, CONFLICT: 409, CART_CHANGED: 409, RATE_LIMITED: 429, CONFIGURATION: 500, INTERNAL: 500 };
const messages: Record<ErrorCode, string> = { UNAUTHENTICATED: 'Sign in to continue.', VALIDATION: 'Check the submitted fields.', FORBIDDEN: 'This action is not permitted.', NOT_FOUND: 'The resource was not found.', CONFLICT: 'The resource changed. Please retry.', CART_CHANGED: 'Your cart changed. Please review it.', RATE_LIMITED: 'Please try again later.', CONFIGURATION: 'The service is not configured.', INTERNAL: 'An internal error occurred.' };
export type ApiResult<T> = { status: number; body: { data: T } | { error: { code: ErrorCode; message: string; fieldErrors?: Record<string,string> } } };
export async function toApiResult<T>(work: () => Promise<T>): Promise<ApiResult<T>> {
  try { return { status: 200, body: { data: await work() } }; }
  catch (error) {
    const code = error instanceof ServiceError ? error.code : 'INTERNAL';
    return { status: statuses[code], body: { error: { code, message: messages[code], ...(error instanceof ServiceError && code === 'VALIDATION' && error.fieldErrors ? { fieldErrors: error.fieldErrors } : {}) } } };
  }
}
