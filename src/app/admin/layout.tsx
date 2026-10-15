import type { ReactNode } from 'react';
import Link from 'next/link';
import './admin.css';
export const metadata={title:'Staff administration — Celestial Charms',robots:{index:false,follow:false}};
export const dynamic='force-dynamic';
export default function AdminLayout({children}:{children:ReactNode}) {return <div className="cc-admin"><header><Link href="/">Celestial Charms</Link><span>Private staff workspace</span></header>{children}</div>;}
