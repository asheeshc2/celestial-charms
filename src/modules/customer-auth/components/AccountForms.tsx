'use client';
import { useEffect, useState, type FormEvent } from 'react';
import Link from 'next/link';
type Action = 'sign-in/email' | 'sign-up/email' | 'sign-out' | 'request-password-reset' | 'verify-email' | 'reset-password';
async function submit(action: Action, body: Record<string, string>) {
  const result = await fetch(`/api/customer-auth/${action}`, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return result.ok;
}
export function AccountForms({ registration }: { registration: boolean }) {
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [registrationEmail, setRegistrationEmail] = useState('');
  const [registrationPassword, setRegistrationPassword] = useState('');
  const [recoveryEmail, setRecoveryEmail] = useState('');
  const [signedIn, setSignedIn] = useState(false);
  const [checkingSession, setCheckingSession] = useState(true);
  useEffect(() => {
    let active = true;
    fetch('/api/customer-auth/get-session', { credentials: 'same-origin', cache: 'no-store' })
      .then(response => response.ok ? response.json() : null)
      .then(session => { if (active) setSignedIn(Boolean(session?.user?.id)); })
      .catch(() => { if (active) setSignedIn(false); })
      .finally(() => { if (active) setCheckingSession(false); });
    return () => { active = false; };
  }, []);
  async function run(event: FormEvent, action: 'sign-in/email' | 'sign-up/email' | 'request-password-reset') {
    event.preventDefault();
    const body: Record<string, string> = action === 'sign-up/email' ? { email: registrationEmail, password: registrationPassword, name }
      : action === 'request-password-reset' ? { email: recoveryEmail } : { email, password };
    const ok = await submit(action, body);
    if (action === 'sign-in/email') {
      setPassword('');
      if (ok) { setSignedIn(true); setMessage('Signed in.'); return; }
      setMessage('Check your email and password, and verify your address first.');
    } else {
      if (action === 'sign-up/email') setRegistrationPassword('');
      setMessage(action === 'request-password-reset' || ok ? 'If this address is eligible, check your email.' : 'Account registration is unavailable.');
    }
  }
  return <div className="container" style={{ maxWidth: 680, padding: '3rem 1rem' }}>
    <h1>Your account</h1><p>Account access is separate from the staff panel. Shopping and guest requests remain available.</p>
    {!checkingSession && (signedIn ? <><nav aria-label="Account navigation"><Link href="/account/profile">Edit profile</Link> · <Link href="/account/requests">Your requests</Link></nav><button type="button" onClick={async () => {
      if (await submit('sign-out', {})) { setSignedIn(false); setPassword(''); setMessage('Signed out.'); }
      else setMessage('Could not sign out. Please try again.');
    }}>Sign out</button></> : <>
      <form onSubmit={e => run(e, 'sign-in/email')}><h2>Sign in</h2>
        <label htmlFor="account-email">Email</label><input id="account-email" type="email" required maxLength={255} autoComplete="email" value={email} onChange={e => setEmail(e.target.value)} />
        <label htmlFor="account-password">Password</label><input id="account-password" type="password" required minLength={12} maxLength={128} autoComplete="current-password" value={password} onChange={e => setPassword(e.target.value)} />
        <button type="submit">Sign in</button></form><Link href="/account/reset">Reset password</Link>
      {registration ? <form onSubmit={e => run(e, 'sign-up/email')}><h2>Create an account</h2>
        <label htmlFor="account-name">Name</label><input id="account-name" value={name} onChange={e => setName(e.target.value)} maxLength={100} required />
        <label htmlFor="registration-email">Email</label><input id="registration-email" type="email" value={registrationEmail} onChange={e => setRegistrationEmail(e.target.value)} maxLength={255} autoComplete="email" required />
        <label htmlFor="registration-password">Password</label><input id="registration-password" type="password" value={registrationPassword} onChange={e => setRegistrationPassword(e.target.value)} minLength={12} maxLength={128} autoComplete="new-password" required />
        <button type="submit">Create account</button></form> : <p>Registration is not available yet.</p>}
      <form onSubmit={e => run(e, 'request-password-reset')}><h2>Request a recovery link</h2>
        <label htmlFor="recovery-email">Email</label><input id="recovery-email" type="email" value={recoveryEmail} onChange={e => setRecoveryEmail(e.target.value)} maxLength={255} autoComplete="email" required />
        <button type="submit">Send recovery link</button></form>
    </>)}<p role="status" aria-live="polite">{message}</p></div>;
}
export function TokenForm({action,token}:{action:'verify-email'|'reset-password';token:string}){const [message,setMessage]=useState('');const [password,setPassword]=useState('');const verify=action==='verify-email';return <div className="container" style={{maxWidth:680,padding:'3rem 1rem'}}><h1>{verify?'Verify your email':'Reset password'}</h1><form onSubmit={async e=>{e.preventDefault();const ok=await submit(action,{token,...(verify?{}:{newPassword:password})});setMessage(ok?verify?'Email verified. You can now sign in.':'Password updated. Sign in again.':'This link is invalid or expired.');}}>{!verify&&<><label htmlFor="new-password">New password</label><input id="new-password" type="password" value={password} minLength={12} maxLength={128} onChange={e=>setPassword(e.target.value)} required/></>}<button type="submit">{verify?'Verify email':'Set new password'}</button></form><p role="status" aria-live="polite">{message}</p><Link href="/account">Back to account</Link></div>}
