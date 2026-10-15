import Link from 'next/link';
import {requirePageActor} from '../../../modules/auth/page-actor';
import {getAuthRuntime} from '../../../modules/auth/runtime';
import {listContent} from '../../../modules/content/queries';
import {ContentEditor} from '../../../modules/content/ContentEditor';
export default async function ContentPage(){const actor=await requirePageActor('settings.read');const rows=await listContent(getAuthRuntime().db,actor);return <main><Link href="/admin">← Dashboard</Link><ContentEditor initial={rows}/></main>;}
