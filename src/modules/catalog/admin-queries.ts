import { eq,asc } from 'drizzle-orm';
import type {AppDb} from '../../db/client';
import {category,collection,mediaAsset,product,productCategory,productCollection,productMedia,productVariant} from '../../db/schema';
import type {Actor} from '../shared/types';
import {assertPermission} from '../auth/permissions';
import {parseId} from './validation';
export const ADMIN_PRODUCT_PAGE_SIZE=100;
export async function listAdminProducts(db:AppDb,actor:Actor,page=1){assertPermission(actor,'catalog.read');if(!Number.isSafeInteger(page)||page<1||!Number.isSafeInteger((page-1)*ADMIN_PRODUCT_PAGE_SIZE))throw new RangeError('Invalid product page');return db.select({id:product.id,name:product.name,slug:product.slug,status:product.status,version:product.version}).from(product).orderBy(asc(product.name),asc(product.id)).limit(ADMIN_PRODUCT_PAGE_SIZE+1).offset((page-1)*ADMIN_PRODUCT_PAGE_SIZE);}
export async function getAdminProduct(db:AppDb,actor:Actor,id:string){assertPermission(actor,'catalog.read');parseId(id);const [item]=await db.select().from(product).where(eq(product.id,id));if(!item)return null;
 const [variants,categories,collections,media]=await Promise.all([
  db.select().from(productVariant).where(eq(productVariant.productId,id)).orderBy(asc(productVariant.position)),
  db.select().from(productCategory).where(eq(productCategory.productId,id)).orderBy(asc(productCategory.position)),
  db.select().from(productCollection).where(eq(productCollection.productId,id)).orderBy(asc(productCollection.position)),
  db.select({mediaId:productMedia.mediaId,altText:productMedia.altText,position:productMedia.position,processedKey:mediaAsset.processedKey}).from(productMedia).innerJoin(mediaAsset,eq(mediaAsset.id,productMedia.mediaId)).where(eq(productMedia.productId,id)).orderBy(asc(productMedia.position)),
 ]);
 return {...item,variants:variants.map(v=>({id:v.id,name:v.name,sku:v.sku,priceMinor:v.priceMinor,mode:v.mode,leadTime:v.leadTime,shippingWeightGrams:v.weightGrams,version:v.version})),categoryIds:categories.map(c=>c.categoryId),collectionIds:collections.map(c=>c.collectionId),mediaIds:media.map(m=>m.mediaId),mediaInfo:media.map(m=>({id:m.mediaId,altText:m.altText,url:m.processedKey?`/media/${m.processedKey}`:''}))};
}
export async function listTaxonomy(db:AppDb,actor:Actor,kind:'category'|'collection'){
 assertPermission(actor,'catalog.read');if(kind==='category')return db.select().from(category).orderBy(asc(category.name),asc(category.id));
 return (await db.select().from(collection).orderBy(asc(collection.name),asc(collection.id))).map(row=>({...row,parentId:null}));
}
