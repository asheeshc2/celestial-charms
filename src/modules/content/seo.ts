import {eq} from 'drizzle-orm';
import type {AppDb} from '../../db/client';
import {category,collection,contentPage,product} from '../../db/schema';
import {CONTENT_SLUGS,POLICY_SLUGS} from './types';
import {getPublicSettings} from './service';
export function productJsonLd(item:{name:string;description:string|null;slug:string;mode:string;priceMinor:number|null;priceIndicative:boolean},origin:string):string{
 const result:Record<string,unknown>={'@context':'https://schema.org','@type':'Product',name:item.name,url:`${origin}/products/${encodeURIComponent(item.slug)}`};
 if(item.description)result.description=item.description;
 if(item.mode!=='SOURCED_ON_REQUEST'&&!item.priceIndicative&&item.priceMinor!==null)result.offers={'@type':'Offer',priceCurrency:'INR',price:(item.priceMinor/100).toFixed(2),url:result.url};
 return JSON.stringify(result).replace(/</g,'\\u003c').replace(/>/g,'\\u003e').replace(/&/g,'\\u0026').replace(/\u2028/g,'\\u2028').replace(/\u2029/g,'\\u2029');
}
export async function publishedSitemapPaths(db:AppDb):Promise<string[]>{
 const [products,pages,categories,collections,settings]=await Promise.all([
  db.select({slug:product.slug}).from(product).where(eq(product.status,'PUBLISHED')),
  db.select({slug:contentPage.slug,body:contentPage.body}).from(contentPage).where(eq(contentPage.status,'PUBLISHED')),
  db.select({slug:category.slug}).from(category).where(eq(category.status,'PUBLISHED')),
  db.select({slug:collection.slug}).from(collection).where(eq(collection.status,'PUBLISHED')),
  getPublicSettings(db),
 ]);
 return ['/', '/shop',...(settings.contactEmail?['/contact']:[]),...products.map(r=>`/products/${r.slug}`),...categories.map(r=>`/categories/${r.slug}`),...collections.map(r=>`/collections/${r.slug}`),...pages.filter(p=>CONTENT_SLUGS.includes(p.slug as never)&&p.body.trim()).map(p=>POLICY_SLUGS.includes(p.slug as never)?`/policies/${p.slug}`:`/${p.slug}`)].filter((path,index,array)=>array.indexOf(path)===index);
}
