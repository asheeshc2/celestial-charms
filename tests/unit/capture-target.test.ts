import { afterEach, describe, expect, it, vi } from 'vitest';
import { deliverSmtp } from '../helpers/capture-transport';
import type { DeliveryConfig } from '../../src/modules/mail/transport';

const original = { ...process.env };
afterEach(() => {
  process.env = { ...original };
  vi.resetModules();
});

// Wrong database must stop BEFORE opening even the loopback SMTP socket.
// The production change that breaks these tests is removing the database/owner check.
describe('capture SMTP isolation', () => {
  it.each([
    ['preview database', 'mysql://cc_test:ignored@127.0.0.1:3318/preview'],
    ['integration schema', 'mysql://cc_test:ignored@127.0.0.1:3318/celestial_charms_integration_test'],
    ['remote host', 'mysql://cc_test:ignored@remote.example.invalid:3318/celestial_charms_e2e_test'],
  ])('rejects %s at the transport boundary', async (_name, database) => {
    Object.assign(process.env, {
      NODE_ENV: 'development', TEST_PURPOSE: 'celestial-charms-foundation',
      PLAYWRIGHT_CAPTURE_SMTP: 'true', APP_URL: 'http://127.0.0.1:3101', DATABASE_URL: database,
      E2E_DATABASE_URL: 'mysql://cc_test:ignored@127.0.0.1:3318/celestial_charms_e2e_test',
    });
    await expect(deliverSmtp({} as DeliveryConfig, 'shopper@example.invalid', 'test', 'test'))
      .rejects.toThrow('Capture transport is test-only');
  });

  it.each(['production', 'test'])('does not compile an alias in %s', async (mode) => {
    Object.assign(process.env, {
      NODE_ENV: mode, TEST_PURPOSE: 'celestial-charms-foundation',
      PLAYWRIGHT_CAPTURE_SMTP: 'true', APP_URL: 'http://127.0.0.1:3101',
      DATABASE_URL: 'mysql://cc_test:ignored@127.0.0.1:3318/preview',
      E2E_DATABASE_URL: 'mysql://cc_test:ignored@127.0.0.1:3318/celestial_charms_e2e_test',
    });
    const { default: config } = await import('../../next.config');
    expect(config).not.toHaveProperty('webpack');
  });

  it('rejects matching flags and matching URLs when the URL is not the owned E2E target', async () => {
    const preview = 'mysql://cc_test:ignored@127.0.0.1:3318/preview';
    Object.assign(process.env, {
      NODE_ENV: 'development', TEST_PURPOSE: 'celestial-charms-foundation',
      PLAYWRIGHT_CAPTURE_SMTP: 'true', APP_URL: 'http://127.0.0.1:3101',
      DATABASE_URL: preview, E2E_DATABASE_URL: preview,
    });
    await expect(deliverSmtp({} as DeliveryConfig, 'shopper@example.invalid', 'test', 'test'))
      .rejects.toThrow('Capture transport is test-only');
    await expect(import('../../next.config')).rejects.toThrow('Unsafe local test target.');
  });

  it('refuses capture on a preview server even if the database strings match', async () => {
    Object.assign(process.env, {
      NODE_ENV: 'development', TEST_PURPOSE: 'celestial-charms-foundation',
      PLAYWRIGHT_CAPTURE_SMTP: 'true', APP_URL: 'http://127.0.0.1:3102',
      DATABASE_URL: 'mysql://cc_test:ignored@127.0.0.1:3318/celestial_charms_e2e_test',
      E2E_DATABASE_URL: 'mysql://cc_test:ignored@127.0.0.1:3318/celestial_charms_e2e_test',
    });
    await expect(import('../../next.config')).rejects.toThrow('Unsafe local test target.');
  });

  it('refuses to compile the capture alias with a non-E2E database', async () => {
    Object.assign(process.env, {
      NODE_ENV: 'development', TEST_PURPOSE: 'celestial-charms-foundation',
      PLAYWRIGHT_CAPTURE_SMTP: 'true', APP_URL: 'http://127.0.0.1:3101',
      DATABASE_URL: 'mysql://cc_test:ignored@127.0.0.1:3318/preview',
      E2E_DATABASE_URL: 'mysql://cc_test:ignored@127.0.0.1:3318/celestial_charms_e2e_test',
    });
    await expect(import('../../next.config')).rejects.toThrow('Unsafe local test target.');
  });
});
