import {test,expect} from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedStaff} from '../helpers/auth';
import {seedCatalog} from '../helpers/fixtures';
import type {AppDb} from '../../src/db/client';
let db:AppDb;test.beforeAll(async()=>{db=await getTestDb();});test.beforeEach(async()=>{await resetTestDatabase(db);});test.afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
async function login(page:import('@playwright/test').Page,role:'OWNER'|'CATALOG_MANAGER'){
 const staff=await seedStaff(db,[role]);await page.goto('/admin/login');await page.getByLabel('Email',{exact:true}).fill(staff.email);await page.getByLabel('Password',{exact:true}).fill(staff.password);await page.getByRole('button',{name:'Sign in'}).click();await expect(page).toHaveURL(/\/admin$/);
}
test('owner sees missing launch gates, updates contact, and manages published content on mobile',async({page})=>{
 await page.setViewportSize({width:390,height:844});await page.goto('/contact');await expect(page.getByRole('link',{name:/email/i})).toHaveCount(0);
 await login(page,'OWNER');await expect(page.getByText('Add a public contact email')).toBeVisible();await page.getByRole('link',{name:'Settings',exact:true}).click();await page.getByLabel('Brand name').fill('Test Charms');await page.getByLabel('Contact email').fill('owner@example.test');await page.getByRole('button',{name:'Save settings'}).click();await expect(page.getByRole('status')).toContainText('Saved');
 await page.goto('/contact');await expect(page.getByRole('link',{name:/email/i})).toHaveAttribute('href','mailto:owner@example.test');await expect(page.getByRole('link',{name:'Test Charms home'})).toBeVisible();
 await page.goto('/admin/content');await page.getByLabel('Page').selectOption('about');await page.getByLabel('Title').fill('Our story');await page.getByLabel('Content (Markdown)').fill('Hello **world**');await page.getByRole('button',{name:'Save draft'}).click();await expect(page.getByRole('status')).toContainText('Saved');
 expect((await page.goto('/about'))?.status()).toBe(404);await page.goto('/admin/content');await page.getByLabel('Page').selectOption('about');await page.getByRole('button',{name:'Publish'}).click();await expect(page.getByRole('status')).toContainText('Saved');await page.goto('/about');await expect(page.getByRole('heading',{name:'Our story'})).toBeVisible();await expect(page.locator('strong',{hasText:'world'})).toBeVisible();expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);expect((await new AxeBuilder({page}).analyze()).violations).toEqual([]);await page.screenshot({path:'.superpowers/sdd/2026-10-13-celestial-charms-initial-store/task10-about-390.png',fullPage:true});
});
test('existing content reload, selection and reset keep persisted body rather than blanking it',async({page})=>{
 await login(page,'OWNER');await page.goto('/admin/content');await page.getByLabel('Title').fill('Persisted story');await page.getByLabel('Content (Markdown)').fill('Keep this **body**');await page.getByRole('button',{name:'Save draft'}).click();await expect(page.getByRole('status')).toContainText('Saved');
 await page.reload();await expect(page.getByLabel('Title')).toHaveValue('Persisted story');await expect(page.getByLabel('Content (Markdown)')).toHaveValue('Keep this **body**');
 await page.getByLabel('Page').selectOption('faq');await expect(page.getByLabel('Content (Markdown)')).toHaveValue('');await page.getByLabel('Content (Markdown)').fill('Unsaved FAQ');
 await page.getByLabel('Page').selectOption('about');await expect(page.getByLabel('Content (Markdown)')).toHaveValue('Keep this **body**');
 await page.getByLabel('Content (Markdown)').fill('Unsaved edit');await page.getByRole('button',{name:'Reset changes'}).click();await expect(page.getByLabel('Content (Markdown)')).toHaveValue('Keep this **body**');
 await page.getByRole('button',{name:'Save draft'}).click();await expect(page.getByRole('status')).toContainText('Saved');await page.reload();await expect(page.getByLabel('Content (Markdown)')).toHaveValue('Keep this **body**');
});
test('policy publication HTTP rejects producer-invalid versions and accepts exact 50k-byte escaped Markdown',async({page})=>{
 await login(page,'OWNER');
 const post=async(input:Record<string,unknown>)=>page.evaluate(async(body)=>{const response=await fetch('/api/admin/content',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});return {status:response.status,json:await response.json()};},input);
 for(const version of ['-v1','_v1','.v1','a'.repeat(65)]){const result=await post({slug:'privacy',title:'Synthetic',markdown:'Text',status:'PUBLISHED',policyVersion:version,expectedVersion:null});expect(result.status).toBe(400);expect(result.json.error.code).toBe('VALIDATION');}
 const markdown=String.fromCharCode(0).repeat(50000);expect(new TextEncoder().encode(markdown).length).toBe(50000);
 const published=await post({slug:'privacy',title:'Synthetic',markdown,status:'PUBLISHED',policyVersion:'v1',expectedVersion:null});expect(published.status).toBe(200);
 const row=(await db.select().from((await import('../../src/db/schema')).contentPage))[0];expect(row.body).toBe(markdown);
});
test('unconfigured policy blocks requests and SEO excludes private or draft routes',async({page})=>{
 const draft=await seedCatalog(db,{status:'DRAFT'});const published=await seedCatalog(db,{status:'PUBLISHED',priceMinor:null,mode:'SOURCED_ON_REQUEST'});
 await page.goto('/request');await expect(page.getByRole('alert')).toContainText('Requests are unavailable');expect(await page.locator('meta[name="robots"]').getAttribute('content')).toContain('noindex');
 await page.goto(`/products/${published.slug}`);const json=await page.locator('script[type="application/ld+json"]').textContent();expect(JSON.parse(json!).name).toBe('Synthetic test product');expect(json).not.toContain('offers');
 await page.goto('/sitemap.xml');const xml=await page.locator('body').innerText();expect(xml).toContain(published.slug);expect(xml).not.toContain(draft.slug);expect(xml).not.toContain('/admin');expect(xml).not.toContain('/request');
});
test('catalog role sees only product metrics and cannot access settings/audit/request totals',async({page})=>{
 await seedCatalog(db,{status:'PUBLISHED',quantity:1});await login(page,'CATALOG_MANAGER');await expect(page.getByText('Published products',{exact:true}).locator('..').locator('dd')).toHaveText('1');await expect(page.getByText('Low stock',{exact:true}).locator('..').locator('dd')).toHaveText('1');await expect(page.getByRole('heading',{name:'Requests by status'})).toHaveCount(0);
 expect((await page.goto('/admin/settings'))?.status()).toBe(404);expect((await page.goto('/admin/audit'))?.status()).toBe(404);
});
