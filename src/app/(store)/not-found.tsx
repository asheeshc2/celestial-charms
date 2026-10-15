import Link from 'next/link';
export default function NotFound(){return <main id="main" className="container section"><span className="eyebrow">Not available</span><h1>Piece not found</h1><p>This piece is not published or may have moved.</p><Link href="/shop">Explore the collection</Link></main>}
