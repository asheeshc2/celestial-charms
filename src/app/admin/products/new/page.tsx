import Link from 'next/link';
import {requirePageActor} from '../../../../modules/auth/page-actor';
import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {listTaxonomy} from '../../../../modules/catalog/admin-queries';
import {ProductEditor} from '../../../../modules/catalog/components/ProductEditor';
export default async function NewProductPage(){const actor=await requirePageActor('catalog.write');const db=getAuthRuntime().db;const [categories,collections]=await Promise.all([listTaxonomy(db,actor,'category'),listTaxonomy(db,actor,'collection')]);return <><nav aria-label="Product navigation"><Link href="/admin/products">← Products</Link></nav><ProductEditor categories={categories} collections={collections}/></>;}
