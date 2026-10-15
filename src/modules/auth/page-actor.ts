import { headers } from 'next/headers';
import { redirect,notFound } from 'next/navigation';
import { ServiceError } from '../../lib/errors';
import { requireActor } from './session';
import { assertPermission,type Permission } from './permissions';
export async function requirePageActor(permission?:Permission){
 try {const actor=await requireActor(await headers());if(permission)assertPermission(actor,permission);return actor;}
 catch(error){if(error instanceof ServiceError && error.code==='UNAUTHENTICATED')redirect('/admin/login');if(error instanceof ServiceError && error.code==='FORBIDDEN')notFound();throw error;}
}
