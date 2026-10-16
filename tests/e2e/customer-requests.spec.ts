import {test,expect} from '@playwright/test';
import {eq} from 'drizzle-orm';
import {randomUUID} from 'node:crypto';
import {hashPassword} from 'better-auth/crypto';
import {getTestDb,resetTestDatabase} from '../helpers/db';
import {seedCatalog,seedPolicy} from '../helpers/fixtures';
import {customerUser,customerAccount,orderRequest,smtpConfig} from '../../src/db/schema';
import {encryptPassword} from '../../src/modules/mail/crypto';
import type {AppDb} from '../../src/db/client';
let db:AppDb;
const password='browser-account-password-long';
async function customer(email:string){const id=randomUUID();await db.insert(customerUser).values({id,name:'Browser Shopper',email,emailVerified:true});await db.insert(customerAccount).values({id:randomUUID(),userId:id,accountId:id,providerId:'credential',password:await hashPassword(password)});return id;}
async function signIn(page:import('@playwright/test').Page,email:string){await page.goto('/account');const form=page.getByRole('heading',{name:'Sign in',exact:true}).locator('..');await form.getByLabel('Email').fill(email);await form.getByLabel('Password').fill(password);await form.getByRole('button',{name:'Sign in'}).click();await expect(page.getByRole('button',{name:'Sign out'})).toBeVisible();}
test.beforeAll(async()=>{db=await getTestDb();});
test.beforeEach(async()=>{await resetTestDatabase(db);await db.insert(smtpConfig).values({id:'primary',version:1,host:'capture.example.com',port:465,tlsMode:'implicit',username:'test',senderAddress:'sender@example.invalid',senderName:'Capture',passwordCiphertext:encryptPassword('fixture-only'),deliveryConfirmedAt:new Date()});});
test.afterAll(async()=>{await db.$client.end();});
test('verified account saves profile, prefills request, preserves edited contact and reads only owned history',async({page})=>{const email='browser-a@example.invalid';await customer(email);await customer('browser-b@example.invalid');const item=await seedCatalog(db,{status:'PUBLISHED',quantity:5});await seedPolicy(db,'test-policy-v1');await signIn(page,email);await page.getByRole('link',{name:'Edit profile'}).click();await page.getByLabel('Name').fill('Browser Owner');await page.getByLabel('Phone').fill('+919876543210');await page.getByLabel('Indian state').selectOption('KA');await page.getByLabel('PIN code').fill('560001');await page.getByRole('button',{name:'Save profile'}).click();await expect(page.getByRole('status')).toContainText('Saved');await page.goto(`/products/${item.slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await page.getByRole('button',{name:'Accept current review'}).click();await page.getByRole('link',{name:'Continue to order request'}).click();await expect(page.getByLabel('Name')).toHaveValue('Browser Owner');await expect(page.getByLabel('Email')).toHaveValue(email);await page.getByLabel('Name').fill('Snapshot Only');await page.getByRole('checkbox',{name:/acknowledge the published privacy policy/i}).check();await page.getByRole('button',{name:'Send order request'}).click();await expect(page).toHaveURL(/request\/received/);const [row]=await db.select().from(orderRequest);expect(row).toMatchObject({email,contactName:'Snapshot Only'});await page.goto('/account/requests');await expect(page.getByText(row.reference)).toBeVisible();await page.getByRole('link',{name:row.reference}).click();await expect(page.getByText('Snapshot Only')).toBeVisible();await expect(page.getByText(/unpaid/i)).toBeVisible();});

async function requestForm(page:import('@playwright/test').Page,slug:string){
 await page.goto(`/products/${slug}`);await page.getByRole('button',{name:'Add to cart'}).click();await page.goto('/cart');await page.getByRole('button',{name:'Accept current review'}).click();await page.getByRole('link',{name:'Continue to order request'}).click();
}
async function contact(page:import('@playwright/test').Page,email?:string){
 await page.getByLabel('Name').fill('Snapshot Only');if(email)await page.getByLabel('Email').fill(email);
 await page.getByLabel('Phone').fill('+919876543210');await page.getByLabel('Indian state').selectOption('KA');await page.getByLabel('PIN code').fill('560001');await page.getByRole('checkbox',{name:/acknowledge the published privacy policy/i}).check();
}
test('account B cannot list, detail or guess A reference; matching-email guest history stays guest',async({page})=>{
 const email='browser-a@example.invalid';const a=await customer(email);await customer('browser-b@example.invalid');const item=await seedCatalog(db,{status:'PUBLISHED',quantity:5});await seedPolicy(db,'test-policy-v1');
 await requestForm(page,item.slug);await contact(page,email);await page.getByRole('button',{name:'Send order request'}).click();await expect(page).toHaveURL(/request\/received/);
 const [guest]=await db.select().from(orderRequest);expect(guest.customerId).toBeNull();
 await signIn(page,email);await page.goto('/account/requests');await expect(page.getByText('No requests in this page.')).toBeVisible();
 await page.goto(`/account/requests/${guest.id}`);await expect(page.getByText(guest.reference)).toHaveCount(0);
 await requestForm(page,item.slug);await contact(page);await page.getByRole('button',{name:'Send order request'}).click();await expect(page).toHaveURL(/request\/received/);
 const [owned]=await db.select().from(orderRequest).where(eq(orderRequest.customerId,a));
 await page.goto('/account');await page.getByRole('button',{name:'Sign out'}).click();await expect(page.getByRole('heading',{name:'Sign in',exact:true})).toBeVisible();
 await signIn(page,'browser-b@example.invalid');await page.goto('/account/requests');await expect(page.getByText('No requests in this page.')).toBeVisible();await expect(page.getByText(owned.reference)).toHaveCount(0);
 await page.goto(`/account/requests/${owned.id}`);await expect(page.getByText(owned.reference)).toHaveCount(0);
 const denied=await page.evaluate(async({id,reference})=>Promise.all(['/api/account/requests',`/api/account/requests/${id}`,`/api/account/requests/${reference}`].map(async path=>{const result=await fetch(path);return {status:result.status,body:await result.text()};})),{id:owned.id,reference:owned.reference});
 expect(denied.map(result=>result.status)).toEqual([200,404,404]);for(const result of denied)expect(result.body).not.toContain(owned.reference);
 expect((await db.select().from(orderRequest)).map(row=>row.customerId).sort()).toEqual([null,a].sort());
});
test('authenticated POST preserves newer cart review and contact edits after committed older receipt',async({page})=>{
 test.setTimeout(60000);
 const email='browser-a@example.invalid';const a=await customer(email);const item=await seedCatalog(db,{status:'PUBLISHED',quantity:5});await seedPolicy(db,'test-policy-v1');await signIn(page,email);await requestForm(page,item.slug);await contact(page);
 let release!:()=>void;const hold=new Promise<void>(resolve=>{release=resolve;});let signal!:()=>void;const fetched=new Promise<void>(resolve=>{signal=resolve;});let completed!:()=>void;const delivered=new Promise<void>(resolve=>{completed=resolve;});
 await page.route('**/api/requests',async route=>{try{const response=await route.fetch();expect(response.status()).toBe(200);signal();await hold;await route.fulfill({response});}finally{completed();}});
 try{
  await page.getByRole('button',{name:'Send order request'}).click();await fetched;
  // Emulate another same-origin cart view without depending on an iframe's dev-server hydration.
  const newerToken=await page.evaluate(async()=>{
   const cart=JSON.parse(localStorage.getItem('celestial-charms-cart')!) as {version:number;lines:{variantId:string;quantity:number}[]};
   cart.lines[0].quantity=2;localStorage.setItem('celestial-charms-cart',JSON.stringify(cart));
   const response=await fetch('/api/cart/review',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({lines:cart.lines,acceptChanges:true})});
   if(!response.ok)throw Error(`Cart review ${response.status}`);
   const body=await response.json() as {data:{token:string|null}};
   if(!body.data.token)throw Error('No new review token');
   sessionStorage.setItem('celestial-charms-review',body.data.token);return body.data.token;
  });
  expect(newerToken).toBeTruthy();await page.getByLabel('Name').fill('Edited during POST');
  release();const [row]=await db.select().from(orderRequest);expect(row).toMatchObject({customerId:a,contactName:'Snapshot Only',email});
  await expect(page.getByText(`Reference: ${row.reference}`)).toBeVisible();await expect(page).toHaveURL(/\/request$/);await expect(page.getByLabel('Name')).toHaveValue('Edited during POST');
  expect(await page.evaluate(()=>sessionStorage.getItem('celestial-charms-review'))).toBe(newerToken);expect(await page.evaluate(()=>localStorage.getItem('celestial-charms-cart'))).toContain('"quantity":2');await expect(page.getByRole('button',{name:'Send order request'})).toBeVisible();
 }finally{release();await delivered;}
});
