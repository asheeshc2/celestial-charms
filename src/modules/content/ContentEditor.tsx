'use client';
import {useState,type FormEvent} from 'react';
import {CONTENT_SLUGS,POLICY_SLUGS} from './types';
type Entry={slug:string;title:string;markdown:string;status:string;version:string};
export function ContentEditor({initial}:{initial:Entry[]}){
 const [entries,setEntries]=useState(initial),[slug,setSlug]=useState<string>(CONTENT_SLUGS[0]),[title,setTitle]=useState(()=>initial.find(entry=>entry.slug===CONTENT_SLUGS[0])?.title??''),[markdown,setMarkdown]=useState(()=>initial.find(entry=>entry.slug===CONTENT_SLUGS[0])?.markdown??''),[policyVersion,setPolicyVersion]=useState(''),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 const row=entries.find(entry=>entry.slug===slug);const isPolicy=POLICY_SLUGS.includes(slug as never);
 function select(next:string){setSlug(next);reset(next);}
 function reset(next=slug){const value=entries.find(entry=>entry.slug===next);setTitle(value?.title??'');setMarkdown(value?.markdown??'');setPolicyVersion('');setMessage('');}
 async function save(event:FormEvent,status:'DRAFT'|'PUBLISHED'|'ARCHIVED'){
  event.preventDefault();setBusy(true);setMessage('');try{
   const response=await fetch('/api/admin/content',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({slug,title,markdown,status,...(isPolicy&&status==='PUBLISHED'?{policyVersion}:{}),expectedVersion:row?.version??null})});
   const json=await response.json();if(!response.ok){setMessage(json.error?.message??'Unable to save content.');return;}
   setEntries(previous=>[...previous.filter(entry=>entry.slug!==slug),{slug,title,markdown,status,version:json.data.version}]);setPolicyVersion('');setMessage(`Saved ${status.toLowerCase()} content.`);
  }catch{setMessage('Unable to save content.');}finally{setBusy(false);}
 }
 return <form onSubmit={e=>save(e,'DRAFT')}><h1>Content pages</h1><p>Write only merchant-approved text. Drafts are private. Publishing a policy requires an explicit new acknowledgement version.</p><label htmlFor="contentPage">Page</label><select id="contentPage" value={slug} disabled={busy} onChange={e=>select(e.target.value)}>{CONTENT_SLUGS.map(item=><option key={item} value={item}>{item}</option>)}</select><p>Status: {row?.status??'Not created'}</p><label htmlFor="contentTitle">Title</label><input id="contentTitle" required maxLength={255} value={title} onChange={e=>setTitle(e.target.value)}/><label htmlFor="contentMarkdown">Content (Markdown)</label><textarea id="contentMarkdown" rows={12} maxLength={50000} value={markdown} onChange={e=>setMarkdown(e.target.value)}/>{isPolicy&&<><label htmlFor="policyVersion">New approved policy version (required to publish)</label><input id="policyVersion" value={policyVersion} onChange={e=>setPolicyVersion(e.target.value)} maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9._-]*"/></>}<div><button type="button" disabled={busy} onClick={()=>reset()}>Reset changes</button> <button type="submit" disabled={busy||row?.status==='ARCHIVED'}>Save draft</button> <button type="button" disabled={busy||row?.status==='ARCHIVED'||(isPolicy&&!policyVersion)} onClick={e=>save(e,'PUBLISHED')}>Publish</button> {row&&row.status!=='ARCHIVED'&&<button type="button" disabled={busy} onClick={e=>save(e,'ARCHIVED')}>Archive</button>}</div><p role="status">{message}</p></form>;
}
