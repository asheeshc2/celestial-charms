import type { ReactNode } from 'react';
import '../styles/globals.css';
export const metadata = { title: 'Celestial Charms', description: 'Explore intentional objects, rituals and botanical curiosities.' };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en" data-scroll-behavior="smooth"><body>{children}</body></html>; }
