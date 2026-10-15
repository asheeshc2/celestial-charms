import Link from 'next/link';
import {requirePageActor} from '../../../modules/auth/page-actor';
import {getAuthRuntime} from '../../../modules/auth/runtime';
import {listTaxonomy} from '../../../modules/catalog/admin-queries';
import {TaxonomyEditor} from '../../../modules/catalog/components/TaxonomyEditor';
export default async function CategoriesPage(){const actor=await requirePageActor('catalog.write');const entries=await listTaxonomy(getAuthRuntime().db,actor,'category');return <><nav aria-label="Catalog navigation"><Link href="/admin/products">← Products</Link></nav><TaxonomyEditor kind="category" entries={entries}/></>;}
