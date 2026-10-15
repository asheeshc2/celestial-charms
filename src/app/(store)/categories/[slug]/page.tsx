import {notFound} from 'next/navigation';
import type {Metadata} from 'next';
import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {getPublishedTaxonomy} from '../../../../modules/catalog/public-queries';
import {CatalogView,type SearchParams} from '../../shop/CatalogView';
export const dynamic='force-dynamic';
type Props={params:Promise<{slug:string}>;searchParams:SearchParams};
export async function generateMetadata({params}:Props):Promise<Metadata>{const {slug}=await params;const item=await getPublishedTaxonomy(getAuthRuntime().db,'category',slug);return item?{title:`${item.name} | Celestial Charms`,description:item.description||`Explore ${item.name} at Celestial Charms.`}:{title:'Category not found | Celestial Charms',robots:{index:false}};}
export default async function CategoryPage({params,searchParams}:Props){const {slug}=await params;const taxonomy=await getPublishedTaxonomy(getAuthRuntime().db,'category',slug);if(!taxonomy)notFound();return <CatalogView kind="category" slug={slug} taxonomy={taxonomy} searchParams={searchParams}/>;}
