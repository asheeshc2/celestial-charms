import Link from 'next/link';
import Image from 'next/image';
import {getAuthRuntime} from '../../modules/auth/runtime';
import {listPublishedProducts,listPublishedTaxonomy} from '../../modules/catalog/public-queries';
import {ProductCard} from '../../modules/catalog/components/ProductCard';
import cardStyles from '../../modules/catalog/components/ProductCard.module.css';
import styles from './Home.module.css';
export const dynamic='force-dynamic';
export default async function Home(){
 const {db}=getAuthRuntime();
 const [featured,categories,collections]=await Promise.all([listPublishedProducts(db,{sort:'featured',page:1,pageSize:4}),listPublishedTaxonomy(db,'category'),listPublishedTaxonomy(db,'collection')]);
 // Bounded previews; the complete paginated taxonomy directory remains reachable in Shop.
 const categoryTiles=await Promise.all(categories.slice(0,8).map(async category=>({...category,item:(await listPublishedProducts(db,{categorySlug:category.slug,sort:'featured',page:1,pageSize:1})).items[0]})));
 const collectionTiles=await Promise.all(collections.slice(0,6).map(async collection=>({...collection,total:(await listPublishedProducts(db,{collectionSlug:collection.slug,sort:'featured',page:1,pageSize:1})).total})));
 const heroItems=[...categoryTiles.map(tile=>tile.item),...featured.items].filter((item,index,all)=>item?.image&&all.findIndex(other=>other?.slug===item.slug)===index).slice(0,2);
 return <main id="main">
  <section className={`container ${styles.hero}`} aria-labelledby="home-title">
   <div className={styles.intro}><span className="eyebrow">Your ritual. Your own way.</span><h1 id="home-title">Crystals, candles<br/>&amp; little wonders.</h1><p>Find meaningful pieces for your space, from botanical curiosities to ritual essentials.</p><Link className={styles.shopLink} href="/shop">Shop all pieces <span aria-hidden="true">↗</span></Link><p className={styles.note}>Choose your pieces. Send a request.<br/>We review the details before confirmation.</p></div>
   {heroItems.length>0&&<div className={styles.spotlight}>{heroItems.map((item,index)=><Link key={item.slug} href={`/products/${item.slug}`} className={styles.spotlightItem}><Image src={item.image!.url} alt={item.image!.alt} width={480} height={552} unoptimized priority={index===0}/><span>{item.name}<span aria-hidden="true">↗</span></span></Link>)}</div>}
  </section>
  {categoryTiles.length>0&&<section className={`container ${styles.categories}`} aria-labelledby="category-title"><div className="section-head"><h2 id="category-title">Shop by category</h2>{categories.length>8&&<Link href="/shop#categories" className="text-link">All categories ↗</Link>}</div><div className={styles.categoryGrid}>{categoryTiles.map(category=><Link key={category.slug} href={`/categories/${category.slug}`} className={styles.categoryTile}>{category.item?.image?<Image src={category.item.image.url} alt={category.item.image.alt} width={480} height={552} unoptimized/>:<span className={styles.noImage}>Explore {category.name}</span>}<span className={styles.categoryName}>{category.name}<span aria-hidden="true">↗</span></span></Link>)}</div></section>}
  <section className={`container ${styles.featured}`} aria-labelledby="featured-title"><div className="section-head"><div><span className="eyebrow">A closer look</span><h2 id="featured-title">Discover the pieces</h2></div><Link className="text-link" href="/shop">View all pieces ↗</Link></div>{featured.items.length?<div className={cardStyles.grid}>{featured.items.map(item=><ProductCard key={item.slug} item={item} headingLevel={3}/>)}</div>:<p>New pieces are on their way. Visit again to find your next little wonder.</p>}</section>
  {collectionTiles.some(c=>c.total>0)&&<section className={`container ${styles.collections}`} aria-label="Collections"><h2>Curated collections</h2><div className="taxonomy-links">{collectionTiles.filter(c=>c.total>0).map(c=><Link key={c.slug} href={`/collections/${c.slug}`}>{c.name}</Link>)}{collections.length>6&&<Link href="/shop#collections">All collections</Link>}</div></section>}
  <section className={styles.requestNote}><div className="container"><h2>A considered way to shop.</h2><p>Add your chosen options to the cart, then send an order request. Final price, availability, shipping and tax are reviewed with you. No payment is collected and no stock is reserved here.</p><Link href="/shop" className="text-link">Find your next piece ↗</Link></div></section>
 </main>;
}
