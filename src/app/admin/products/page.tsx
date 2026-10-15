import Link from 'next/link';
import {getAuthRuntime} from '../../../modules/auth/runtime';
import {requirePageActor} from '../../../modules/auth/page-actor';
import {can} from '../../../modules/auth/permissions';
import {listAdminProducts} from '../../../modules/catalog/admin-queries';
export default async function ProductsPage(){const actor=await requirePageActor('catalog.read');const rows=await listAdminProducts(getAuthRuntime().db,actor);return <main><nav aria-label="Catalog navigation"><Link href="/admin">Administration</Link> · <Link href="/admin/categories">Categories</Link> · <Link href="/admin/collections">Collections</Link></nav><h1>Products</h1>{can(actor,'catalog.write')&&<p><Link href="/admin/products/new">Add product</Link></p>}{rows.length?<ul>{rows.map(row=><li key={row.id}>{can(actor,'catalog.write')?<Link href={`/admin/products/${row.id}`}>{row.name}</Link>:row.name} — {row.status} (version {row.version})</li>)}</ul>:<p>No products yet. No example merchandise is displayed.</p>}</main>;}
