 'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
export function LogoutButton(){
 const router=useRouter();
 const [error,setError]=useState(''),[pending,setPending]=useState(false);
 async function logout(){setPending(true);setError('');try{const response=await fetch('/api/auth/sign-out',{method:'POST',credentials:'same-origin',cache:'no-store',headers:{'content-type':'application/json'},body:'{}'});if(!response.ok)throw new Error();router.replace('/admin/login');router.refresh();}catch{setError('Unable to sign out. Please try again.');setPending(false);}}
 return <div><button onClick={logout} disabled={pending}>Sign out</button><p role="alert">{error}</p></div>;
}
