// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import React from 'react';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {MailSettingsForm} from '../../src/app/admin/mail/MailSettingsForm';
import type {MailSettingsPublic} from '../../src/modules/mail/service';
const initial:MailSettingsPublic={version:0,host:'smtp.example.com',port:587,tlsMode:'starttls',username:'operator',senderAddress:'sender@example.com',senderName:'Sender',hasPassword:false,deliveryConfirmedAt:null,keyAvailable:true};
afterEach(()=>{cleanup();vi.unstubAllGlobals();});
it('saves entered values before checking and does not send mail or confirm receipt',async()=>{
 const requests:{url:string;body?:Record<string,unknown>}[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  const body=init?.body?JSON.parse(String(init.body)):undefined;
  requests.push({url,body});
  if(url==='/api/admin/mail')return {ok:true,json:async()=>({data:{...initial,version:1,hasPassword:true}})};
  if(url==='/api/admin/mail/check')return {ok:true,json:async()=>({data:{verified:true}})};
  throw Error('unexpected endpoint');
 }));
 render(React.createElement(MailSettingsForm,{initial}));
 fireEvent.change(screen.getByLabelText('SMTP password / app password'),{target:{value:'app-secret'}});
 fireEvent.click(screen.getByRole('button',{name:'Test SMTP'}));
 await waitFor(()=>expect(screen.getByRole('status').textContent).toMatch(/connection.*auth.*verified.*no message sent.*receipt.*not confirmed/i));
 expect(requests).toEqual([
  {url:'/api/admin/mail',body:expect.objectContaining({host:'smtp.example.com',password:'app-secret',expectedVersion:0})},
  {url:'/api/admin/mail/check',body:{expectedVersion:1}},
 ]);
 expect(screen.getByText(/An encrypted password is stored/)).toBeTruthy();
 expect((screen.getByLabelText('SMTP password / app password') as HTMLInputElement).value).toBe('');
 expect(screen.getByText(/Delivery not confirmed\./)).toBeTruthy();
});
it('checks unchanged saved configuration without clearing existing delivery proof',async()=>{
 const fetchMock=vi.fn().mockResolvedValue({ok:true,json:async()=>({data:{verified:false,category:'AUTH'}})});
 vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(MailSettingsForm,{initial:{...initial,version:2,hasPassword:true,deliveryConfirmedAt:'2026-01-01T00:00:00.000Z'}}));
 fireEvent.click(screen.getByRole('button',{name:'Test SMTP'}));
 await waitFor(()=>expect(screen.getByRole('status').textContent).toMatch(/authentication.*failed.*no message sent/i));
 expect(fetchMock).toHaveBeenCalledOnce();
 expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/mail/check');
 expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({expectedVersion:2});
 expect(screen.getByText(/Receipt confirmed at/)).toBeTruthy();
});
it('uses the server canonical draft on repeated checks without saving again',async()=>{
 const requests:{url:string;body?:Record<string,unknown>}[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  const body=init?.body?JSON.parse(String(init.body)):undefined;
  requests.push({url,body});
  if(url==='/api/admin/mail')return {ok:true,json:async()=>({data:{...initial,version:3,hasPassword:true,host:'smtp.example.com',senderName:'Sender'}})};
  if(url==='/api/admin/mail/check')return {ok:true,json:async()=>({data:{verified:true}})};
  throw Error('unexpected endpoint');
 }));
 render(React.createElement(MailSettingsForm,{initial:{...initial,version:2,hasPassword:true}}));
 fireEvent.change(screen.getByLabelText('SMTP host'),{target:{value:'SMTP.EXAMPLE.COM'}});
 fireEvent.change(screen.getByLabelText('Sender display name'),{target:{value:' Sender '}});
 fireEvent.click(screen.getByRole('button',{name:'Test SMTP'}));
 await waitFor(()=>expect(screen.getByRole('status').textContent).toMatch(/connection.*verified/i));
 expect((screen.getByLabelText('SMTP host') as HTMLInputElement).value).toBe('smtp.example.com');
 expect((screen.getByLabelText('Sender display name') as HTMLInputElement).value).toBe('Sender');
 fireEvent.click(screen.getByRole('button',{name:'Test SMTP'}));
 await waitFor(()=>expect(requests).toHaveLength(3));
 expect(requests.map(r=>r.url)).toEqual(['/api/admin/mail','/api/admin/mail/check','/api/admin/mail/check']);
 expect(requests[2].body).toEqual({expectedVersion:3});
});
it('disables draft inputs while saving so an in-flight password edit cannot be silently lost',async()=>{
 let finish!:(value:unknown)=>void;
 vi.stubGlobal('fetch',vi.fn(()=>new Promise(resolve=>{finish=resolve;})));
 render(React.createElement(MailSettingsForm,{initial}));
 fireEvent.change(screen.getByLabelText('SMTP password / app password'),{target:{value:'old-secret'}});
 fireEvent.click(screen.getByRole('button',{name:'Save SMTP settings'}));
 const password=screen.getByLabelText('SMTP password / app password') as HTMLInputElement;
 expect(password.matches(':disabled')).toBe(true);
 expect((screen.getByLabelText('Remove stored SMTP password and disable delivery') as HTMLInputElement).matches(':disabled')).toBe(true);
 expect((screen.getByLabelText('SMTP host') as HTMLInputElement).matches(':disabled')).toBe(true);
 finish({ok:true,json:async()=>({data:{...initial,version:1,hasPassword:true}})});
 await waitFor(()=>expect(password.value).toBe(''));
});
it('asks the owner to refresh if another tab changed saved SMTP settings',async()=>{
 const fetchMock=vi.fn().mockResolvedValue({ok:false,status:409,json:async()=>({error:{code:'CONFLICT',message:'The resource changed. Please retry.'}})});
 vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(MailSettingsForm,{initial:{...initial,version:2,hasPassword:true}}));
 fireEvent.click(screen.getByRole('button',{name:'Test SMTP'}));
 await waitFor(()=>expect(screen.getByRole('status').textContent).toMatch(/refresh/i));
 expect(fetchMock).toHaveBeenCalledOnce();
 expect(JSON.parse(String(fetchMock.mock.calls[0][1]?.body))).toEqual({expectedVersion:2});
});
it('never checks older saved settings if saving current edits fails',async()=>{
 const fetchMock=vi.fn().mockResolvedValue({ok:false,json:async()=>({error:{message:'The resource changed. Please retry.'}})});
 vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(MailSettingsForm,{initial:{...initial,hasPassword:true}}));
 fireEvent.change(screen.getByLabelText('Sender display name'),{target:{value:'New sender'}});
 fireEvent.click(screen.getByRole('button',{name:'Test SMTP'}));
 await waitFor(()=>expect(screen.getByRole('status').textContent).toMatch(/resource changed/i));
 expect(fetchMock).toHaveBeenCalledOnce();
 expect(fetchMock.mock.calls[0][0]).toBe('/api/admin/mail');
});
it('separates sender, test email and receipt steps and labels the code rather than an address',()=>{
 render(React.createElement(MailSettingsForm,{initial:{...initial,hasPassword:true}}));
 expect(screen.getByRole('region',{name:/1.*sender.*connection/i})).toBeTruthy();
 const test=screen.getByRole('region',{name:/2.*test email/i});
 expect(test.textContent).toMatch(/OWNER login mailbox/i);
 expect(test.textContent).toMatch(/not.*SMTP sender/i);
 const receipt=screen.getByRole('region',{name:/3.*confirm receipt/i});
 const code=within(receipt).getByLabelText('12-character confirmation code') as HTMLInputElement;
 expect(code.type).toBe('text');expect(code.maxLength).toBe(12);
 expect(document.getElementById(code.getAttribute('aria-describedby')!)?.textContent).toMatch(/not an email address/i);
 expect(within(receipt).getByRole('button',{name:'Confirm receipt'}).hasAttribute('disabled')).toBe(true);
});
it('keeps generic send failure in its action context without diagnosing credentials or missing settings',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue({ok:false,json:async()=>({error:{code:'CONFIGURATION',message:'Mail configuration is unavailable.'}})}));
 render(React.createElement(MailSettingsForm,{initial:{...initial,hasPassword:true}}));
 fireEvent.click(screen.getByRole('button',{name:'Send owner test'}));
 const test=screen.getByRole('region',{name:/2.*test email/i});
 await waitFor(()=>expect(within(test).getByRole('status').textContent).toMatch(/could not.*test email/i));
 expect(within(test).getByRole('status').textContent).toMatch(/check.*mailbox.*spam.*before.*retry/i);
 expect(within(test).getByRole('status').textContent).not.toMatch(/configuration is unavailable|wrong password|invalid credentials|not configured/i);
});
it('blocks saved-config delivery actions during unsaved edits and explains how to proceed',()=>{
 render(React.createElement(MailSettingsForm,{initial:{...initial,hasPassword:true}}));
 fireEvent.change(screen.getByLabelText('Sender display name'),{target:{value:'Unsaved sender'}});
 fireEvent.change(screen.getByLabelText('12-character confirmation code'),{target:{value:'ABCDEFGHIJKL'}});
 expect((screen.getByRole('button',{name:'Send owner test'}) as HTMLButtonElement).disabled).toBe(true);
 expect((screen.getByRole('button',{name:'Confirm receipt'}) as HTMLButtonElement).disabled).toBe(true);
 expect(screen.getAllByText(/save.*edits.*before/i).length).toBeGreaterThan(0);
});
it('submits only the 12-character code and keeps controls blocked until receipt status reloads',async()=>{
 let reload!:(value:unknown)=>void;
 const fetchMock=vi.fn().mockResolvedValueOnce({ok:true,json:async()=>({data:{confirmed:true}})}).mockImplementationOnce(()=>new Promise(resolve=>{reload=resolve;}));
 vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(MailSettingsForm,{initial:{...initial,version:2,hasPassword:true}}));
 const code=screen.getByLabelText('12-character confirmation code') as HTMLInputElement;
 fireEvent.change(code,{target:{value:'abcdefghijkl'}});
 fireEvent.click(screen.getByRole('button',{name:'Confirm receipt'}));
 await waitFor(()=>expect(fetchMock).toHaveBeenCalledTimes(2));
 expect(fetchMock.mock.calls[0]).toEqual(['/api/admin/mail/confirm',expect.objectContaining({method:'POST',body:JSON.stringify({challenge:'ABCDEFGHIJKL'})})]);
 expect(screen.getByLabelText('SMTP host').matches(':disabled')).toBe(true);
 reload({ok:true,json:async()=>({data:{...initial,version:2,hasPassword:true,deliveryConfirmedAt:'2026-01-01T00:00:00.000Z'}})});
 await waitFor(()=>expect(screen.getByText(/Receipt confirmed at/)).toBeTruthy());
 expect(code.value).toBe('');
});
it.each(['Save SMTP settings','Test SMTP'])('reconciles a newer sender after receipt reload so %s cannot overwrite it',async action=>{
 const current={...initial,version:3,hasPassword:true,senderName:'New sender from another tab',senderAddress:'updated@example.com',deliveryConfirmedAt:null};
 const requests:{url:string;method:string;body?:Record<string,unknown>}[]=[];
 vi.stubGlobal('fetch',vi.fn(async(url:string,init?:RequestInit)=>{
  requests.push({url,method:init?.method??'GET',body:init?.body?JSON.parse(String(init.body)):undefined});
  if(url==='/api/admin/mail/confirm')return {ok:true,json:async()=>({data:{confirmed:true}})};
  if(url==='/api/admin/mail')return {ok:true,json:async()=>({data:current})};
  if(url==='/api/admin/mail/check')return {ok:true,json:async()=>({data:{verified:true}})};
  throw Error('unexpected endpoint');
 }));
 render(React.createElement(MailSettingsForm,{initial:{...initial,version:2,hasPassword:true}}));
 fireEvent.change(screen.getByLabelText('12-character confirmation code'),{target:{value:'ABCDEFGHIJKL'}});
 fireEvent.click(screen.getByRole('button',{name:'Confirm receipt'}));
 await waitFor(()=>expect(screen.getByRole('status').textContent).toMatch(/configuration.*changed/i));
 expect(screen.getByText('Delivery not confirmed.')).toBeTruthy();
 expect(screen.getByRole('status').textContent).not.toMatch(/^Receipt confirmed\./);
 expect((screen.getByLabelText('Sender display name') as HTMLInputElement).value).toBe('New sender from another tab');
 expect((screen.getByLabelText('Sender address') as HTMLInputElement).value).toBe('updated@example.com');
 expect(screen.queryByText(/save.*edits.*before/i)).toBeNull();
 expect(screen.getByRole('status').textContent).toMatch(/latest saved settings.*shown/i);
 fireEvent.click(screen.getByRole('button',{name:action}));
 await waitFor(()=>expect(screen.getByRole('status').textContent).toMatch(action==='Test SMTP'?/connection.*verified/i:/settings saved/i));
 expect(requests.slice(2)).toEqual(action==='Test SMTP'?[
  {url:'/api/admin/mail/check',method:'POST',body:{expectedVersion:3}},
 ]:[
  {url:'/api/admin/mail',method:'POST',body:{host:'smtp.example.com',port:587,tlsMode:'starttls',username:'operator',senderAddress:'updated@example.com',senderName:'New sender from another tab',password:'',removePassword:false,expectedVersion:3}},
 ]);
});
