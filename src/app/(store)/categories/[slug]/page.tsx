import {notFound} from 'next/navigation';
import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {getPublishedTaxonomy} from '../../../../modules/catalog/public-queries';
import {CatalogView,type SearchParams} from '../../shop/CatalogView';
export const dynamic='force-dynamic';
export default async function CategoryPage({params,searchParams}:{params:Promise<{slug:string}>;searchParams:SearchParams}){const {slug}=await params;if(!await getPublishedTaxonomy(getAuthRuntime().db,'category',slug))notFound();return <CatalogView kind="category" slug={slug} searchParams={searchParams}/>}
