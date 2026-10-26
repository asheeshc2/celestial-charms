'use client';
import {useState,type FormEvent} from 'react';
import type {MailSettingsPublic} from '../../../modules/mail/service';
import styles from './MailSettingsForm.module.css';
type Values=Pick<MailSettingsPublic,'host'|'port'|'tlsMode'|'username'|'senderAddress'|'senderName'>&{password:string;removePassword:boolean};
type Step='settings'|'test'|'confirm';
export function MailSettingsForm({initial}:{initial:MailSettingsPublic}){
 const [settings,setSettings]=useState(initial);
 const [values,setValues]=useState<Values>({host:initial.host,port:initial.port,tlsMode:initial.tlsMode,username:initial.username,senderAddress:initial.senderAddress,senderName:initial.senderName,password:'',removePassword:false});
 const [challenge,setChallenge]=useState(''),[status,setStatus]=useState(''),[busy,setBusy]=useState(false);
 const [step,setStep]=useState<Step>('settings');
 const changed=values.password!==''||values.removePassword||(['host','port','tlsMode','username','senderAddress','senderName'] as const).some(key=>values[key]!==settings[key]);
 const feedback=(area:Step)=>step===area&&status?<p className={styles.feedback} role="status" aria-live="polite">{status}</p>:null;
 function edit(next:Values){setValues(next);setStatus('');}
 function applySaved(saved:MailSettingsPublic){
  setSettings(saved);
  setValues({host:saved.host,port:saved.port,tlsMode:saved.tlsMode,username:saved.username,senderAddress:saved.senderAddress,senderName:saved.senderName,password:'',removePassword:false});
 }
 const sendFailure='Could not complete the test email send. Delivery is uncertain; check your OWNER login mailbox, including spam, before retrying. A successful connection check does not prove delivery.';
 async function call(path:string,body?:unknown){
  if(busy)return;
  const area:Step=path.endsWith('/test')?'test':path.endsWith('/confirm')?'confirm':'settings';
  if(area!=='settings'&&changed)return;
  setBusy(true);setStep(area);setStatus(area==='test'?'Sending the test email…':area==='confirm'?'Confirming receipt…':'Saving sender settings…');
  let confirmed=false;
  try{
   const response=await fetch(path,{method:'POST',headers:body===undefined?undefined:{'content-type':'application/json'},body:body===undefined?undefined:JSON.stringify(body)});
   const result=await response.json();
   if(!response.ok){setStatus(area==='test'?sendFailure:result.error?.code==='CONFIGURATION'?'This mail action could not be completed. Review the saved settings and try again.':result.error?.message??'Mail action failed. Please try again.');return;}
   if(area==='settings'){
    const saved=result.data as MailSettingsPublic;applySaved(saved);
    setStatus(saved.deliveryConfirmedAt?'SMTP settings saved. Delivery proof remains confirmed.':'SMTP settings saved. Delivery is not confirmed; complete the test email and receipt steps below.');
   }else if(area==='test')setStatus('Test email submitted. Check your OWNER login mailbox, including spam, for its 12-character confirmation code. Mailbox receipt is not confirmed until you enter the code.');
   else{
    confirmed=true;setChallenge('');
    const refreshed=await fetch('/api/admin/mail',{cache:'no-store'});
    if(!refreshed.ok){setStatus('Receipt confirmation succeeded, but the latest settings could not be loaded. Refresh this page to see current delivery status. Signup remains disabled.');return;}
    const current=(await refreshed.json()).data as MailSettingsPublic;
    applySaved(current);
    setStatus(current.version===settings.version&&current.deliveryConfirmedAt?'Receipt confirmed. Signup remains disabled.':'The saved configuration or delivery status changed after receipt confirmation. The latest saved settings are now shown; review them before continuing. Signup remains disabled.');
   }
  }catch{setStatus(confirmed?'Receipt confirmation succeeded, but the latest settings could not be loaded. Refresh this page to see current delivery status. Signup remains disabled.':area==='test'?sendFailure:'Mail action failed. Please try again.');}
  finally{setBusy(false);}
 }
 async function save(event:FormEvent){event.preventDefault();await call('/api/admin/mail',{...values,expectedVersion:settings.version});}
 async function testSmtp(){
  if(busy||!settings.keyAvailable)return;
  setBusy(true);setStep('settings');setStatus('Checking the saved SMTP connection… No message will be sent.');
  try{
   let version=settings.version;
   if(changed){
    const saved=await fetch('/api/admin/mail',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({...values,expectedVersion:settings.version})});
    const result=await saved.json();
    if(!saved.ok){setStatus(result.error?.message??'SMTP settings could not be saved.');return;}
    const canonical=result.data as MailSettingsPublic;applySaved(canonical);version=canonical.version;
   }
   const response=await fetch('/api/admin/mail/check',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({expectedVersion:version})});
   const result=await response.json();
   if(!response.ok){setStatus(response.status===409?'SMTP settings changed in another tab. Refresh the page before checking again.':result.error?.code==='CONFIGURATION'?'SMTP connection check could not complete. No message sent.':result.error?.message??'SMTP connection check failed.');return;}
   if(result.data?.verified){setStatus('SMTP connection and authentication verified. No message sent; mailbox receipt not confirmed by this check.');return;}
   const labels:Record<string,string>={DNS:'DNS lookup',CONNECT:'Connection',TLS:'TLS',AUTH:'Authentication',UNKNOWN:'SMTP'};
   setStatus(`${labels[result.data?.category]??labels.UNKNOWN} check failed. No message sent; mailbox receipt not confirmed by this check.`);
  }catch{setStatus('SMTP connection check failed. No message sent.');}
  finally{setBusy(false);}
 }
 return <div className={styles.workflow}>
  <section className={styles.step} aria-labelledby="mail-settings-heading">
   <h2 id="mail-settings-heading">1. Sender &amp; connection</h2>
   <p>Configure the SMTP service used to send account email. Saving settings alone does not prove delivery.</p>
   <form className={styles.settingsForm} method="post" action="/admin/mail" onSubmit={event=>void save(event)} aria-busy={busy}>
    <fieldset className={styles.fields} disabled={busy}>
     <div className={styles.grid}>
      <label htmlFor="mail-host">SMTP host<input id="mail-host" required maxLength={253} value={values.host} onChange={event=>edit({...values,host:event.target.value})}/></label>
      <label htmlFor="mail-port">TLS port<select id="mail-port" value={values.port} onChange={event=>{const port=Number(event.target.value) as 465|587;edit({...values,port,tlsMode:port===465?'implicit':'starttls'});}}><option value="587">587 — mandatory STARTTLS</option><option value="465">465 — implicit TLS</option></select></label>
      <label htmlFor="mail-user">Username<input id="mail-user" required maxLength={255} value={values.username} onChange={event=>edit({...values,username:event.target.value})}/></label>
      <label htmlFor="mail-address">Sender address<input id="mail-address" type="email" aria-describedby="mail-sender-help" required maxLength={255} value={values.senderAddress} onChange={event=>edit({...values,senderAddress:event.target.value})}/></label>
      <label htmlFor="mail-name">Sender display name<input id="mail-name" required maxLength={100} value={values.senderName} onChange={event=>edit({...values,senderName:event.target.value})}/></label>
      <label htmlFor="mail-password">SMTP password / app password<input id="mail-password" type="password" autoComplete="new-password" aria-describedby="mail-password-help" maxLength={1024} value={values.password} onChange={event=>edit({...values,password:event.target.value,removePassword:false})}/></label>
     </div>
     <p id="mail-sender-help" className={styles.helper}>The sender address is the email’s From address, not the recipient of the owner test.</p>
     <p id="mail-password-help" className={styles.helper}>{settings.hasPassword?'An encrypted password is stored. Leave blank to retain it.':'No password stored.'} Stored passwords are never displayed.</p>
     <label className={styles.remove} htmlFor="mail-remove"><input id="mail-remove" type="checkbox" checked={values.removePassword} onChange={event=>edit({...values,removePassword:event.target.checked,password:''})}/> Remove stored SMTP password and disable delivery</label>
     <div className={styles.actions}><button type="submit" disabled={busy||!settings.keyAvailable}>Save SMTP settings</button><button type="button" className={styles.secondary} disabled={busy||!settings.keyAvailable} onClick={event=>{if(event.currentTarget.form?.reportValidity())void testSmtp();}}>Test SMTP</button></div>
     <p className={styles.helper}>Test SMTP saves any edits first, then checks DNS, connection, TLS and authentication. It sends no message and cannot confirm mailbox receipt. An unchanged save retains existing delivery proof.</p>
    </fieldset>
   </form>{feedback('settings')}
   <p className={styles.readiness}>{settings.keyAvailable?'Encryption key available.':'Operator encryption key unavailable. Ask the operator to restore it or re-enter the credential after a key change.'}</p>
  </section>
  <div className={styles.deliveryGrid}>
   <section className={styles.step} aria-labelledby="mail-test-heading">
    <h2 id="mail-test-heading">2. Send a test email</h2>
    <p>The test goes to your <strong>OWNER login mailbox</strong>, not the SMTP sender address above. Check that mailbox, including spam, for the confirmation code.</p>
    <p className={styles.helper}>This uses saved sender settings. Connection authentication alone does not prove that an email arrived.</p>
    {changed&&<p className={styles.warning}>Save your edits before sending a test email or confirming receipt.</p>}
    <button type="button" disabled={busy||changed||!settings.hasPassword||!settings.keyAvailable} onClick={()=>void call('/api/admin/mail/test')}>Send owner test</button>
    {feedback('test')}
   </section>
   <section className={styles.step} aria-labelledby="mail-confirm-heading">
    <h2 id="mail-confirm-heading">3. Confirm receipt</h2>
    <p className={styles.readiness}>{settings.deliveryConfirmedAt?`Receipt confirmed at ${settings.deliveryConfirmedAt}.`:'Delivery not confirmed.'}</p>
    <div className={styles.codeField}><label htmlFor="mail-challenge">12-character confirmation code</label><input id="mail-challenge" type="text" disabled={busy} inputMode="text" autoComplete="off" aria-describedby="mail-code-help" maxLength={12} value={challenge} onChange={event=>setChallenge(event.target.value.toUpperCase())}/><p id="mail-code-help" className={styles.helper}>Enter the code received in the test email, not an email address. Codes expire; use the code from a current test email.</p></div>
    <button type="button" disabled={busy||changed||challenge.length!==12} onClick={()=>void call('/api/admin/mail/confirm',{challenge})}>Confirm receipt</button>
    {feedback('confirm')}
    <p className={styles.helper}>Receipt confirmation does not enable public signup.</p>
   </section>
  </div>
 </div>;
}
