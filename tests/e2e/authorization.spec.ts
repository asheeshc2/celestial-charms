import {test,expect} from '@playwright/test';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedStaff} from '../helpers/auth';
import {seedCatalog} from '../helpers/fixtures';
import type {AppDb} from '../../src/db/client';
let db:AppDb;
test.beforeAll(async()=>{db=await getTestDb();});test.beforeEach(async()=>{await resetTestDatabase(db);});test.afterAll(async()=>{await resetTestDatabase(db);await db.$client.end();});
test('anonymous and request staff cannot mutate catalog; malformed upload stays guarded',async({page,request})=>{
 const item=await seedCatalog(db,{status:'PUBLISHED'});
 const anonymous=await request.patch(`/api/admin/products/${item.productId}`,{headers:{origin:'http://127.0.0.1:3101'},data:{action:'ARCHIVE',version:1}});expect(anonymous.status()).toBe(401);
 const staff=await seedStaff(db,['REQUEST_MANAGER']);await page.goto('/admin/login');await page.getByLabel('Email',{exact:true}).fill(staff.email);await page.getByLabel('Password',{exact:true}).fill(staff.password);await page.getByRole('button',{name:'Sign in'}).click();await expect(page).toHaveURL(/\/admin$/);
 const denied=await page.request.patch(`/api/admin/products/${item.productId}`,{headers:{origin:'http://127.0.0.1:3101'},data:{action:'ARCHIVE',version:1}});expect(denied.status()).toBe(403);
 const upload=await page.request.post('/api/admin/media',{headers:{origin:'http://127.0.0.1:3101'},multipart:{file:{name:'x.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')}}});expect(upload.status()).toBe(403);
 const owner=await seedStaff(db,['OWNER']);await page.goto('/admin');await page.getByRole('button',{name:'Sign out'}).click();await page.goto('/admin/login');await page.getByLabel('Email',{exact:true}).fill(owner.email);await page.getByLabel('Password',{exact:true}).fill(owner.password);await page.getByRole('button',{name:'Sign in'}).click();await expect(page).toHaveURL(/\/admin$/);
 const invalid=await page.request.post('/api/admin/media',{headers:{origin:'http://127.0.0.1:3101'},multipart:{file:{name:'x.svg',mimeType:'image/svg+xml',buffer:Buffer.from('<svg/>')}}});expect(invalid.status()).toBe(400);expect(await invalid.text()).not.toContain('buyer@example.test');
});
