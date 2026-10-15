import {CatalogView,type SearchParams} from './CatalogView';
export const dynamic='force-dynamic';
export const metadata={title:'Shop | Celestial Charms',description:'Explore published pieces and filter by option, price and availability.'};
export default function Shop({searchParams}:{searchParams:SearchParams}){return <CatalogView searchParams={searchParams}/>}
