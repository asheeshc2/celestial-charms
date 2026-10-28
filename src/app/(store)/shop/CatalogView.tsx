import Link from 'next/link';
import {getAuthRuntime} from '../../../modules/auth/runtime';
import {listPublishedProducts,listPublishedTaxonomy,validateCatalogQuery} from '../../../modules/catalog/public-queries';
import {parseCatalogParams} from '../../../modules/catalog/params';
import {ProductCard} from '../../../modules/catalog/components/ProductCard';
import {FilterPanel} from '../../../modules/catalog/components/FilterPanel';
import type {PublicTaxonomy} from '../../../modules/catalog/public-types';
import {EmptyState} from '../../../components/EmptyState';
import styles from '../../../modules/catalog/components/ProductCard.module.css';
import catalogStyles from './CatalogView.module.css';
export type SearchParams=Promise<Record<string,string|string[]|undefined>>;
export async function CatalogView({searchParams,kind,slug,taxonomy}:{searchParams:SearchParams;kind?:'category'|'collection';slug?:string;taxonomy?:PublicTaxonomy}){
 const raw=await searchParams,params=new URLSearchParams();for(const [key,value] of Object.entries(raw))if(typeof value==='string')params.set(key,value);
 if(kind&&slug)params.set(kind,slug);
 const query=parseCatalogParams(params);const queryInvalid=(()=>{try{validateCatalogQuery(query);return false}catch{return true}})();
 const taxonomyPage=(key:string)=>{const value=params.get(key);if(!value)return 1;const parsed=Number(value);return /^[1-9][0-9]*$/.test(value)&&Number.isSafeInteger(parsed)&&parsed<=10000?parsed:NaN};
 const categoryPageValue=taxonomyPage('categoryPage'),collectionPageValue=taxonomyPage('collectionPage');
 const invalid=queryInvalid||Number.isNaN(categoryPageValue)||Number.isNaN(collectionPageValue);
 const categoryPage=Number.isNaN(categoryPageValue)?1:categoryPageValue,collectionPage=Number.isNaN(collectionPageValue)?1:collectionPageValue;
 const db=getAuthRuntime().db;
 const [result,categories,collections]=await Promise.all([invalid?Promise.resolve({items:[],total:0,page:1}):listPublishedProducts(db,query),listPublishedTaxonomy(db,'category',categoryPage),listPublishedTaxonomy(db,'collection',collectionPage)]);
 const pageLink=(page:number)=>{const p=new URLSearchParams(params);p.set('page',String(page));return `?${p.toString()}`};
 const taxonomyLink=(key:'categoryPage'|'collectionPage',page:number)=>{const p=new URLSearchParams(params);p.set(key,String(page));return `?${p.toString()}#${key==='categoryPage'?'categories':'collections'}`};
 const directory=<>
  {categories.length>0&&<nav className={catalogStyles.categoryLinks} aria-label="Catalog categories">{categories.map(c=><Link key={c.slug} href={`/categories/${c.slug}`} aria-current={kind==='category'&&slug===c.slug?'page':undefined}>{c.name}</Link>)}</nav>}
  {(categoryPage>1||categories.length===100)&&<nav className="pagination" aria-label="Category pages">{categoryPage>1&&<Link href={taxonomyLink('categoryPage',categoryPage-1)}>Previous categories</Link>}{categoryPage<10000&&categories.length===100&&<Link href={taxonomyLink('categoryPage',categoryPage+1)}>Next categories</Link>}</nav>}
 </>;
 return <main id="main" className={`container ${catalogStyles.catalog}`}>
  <div className={catalogStyles.intro}><nav aria-label="Breadcrumb"><Link href="/">Home</Link><span aria-hidden="true"> / </span>{taxonomy?<><Link href="/shop">Shop</Link><span aria-hidden="true"> / </span><span>{taxonomy.name}</span></>:<span>Shop</span>}</nav><h1>{taxonomy?.name??'Shop all pieces'}</h1><p>{taxonomy?.description??'Crystals, candles and ritual curiosities. Find a little wonder to make your own.'}</p></div>
  {(categories.length>0||categoryPage>1)&&<section id="categories">{categories.length>6?<details className={catalogStyles.directory}><summary>Browse all categories</summary>{directory}</details>:directory}</section>}
  {(collections.length>0||collectionPage>1)&&<details id="collections" className={catalogStyles.directory} open={collectionPage>1}><summary>Browse collections</summary><nav className={catalogStyles.categoryLinks} aria-label="Collections">{collections.map(c=><Link key={c.slug} href={`/collections/${c.slug}`}>{c.name}</Link>)}</nav>{(collectionPage>1||collections.length===100)&&<nav className="pagination" aria-label="Collection pages">{collectionPage>1&&<Link href={taxonomyLink('collectionPage',collectionPage-1)}>Previous collections</Link>}{collectionPage<10000&&collections.length===100&&<Link href={taxonomyLink('collectionPage',collectionPage+1)}>Next collections</Link>}</nav>}</details>}
  <FilterPanel key={params.toString()} query={invalid?{sort:'featured',page:1,pageSize:12}:query} routeScope={taxonomy&&kind&&slug?{kind,slug}:undefined} action={kind&&slug?`/${kind==='category'?'categories':'collections'}/${slug}`:'/shop'}/>
  {invalid?<div role="alert">Invalid filters. Check prices, search length and page number.</div>:<><p className={catalogStyles.results} aria-live="polite">{result.total} {result.total===1?'piece':'pieces'}{query.q&&<> matching “{query.q}”</>}</p>{result.items.length?<div className={styles.grid}>{result.items.map(item=><ProductCard key={item.slug} item={item}/>)}</div>:<EmptyState filtered={params.has('q')||params.has('mode')||params.has('availability')||!!kind||params.has('minPriceMinor')||params.has('maxPriceMinor')}/>}<nav className="pagination" aria-label="Catalog pages">{query.page>1&&<Link href={pageLink(query.page-1)}>Previous</Link>}{query.page<10000&&result.total>query.page*query.pageSize&&<Link href={pageLink(query.page+1)}>Next</Link>}</nav></>}
 </main>;
}
