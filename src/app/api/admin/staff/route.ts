import { user,userRole } from '../../../../db/schema';
import { eq } from 'drizzle-orm';
import { getAuthRuntime } from '../../../../modules/auth/runtime';
import { requireActor } from '../../../../modules/auth/session';
import { assertPermission } from '../../../../modules/auth/permissions';
import { privateResult,authorizeAdminRequest,assertMutationOrigin,readPrivateJson } from '../../../../modules/auth/http';
import { provisionStaff,changeStaffRole } from '../../../../modules/auth/provisioning';
import { z } from 'zod';
import { ROLES } from '../../../../modules/shared/types';
import { ServiceError } from '../../../../lib/errors';
export const dynamic='force-dynamic';
export async function GET(request:Request):Promise<Response> {
 return privateResult(async()=>{
  const actor=await requireActor(request.headers);
  assertPermission(actor,'staff.write');
  return getAuthRuntime().db.select({userId:user.id,email:user.email,role:userRole.roleName}).from(user).leftJoin(userRole,eq(user.id,userRole.userId));
 });
}
const provisionSchema=z.object({email:z.email().max(255),role:z.enum(ROLES),password:z.string().min(12).max(128)}).strict();
const roleSchema=z.object({userId:z.uuid(),role:z.enum(ROLES).nullable()}).strict();
export async function POST(request:Request):Promise<Response> {
 return privateResult(async()=>{
  const actor=await authorizeAdminRequest(request,'staff.write');
  assertMutationOrigin(request);
  const parsed=provisionSchema.safeParse(await readPrivateJson(request));
  if(!parsed.success) throw new ServiceError('VALIDATION','Check staff fields.');
  return provisionStaff(getAuthRuntime().db,actor,parsed.data);
 });
}
export async function PATCH(request:Request):Promise<Response> {
 return privateResult(async()=>{
  const actor=await authorizeAdminRequest(request,'staff.write');
  assertMutationOrigin(request);
  const parsed=roleSchema.safeParse(await readPrivateJson(request));
  if(!parsed.success) throw new ServiceError('VALIDATION','Check staff fields.');
  await changeStaffRole(getAuthRuntime().db,actor,parsed.data.userId,parsed.data.role);
  return {success:true};
 });
}
