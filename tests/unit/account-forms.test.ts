// @vitest-environment jsdom
import {afterEach,expect,it,vi} from 'vitest';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {cleanup,fireEvent,render,screen,waitFor,within} from '@testing-library/react';
import {AccountForms,TokenForm} from '../../src/modules/customer-auth/components/AccountForms';
import {ProfileForm} from '../../src/modules/customer/ProfileForm';

afterEach(()=>{cleanup();vi.unstubAllGlobals();});
const anonymous={ok:true,json:async()=>null};
const profile={email:'customer@example.invalid',name:'Customer',phone:'9999999999',stateCode:'KA',pinCode:'560001'};

it('announces session loading instead of presenting a blank account area',async()=>{
 let finish!:(value:unknown)=>void;
 vi.stubGlobal('fetch',vi.fn(()=>new Promise(resolve=>{finish=resolve;})));
 render(React.createElement(AccountForms,{registration:false}));
 expect(screen.getByRole('status').textContent).toMatch(/checking.*session/i);
 expect(screen.queryByRole('button',{name:'Sign in'})).toBeNull();
 finish(anonymous);
 await screen.findByRole('button',{name:'Sign in'});
 expect(screen.queryByRole('form',{name:'Create an account'})).toBeNull();
 expect(screen.getByText(/Registration is not available yet/)).toBeTruthy();
});

it.each([false,true])('uses the session 404 to show unavailable accounts and guest shopping (registration=%s)',async registration=>{
 const fetchMock=vi.fn().mockResolvedValue({ok:false,status:404,json:async()=>({error:{code:'NOT_FOUND',message:'Not found'}})});
 vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(AccountForms,{registration}));
 await waitFor(()=>expect(screen.getByRole('status').textContent).toMatch(/accounts.*unavailable/i));
 expect(screen.getByRole('status').textContent).toMatch(/browse.*guest request/i);
 expect(screen.getByRole('link',{name:'Continue shopping'}).getAttribute('href')).toBe('/shop');
 expect(screen.queryByRole('button',{name:'Sign in'})).toBeNull();
 expect(screen.queryByRole('button',{name:'Send recovery link'})).toBeNull();
 expect(screen.queryByRole('form',{name:'Create an account'})).toBeNull();
 expect(screen.queryByText(/try signing in/i)).toBeNull();
 expect(fetchMock).toHaveBeenCalledOnce();
});

it.each(['HTTP 503','network'] as const)('treats a session %s failure as transient without forbidding sign-in',async failure=>{
 const fetchMock=vi.fn();
 if(failure==='network')fetchMock.mockRejectedValueOnce(new Error('offline'));
 else fetchMock.mockResolvedValueOnce({ok:false,status:503});
 fetchMock.mockResolvedValueOnce({ok:true,status:200});
 vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(AccountForms,{registration:false}));
 await waitFor(()=>expect(screen.getByRole('status').textContent).toMatch(/could not check your session.*try signing in/i));
 expect(screen.queryByText(/accounts.*unavailable/i)).toBeNull();
 const form=screen.getByRole('form',{name:'Sign in'});
 fireEvent.change(within(form).getByLabelText('Email'),{target:{value:'customer@example.invalid'}});
 fireEvent.change(within(form).getByLabelText('Password'),{target:{value:'synthetic-password-long'}});
 fireEvent.submit(form);
 await screen.findByRole('region',{name:'Account overview'});
 expect(screen.getByRole('status').textContent).toBe('Signed in.');
});

it('allows sign-in after an anonymous session response even when registration is false',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(anonymous).mockResolvedValueOnce({ok:true,status:200}));
 render(React.createElement(AccountForms,{registration:false}));
 const form=await screen.findByRole('form',{name:'Sign in'});
 expect(screen.queryByRole('form',{name:'Create an account'})).toBeNull();
 fireEvent.change(within(form).getByLabelText('Email'),{target:{value:'customer@example.invalid'}});
 fireEvent.change(within(form).getByLabelText('Password'),{target:{value:'synthetic-password-long'}});
 fireEvent.submit(form);
 await screen.findByRole('region',{name:'Account overview'});
 expect(screen.getByRole('status').textContent).toBe('Signed in.');
});

it('explains account collection before submission and links to privacy details',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(anonymous));
 render(React.createElement(AccountForms,{registration:true}));
 const form=await screen.findByRole('form',{name:'Create an account'});
 expect(form.textContent).toMatch(/name, email and password/i);
 expect(form.textContent).toMatch(/verification and recovery/i);
 expect(form.textContent).toMatch(/session.*security/i);
 expect(form.textContent).toMatch(/optional profile/i);
 expect(form.textContent).toMatch(/no marketing/i);
 expect(form.textContent).toMatch(/retention.*contact.*closure/i);
 expect(within(form).getByRole('link',{name:'Privacy policy'}).getAttribute('href')).toBe('/policies/privacy');
 const adult=within(form).getByRole('checkbox',{name:'I am 18 or over'}) as HTMLInputElement;
 expect(adult.checked).toBe(false);expect(adult.required).toBe(true);
});

it('does not send registration without the adult self-declaration',async()=>{
 const fetchMock=vi.fn().mockResolvedValue(anonymous);vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(AccountForms,{registration:true}));
 const form=await screen.findByRole('form',{name:'Create an account'});
 fireEvent.change(within(form).getByLabelText('Name'),{target:{value:'Shopper'}});
 fireEvent.change(within(form).getByLabelText('Email'),{target:{value:'shopper@example.invalid'}});
 fireEvent.change(within(form).getByLabelText('Password'),{target:{value:'synthetic-password-long'}});
 fireEvent.submit(form);
 expect(fetchMock).toHaveBeenCalledTimes(1);
});

it.each(['HTTP','network'])('retains registration input and declaration after %s failure',async failure=>{
 const fetchMock=vi.fn().mockResolvedValueOnce(anonymous);
 if(failure==='network')fetchMock.mockRejectedValueOnce(new Error('offline'));
 else fetchMock.mockResolvedValueOnce({ok:false,status:503});
 vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(AccountForms,{registration:true}));
 const form=await screen.findByRole('form',{name:'Create an account'});
 const name=within(form).getByLabelText('Name') as HTMLInputElement;
 const email=within(form).getByLabelText('Email') as HTMLInputElement;
 const password=within(form).getByLabelText('Password') as HTMLInputElement;
 const adult=within(form).getByRole('checkbox',{name:'I am 18 or over'}) as HTMLInputElement;
 fireEvent.change(name,{target:{value:'Shopper'}});fireEvent.change(email,{target:{value:'shopper@example.invalid'}});fireEvent.change(password,{target:{value:'synthetic-password-long'}});
 fireEvent.click(adult);fireEvent.submit(form);
 await waitFor(()=>expect(within(form).getByRole('status').textContent).toMatch(/unavailable|could not/i));
 expect(name.value).toBe('Shopper');expect(email.value).toBe('shopper@example.invalid');expect(password.value).toBe('synthetic-password-long');expect(adult.checked).toBe(true);
 expect(fetchMock.mock.calls[1]).toEqual(['/api/customer-auth/sign-up/email',expect.objectContaining({body:JSON.stringify({email:'shopper@example.invalid',password:'synthetic-password-long',name:'Shopper',adultConfirmed:true})})]);
});

it('groups account fields with safe POST fallbacks and password guidance',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValue(anonymous));
 render(React.createElement(AccountForms,{registration:true}));
 await screen.findByRole('button',{name:'Sign in'});
 for(const name of ['Sign in','Create an account','Request a recovery link']){
  const form=screen.getByRole('form',{name}) as HTMLFormElement;
  expect(form.method).toBe('post');
  expect(new URL(form.action).pathname).toBe('/account');
  expect(new URL(form.action).search).toBe('');
  expect(within(form).getByLabelText('Email')).toBeTruthy();
 }
 const password=within(screen.getByRole('form',{name:'Create an account'})).getByLabelText('Password');
 const help=document.getElementById(password.getAttribute('aria-describedby')!);
 expect(help?.textContent).toMatch(/12.*128/);
});

it('shows pending feedback, prevents duplicate sign-in and retains typed values on failure',async()=>{
 let finish!:(value:unknown)=>void;
 const fetchMock=vi.fn().mockResolvedValueOnce(anonymous).mockImplementation(()=>new Promise(resolve=>{finish=resolve;}));
 vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(AccountForms,{registration:false}));
 await screen.findByRole('button',{name:'Sign in'});
 const form=screen.getByRole('heading',{name:'Sign in'}).closest('form')!;
 const email=within(form).getByLabelText('Email') as HTMLInputElement;
 const password=within(form).getByLabelText('Password') as HTMLInputElement;
 fireEvent.change(email,{target:{value:'customer@example.invalid'}});
 fireEvent.change(password,{target:{value:'synthetic-password-long'}});
 fireEvent.submit(form);
 expect(within(form).getByRole('status').textContent).toMatch(/signing in/i);
 expect(password.matches(':disabled')).toBe(true);
 fireEvent.submit(form);
 expect(fetchMock).toHaveBeenCalledTimes(2);
 finish({ok:false});
 await waitFor(()=>expect(within(form).getByRole('status').textContent).toMatch(/check your email and password/i));
 expect(email.value).toBe('customer@example.invalid');
 expect(password.value).toBe('synthetic-password-long');
 expect(password.matches(':disabled')).toBe(false);
 expect(fetchMock.mock.calls[1][0]).toBe('/api/customer-auth/sign-in/email');
 expect(fetchMock.mock.calls[1][1]).toMatchObject({method:'POST',body:JSON.stringify({email:'customer@example.invalid',password:'synthetic-password-long'})});
});

it.each([404,429,503])('reports recovery HTTP %s as a neutral retry failure and keeps the email',async status=>{
 const fetchMock=vi.fn().mockResolvedValueOnce(anonymous).mockResolvedValueOnce({ok:false,status});
 vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(AccountForms,{registration:false}));
 const form=await screen.findByRole('form',{name:'Request a recovery link'});
 const email=within(form).getByLabelText('Email') as HTMLInputElement;
 fireEvent.change(email,{target:{value:'customer@example.invalid'}});
 fireEvent.submit(form);
 await waitFor(()=>expect(within(form).getByRole('status').textContent).toMatch(/could not.*try again/i));
 expect(within(form).getByRole('status').textContent).not.toMatch(/check your email|not found|no account|registered/i);
 expect(email.value).toBe('customer@example.invalid');
 expect(email.matches(':disabled')).toBe(false);
 expect(fetchMock.mock.calls[1]).toEqual(['/api/customer-auth/request-password-reset',expect.objectContaining({method:'POST',body:JSON.stringify({email:'customer@example.invalid'})})]);
});

it.each(['customer@example.invalid','unknown@example.invalid'])('keeps accepted recovery non-enumerating for %s',async address=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(anonymous).mockResolvedValueOnce({ok:true,status:200}));
 render(React.createElement(AccountForms,{registration:false}));
 const form=await screen.findByRole('form',{name:'Request a recovery link'});
 const email=within(form).getByLabelText('Email') as HTMLInputElement;
 fireEvent.change(email,{target:{value:address}});
 fireEvent.submit(form);
 await waitFor(()=>expect(within(form).getByRole('status').textContent).toBe('If this address is eligible, check your email.'));
 expect(email.value).toBe(address);
});

it('handles a network failure locally without erasing recovery input',async()=>{
 vi.stubGlobal('fetch',vi.fn().mockResolvedValueOnce(anonymous).mockRejectedValueOnce(new Error('offline')));
 render(React.createElement(AccountForms,{registration:false}));
 await screen.findByRole('button',{name:'Send recovery link'});
 const form=screen.getByRole('heading',{name:'Request a recovery link'}).closest('form')!;
 const email=within(form).getByLabelText('Email') as HTMLInputElement;
 fireEvent.change(email,{target:{value:'customer@example.invalid'}});
 fireEvent.submit(form);
 await waitFor(()=>expect(within(form).getByRole('status').textContent).toMatch(/could not.*try again/i));
 expect(email.value).toBe('customer@example.invalid');
});

it.each(['verify-email','reset-password'] as const)('has a query-free disabled pre-hydration %s POST fallback',action=>{
 const view=document.createElement('div');
 view.innerHTML=renderToStaticMarkup(React.createElement(TokenForm,{action,token:'private-token'}));
 const form=view.querySelector('form')!;
 expect(form.method).toBe('post');
 expect(new URL(form.action).pathname).toBe('/account');
 expect(new URL(form.action).search).toBe('');
 expect((form.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
 expect(view.innerHTML).not.toContain('private-token');
});

it('keeps a new password on failed reset and sends the token only in the POST body',async()=>{
 const fetchMock=vi.fn().mockResolvedValue({ok:false});vi.stubGlobal('fetch',fetchMock);
 render(React.createElement(TokenForm,{action:'reset-password',token:'private-token'}));
 const password=screen.getByLabelText('New password') as HTMLInputElement;
 fireEvent.change(password,{target:{value:'synthetic-new-password'}});
 fireEvent.submit(password.closest('form')!);
 await waitFor(()=>expect(screen.getByRole('status').textContent).toMatch(/invalid or expired/i));
 expect(password.value).toBe('synthetic-new-password');
 expect(fetchMock.mock.calls[0]).toEqual(['/api/customer-auth/reset-password',expect.objectContaining({method:'POST',body:JSON.stringify({token:'private-token',newPassword:'synthetic-new-password'})})]);
});

it('protects profile data with a disabled POST fallback before hydration',()=>{
 const view=document.createElement('div');view.innerHTML=renderToStaticMarkup(React.createElement(ProfileForm,{initial:profile}));
 const form=view.querySelector('form')!;
 expect(form.method).toBe('post');
 expect(new URL(form.action).pathname).toBe('/account/profile');
 expect(new URL(form.action).search).toBe('');
 expect((form.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
});
