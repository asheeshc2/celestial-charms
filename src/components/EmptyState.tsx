import Link from 'next/link';
export function EmptyState({filtered=false}:{filtered?:boolean}){
 return <div role="status" style={{padding:'40px 0',borderTop:'1px solid var(--line)'}}><h2>{filtered?'No pieces match these filters':'New pieces are on their way'}</h2><p>{filtered?'Try a different search or clear the filters.':'Visit again to find your next little wonder.'}</p><Link href="/shop">{filtered?'Clear filters':'Visit the shop'}</Link></div>;
}
