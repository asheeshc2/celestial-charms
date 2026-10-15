'use client';
import {useState,type FormEvent} from 'react';
import type {SettingsInput} from './types';
export function SettingsEditor({initial,version:initialVersion}:{initial:SettingsInput;version:number}){
 const [values,setValues]=useState(initial),[version,setVersion]=useState(initialVersion),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function submit(event:FormEvent){event.preventDefault();setBusy(true);setMessage('');try{
  const response=await fetch('/api/admin/settings',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...values,expectedVersion:version||null})});
  const json=await response.json();if(!response.ok){setMessage(json.error?.message??'Unable to save settings.');return;}setVersion(json.data.version);setMessage('Saved settings.');
 }catch{setMessage('Unable to save settings.');}finally{setBusy(false);}}
 return <form onSubmit={submit}><h2>Public settings</h2><label htmlFor="brandName">Brand name</label><input id="brandName" required maxLength={100} value={values.brandName} onChange={e=>setValues({...values,brandName:e.target.value})}/><label htmlFor="contactEmail">Contact email (optional)</label><input id="contactEmail" type="email" value={values.contactEmail??''} onChange={e=>setValues({...values,contactEmail:e.target.value||null})}/><p>Leave email empty to hide the public email link. No automated email is sent.</p><button disabled={busy} type="submit">Save settings</button><p role="status">{message}</p></form>;
}
