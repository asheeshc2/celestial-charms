import {ServiceError} from '../../lib/errors';
import {CONTENT_SLUGS,POLICY_SLUGS,type ContentInput,type SettingsInput} from './types';
const bad=(field:string):never=>{throw new ServiceError('VALIDATION','Check the submitted fields.',{[field]:'Invalid value.'});};
export function parseSettings(input:SettingsInput):SettingsInput{
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['brandName','contactEmail'].includes(k)))bad('settings');
 if(typeof input.brandName!=='string'||!input.brandName.trim()||input.brandName.length>100)bad('brandName');
 if(input.contactEmail!==null&&(typeof input.contactEmail!=='string'||input.contactEmail.length>254||!/^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(input.contactEmail)))bad('contactEmail');
 return {brandName:input.brandName.trim(),contactEmail:input.contactEmail};
}
export function parseContent(input:ContentInput):ContentInput{
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!['slug','title','markdown','status','policyVersion'].includes(k)))bad('content');
 if(typeof input.slug!=='string'||!CONTENT_SLUGS.includes(input.slug as never))bad('slug');
 if(typeof input.title!=='string'||!input.title.trim()||input.title.length>255)bad('title');
 if(typeof input.markdown!=='string'||Buffer.byteLength(input.markdown,'utf8')>50000||input.status==='PUBLISHED'&&!input.markdown.trim())bad('markdown');
 if(!['DRAFT','PUBLISHED','ARCHIVED'].includes(input.status))bad('status');
 if(input.policyVersion!==undefined&&(typeof input.policyVersion!=='string'||! /^[A-Za-z0-9._-]{1,64}$/.test(input.policyVersion)))bad('policyVersion');
 if(input.status==='PUBLISHED'&&POLICY_SLUGS.includes(input.slug as never)&&!input.policyVersion)bad('policyVersion');
 return {...input,title:input.title.trim()};
}
const escape=(s:string)=>s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&#39;');
// Escape before applying a small allowlist of Markdown syntax; never accept raw HTML.
export function renderSafeMarkdown(markdown:string):string{
 return markdown.split(/\r?\n/).map(line=>{
  let safe=escape(line);
  safe=safe.replace(/\[([^\]\n]{1,200})\]\(([^\s)]+)\)/g,(whole,label,href)=>{
   try{const url=new URL(href);if(!['https:','http:'].includes(url.protocol))return label;return `<a href="${escape(url.href)}" rel="noopener noreferrer">${label}</a>`;}catch{return label;}
  });
  safe=safe.replace(/\*\*([^*\n]+)\*\*/g,'<strong>$1</strong>').replace(/\*([^*\n]+)\*/g,'<em>$1</em>');
  if(safe.startsWith('### '))return `<h3>${safe.slice(4)}</h3>`;
  if(safe.startsWith('## '))return `<h2>${safe.slice(3)}</h2>`;
  if(safe.startsWith('# '))return `<h2>${safe.slice(2)}</h2>`;
  return safe?`<p>${safe}</p>`:'';
 }).join('\n');
}
