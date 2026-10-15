'use client';
import { useState,type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import type { Role } from '../shared/types';
export type StaffRow={userId:string;email:string;role:Role|null};
const roleOptions=<><option value="CATALOG_MANAGER">Catalog manager</option><option value="REQUEST_MANAGER">Request manager</option><option value="OWNER">Owner</option></>;
export function StaffPanel({staff}:{staff:StaffRow[]}){
 const router=useRouter();
 const [pending,setPending]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState('');
 async function mutate(event:FormEvent<HTMLFormElement>,kind:'provision'|'role'){
  event.preventDefault();const form=event.currentTarget;const data=new FormData(form);
  const body=kind==='provision'?{email:data.get('email'),role:data.get('role'),password:data.get('password')}:{userId:data.get('userId'),role:data.get('role')||null};
  setPending(true);setError('');setNotice('');
  try{
   const response=await fetch('/api/admin/staff',{method:kind==='provision'?'POST':'PATCH',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
   if(!response.ok){setError(response.status===409?'An existing account or last-owner protection prevented this change. Refresh before retrying.':'Unable to change staff access. Check the fields and your permissions.');return;}
   if(kind==='provision')form.reset();
   setNotice('Staff access updated. Changed accounts must sign in again.');router.refresh();
  }catch{setError('Unable to change staff access. Please try again.');}
  finally{const field=form.elements.namedItem('password');if(field instanceof HTMLInputElement)field.value='';setPending(false);}
 }
 return <><h2>Provision staff</h2><p>Share the initial password securely outside this website. Passwords are not returned or sent by email. Owner access grants all permissions.</p><form onSubmit={event=>mutate(event,'provision')} aria-busy={pending}><label htmlFor="provision-email">Email</label><input id="provision-email" name="email" type="email" autoComplete="off" maxLength={255} required /><label htmlFor="provision-password">New password</label><input id="provision-password" name="password" type="password" autoComplete="new-password" minLength={12} maxLength={128} required /><label htmlFor="staff-role">Role</label><select id="staff-role" name="role">{roleOptions}</select><button type="submit" disabled={pending}>Provision staff</button></form><p role="alert">{error}</p><p role="status">{notice}</p><h2>Existing staff</h2><p>Disabling access retains audit history. The final owner cannot be disabled or demoted.</p>{staff.map(entry=><section className="cc-staff-entry" key={entry.userId+entry.role}><h3>{entry.email}</h3><p>{entry.role??'Disabled'}</p><form onSubmit={event=>mutate(event,'role')}><input type="hidden" name="userId" value={entry.userId} /><label htmlFor={'role-'+entry.userId}>Role for {entry.email}</label><select id={'role-'+entry.userId} name="role" defaultValue={entry.role??''}><option value="">Disabled</option>{roleOptions}</select><button type="submit" disabled={pending}>Apply role</button></form></section>)}</>;
}
