import type {ReactNode} from 'react';
import {Header} from '../../components/Header';
import {Footer} from '../../components/Footer';
import {getAuthRuntime} from '../../modules/auth/runtime';
import {getPublicSettings} from '../../modules/content/service';
export const dynamic='force-dynamic';
export default async function StoreLayout({children}:{children:ReactNode}){const settings=await getPublicSettings(getAuthRuntime().db);return <><Header brandName={settings.brandName}/>{children}<Footer/></>;}
