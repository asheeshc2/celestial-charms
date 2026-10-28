import {and,asc,desc,eq,exists,inArray,sql} from 'drizzle-orm';
import type {AppDb} from '../../db/client';
import {product,productVariant,category,collection,mediaAsset,productMedia,inventoryBalance,capacityBalance} from '../../db/schema';
import {getAvailability} from '../inventory/availability';
import type {CatalogQuery,PublicProduct,PublicProductCard,PublicVariant,PublicImage,PublicTaxonomy} from './public-types';
import type {FulfillmentMode} from '../shared/types';
const slugPattern=/^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const modes=['READY_STOCK','MADE_TO_ORDER','SOURCED_ON_REQUEST'];
const sorts=['featured','price_asc','price_desc','newest'];
const bounded=(n:unknown,max:number)=>typeof n==='number'&&Number.isSafeInteger(n)&&n>=0&&n<=max;
export function validateCatalogQuery(q:CatalogQuery){
 if(!sorts.includes(q.sort)||!bounded(q.page,10000)||q.page<1||!bounded(q.pageSize,48)||q.pageSize<1)throw new RangeError('Invalid catalog pagination or sort');
 if(q.q!==undefined&&(typeof q.q!=='string'||q.q.length>120||new TextEncoder().encode(q.q).length>360))throw new RangeError('Invalid search');
 for(const slug of [q.categorySlug,q.collectionSlug])if(slug!==undefined&&(slug.length>128||!slugPattern.test(slug)))throw new RangeError('Invalid taxonomy');
 if(q.mode!==undefined&&!modes.includes(q.mode))throw new RangeError('Invalid mode');
 if(q.availability!==undefined&&!['available','unavailable'].includes(q.availability))throw new RangeError('Invalid availability');
 for(const value of [q.minPriceMinor,q.maxPriceMinor])if(value!==undefined&&!bounded(value,1000000000))throw new RangeError('Invalid price');
 if(q.minPriceMinor!==undefined&&q.maxPriceMinor!==undefined&&q.minPriceMinor>q.maxPriceMinor)throw new RangeError('Invalid price range');
}
const likeLiteral=(input:string)=>`%${input.replace(/[!%_]/g,'!$&')}%`;
// The same option predicate is used by eligibility, ordering and the displayed card.
const requestableSql=sql`(v.mode='SOURCED_ON_REQUEST' OR (v.mode='READY_STOCK' AND COALESCE(i.quantity,0)>0) OR (v.mode='MADE_TO_ORDER' AND COALESCE(c.quantity,0)>0 AND COALESCE(NULLIF(TRIM(v.lead_time),''),NULLIF(TRIM(${product.leadTime}),'')) IS NOT NULL))`;
const optionConditions=(q:CatalogQuery)=>sql`${q.mode?sql`AND v.mode=${q.mode}`:sql``}${q.minPriceMinor!==undefined?sql` AND v.price_minor>=${q.minPriceMinor}`:sql``}${q.maxPriceMinor!==undefined?sql` AND v.price_minor<=${q.maxPriceMinor}`:sql``}${q.availability==='available'?sql` AND ${requestableSql}`:q.availability==='unavailable'?sql` AND NOT ${requestableSql}`:sql``}`;
const optionJoins=sql`LEFT JOIN inventory_balance i ON i.variant_id=v.id LEFT JOIN capacity_balance c ON c.variant_id=v.id`;
const minPrice=(q:CatalogQuery)=>sql<number|null>`(SELECT MIN(v.price_minor) FROM product_variant v ${optionJoins} WHERE v.product_id=${product.id} ${optionConditions(q)})`;
const eligible=(q:CatalogQuery)=>sql`EXISTS (SELECT 1 FROM product_variant v ${optionJoins} WHERE v.product_id=${product.id} ${optionConditions(q)})`;
function matchesOption(v:PublicVariant,q:CatalogQuery){return (!q.mode||v.mode===q.mode)&&(q.minPriceMinor===undefined||v.priceMinor!==null&&v.priceMinor>=q.minPriceMinor)&&(q.maxPriceMinor===undefined||v.priceMinor!==null&&v.priceMinor<=q.maxPriceMinor)&&(!q.availability||(v.availability.requestable?'available':'unavailable')===q.availability)}
function conditions(q:CatalogQuery){
 const clauses=[eq(product.status,'PUBLISHED')];
 // Fold keyword operands only; retain literal escaping and case-sensitive identifiers.
 if(q.q?.trim())clauses.push(sql`(LOWER(${product.name}) LIKE LOWER(${likeLiteral(q.q.trim())}) ESCAPE '!' OR LOWER(${product.description}) LIKE LOWER(${likeLiteral(q.q.trim())}) ESCAPE '!')`);
 if(q.categorySlug)clauses.push(exists(sql`(SELECT 1 FROM product_category pc JOIN category c ON c.id=pc.category_id WHERE pc.product_id=${product.id} AND c.slug=${q.categorySlug} AND c.status='PUBLISHED')`));
 if(q.collectionSlug)clauses.push(exists(sql`(SELECT 1 FROM product_collection pc JOIN collection c ON c.id=pc.collection_id WHERE pc.product_id=${product.id} AND c.slug=${q.collectionSlug} AND c.status='PUBLISHED')`));
 if(q.mode||q.minPriceMinor!==undefined||q.maxPriceMinor!==undefined||q.availability)clauses.push(eligible(q));
 return and(...clauses);
}
async function assets(db:AppDb,ids:string[]){
 if(!ids.length)return new Map<string,PublicImage[]>();
 const rows=await db.select({productId:productMedia.productId,key:mediaAsset.processedKey,alt:productMedia.altText}).from(productMedia).innerJoin(mediaAsset,eq(mediaAsset.id,productMedia.mediaId)).where(and(inArray(productMedia.productId,ids),eq(mediaAsset.state,'PUBLISHED'),eq(mediaAsset.mimeType,'image/webp'))).orderBy(asc(productMedia.position));
 const result=new Map<string,PublicImage[]>();for(const row of rows){if(!row.key||!(/^[A-Za-z0-9_-]{1,240}\.webp$/.test(row.key)))continue;const images=result.get(row.productId)??[];images.push({url:`/media/${row.key}`,alt:row.alt});result.set(row.productId,images);}return result;
}
async function variants(db:AppDb,ids:string[]){
 if(!ids.length)return new Map<string,PublicVariant[]>();
 const rows=await db.select({productId:productVariant.productId,id:productVariant.id,name:productVariant.name,mode:productVariant.mode,priceMinor:productVariant.priceMinor,leadTime:productVariant.leadTime,stock:inventoryBalance.quantity,capacity:capacityBalance.quantity,productLeadTime:product.leadTime}).from(productVariant).innerJoin(product,eq(product.id,productVariant.productId)).leftJoin(inventoryBalance,eq(inventoryBalance.variantId,productVariant.id)).leftJoin(capacityBalance,eq(capacityBalance.variantId,productVariant.id)).where(and(inArray(productVariant.productId,ids),eq(product.status,'PUBLISHED'))).orderBy(asc(productVariant.position),asc(productVariant.id));
 const result=new Map<string,PublicVariant[]>();for(const row of rows){const balance=row.mode==='READY_STOCK'&&row.stock!==null?{kind:'STOCK' as const,quantity:row.stock}:row.mode==='MADE_TO_ORDER'&&row.capacity!==null?{kind:'CAPACITY' as const,quantity:row.capacity}:null;const items=result.get(row.productId)??[];const leadTime=row.leadTime?.trim()?row.leadTime:row.productLeadTime;items.push({id:row.id,name:row.name,mode:row.mode,priceMinor:row.priceMinor,leadTime,availability:getAvailability({mode:row.mode,leadTime},balance)});result.set(row.productId,items);}return result;
}
function card(row:{slug:string;name:string;fulfillmentMode:FulfillmentMode},vs:PublicVariant[],images:PublicImage[]):PublicProductCard{
 const selected=[...vs].sort((a,b)=>(a.priceMinor===null?1:0)-(b.priceMinor===null?1:0)||(a.priceMinor??0)-(b.priceMinor??0))[0];
 return {slug:row.slug,name:row.name,mode:selected?.mode??row.fulfillmentMode,optionName:selected?.name??null,priceMinor:selected?.priceMinor??null,priceIndicative:selected?.mode==='SOURCED_ON_REQUEST',availability:selected?.availability.requestable?'Available to request':'Currently unavailable',image:images[0]??null};
}
export async function listPublishedProducts(db:AppDb,q:CatalogQuery):Promise<{items:PublicProductCard[];total:number;page:number}>{
 validateCatalogQuery(q);const where=conditions(q);const [{total}]=await db.select({total:sql<number>`count(*)`}).from(product).where(where);
 const price=minPrice(q);const order=q.sort==='newest'?[desc(product.createdAt),desc(product.id)]:q.sort==='price_asc'?[sql`${price} IS NULL`,asc(price),asc(product.id)]:q.sort==='price_desc'?[sql`${price} IS NULL`,desc(price),asc(product.id)]:[asc(product.name),asc(product.id)];
 const rows=await db.select({id:product.id,name:product.name,slug:product.slug,fulfillmentMode:product.fulfillmentMode}).from(product).where(where).orderBy(...order).limit(q.pageSize).offset((q.page-1)*q.pageSize);
 const ids=rows.map(row=>row.id);const [photos,options]=await Promise.all([assets(db,ids),variants(db,ids)]);
 return {items:rows.map(row=>card(row,(options.get(row.id)??[]).filter(v=>matchesOption(v,q)),photos.get(row.id)??[])),total:Number(total),page:q.page};
}
export async function getPublishedProduct(db:AppDb,slug:string):Promise<PublicProduct|null>{
 if(slug.length>128||!slugPattern.test(slug))return null;
 const [row]=await db.select({id:product.id,slug:product.slug,name:product.name,fulfillmentMode:product.fulfillmentMode,description:product.description,materials:product.materials,care:product.care,safety:product.safety,leadTime:product.leadTime}).from(product).where(and(eq(product.slug,slug),eq(product.status,'PUBLISHED'))).limit(1);
 if(!row)return null;const [photos,options]=await Promise.all([assets(db,[row.id]),variants(db,[row.id])]);const images=photos.get(row.id)??[],vs=options.get(row.id)??[];
 return {...card(row,vs,images),description:row.description,materials:row.materials,care:row.care,safety:row.safety,leadTime:row.leadTime,images,variants:vs};
}
export async function listPublishedTaxonomy(db:AppDb,kind:'category'|'collection',page=1):Promise<PublicTaxonomy[]>{
 if(!bounded(page,10000)||page<1)throw new RangeError('Invalid taxonomy page');
 if(kind==='category')return db.select({name:category.name,slug:category.slug,description:category.description}).from(category).where(eq(category.status,'PUBLISHED')).orderBy(asc(category.name),asc(category.id)).limit(100).offset((page-1)*100);
 return db.select({name:collection.name,slug:collection.slug,description:collection.description}).from(collection).where(eq(collection.status,'PUBLISHED')).orderBy(asc(collection.name),asc(collection.id)).limit(100).offset((page-1)*100);
}
export async function getPublishedTaxonomy(db:AppDb,kind:'category'|'collection',slug:string):Promise<PublicTaxonomy|null>{
 if(slug.length>128||!slugPattern.test(slug))return null;
 const table=kind==='category'?category:collection;
 const [row]=await db.select({name:table.name,slug:table.slug,description:table.description}).from(table).where(and(eq(table.slug,slug),eq(table.status,'PUBLISHED'))).limit(1);return row??null;
}
