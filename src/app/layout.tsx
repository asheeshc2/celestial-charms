import type { ReactNode } from 'react';
import '../styles/globals.css';
export const metadata = { metadataBase:process.env.APP_URL?new URL(process.env.APP_URL):undefined, title: 'Celestial Charms', description: 'Explore intentional objects, rituals and botanical curiosities.' };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en" data-scroll-behavior="smooth"><body>{children}</body></html>; }
