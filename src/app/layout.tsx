import type { ReactNode } from 'react';
export const metadata = { title: 'Celestial Charms — development', description: 'Local development foundation. Store not yet available.' };
export default function Layout({ children }: { children: ReactNode }) { return <html lang="en"><body style={{ margin: 0, color: '#25342c', background: '#f3eee3', fontFamily: 'Trebuchet MS, Arial, sans-serif' }}>{children}</body></html>; }
