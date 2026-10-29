'use client';
import {useEffect,useState,useSyncExternalStore,type FormEvent} from 'react';
import Link from 'next/link';
import styles from './AccountForms.module.css';

type Action='sign-in/email'|'sign-up/email'|'sign-out'|'request-password-reset'|'verify-email'|'reset-password';
const subscribe=()=>()=>{};
async function submit(action:Action,body:Record<string,string|boolean>){
 const result=await fetch(`/api/customer-auth/${action}`,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
 return result.ok;
}
export function AccountForms({registration}:{registration:boolean}){
 const [feedback,setFeedback]=useState<{action:Action;text:string}|null>(null);
 const [email,setEmail]=useState(''),[password,setPassword]=useState(''),[name,setName]=useState('');
 const [registrationEmail,setRegistrationEmail]=useState(''),[registrationPassword,setRegistrationPassword]=useState(''),[recoveryEmail,setRecoveryEmail]=useState('');
 const [signedIn,setSignedIn]=useState(false),[checkingSession,setCheckingSession]=useState(true),[sessionError,setSessionError]=useState<'unavailable'|'transient'|null>(null);
 const [busy,setBusy]=useState(false);
 const [adultConfirmed,setAdultConfirmed]=useState(false);
 useEffect(()=>{
  let active=true;
  fetch('/api/customer-auth/get-session',{credentials:'same-origin',cache:'no-store'})
   .then(response=>{if(response.status===404){if(active)setSessionError('unavailable');return null;}if(!response.ok)throw new Error('Session check failed');return response.json();})
   .then(session=>{if(active)setSignedIn(Boolean(session?.user?.id));})
   .catch(()=>{if(active)setSessionError('transient');})
   .finally(()=>{if(active)setCheckingSession(false);});
  return ()=>{active=false;};
 },[]);
 const status=(action:Action)=>feedback?.action===action?<p className={styles.feedback} role="status" aria-live="polite">{feedback.text}</p>:null;
 async function run(event:FormEvent,action:'sign-in/email'|'sign-up/email'|'request-password-reset'){
  event.preventDefault();if(busy||(action==='sign-up/email'&&!adultConfirmed))return;
  const body:Record<string,string|boolean>=action==='sign-up/email'?{email:registrationEmail,password:registrationPassword,name,adultConfirmed}:action==='request-password-reset'?{email:recoveryEmail}:{email,password};
  setBusy(true);setSessionError(null);
  setFeedback({action,text:action==='sign-in/email'?'Signing in…':action==='sign-up/email'?'Creating account…':'Requesting a recovery link…'});
  try{
   const ok=await submit(action,body);
   if(action==='sign-in/email'){
    if(ok){setPassword('');setSignedIn(true);setFeedback({action,text:'Signed in.'});}
    else setFeedback({action,text:'Check your email and password, and verify your address first.'});
   }else{
    if(action==='sign-up/email'&&ok)setRegistrationPassword('');
    setFeedback({action,text:ok?'If this address is eligible, check your email.':action==='request-password-reset'?'Could not request a recovery link right now. Please try again later.':'Account registration is unavailable.'});
   }
  }catch{setFeedback({action,text:'Could not complete this request. Please try again.'});}
  finally{setBusy(false);}
 }
 async function signOut(){
  if(busy)return;setBusy(true);setFeedback({action:'sign-out',text:'Signing out…'});
  try{
   if(await submit('sign-out',{})){setSignedIn(false);setPassword('');setFeedback({action:'sign-out',text:'Signed out.'});}
   else setFeedback({action:'sign-out',text:'Could not sign out. Please try again.'});
  }catch{setFeedback({action:'sign-out',text:'Could not sign out. Please try again.'});}
  finally{setBusy(false);}
 }
 return <div className={`container ${styles.shell}`}>
  <div className={styles.intro}><span className="eyebrow">Your little universe</span><h1>Your account</h1><p>Account access is separate from the staff panel. Shopping and guest requests remain available.</p></div>
  {checkingSession?<p className={styles.feedback} role="status">Checking your session…</p>:sessionError==='unavailable'?<section className={styles.card} aria-label="Account access unavailable">
   <h2>Account access unavailable</h2><p className={styles.feedback} role="status">Customer accounts are unavailable right now. You can still browse and send a guest request.</p>
   <Link className={styles.back} href="/shop">Continue shopping</Link>
  </section>:<>
   {sessionError==='transient'&&<p className={styles.feedback} role="status">Could not check your session. You can try signing in below.</p>}
   {status('sign-out')}
   {signedIn?<section className={styles.card} aria-label="Account overview">
    {status('sign-in/email')}<h2>Welcome back</h2>
    <nav className={styles.links} aria-label="Account navigation"><Link href="/account/profile">Edit profile</Link><Link href="/account/requests">Your requests</Link></nav>
    <button type="button" className={styles.secondary} disabled={busy} onClick={()=>void signOut()}>Sign out</button>
   </section>:<div className={styles.stack}>
    <form className={styles.card} method="post" action="/account" aria-labelledby="sign-in-heading" aria-busy={busy} onSubmit={event=>void run(event,'sign-in/email')}>
     <h2 id="sign-in-heading">Sign in</h2><p>Use your customer email and password.</p>
     <fieldset className={styles.fields} disabled={busy}>
      <div className={styles.field}><label htmlFor="account-email">Email</label><input id="account-email" type="email" required maxLength={255} autoComplete="email" value={email} onChange={event=>setEmail(event.target.value)}/></div>
      <div className={styles.field}><label htmlFor="account-password">Password</label><input id="account-password" type="password" required minLength={12} maxLength={128} autoComplete="current-password" value={password} onChange={event=>setPassword(event.target.value)}/></div>
      <div className={styles.actions}><button type="submit">Sign in</button><a href="#account-recovery">Forgot your password?</a></div>
     </fieldset>{status('sign-in/email')}
    </form>
    {registration?<form className={styles.card} method="post" action="/account" aria-labelledby="registration-heading" aria-busy={busy} onSubmit={event=>void run(event,'sign-up/email')}>
     <h2 id="registration-heading">Create an account</h2><p>Verify your email before signing in.</p>
     <p>We require your name, email and password to create your account. We use your email for verification and recovery, and session and security data to keep account access secure. You can add optional profile details later. No marketing messages are sent for creating an account. Read our <Link href="/policies/privacy">Privacy policy</Link> for retention, contact and account closure details.</p>
     <fieldset className={styles.fields} disabled={busy}>
      <div className={styles.field}><label htmlFor="account-name">Name</label><input id="account-name" autoComplete="name" value={name} onChange={event=>setName(event.target.value)} maxLength={100} required/></div>
      <div className={styles.field}><label htmlFor="registration-email">Email</label><input id="registration-email" type="email" value={registrationEmail} onChange={event=>setRegistrationEmail(event.target.value)} maxLength={255} autoComplete="email" required/></div>
      <div className={styles.field}><label htmlFor="registration-password">Password</label><input id="registration-password" type="password" value={registrationPassword} onChange={event=>setRegistrationPassword(event.target.value)} minLength={12} maxLength={128} autoComplete="new-password" aria-describedby="registration-password-help" required/><small id="registration-password-help">Use 12–128 characters for your password.</small></div>
      <label className={styles.declaration}><input type="checkbox" required checked={adultConfirmed} onChange={event=>setAdultConfirmed(event.target.checked)}/>I am 18 or over</label>
      <button type="submit">Create account</button>
     </fieldset>{status('sign-up/email')}
    </form>:<p className={styles.note}>Registration is not available yet. You can still browse and send a guest request.</p>}
    <form id="account-recovery" className={styles.card} method="post" action="/account" aria-labelledby="recovery-heading" aria-busy={busy} onSubmit={event=>void run(event,'request-password-reset')}>
     <h2 id="recovery-heading">Request a recovery link</h2><p>Enter your customer email. If it is eligible, we will email a password-reset link.</p>
     <fieldset className={styles.fields} disabled={busy}>
      <div className={styles.field}><label htmlFor="recovery-email">Email</label><input id="recovery-email" type="email" value={recoveryEmail} onChange={event=>setRecoveryEmail(event.target.value)} maxLength={255} autoComplete="email" required/></div>
      <button type="submit" className={styles.secondary}>Send recovery link</button>
     </fieldset>{status('request-password-reset')}
    </form>
   </div>}
  </>}
 </div>;
}
export function TokenForm({action,token}:{action:'verify-email'|'reset-password';token:string}){
 const [message,setMessage]=useState(''),[password,setPassword]=useState(''),[busy,setBusy]=useState(false);
 const hydrated=useSyncExternalStore(subscribe,()=>true,()=>false);
 const verify=action==='verify-email';
 async function run(event:FormEvent){
  event.preventDefault();if(busy||!hydrated)return;setBusy(true);setMessage(verify?'Verifying email…':'Updating password…');
  try{
   const ok=await submit(action,{token,...(verify?{}:{newPassword:password})});
   if(ok)setPassword('');
   setMessage(ok?verify?'Email verified. You can now sign in.':'Password updated. Sign in again.':'This link is invalid or expired.');
  }catch{setMessage('Could not complete this request. Please try again.');}
  finally{setBusy(false);}
 }
 return <div className={`container ${styles.shell}`}>
  <div className={styles.intro}><span className="eyebrow">Account access</span><h1>{verify?'Verify your email':'Reset password'}</h1><p>{verify?'Confirm your customer email using the link we sent you.':'Open the recovery link from your email to choose a new password.'}</p></div>
  <form className={styles.card} method="post" action="/account" onSubmit={event=>void run(event)} aria-busy={busy}>
   <fieldset className={styles.fields} disabled={busy||!hydrated}>
    {!verify&&<div className={styles.field}><label htmlFor="new-password">New password</label><input id="new-password" type="password" autoComplete="new-password" aria-describedby="new-password-help" value={password} minLength={12} maxLength={128} onChange={event=>setPassword(event.target.value)} required/><small id="new-password-help">Use 12–128 characters. After resetting, sign in again.</small></div>}
    <button type="submit" disabled={busy||!hydrated}>{verify?'Verify email':'Set new password'}</button>
   </fieldset><p className={message?styles.feedback:undefined} role="status" aria-live="polite">{message}</p>
  </form><Link className={styles.back} href="/account">Back to account</Link>
 </div>;
}
