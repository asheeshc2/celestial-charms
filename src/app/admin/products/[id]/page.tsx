import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requirePageActor} from '../../../../modules/auth/page-actor';
import {getAuthRuntime} from '../../../../modules/auth/runtime';
import {getAdminProduct,listTaxonomy} from '../../../../modules/catalog/admin-queries';
import {ProductEditor} from '../../../../modules/catalog/components/ProductEditor';
export default async function EditProductPage({params}:{params:Promise<{id:string}>}){const actor=await requirePageActor('catalog.write');const db=getAuthRuntime().db;const [item,categories,collections]=await Promise.all([getAdminProduct(db,actor,(await params).id),listTaxonomy(db,actor,'category'),listTaxonomy(db,actor,'collection')]);if(!item)notFound();return <><nav aria-label="Product navigation"><Link href="/admin/products">← Products</Link></nav><ProductEditor initial={{id:item.id,name:item.name,slug:item.slug,description:item.description??'',materials:item.materials??'',care:item.care??'',status:item.status,categoryIds:item.categoryIds,collectionIds:item.collectionIds,mediaIds:item.mediaIds,variants:item.variants.map(v=>({id:v.id,sku:v.sku,mode:v.mode,priceMinor:v.priceMinor,leadTime:v.leadTime,shippingWeightGrams:v.shippingWeightGrams}))}} version={item.version} initialMedia={item.mediaInfo} categories={categories} collections={collections}/></>;}
