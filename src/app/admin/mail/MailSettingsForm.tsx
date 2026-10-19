'use client';
import { useState, type FormEvent } from 'react';
import type { MailSettingsPublic } from '../../../modules/mail/service';
type Values = Pick<MailSettingsPublic,'host'|'port'|'tlsMode'|'username'|'senderAddress'|'senderName'> & {password:string;removePassword:boolean};
export function MailSettingsForm({initial}:{initial:MailSettingsPublic}){
 const [settings,setSettings]=useState(initial);
 const [values,setValues]=useState<Values>({host:initial.host,port:initial.port,tlsMode:initial.tlsMode,username:initial.username,senderAddress:initial.senderAddress,senderName:initial.senderName,password:'',removePassword:false});
 const [challenge,setChallenge]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 function applySaved(saved:MailSettingsPublic){
  setSettings(saved);
  setValues({host:saved.host,port:saved.port,tlsMode:saved.tlsMode,username:saved.username,senderAddress:saved.senderAddress,senderName:saved.senderName,password:'',removePassword:false});
 }
 async function call(path:string,body?:unknown){
  setBusy(true);setStatus('');
  try {const response=await fetch(path,{method:'POST',headers:body===undefined?undefined:{'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
   const result=await response.json();if(!response.ok){setStatus(result.error?.message??'Mail action failed.');return false;}
   if(path==='/api/admin/mail')applySaved(result.data as MailSettingsPublic);
   setStatus(path.endsWith('/test')?'Test submitted. Check your verified owner mailbox and enter its challenge.':path.endsWith('/confirm')?'Receipt confirmed. Signup remains disabled.':path==='/api/admin/mail'&&result.data?.deliveryConfirmedAt?'SMTP settings saved. Delivery proof remains confirmed.':'SMTP settings saved. Previous delivery proof was cleared.');return true;
  }catch {setStatus('Mail action failed.');return false;}finally{setBusy(false);}
 }
 async function save(event:FormEvent){event.preventDefault();await call('/api/admin/mail',{...values,expectedVersion:settings.version});}
 async function testSmtp(){
  if(!settings.keyAvailable)return;
  setBusy(true);setStatus('');
  try {
   const changed=values.password!==''||values.removePassword||(['host','port','tlsMode','username','senderAddress','senderName'] as const).some(key=>values[key]!==settings[key]);
   let version=settings.version;
   if(changed){
    const saved=await fetch('/api/admin/mail',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...values,expectedVersion:settings.version})});
    const result=await saved.json();
    if(!saved.ok){setStatus(result.error?.message??'SMTP settings could not be saved.');return;}
    const canonical=result.data as MailSettingsPublic;
    applySaved(canonical);
    version=canonical.version;
   }
   const response=await fetch('/api/admin/mail/check',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({expectedVersion:version})});
   const result=await response.json();
   if(!response.ok){setStatus(response.status===409?'SMTP settings changed in another tab. Refresh the page before checking again.':result.error?.message??'SMTP connection check failed.');return;}
   if(result.data?.verified){setStatus('SMTP connection and authentication verified. No message sent; mailbox receipt not confirmed by this check.');return;}
   const labels:Record<string,string>={DNS:'DNS lookup',CONNECT:'Connection',TLS:'TLS',AUTH:'Authentication',UNKNOWN:'SMTP'};
   setStatus(`${labels[result.data?.category]??labels.UNKNOWN} check failed. No message sent; mailbox receipt not confirmed by this check.`);
  }catch{setStatus('SMTP connection check failed. No message sent.');}
  finally{setBusy(false);}
 }
 async function confirm(){if(await call('/api/admin/mail/confirm',{challenge})) {setChallenge('');const response=await fetch('/api/admin/mail',{cache:'no-store'});if(response.ok)setSettings((await response.json()).data as MailSettingsPublic);}}
 return <><form onSubmit={save}><fieldset disabled={busy} style={{border:0,padding:0,margin:0,minWidth:0}}><h2>Sender settings</h2>
  <label htmlFor="mail-host">SMTP host</label><input id="mail-host" required maxLength={253} value={values.host} onChange={e=>setValues({...values,host:e.target.value})}/>
  <label htmlFor="mail-port">TLS port</label><select id="mail-port" value={values.port} onChange={e=>{const port=Number(e.target.value) as 465|587;setValues({...values,port,tlsMode:port===465?'implicit':'starttls'});}}><option value="587">587 — mandatory STARTTLS</option><option value="465">465 — implicit TLS</option></select>
  <label htmlFor="mail-user">Username</label><input id="mail-user" required maxLength={255} value={values.username} onChange={e=>setValues({...values,username:e.target.value})}/>
  <label htmlFor="mail-address">Sender address</label><input id="mail-address" type="email" required maxLength={255} value={values.senderAddress} onChange={e=>setValues({...values,senderAddress:e.target.value})}/>
  <label htmlFor="mail-name">Sender display name</label><input id="mail-name" required maxLength={100} value={values.senderName} onChange={e=>setValues({...values,senderName:e.target.value})}/>
  <label htmlFor="mail-password">SMTP password / app password</label><input id="mail-password" type="password" autoComplete="new-password" maxLength={1024} value={values.password} onChange={e=>setValues({...values,password:e.target.value,removePassword:false})}/>
  <p>{settings.hasPassword?'An encrypted password is stored. Leave blank to retain it.':'No password stored.'}</p>
  <label htmlFor="mail-remove"><input id="mail-remove" type="checkbox" checked={values.removePassword} onChange={e=>setValues({...values,removePassword:e.target.checked,password:''})}/> Remove stored SMTP password and disable delivery</label>
  <button type="submit" disabled={busy||!settings.keyAvailable}>Save SMTP settings</button>
  <button type="button" disabled={busy||!settings.keyAvailable} onClick={event=>{if(event.currentTarget.form?.reportValidity())void testSmtp();}}>Test SMTP</button>
  <p>Test SMTP saves any edits first, then checks DNS, connection, TLS and authentication. It sends no message and cannot confirm mailbox receipt.</p>
 </fieldset></form><section><h2>Delivery proof</h2><p>{settings.keyAvailable?'Encryption key available.':'Operator encryption key unavailable. Ask the operator to restore it or re-enter the credential after a key change.'} {settings.deliveryConfirmedAt?`Receipt confirmed at ${settings.deliveryConfirmedAt}.`:'Delivery not confirmed.'}</p>
 <button type="button" disabled={busy||!settings.hasPassword||!settings.keyAvailable} onClick={()=>void call('/api/admin/mail/test')}>Send owner test</button>
 <label htmlFor="mail-challenge">Challenge from owner mailbox</label><input id="mail-challenge" disabled={busy} inputMode="text" autoComplete="off" maxLength={12} value={challenge} onChange={e=>setChallenge(e.target.value.toUpperCase())}/>
 <button type="button" disabled={busy||challenge.length!==12} onClick={()=>void confirm()}>Confirm receipt</button><p role="status">{status}</p></section></>;
}
