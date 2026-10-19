 'use client';
import { useState,useSyncExternalStore,type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
const subscribe=()=>()=>{};
export function LoginForm(){
 const router=useRouter();
 const [pending,setPending]=useState(false),[error,setError]=useState('');
 const hydrated=useSyncExternalStore(subscribe,()=>true,()=>false);
 async function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();const form=event.currentTarget;const data=new FormData(form);
  setPending(true);setError('');
  try{
   const response=await fetch('/api/auth/sign-in/email',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify({email:data.get('email'),password:data.get('password')})});
   if(response.ok){form.reset();router.replace('/admin');router.refresh();return;}
   setError(response.status===429?'Too many attempts. Please try again later.':'Unable to sign in. Check your details and try again.');
  }catch{setError('Unable to sign in. Please try again.');}
  finally{const field=form.elements.namedItem('password');if(field instanceof HTMLInputElement)field.value='';setPending(false);}
 }
 return <form method="post" action="/admin/login" onSubmit={submit} aria-busy={pending}><label htmlFor="staff-email">Email</label><input id="staff-email" name="email" type="email" autoComplete="username" maxLength={255} required /><label htmlFor="staff-password">Password</label><input id="staff-password" name="password" type="password" autoComplete="current-password" maxLength={128} required /><p role="alert">{error}</p><button type="submit" disabled={pending||!hydrated}>{pending?'Signing in…':'Sign in'}</button></form>;
}
