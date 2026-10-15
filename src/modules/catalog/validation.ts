import { z } from 'zod';
import { ServiceError } from '../../lib/errors';
import { FULFILLMENT_MODES, PUBLICATION_STATES, LIMITS } from '../shared/types';
import type { ProductInput, TaxonomyInput } from './types';
const id=z.uuid();
const slug=z.string().min(1).max(128).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/);
const text=z.string().max(20_000);
const variant=z.object({id:id.optional(),sku:z.string().min(1).max(64).regex(/^[A-Za-z0-9._-]+$/),priceMinor:z.number().int().min(0).max(LIMITS.priceMinorMax).nullable(),mode:z.enum(FULFILLMENT_MODES),leadTime:z.string().min(1).max(500).nullable(),shippingWeightGrams:z.number().int().min(0).max(1_000_000).nullable()}).strict().superRefine((v,ctx)=>{
 if(v.mode!=='SOURCED_ON_REQUEST' && v.priceMinor===null)ctx.addIssue({code:'custom',path:['priceMinor'],message:'A known price is required.'});
 if(v.mode!=='READY_STOCK' && !v.leadTime?.trim())ctx.addIssue({code:'custom',path:['leadTime'],message:'A lead time is required.'});
});
const schema=z.object({id:id.optional(),name:z.string().trim().min(1).max(255),slug,description:text,materials:text,care:text,status:z.enum(PUBLICATION_STATES),categoryIds:z.array(id).max(100),collectionIds:z.array(id).max(100),mediaIds:z.array(id).max(50),variants:z.array(variant).min(1).max(100)}).strict();
const taxonomy=z.object({kind:z.enum(['category','collection']),id:id.optional(),name:z.string().trim().min(1).max(255),slug,parentId:id.nullable().optional(),status:z.enum(PUBLICATION_STATES).optional()}).strict();
function valid<T>(parsed:z.ZodSafeParseResult<T>):T {
 if(parsed.success)return parsed.data;
 const fieldErrors:Record<string,string>={};
 for(const issue of parsed.error.issues){const path=issue.path.join('.')||'form';fieldErrors[path]??=issue.message;}
 throw new ServiceError('VALIDATION','Check the submitted fields.',fieldErrors);
}
export function parseProductInput(value:unknown):ProductInput {
 const result=valid(schema.safeParse(value));
 const fields:Record<string,string>={};
 for(const [field,values] of [['categoryIds',result.categoryIds],['collectionIds',result.collectionIds],['mediaIds',result.mediaIds]] as const)if(new Set(values).size!==values.length)fields[field]='Duplicate identifier.';
 const skus=result.variants.map(v=>v.sku);if(new Set(skus).size!==skus.length)fields.variants='Duplicate SKU.';
 const ids=result.variants.map(v=>v.id).filter(Boolean);if(new Set(ids).size!==ids.length)fields.variants='Duplicate variant.';
 if(Object.keys(fields).length)throw new ServiceError('VALIDATION','Check the submitted fields.',fields);
 return result;
}
export function parseTaxonomyInput(value:unknown):TaxonomyInput {const result=valid(taxonomy.safeParse(value));if(result.kind==='collection' && result.parentId)throw new ServiceError('VALIDATION','Collections cannot have a parent.',{parentId:'Not allowed.'});return result;}
export function parseVersion(value:unknown):number {return valid(z.number().int().min(1).safeParse(value));}
export function parseId(value:unknown):string {return valid(id.safeParse(value));}
