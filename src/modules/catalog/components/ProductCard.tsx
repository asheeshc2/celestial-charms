import Link from 'next/link';
import Image from 'next/image';
import type {PublicProductCard} from '../public-types';
import styles from './ProductCard.module.css';
export function ProductCard({item}:{item:PublicProductCard}){return <article className={styles.card}><Link href={`/products/${item.slug}`} aria-label={`View ${item.name}`}><div className={styles.image}>{item.image?<Image src={item.image.url} alt={item.image.alt} width={480} height={552} unoptimized/>:<span>No image available</span>}</div><p className={styles.mode}>{item.mode==='MADE_TO_ORDER'?'Made to order':item.mode==='SOURCED_ON_REQUEST'?'Sourced on request':'Ready stock'}</p><h3>{item.name}</h3></Link><div className={styles.bottom}><span>{item.priceMinor===null?'Price on review':`${item.priceIndicative?'Indicative ':''}₹${(item.priceMinor/100).toLocaleString('en-IN',{minimumFractionDigits:2})}`}</span><small>{item.availability}</small></div></article>}
