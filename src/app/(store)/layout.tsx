import type {ReactNode} from 'react';
import {Header} from '../../components/Header';
import {Footer} from '../../components/Footer';
import {getAuthRuntime} from '../../modules/auth/runtime';
import {getPublicSettings} from '../../modules/content/service';
import {listPublishedTaxonomy} from '../../modules/catalog/public-queries';
import {canRegisterCustomers} from '../../modules/customer-auth/gates';
export const dynamic='force-dynamic';
export default async function StoreLayout({children}:{children:ReactNode}){
 const {db}=getAuthRuntime();
 const [settings,categories,accountAvailable]=await Promise.all([getPublicSettings(db),listPublishedTaxonomy(db,'category'),canRegisterCustomers(db)]);
 return <><Header brandName={settings.brandName} categories={categories.map(({name,slug})=>({name,slug}))} accountAvailable={accountAvailable}/>{children}<Footer/></>;
}
