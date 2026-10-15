import {eq,and} from 'drizzle-orm';
import type {AppDb} from '../../db/client';
import {contentPage,userRole} from '../../db/schema';
import type {Actor} from '../shared/types';
import {assertPermission} from '../auth/permissions';
import {CONTENT_SLUGS} from './types';
export async function getPublishedContent(db:AppDb,slug:string):Promise<{slug:string;title:string;markdown:string;version:string}|null>{
 if(!CONTENT_SLUGS.includes(slug as never))return null;
 const [row]=await db.select({slug:contentPage.slug,title:contentPage.title,markdown:contentPage.body,version:contentPage.version}).from(contentPage).where(and(eq(contentPage.slug,slug),eq(contentPage.status,'PUBLISHED'))).limit(1);
 return row?.markdown.trim()?row:null;
}
export async function listContent(db:AppDb,actor:Actor){
 assertPermission(actor,'settings.read');const roles=await db.select({name:userRole.roleName}).from(userRole).where(eq(userRole.userId,actor.id));assertPermission({id:actor.id,roles:roles.map(r=>r.name)},'settings.read');
 const rows=await db.select({slug:contentPage.slug,title:contentPage.title,markdown:contentPage.body,status:contentPage.status,version:contentPage.version}).from(contentPage);
 return rows;
}
