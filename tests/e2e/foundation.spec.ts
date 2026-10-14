import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import { getTestDb, resetTestDatabase } from '../helpers/db';
// Foundation smoke only: no downstream admin/catalog/request journey is claimed.
test('honest placeholder and dedicated MySQL E2E harness',async({page})=>{
 const db=await getTestDb();
 try {
  await resetTestDatabase(db);
  const [rows]=await db.$client.query<import('mysql2').RowDataPacket[]>('SELECT DATABASE() name');
  expect(rows[0].name).toBe('celestial_charms_e2e_test');
 } finally { await db.$client.end(); }
 await page.goto('/');
 await expect(page.getByRole('heading',{name:'Celestial Charms',level:1})).toBeVisible();
 await expect(page.getByText('Development foundation only.',{exact:false})).toBeVisible();
 await expect(page.getByRole('button',{name:/buy|pay|checkout/i})).toHaveCount(0);
 expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);
});
