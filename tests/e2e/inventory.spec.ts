import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { getTestDb, resetTestDatabase } from '../helpers/db';
import { seedCatalog } from '../helpers/fixtures';
import { seedStaff } from '../helpers/auth';
import type { AppDb } from '../../src/db/client';
import { inventoryBalance, inventoryAdjustment, capacityBalance } from '../../src/db/schema';
import { eq } from 'drizzle-orm';
import { randomUUID } from 'node:crypto';
let db: AppDb;
test.beforeAll(async () => { db = await getTestDb(); });
test.beforeEach(async () => { await resetTestDatabase(db); });
test.afterAll(async () => { await resetTestDatabase(db); await db.$client.end(); });
async function signIn(page: import('@playwright/test').Page, role: 'CATALOG_MANAGER' | 'REQUEST_MANAGER') {
  const staff = await seedStaff(db, [role]);
  await page.goto('/admin/login');
  await page.getByLabel('Email', { exact: true }).fill(staff.email);
  await page.getByLabel('Password', { exact: true }).fill(staff.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
}
test('catalog manager adjusts finite stock and sees reasoned history', async ({ page }) => {
  const item = await seedCatalog(db, { quantity: 5 });
  await signIn(page, 'CATALOG_MANAGER');
  await page.getByRole('link', { name: 'Inventory' }).click();
  await expect(page.getByText('5 in stock')).toBeVisible();
  await page.getByLabel('Quantity change').fill('-3');
  await page.getByLabel('Reason').fill('Synthetic shelf recount');
  await page.getByRole('button', { name: 'Record adjustment' }).click();
  await expect(page.getByRole('status')).toContainText('Adjustment recorded');
  await expect(page.getByText('2 in stock')).toBeVisible();
  await expect(page.getByText('Synthetic shelf recount')).toBeVisible();
  expect(await db.select().from(inventoryBalance).where(eq(inventoryBalance.variantId, item.variantId))).toMatchObject([{ quantity: 2, version: 2 }]);
  expect(await db.select().from(inventoryAdjustment)).toHaveLength(1);
  const accessibility = await new AxeBuilder({ page }).analyze();
  expect(accessibility.violations).toEqual([]);
});
test('catalog manager can initialize unconfigured made-to-order capacity', async ({ page }) => {
  const item = await seedCatalog(db, { mode: 'MADE_TO_ORDER' });
  await db.delete(capacityBalance).where(eq(capacityBalance.variantId, item.variantId));
  await signIn(page, 'CATALOG_MANAGER');
  await page.goto('/admin/inventory');
  await expect(page.getByText('Production capacity not configured')).toBeVisible();
  await page.getByLabel('Quantity change').fill('4');
  await page.getByLabel('Reason').fill('Synthetic initial capacity');
  await page.getByRole('button', { name: 'Record adjustment' }).click();
  await expect(page.getByText(/4 made-to-order places remaining/)).toBeVisible();
  expect(await db.select().from(capacityBalance)).toMatchObject([{ quantity: 4, version: 1 }]);
});
test('private history navigation reaches older adjustments for a busy variant', async ({ page }) => {
  const item = await seedCatalog(db);
  const staff = await seedStaff(db, ['CATALOG_MANAGER']);
  await db.insert(inventoryAdjustment).values(Array.from({ length: 55 }, (_, index) => ({ id: randomUUID(), variantId: item.variantId, kind: 'STOCK' as const, actorId: staff.actor.id, beforeQuantity: 5, afterQuantity: 5, delta: 0, balanceVersion: index + 1, reason: `Synthetic history ${index}` })));
  await page.goto('/admin/login');
  await page.getByLabel('Email', { exact: true }).fill(staff.email);
  await page.getByLabel('Password', { exact: true }).fill(staff.password);
  await page.getByRole('button', { name: 'Sign in' }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await page.goto('/admin/inventory');
  await page.getByRole('button', { name: 'Browse full history' }).click();
  await expect(page.getByRole('button', { name: 'Older adjustments' })).toBeVisible();
  await page.getByRole('button', { name: 'Older adjustments' }).click();
  await expect(page.getByText('Synthetic history 0')).toBeVisible();
});

test('request manager sees availability and history without adjustment controls', async ({ page }) => {
  await seedCatalog(db, { mode: 'MADE_TO_ORDER', quantity: 3 });
  await signIn(page, 'REQUEST_MANAGER');
  await page.getByRole('link', { name: 'Inventory' }).click();
  await expect(page.getByText(/3 made-to-order places remaining/)).toBeVisible();
  await expect(page.getByText('Read-only access')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Record adjustment' })).toHaveCount(0);
});
