'use client';
import {useState,type FormEvent} from 'react';
import type {ProductInput,ProductVariantInput} from '../types';
import {parseProductInput} from '../validation';
import {ServiceError} from '../../../lib/errors';
import {ImageUploader,type MediaItem} from './ImageUploader';
type Option={id:string;name:string};
const blankVariant=():ProductVariantInput=>({sku:'',priceMinor:null,mode:'READY_STOCK',leadTime:null,shippingWeightGrams:null});
const blank=():ProductInput=>({name:'',slug:'',description:'',materials:'',care:'',status:'DRAFT',categoryIds:[],collectionIds:[],mediaIds:[],variants:[blankVariant()]});
type Props={initial?:ProductInput;initialMedia?:MediaItem[];version?:number;categories:Option[];collections:Option[]};
export function ProductEditor({initial,initialMedia=[],version,categories,collections}:Props){
 const [value,setValue]=useState<ProductInput>(initial??blank());const [mediaInfo,setMediaInfo]=useState<MediaItem[]>(initialMedia);const [revision,setRevision]=useState(version);const [errors,setErrors]=useState<Record<string,string>>({});const [message,setMessage]=useState('');const [pending,setPending]=useState(false);const [preview,setPreview]=useState(false);
 const editable=value.status!=='ARCHIVED';
 function change<K extends keyof ProductInput>(field:K,fieldValue:ProductInput[K]){setValue(v=>({...v,[field]:fieldValue}));}
 function variantChange(index:number,patch:Partial<ProductVariantInput>){setValue(v=>({...v,variants:v.variants.map((item,i)=>i===index?{...item,...patch}:item)}));}
 async function send(action?:'PUBLISH'|'ARCHIVE'){
  setErrors({});setMessage('');let payload:unknown;
  if(action){payload={action,version:revision};}else {try{payload=parseProductInput(value);}catch(e){if(e instanceof ServiceError){setErrors(e.fieldErrors??{form:e.message});return;}throw e;}}
  setPending(true);
  try{
   const response=await fetch(value.id?`/api/admin/products/${value.id}`:'/api/admin/products',{method:value.id?'PATCH':'POST',headers:{'content-type':'application/json'},body:JSON.stringify(value.id&&!action?{...(payload as ProductInput),version:revision}:payload)});
   const result=await response.json();
   if(!response.ok){setErrors(result.error?.fieldErrors??{form:result.error?.message??'Unable to save.'});return;}
   const next=result.data as {id:string;version:number};setRevision(next.version);
   setValue(v=>({...v,id:next.id,status:action==='PUBLISH'?'PUBLISHED':action==='ARCHIVE'?'ARCHIVED':v.status}));
   let refreshed=false;
   try{
    const detailResponse=await fetch(`/api/admin/products/${next.id}`,{cache:'no-store'});
    if(detailResponse.ok){const detail=(await detailResponse.json()).data as ProductInput&{mediaInfo:MediaItem[]};setMediaInfo(detail.mediaInfo);setValue({id:next.id,name:detail.name,slug:detail.slug,description:detail.description??'',materials:detail.materials??'',care:detail.care??'',status:detail.status,categoryIds:detail.categoryIds,collectionIds:detail.collectionIds,mediaIds:detail.mediaIds,variants:detail.variants.map(item=>({id:item.id,sku:item.sku,mode:item.mode,priceMinor:item.priceMinor,leadTime:item.leadTime,shippingWeightGrams:item.shippingWeightGrams}))});refreshed=true;}
   }catch{/* Mutation already committed; never prompt a repeat submission. */}
   setMessage(refreshed?(action==='PUBLISH'?'Product published.':action==='ARCHIVE'?'Product archived.':value.status==='PUBLISHED'?'Published changes saved.':'Draft saved.'):'Saved. Reload before editing again.');
      if(!value.id)window.history.replaceState(window.history.state,'',`/admin/products/${next.id}`);
  }catch{setErrors({form:'Connection failed. Your edits remain here; retry when connected.'});}finally{setPending(false);}
 }
 function handleSubmit(event:FormEvent<HTMLFormElement>){event.preventDefault();void send();}
 return <main className="cc-catalog-editor"><h1>{value.id?'Edit product':'New product'}</h1><p>Prices are INR minor units (paise). Stock and capacity are managed separately in Inventory.</p>
 {Object.keys(errors).length>0&&<div role="alert" tabIndex={-1} aria-live="assertive"><strong>Check the product fields:</strong><ul>{Object.entries(errors).map(([field,text])=><li key={field}>{field==='name'?'Product name':field}: {text}</li>)}</ul></div>}
 {message&&<p role="status">{message}</p>}
 <form noValidate onSubmit={handleSubmit}>
 <label>Product name<input value={value.name} disabled={!editable} onChange={e=>change('name',e.target.value)} aria-invalid={!!errors.name}/></label>
 <label>Slug<input value={value.slug} disabled={!editable} onChange={e=>change('slug',e.target.value)} aria-invalid={!!errors.slug}/></label>
 <label>Description<textarea value={value.description} disabled={!editable} onChange={e=>change('description',e.target.value)}/></label>
 <label>Materials / ingredients<textarea value={value.materials} disabled={!editable} onChange={e=>change('materials',e.target.value)}/></label>
 <label>Care instructions<textarea value={value.care} disabled={!editable} onChange={e=>change('care',e.target.value)}/></label>
 <fieldset><legend>Categories</legend>{categories.length?categories.map(option=><label key={option.id}><input type="checkbox" checked={value.categoryIds.includes(option.id)} disabled={!editable} onChange={e=>change('categoryIds',e.target.checked?[...value.categoryIds,option.id]:value.categoryIds.filter(id=>id!==option.id))}/>{option.name}</label>):<p>No categories created yet.</p>}</fieldset>
 <fieldset><legend>Collections</legend>{collections.length?collections.map(option=><label key={option.id}><input type="checkbox" checked={value.collectionIds.includes(option.id)} disabled={!editable} onChange={e=>change('collectionIds',e.target.checked?[...value.collectionIds,option.id]:value.collectionIds.filter(id=>id!==option.id))}/>{option.name}</label>):<p>No collections created yet.</p>}</fieldset>
 <ImageUploader productId={value.id} version={revision} initial={mediaInfo} disabled={!editable||pending} onSaved={(ids,next,media)=>{setRevision(next);setMediaInfo(media);change('mediaIds',ids);}}/>
 <section><h2>Variants</h2>{value.variants.map((variant,index)=><fieldset key={variant.id??`new-${index}`}><legend>Variant {index+1}</legend><label>SKU {index+1}<input value={variant.sku} disabled={!editable} onChange={e=>variantChange(index,{sku:e.target.value})} aria-invalid={!!errors[`variants.${index}.sku`]}/></label><label>Fulfillment mode {index+1}<select value={variant.mode} disabled={!editable} onChange={e=>variantChange(index,{mode:e.target.value as ProductVariantInput['mode'],leadTime:e.target.value==='READY_STOCK'?null:variant.leadTime})}><option value="READY_STOCK">Ready stock</option><option value="MADE_TO_ORDER">Made to order</option><option value="SOURCED_ON_REQUEST">Sourced on request</option></select></label><label>Price in paise {index+1}<input type="number" min="0" step="1" value={variant.priceMinor??''} disabled={!editable} onChange={e=>variantChange(index,{priceMinor:e.target.value===''?null:Number(e.target.value)})}/></label><label>Lead time {index+1}<input value={variant.leadTime??''} disabled={!editable||variant.mode==='READY_STOCK'} onChange={e=>variantChange(index,{leadTime:e.target.value||null})}/></label><label>Shipping weight in grams {index+1}<input type="number" min="0" step="1" value={variant.shippingWeightGrams??''} disabled={!editable} onChange={e=>variantChange(index,{shippingWeightGrams:e.target.value===''?null:Number(e.target.value)})}/></label>{!variant.id&&value.variants.length>1&&<button type="button" disabled={pending} onClick={()=>change('variants',value.variants.filter((_,i)=>i!==index))}>Remove variant {index+1}</button>}</fieldset>)}</section>
 {editable&&<><button type="button" onClick={()=>change('variants',[...value.variants,blankVariant()])}>Add variant</button>{value.status==='PUBLISHED'&&<p>Changes to this published product are visible immediately when saved.</p>}<button type="submit" disabled={pending}>{pending?'Saving…':value.status==='PUBLISHED'?'Save published changes':'Save draft'}</button></>}
 </form>
 <button type="button" onClick={()=>setPreview(v=>!v)}>{preview?'Hide preview':'Preview'}</button>
 {preview&&<section aria-label="Product preview"><h2>{value.name||'Untitled product'}</h2><p>{value.description||'No description provided.'}</p><p>{value.status==='PUBLISHED'?'Images are not rendered in this editor preview; view the public product page for published images.':'No public image preview is available until publication; draft images remain private.'}</p><ul>{value.variants.map((variant,i)=><li key={i}>{variant.sku||'Unnamed variant'} — {variant.mode} — {variant.priceMinor===null?'Price pending':`${variant.priceMinor} paise`}</li>)}</ul></section>}
 {value.id&&value.status==='DRAFT'&&<button type="button" disabled={pending} onClick={()=>void send('PUBLISH')}>Publish</button>}
 {value.id&&value.status!=='ARCHIVED'&&<button type="button" disabled={pending} onClick={()=>void send('ARCHIVE')}>Archive</button>}
 </main>;
}
