import { isIP } from 'node:net';

export const AUTH_PROXY_CONTRACT = 'private-overwriting-proxy-v1';
export const CLIENT_IP_HEADER = 'x-cc-client-ip';

// This flag is an explicit operator assertion, not proof of network isolation.
export function assertProxyContract(env: { NODE_ENV?: string; AUTH_PROXY_CONTRACT?: string }): boolean {
  const enabled = env.AUTH_PROXY_CONTRACT === AUTH_PROXY_CONTRACT;
  if ((env.NODE_ENV === 'production' && !enabled) || (env.AUTH_PROXY_CONTRACT !== undefined && !enabled)) {
    throw new Error('Staff authentication requires a private listener and an overwriting proxy client-IP contract.');
  }
  return enabled;
}

export function hasProxyClientIp(headers: Headers): boolean {
  const value = headers.get(CLIENT_IP_HEADER);
  return value !== null && value === value.trim() && isIP(value) !== 0;
}
