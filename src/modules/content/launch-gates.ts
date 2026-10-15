import type {AppDb} from '../../db/client';
import {getPublicSettings} from './service';
export function launchReasons(settings:{contactEmail:string|null;publishedPolicyVersions:Record<string,string>;shippingConfigured:boolean;taxConfigured:boolean}):string[]{
 const missing:string[]=[];
 if(!settings.contactEmail)missing.push('CONTACT_EMAIL');
 for(const [slug,reason] of [['privacy','PRIVACY_POLICY'],['terms','TERMS_POLICY'],['shipping','SHIPPING_POLICY'],['damage-returns','DAMAGE_RETURNS_POLICY']])if(!settings.publishedPolicyVersions[slug])missing.push(reason);
 if(!settings.shippingConfigured)missing.push('SHIPPING_CONFIGURATION');
 if(!settings.taxConfigured)missing.push('TAX_CONFIGURATION');
 return missing;
}
export async function getLaunchGates(db:AppDb):Promise<{ready:boolean;missing:string[]}>{
 const settings=await getPublicSettings(db);
 // Shipping/tax have no reviewed configuration contract or editor yet. An
 // arbitrary business_setting JSON value must never turn these gates green.
 const missing=launchReasons({...settings,shippingConfigured:false,taxConfigured:false});
 return {ready:false,missing};
}
