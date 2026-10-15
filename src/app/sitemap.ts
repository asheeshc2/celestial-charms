import type {MetadataRoute} from 'next';
import {getAuthRuntime} from '../modules/auth/runtime';
import {publishedSitemapPaths} from '../modules/content/seo';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{const origin=getAuthRuntime().origin;const paths=await publishedSitemapPaths(getAuthRuntime().db);return paths.map(path=>({url:new URL(path,origin).href}));}
