import { eq } from 'drizzle-orm';
import type { AppDb } from '../../db/client';
import { customerUser } from '../../db/schema';
import { ServiceError } from '../../lib/errors';
import { canRegisterCustomers } from './gates';
import { createCustomerAuth } from './config';
import { getCustomerAuthRuntime } from './runtime';
export async function requireVerifiedCustomer(headers:Headers,db?:AppDb,auth?:ReturnType<typeof createCustomerAuth>):Promise<{id:string;email:string}>{
 const runtime=(!db||!auth)?getCustomerAuthRuntime():null;
 const connection=db??runtime!.db,library=auth??runtime!.auth;
 if(!await canRegisterCustomers(connection))throw new ServiceError('UNAUTHENTICATED','Sign in to continue.');
 const session=await library.api.getSession({headers,query:{disableCookieCache:true}});
 if(!session)throw new ServiceError('UNAUTHENTICATED','Sign in to continue.');
 const [person]=await connection.select({id:customerUser.id,email:customerUser.email,emailVerified:customerUser.emailVerified,active:customerUser.active}).from(customerUser).where(eq(customerUser.id,session.user.id)).limit(1);
 if(!person?.active||!person.emailVerified||person.email!==session.user.email)throw new ServiceError('UNAUTHENTICATED','Sign in to continue.');
 return {id:person.id,email:person.email};
}
