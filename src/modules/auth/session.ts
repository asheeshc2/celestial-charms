import { eq } from 'drizzle-orm';
import type { AppDb } from '../../db/client';
import { userRole } from '../../db/schema';
import type { Actor } from '../shared/types';
import { ServiceError } from '../../lib/errors';
import { createAuth } from './config';
import { getAuthRuntime } from './runtime';
export async function requireActor(headers:Headers,db?:AppDb,auth?:ReturnType<typeof createAuth>):Promise<Actor> {
 const connection=db??getAuthRuntime().db;
 const library=auth??getAuthRuntime().auth;
 const current=await library.api.getSession({headers,query:{disableCookieCache:true}});
 if (!current) throw new ServiceError('UNAUTHENTICATED','Sign in to continue.');
 const roles=await connection.select().from(userRole).where(eq(userRole.userId,current.user.id));
 if(!roles.length) throw new ServiceError('UNAUTHENTICATED','Sign in to continue.');
 return {id:current.user.id,roles:roles.map(row=>row.roleName)};
}
