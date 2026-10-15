import type {Metadata} from 'next';
import {notFound} from 'next/navigation';
import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {getPublishedContent} from '../../../../modules/content/queries';
import {POLICY_SLUGS} from '../../../../modules/content/types';
import {renderSafeMarkdown} from '../../../../modules/content/validation';
export const dynamic='force-dynamic';
type Props={params:Promise<{slug:string}>};
export async function generateMetadata({params}:Props):Promise<Metadata>{const {slug}=await params;const row=POLICY_SLUGS.includes(slug as never)?await getPublishedContent(getAuthRuntime().db,slug):null;return row?{title:`${row.title} | Celestial Charms`,alternates:{canonical:`/policies/${slug}`}}:{title:'Policy unavailable',robots:{index:false,follow:false}};}
export default async function PolicyPage({params}:Props){const {slug}=await params;if(!POLICY_SLUGS.includes(slug as never))notFound();const row=await getPublishedContent(getAuthRuntime().db,slug);return <main id="main" className="container">{row?<><h1>{row.title}</h1><div dangerouslySetInnerHTML={{__html:renderSafeMarkdown(row.markdown)}}/></>:<><h1>Policy unavailable</h1><p>This policy has not been published. Requests cannot be submitted without a published privacy policy.</p></>}</main>;}
