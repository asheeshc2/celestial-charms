import Link from 'next/link';
import {getAuthRuntime} from '../modules/auth/runtime';
import {getPublishedContent} from '../modules/content/queries';
import {getPublicSettings} from '../modules/content/service';
import styles from './Footer.module.css';
export async function Footer(){const db=getAuthRuntime().db;const [about,faq,contact,privacy,terms,shipping,damage,settings]=await Promise.all([getPublishedContent(db,'about'),getPublishedContent(db,'faq'),getPublishedContent(db,'contact'),getPublishedContent(db,'privacy'),getPublishedContent(db,'terms'),getPublishedContent(db,'shipping'),getPublishedContent(db,'damage-returns'),getPublicSettings(db)]);
 return <footer className={styles.footer}><div className="container"><div><strong>{settings.brandName}</strong><p>For your rituals. For your everyday wonder.</p></div><nav aria-label="Footer navigation"><Link href="/shop">Shop</Link><Link href="/shop#categories">Categories</Link><Link href="/shop#collections">Collections</Link>{about&&<Link href="/about">About</Link>}{faq&&<Link href="/faq">FAQ</Link>}{(contact||settings.contactEmail)&&<Link href="/contact">Contact</Link>}{privacy&&<Link href="/policies/privacy">Privacy</Link>}{terms&&<Link href="/policies/terms">Terms</Link>}{shipping&&<Link href="/policies/shipping">Shipping</Link>}{damage&&<Link href="/policies/damage-returns">Damage &amp; returns</Link>}</nav><small>English storefront · India-based</small></div></footer>;
}
