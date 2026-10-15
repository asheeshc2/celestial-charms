import {CatalogView,type SearchParams} from './CatalogView';
export const dynamic='force-dynamic';
export default function Shop({searchParams}:{searchParams:SearchParams}){return <CatalogView searchParams={searchParams}/>}
