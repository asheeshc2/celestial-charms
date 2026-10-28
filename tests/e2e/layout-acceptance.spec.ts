import { test, expect, type Page } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { randomUUID } from 'node:crypto';
import sharp from 'sharp';
import type { AppDb } from '../../src/db/client';
import { mediaAsset, productMedia } from '../../src/db/schema';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import { seedCatalog } from '../helpers/fixtures';
import { seedStaff } from '../helpers/auth';

// Only synthetic guarded E2E data. Never point this suite at the preview.
const evidence = '.superpowers/sdd/2026-10-28-storefront-navigation-revamp/visual/layout';
let db: AppDb;
let imagePath: string | undefined;
test.beforeAll(async () => { db = await getTestDb(); });
test.beforeEach(async () => { await resetTestDatabase(db); });
test.afterEach(async () => { if (imagePath) await rm(imagePath, { force: true }); imagePath = undefined; });
test.afterAll(async () => { await resetTestDatabase(db); await db.$client.end(); });

for (const width of [320, 390, 768, 1440]) {
  test(`layout acceptance with populated catalog and staff forms at ${width}px`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width, height: 900 });
    const item = await seedCatalog(db, { status: 'PUBLISHED', priceMinor: 125000, quantity: 3 });
    const owner = await seedStaff(db, ['OWNER']);
    const id = randomUUID(), key = `${id}.webp`;
    const bytes = await sharp({ create: { width: 360, height: 360, channels: 3, background: '#45695a' } }).webp().toBuffer();
    await mkdir(resolve('storage/e2e-media'), { recursive: true, mode: 0o700 });
    imagePath = join(resolve('storage/e2e-media'), key);
    await writeFile(imagePath, bytes, { mode: 0o600 });
    await db.insert(mediaAsset).values({ id, state: 'PUBLISHED', processedKey: key, mimeType: 'image/webp', byteSize: bytes.length, width: 360, height: 360 });
    await db.insert(productMedia).values({ productId: item.productId, mediaId: id, altText: 'Synthetic layout test image', position: 0 });
    const results: { name: string; width: number; zoom: number; horizontalOverflow: boolean; violations: string[] }[] = [];
    let pageErrors = 0, mailMutations = 0;
    page.on('pageerror', () => { pageErrors++; });
    await page.route('**/api/admin/mail**', route => {
      if (!['GET', 'HEAD'].includes(route.request().method())) { mailMutations++; return route.abort(); }
      return route.continue();
    });
    async function capture(name: string, zoom = 1) {
      await page.locator('main').waitFor();
      await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all([...document.images].map(image => image.decode().catch(() => {})));
      });
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
      expect(overflow, `${name}: no horizontal page overflow`).toBe(false);
      const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa']).analyze();
      expect(axe.violations, `${name}: automated accessibility`).toEqual([]);
      await mkdir(evidence, { recursive: true });
      await page.screenshot({ caret: 'initial', path: `${evidence}/${name}-${width}${zoom === 1 ? '' : '-csszoom2'}.png`, fullPage: true });
      results.push({ name, width, zoom, horizontalOverflow: overflow, violations: axe.violations.map(v => v.id) });
      await writeFile(`${evidence}/layout-${width}.json`, JSON.stringify(results, null, 2));
    }
    async function visit(route: string, name: string) {
      const response = await page.goto(route);
      expect(response?.status()).toBe(200);
      await capture(name);
    }
    await visit('/', 'home');
    const announcement = page.getByText('Objects for everyday rituals · India', { exact: true });
    expect(await announcement.evaluate(element => element.getBoundingClientRect().height)).toBeLessThan(72);
    await visit('/shop', 'shop');
    if (width <= 760) {
      await page.getByRole('button', { name: /Show filters/ }).click();
      await expect(page.getByLabel('Minimum price (₹)')).toBeVisible();
      await capture('shop-filters-open');
      await page.getByRole('button', { name: /Hide filters/ }).click();
    }
    await visit(`/products/${item.slug}`, 'product');
    const add = page.getByRole('button', { name: 'Add to cart', exact: true });
    expect(await add.evaluate(element => element.getBoundingClientRect().height)).toBeGreaterThanOrEqual(44);
    await add.click();
    await expect(page.getByRole('status')).toContainText('Added to cart.');
    await visit('/cart', 'cart-populated');
    // An intercepted anonymous session is used ONLY to inspect the open form layout.
    // Real release-gated and enabled account flows are covered by their separate suites.
    await page.route('**/api/customer-auth/get-session', route => route.fulfill({ status: 200, contentType: 'application/json', body: 'null' }));
    await page.goto('/account');
    await page.locator('#account-email').waitFor();
    await capture('account-form-layout');
    await assertStacked(page, '#account-email');
    if (width === 1440) {
      // CSS 2x zoom is a supplemental reflow probe, not a browser-zoom certification.
      await page.evaluate(() => { document.body.style.zoom = '2'; });
      await capture('account-form-layout', 2);
      await assertStacked(page, '#account-email');
      await page.evaluate(() => { document.body.style.zoom = ''; });
    }
    await page.unroute('**/api/customer-auth/get-session');
    await visit('/account/reset', 'account-reset');
    await visit('/admin/login', 'staff-login');
    await page.getByLabel('Email', { exact: true }).fill(owner.email);
    await page.getByLabel('Password', { exact: true }).fill(owner.password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL(/\/admin$/);
    for (const [route, name] of [['/admin', 'admin'], ['/admin/mail', 'mail'], ['/admin/products', 'admin-products'], ['/admin/products/new', 'product-editor'], ['/admin/inventory', 'inventory']]) {
      await visit(route, name);
    }
    await page.goto('/admin/mail');
    const code = page.getByLabel('12-character confirmation code', { exact: true });
    await expect(code).toBeVisible();
    await expect(page.getByText(/not an email address/)).toBeVisible();
    await assertStacked(page, '#mail-challenge');
    if (width === 1440) {
      await page.evaluate(() => { document.body.style.zoom = '2'; });
      await capture('mail', 2);
      await assertStacked(page, '#mail-challenge');
      await page.evaluate(() => { document.body.style.zoom = ''; });
    }
    await page.goto('/admin');
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).toHaveURL(/\/admin\/login$/);
    expect(mailMutations).toBe(0);
    expect(pageErrors).toBe(0);
  });
}

async function assertStacked(page: Page, selector: string) {
  const bounds = await page.locator(selector).evaluate(input => {
    const label = document.querySelector(`label[for="${input.id}"]`);
    if (!label) throw new Error('Required visible label missing');
    const a = label.getBoundingClientRect(), b = input.getBoundingClientRect();
    return { labelBottom: a.bottom, inputTop: b.top, inputHeight: b.height };
  });
  expect(bounds.inputTop).toBeGreaterThanOrEqual(bounds.labelBottom);
  expect(bounds.inputHeight).toBeGreaterThanOrEqual(44);
}
