import { test, expect } from '@playwright/test';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import sharp from 'sharp';
import type { AppDb } from '../../src/db/client';
import { category, productCategory, product, mediaAsset, productMedia } from '../../src/db/schema';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import { seedCatalog } from '../helpers/fixtures';

// Synthetic, image-backed fixtures on the attested isolated DB, never the preview.
const run = process.env.RETAIL_EVIDENCE_RUN === 'before' ? 'before' : 'after';
const evidence = `.superpowers/sdd/2026-10-28-storefront-navigation-revamp/visual/${run}`;
let db: AppDb;
const mediaPaths: string[] = [];
let detailRoute: string;
const categoryRoute = '/categories/retail-fixtures';
const names = [
  'Sample amethyst cluster for a quiet corner',
  'Sample botanical candle with a hand-finished vessel',
  'Sample crescent keepsake and ritual charm',
  'Sample rose quartz — a thoughtfully sourced piece',
];

test.beforeAll(async () => {
  test.setTimeout(120000);
  db = await getTestDb();
  await resetTestDatabase(db);
  const categoryId = randomUUID();
  await db.insert(category).values({ id: categoryId, slug: 'retail-fixtures', name: 'Ritual essentials', description: 'Sample pieces for considered everyday rituals. Requests are reviewed before confirmation.', status: 'PUBLISHED' });
  await mkdir(resolve('storage/e2e-media'), { recursive: true, mode: 0o700 });
  for (const [i, name] of names.entries()) {
    const item = await seedCatalog(db, { status: 'PUBLISHED', priceMinor: 125000 + i * 10000, quantity: 3, mode: i === 3 ? 'SOURCED_ON_REQUEST' : 'READY_STOCK' });
    if (i === 0) detailRoute = `/products/${item.slug}`;
    await db.update(product).set({ name, description: 'Sample illustration, not a stock photograph. No purchase or reservation is confirmed.\n\n' + 'A considered object for your personal space. Natural variations in texture, shape and colour make each piece different; final details are reviewed with your request. '.repeat(8), materials: 'Illustrative natural materials; final composition requires review.', care: 'Keep dry and handle gently.\n'.repeat(18), safety: 'Decorative use only. Keep away from children and pets.\n'.repeat(12) }).where(eq(product.id, item.productId));
    await db.insert(productCategory).values({ productId: item.productId, categoryId });
    const id = randomUUID(), key = `${id}.webp`;
    const colors = ['#796d95', '#c89a66', '#cbb782', '#c98e92'];
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="480" height="552"><rect width="480" height="552" fill="#e7dfcf"/><ellipse cx="240" cy="430" rx="135" ry="25" fill="#d5cbb8"/><path d="M140 390L170 190L235 100L300 160L340 390Z" fill="${colors[i]}"/><path d="M235 100L240 390L170 190M300 160L240 390L340 390" fill="none" stroke="#f3eee3" stroke-width="4"/><text x="240" y="510" text-anchor="middle" font-family="sans-serif" font-size="16" fill="#514b42">SAMPLE ILLUSTRATION</text></svg>`;
    const bytes = await sharp(Buffer.from(svg)).webp().toBuffer();
    const file = join(resolve('storage/e2e-media'), key); mediaPaths.push(file);
    await writeFile(file, bytes, { mode: 0o600 });
    await db.insert(mediaAsset).values({ id, state: 'PUBLISHED', processedKey: key, mimeType: 'image/webp', byteSize: bytes.length, width: 480, height: 552 });
    await db.insert(productMedia).values({ productId: item.productId, mediaId: id, altText: `Sample illustration ${i + 1}`, position: 0 });
  }
});
test.afterAll(async () => {
  try { if (db) await resetTestDatabase(db); } finally {
    try { if (db) await db.$client.end(); } finally { await Promise.all(mediaPaths.map(file => rm(file, { force: true }))); }
  }
});

for (const width of [320, 390, 768, 1440]) {
  test(`retail typography, product prominence and full content at ${width}px`, async ({ page }) => {
    test.setTimeout(180000);
    await page.setViewportSize({ width, height: width <= 390 ? 844 : 900 });
    const results: object[] = [];
    for (const [route, name] of [['/', 'home'], ['/shop', 'shop'], [categoryRoute, 'category'], [detailRoute, 'product'], ['/cart', 'cart'], ['/account', 'account-closed'], ['/admin/login', 'admin-login']]) {
      expect((await page.goto(route))?.status()).toBe(200);
      if (name === 'account-closed') await expect(page.getByRole('status')).toContainText('Customer accounts are unavailable');
      await page.evaluate(async () => { await document.fonts.ready; await Promise.all([...document.images].map(image => image.decode())); });
      const metrics = await page.evaluate(() => {
        const rect = (element: Element) => { const r = element.getBoundingClientRect(); return { top: r.top + scrollY, bottom: r.bottom + scrollY, left: r.left, right: r.right, width: r.width }; };
        const h1 = document.querySelector('h1')!;
        const cards = [...document.querySelectorAll('main article')];
        return {
          usableWidth: document.documentElement.clientWidth, scrollWidth: document.documentElement.scrollWidth,
          h1Size: parseFloat(getComputedStyle(h1).fontSize), bodySize: parseFloat(getComputedStyle(document.body).fontSize),
          cards: cards.map(card => ({ rect: rect(card), image: rect(card.querySelector('img')!), name: parseFloat(getComputedStyle(card.querySelector('h2,h3')!).fontSize), metadata: parseFloat(getComputedStyle(card.querySelector('p')!).fontSize), price: parseFloat(getComputedStyle(card.querySelector('div > span')!).fontSize) })),
          detailBottom: document.querySelector('.detail-copy') ? rect(document.querySelector('.detail-copy')!).bottom : null,
          footerTop: document.querySelector('footer') ? rect(document.querySelector('footer')!).top : null,
        };
      });
      await mkdir(evidence, { recursive: true });
      const screenshot = `${evidence}/${name}-${width}.png`;
      await page.screenshot({ caret: 'initial', path: screenshot, fullPage: true });
      results.push({ name, width, route: name === 'product' ? '/products/[synthetic]' : route, screenshot, ...metrics });
      await writeFile(`${evidence}/metrics-${width}.json`, JSON.stringify(results, null, 2));
      expect.soft(metrics.scrollWidth, `${name}: no horizontal overflow`).toBeLessThanOrEqual(metrics.usableWidth + 1);
      if (['shop', 'category', 'product'].includes(name)) expect.soft(metrics.h1Size, `${name}: balanced heading`).toBeLessThanOrEqual(width <= 390 ? 36 : 48);
      if (['home', 'shop', 'category'].includes(name)) {
        expect(metrics.cards).toHaveLength(4);
        for (const card of metrics.cards) {
          expect.soft(card.name, `${name}: readable card name`).toBeGreaterThanOrEqual(16);
          expect.soft(card.name, `${name}: restrained card name`).toBeLessThanOrEqual(20);
          expect.soft(card.metadata, `${name}: readable metadata`).toBeGreaterThanOrEqual(12);
          expect.soft(card.price, `${name}: readable price`).toBeGreaterThanOrEqual(16);
        }
        const first = metrics.cards[0];
        expect.soft(metrics.cards[1].rect.top, `${name}: two cards fit at narrow widths`).toBeCloseTo(first.rect.top, 0);
        if (width === 1440) expect.soft(metrics.cards[3].rect.top, `${name}: four desktop columns`).toBeCloseTo(first.rect.top, 0);
        if (name !== 'home' && [390, 1440].includes(width)) expect.soft(first.image.top, `${name}: products above fold`).toBeLessThanOrEqual(width === 1440 ? 480 : 560);
      }
      if (name === 'product') {
        expect.soft(metrics.detailBottom!, 'full long detail ends before footer').toBeLessThanOrEqual(metrics.footerTop!);
        if (run === 'before' && width <= 390) {
          const probe = await page.evaluate(() => {
            const grid = document.querySelector<HTMLElement>('.detail-grid')!;
            const original = grid.style.rowGap;
            grid.style.rowGap = '32px';
            const overlap = document.querySelector('.detail-copy')!.getBoundingClientRect().bottom - document.querySelector('footer')!.getBoundingClientRect().top;
            grid.style.rowGap = original;
            return overlap;
          });
          await writeFile(`${evidence}/gap-probe-${width}.json`, JSON.stringify({ fixedGapOverlap: probe }));
          expect(probe, 'transient fixed row-gap removes overlap').toBeLessThanOrEqual(0);
        }
        await expect(page.getByText(/No payment is collected here/)).toBeVisible();
        await page.getByRole('button', { name: 'Add to cart', exact: true }).click();
        await expect(page.getByRole('status')).toContainText('Added to cart.');
      }
      if (name === 'cart') await expect(page.getByText(names[0], { exact: true })).toBeVisible();
    }
  });
}
