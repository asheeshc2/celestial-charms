import { eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppDb,AppTx } from '../../db/client';
import { role,userRole,user,session } from '../../db/schema';
import { appendAudit } from '../../db/transaction';
import { ServiceError } from '../../lib/errors';
import type { Actor,Role } from '../shared/types';
import { ROLES } from '../shared/types';
import { assertPermission } from './permissions';
import { createAuth } from './config';
const inputSchema=z.object({email:z.email().max(255).transform(email=>email.toLowerCase()),role:z.enum(ROLES),password:z.string().min(12).max(128)}).strict();
// Trusted local operator plane only. No HTTP routes call these functions.
export async function bootstrapOwner(db:AppDb,input:{email:string;password:string}):Promise<{userId:string}> {
 const parsed=inputSchema.safeParse({...input,role:'OWNER'});
 if(!parsed.success) throw new ServiceError('VALIDATION','Check owner fields.');
 return db.transaction(async tx=>{
  await lockStaff(tx);
  if((await tx.select({id:user.id}).from(user).limit(1).for('update')).length) throw new ServiceError('CONFLICT','Bootstrap requires an empty staff database.');
  const result=await credentialAuth(tx).api.createStaffCredential({body:{email:parsed.data.email,password:parsed.data.password}});
  await tx.insert(userRole).values({userId:result.userId,roleName:'OWNER'});
  await appendAudit(tx,{actorId:result.userId,action:'OWNER_BOOTSTRAP',entityType:'staff',entityId:result.userId,metadata:{reasonCode:'STAFF_CHANGE'}});
  return result;
 });
}
export async function recoverOwner(db:AppDb,input:{email:string;password:string}):Promise<void> {
 const parsed=inputSchema.safeParse({...input,role:'OWNER'});
 if(!parsed.success) throw new ServiceError('VALIDATION','Check owner fields.');
 await db.transaction(async tx=>{
  await lockStaff(tx);
  const [owner]=await tx.select().from(user).where(eq(user.email,parsed.data.email)).for('update');
  if(!owner || !(await currentActor(tx,{id:owner.id,roles:[]})).roles.includes('OWNER')) throw new ServiceError('NOT_FOUND','An existing owner is required.');
  const library=credentialAuth(tx);
  if(!await (await library.$context).internalAdapter.findCredentialAccount(owner.id)) throw new ServiceError('CONFLICT','No credential account exists.');
  await library.api.resetStaffCredential({body:{userId:owner.id,password:parsed.data.password}});
  await tx.delete(session).where(eq(session.userId,owner.id));
  await appendAudit(tx,{actorId:owner.id,action:'OWNER_RECOVERY',entityType:'staff',entityId:owner.id,metadata:{reasonCode:'STAFF_CHANGE'}});
 });
}
export async function lockStaff(tx:AppTx):Promise<void> {
 // This permanent OWNER role row is the stable guard, including zero-owner bootstrap.
 // Every staff mutation acquires it before any role/user reads. Never delete roles.
 await tx.insert(role).values({name:'OWNER'}).onDuplicateKeyUpdate({set:{name:'OWNER'}});
 await tx.select().from(role).where(eq(role.name,'OWNER')).for('update');
}
async function currentActor(tx:AppTx,actor:Actor):Promise<Actor> {
 const roles=await tx.select().from(userRole).where(eq(userRole.userId,actor.id)).for('update');
 return {id:actor.id,roles:roles.map(row=>row.roleName)};
}
function credentialAuth(tx:AppTx) {
 if(!process.env.AUTH_SECRET || !process.env.APP_URL) throw new ServiceError('CONFIGURATION','Auth configuration is missing.');
 return createAuth(tx,{secret:process.env.AUTH_SECRET,baseURL:process.env.APP_URL});
}
export async function provisionStaff(db:AppDb,actor:Actor,input:{email:string;role:Role;password:string}):Promise<{userId:string}> {
 const parsed=inputSchema.safeParse(input);
 if(!parsed.success) throw new ServiceError('VALIDATION','Check staff fields.');
 return db.transaction(async tx=>{
  await lockStaff(tx);
  assertPermission(await currentActor(tx,actor),'staff.write');
  if((await tx.select({id:user.id}).from(user).where(eq(user.email,parsed.data.email))).length) throw new ServiceError('CONFLICT','Staff exists.');
  const result=await credentialAuth(tx).api.createStaffCredential({body:{email:parsed.data.email,password:parsed.data.password}});
  await tx.insert(role).values({name:parsed.data.role}).onDuplicateKeyUpdate({set:{name:parsed.data.role}});
  await tx.insert(userRole).values({userId:result.userId,roleName:parsed.data.role});
  await appendAudit(tx,{actorId:actor.id,action:'STAFF_PROVISION',entityType:'staff',entityId:result.userId,metadata:{reasonCode:'STAFF_CHANGE'}});
  return result;
 });
}
export async function changeStaffRole(db:AppDb,actor:Actor,userId:string,nextRole:Role|null):Promise<void> {
 if(!z.uuid().safeParse(userId).success || (nextRole!==null && !ROLES.includes(nextRole))) throw new ServiceError('VALIDATION','Check staff fields.');
 await db.transaction(async tx=>{
  await lockStaff(tx);
  assertPermission(await currentActor(tx,actor),'staff.write');
  const target=await tx.select().from(user).where(eq(user.id,userId)).for('update');
  if(!target.length) throw new ServiceError('NOT_FOUND','Staff not found.');
  const current=await tx.select().from(userRole).where(eq(userRole.userId,userId)).for('update');
  if(current.some(row=>row.roleName==='OWNER') && nextRole!=='OWNER') {
   const owners=await tx.select().from(userRole).where(eq(userRole.roleName,'OWNER')).for('update');
   if(owners.length<=1) throw new ServiceError('CONFLICT','The final owner must remain.');
  }
  await tx.delete(userRole).where(eq(userRole.userId,userId));
  if(nextRole!==null) {
   await tx.insert(role).values({name:nextRole}).onDuplicateKeyUpdate({set:{name:nextRole}});
   await tx.insert(userRole).values({userId,roleName:nextRole});
  }
  await tx.delete(session).where(eq(session.userId,userId));
  await appendAudit(tx,{actorId:actor.id,action:nextRole===null?'STAFF_DISABLE':'STAFF_ROLE_CHANGE',entityType:'staff',entityId:userId,metadata:{reasonCode:'STAFF_CHANGE'}});
 });
}
