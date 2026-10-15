import type {Metadata} from 'next';
import {getAuthRuntime} from '../../../modules/auth/runtime';
import {getPublishedContent} from '../../../modules/content/queries';
import {getPublicSettings} from '../../../modules/content/service';
import {renderSafeMarkdown} from '../../../modules/content/validation';
export const dynamic='force-dynamic';
export async function generateMetadata():Promise<Metadata>{const db=getAuthRuntime().db;const [row,settings]=await Promise.all([getPublishedContent(db,'contact'),getPublicSettings(db)]);return row||settings.contactEmail?{title:`Contact | ${settings.brandName}`,alternates:{canonical:'/contact'}}:{title:'Contact unavailable',robots:{index:false}};}
export default async function ContactPage(){const db=getAuthRuntime().db;const [row,settings]=await Promise.all([getPublishedContent(db,'contact'),getPublicSettings(db)]);return <main id="main" className="container"><h1>{row?.title??'Contact'}</h1>{row&&<div dangerouslySetInnerHTML={{__html:renderSafeMarkdown(row.markdown)}}/>}{settings.contactEmail?<p><a href={`mailto:${settings.contactEmail}`}>Email {settings.brandName}</a></p>:<p>Contact email is not configured yet.</p>}</main>;}
