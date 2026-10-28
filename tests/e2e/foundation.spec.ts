import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { getTestDb, resetTestDatabase } from '../helpers/db';
// Storefront smoke: guarded MySQL and honest empty public catalog.
test('empty public storefront and dedicated MySQL E2E harness',async({page})=>{
 const db=await getTestDb();
 try {
  await resetTestDatabase(db);
  const [rows]=await db.$client.query<import('mysql2').RowDataPacket[]>('SELECT DATABASE() name');
  expect(rows[0].name).toBe('celestial_charms_e2e_test');
 } finally { await db.$client.end(); }
 await page.goto('/');
 await expect(page.getByRole('heading',{name:/Crystals, candles/i,level:1})).toBeVisible();
 await expect(page.getByText(/New pieces are on their way/)).toBeVisible();
 await expect(page.getByRole('button',{name:/buy|pay|checkout/i})).toHaveCount(0);
 expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
});
