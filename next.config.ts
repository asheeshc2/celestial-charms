import type { NextConfig } from 'next';
import { resolve } from 'node:path';
import { assertCaptureTarget } from './scripts/capture-target';
const captureSmtp = process.env.NODE_ENV === 'development' && process.env.PLAYWRIGHT_CAPTURE_SMTP === 'true';
if (captureSmtp) assertCaptureTarget();
const config: NextConfig = {
  // Only this isolated loopback preview needs a dev-server HMR hostname exception.
  ...(process.env.NODE_ENV === 'development' && process.env.APP_URL === 'http://127.0.0.1:3102'
    ? { allowedDevOrigins: ['127.0.0.1'] }
    : {}),
  poweredByHeader: false,
  agentRules: false,
  async headers() {
    return ['/admin/:path*', '/api/admin/:path*', '/api/auth/:path*', '/account/verify', '/account/reset', '/api/customer-auth/:path*'].map(source => ({
      source,
      headers: [
        { key: 'Cache-Control', value: 'private, no-store, max-age=0' },
        { key: 'X-Robots-Tag', value: 'noindex, nofollow' },
        { key: 'Referrer-Policy', value: 'no-referrer' },
        { key: 'X-Content-Type-Options', value: 'nosniff' },
      ],
    }));
  },
  // No webpack override exists in a normal dev server or release build.
  ...(captureSmtp ? { webpack(webpackConfig: Parameters<NonNullable<NextConfig['webpack']>>[0], { dev, isServer }: { dev: boolean; isServer: boolean }) {
    if (dev && isServer) {
      webpackConfig.resolve ??= {};
      webpackConfig.resolve.alias = { ...webpackConfig.resolve.alias, './transport$': resolve(process.cwd(), 'tests/helpers/capture-transport.ts') };
    }
    return webpackConfig;
  } } : {}),
};
export default config;
