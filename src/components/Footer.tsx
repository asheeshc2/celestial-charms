import Link from 'next/link';
import styles from './Footer.module.css';
export function Footer(){return <footer className={styles.footer}><div className="container"><div><strong>Celestial Charms</strong><p>For your rituals. For your everyday wonder.</p></div><nav aria-label="Footer navigation"><Link href="/shop">Shop</Link><Link href="/shop#categories">Categories</Link><Link href="/shop#collections">Collections</Link></nav><small>English storefront · India-based</small></div></footer>}
