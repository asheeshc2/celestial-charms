import Link from 'next/link';
import {notFound} from 'next/navigation';
import type {Metadata} from 'next';
import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {getPublishedProduct} from '../../../../modules/catalog/public-queries';
import {ProductGallery} from '../../../../modules/catalog/components/ProductGallery';
import {AddToCart} from '../../../../modules/cart/components/AddToCart';
import {productJsonLd} from '../../../../modules/content/seo';
export const dynamic='force-dynamic';
type Props={params:Promise<{slug:string}>};
const modeLabel={READY_STOCK:'Ready stock',MADE_TO_ORDER:'Made to order',SOURCED_ON_REQUEST:'Sourced on request'};
const price=(value:number|null,indicative:boolean)=>value===null?'Price confirmed after review':`${indicative?'Indicative ':''}₹${(value/100).toLocaleString('en-IN',{minimumFractionDigits:2})}`;
export async function generateMetadata({params}:Props):Promise<Metadata>{const {slug}=await params;const item=await getPublishedProduct(getAuthRuntime().db,slug);return item?{title:`${item.name} | Celestial Charms`,description:item.description?.slice(0,160)||`Explore ${item.name} and its options at Celestial Charms.`,alternates:{canonical:`/products/${item.slug}`}}:{title:'Piece not found | Celestial Charms',robots:{index:false}};}
export default async function ProductPage({params}:Props){
 const {slug}=await params;const item=await getPublishedProduct(getAuthRuntime().db,slug);if(!item)notFound();
 return <main id="main" className="container"><script type="application/ld+json" dangerouslySetInnerHTML={{__html:productJsonLd(item,getAuthRuntime().origin)}}/><div className="detail-grid"><ProductGallery images={item.images} name={item.name}/><div className="detail-copy"><Link className="text-link" href="/shop">← All pieces</Link><p className="eyebrow" style={{marginTop:20}}>{item.optionName?`${item.optionName} · `:'Options on review · '}{modeLabel[item.mode]}</p><h1>{item.name}</h1><p>{price(item.priceMinor,item.priceIndicative)} · {item.availability}</p><h2>Choose your option</h2>{item.variants.map(v=><div className="variant" key={v.id}><strong>{v.name}</strong><p>{modeLabel[v.mode]} · {price(v.priceMinor,v.mode==='SOURCED_ON_REQUEST')}</p><p>{v.availability.label}</p><AddToCart variant={v}/>{v.mode==='SOURCED_ON_REQUEST'&&<p>Supplier availability and final price require review.</p>}</div>)}<p className="notice">A request does not reserve stock or confirm a purchase. Shipping and tax are pending review. No payment is collected here.</p><h2>About this piece</h2>{item.description&&<p style={{whiteSpace:'pre-wrap'}}>{item.description}</p>}<dl>{item.materials&&<><dt>Materials</dt><dd>{item.materials}</dd></>}{item.care&&<><dt>Care</dt><dd>{item.care}</dd></>}{item.safety&&<><dt>Safety</dt><dd>{item.safety}</dd></>}</dl></div></div></main>;
}
