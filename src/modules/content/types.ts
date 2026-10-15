import type {PublicationState} from '../shared/types';
export type SettingsInput={brandName:string;contactEmail:string|null};
export type ContentInput={slug:string;title:string;markdown:string;status:PublicationState;policyVersion?:string};
export const POLICY_SLUGS=['privacy','terms','shipping','damage-returns'] as const;
export const CONTENT_SLUGS=['about','contact','faq',...POLICY_SLUGS] as const;
