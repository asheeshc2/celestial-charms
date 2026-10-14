import { betterAuth } from 'better-auth';
// Generator only: no DB connection, sessions or operational staff accounts.
export const auth = betterAuth({ baseURL: 'http://127.0.0.1:3100', emailAndPassword: { enabled: true, disableSignUp: true } });
