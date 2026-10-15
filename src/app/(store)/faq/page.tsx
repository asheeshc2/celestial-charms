import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {getAuthRuntime} from '../../../modules/auth/runtime';
import {getPublishedContent} from '../../../modules/content/queries';
import {renderSafeMarkdown} from '../../../modules/content/validation';
export const dynamic='force-dynamic';
export async function generateMetadata():Promise<Metadata>{const row=await getPublishedContent(getAuthRuntime().db,'faq');return row?{title:`${row.title} | Celestial Charms`,alternates:{canonical:'/faq'}}:{robots:{index:false}};}
export default async function FaqPage(){const row=await getPublishedContent(getAuthRuntime().db,'faq');if(!row)notFound();return <main id="main" className="container"><h1>{row.title}</h1><div dangerouslySetInnerHTML={{__html:renderSafeMarkdown(row.markdown)}}/></main>;}
