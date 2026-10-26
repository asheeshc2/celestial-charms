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
