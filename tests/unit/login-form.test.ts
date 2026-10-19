// @vitest-environment jsdom
import { expect,it,vi } from 'vitest';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { render } from '@testing-library/react';
import { LoginForm } from '../../src/modules/auth/login-form';

vi.mock('next/navigation',()=>({useRouter:()=>({replace:()=>{},refresh:()=>{}})}));

it('never puts sign-in credentials in a pre-hydration form submission URL',()=>{
 const origin='https://example.invalid';
 document.body.innerHTML=renderToStaticMarkup(createElement(LoginForm));
 const form=document.querySelector('form');
 expect(form).not.toBeNull();
 const email=form!.elements.namedItem('email') as HTMLInputElement;
 const password=form!.elements.namedItem('password') as HTMLInputElement;
 email.value='staff@example.invalid';
 password.value='synthetic-secret-do-not-send';
 // No hydration or JavaScript event handler: the browser follows the HTML form attributes.
 expect(form!.method.toLowerCase()).toBe('post');
 expect(new URL(form!.action,origin).pathname).toBe('/admin/login');
 expect(new URL(form!.action,origin).search).toBe('');
 expect((form!.querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(true);
});

it('enables sign-in after the client handler mounts',()=>{
 document.body.innerHTML='';
 const view=render(createElement(LoginForm));
 expect((view.getByRole('button',{name:'Sign in'}) as HTMLButtonElement).disabled).toBe(false);
});
