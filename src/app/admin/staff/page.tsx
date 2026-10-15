import Link from 'next/link';
import { eq } from 'drizzle-orm';
import { user,userRole } from '../../../db/schema';
import { getAuthRuntime } from '../../../modules/auth/runtime';
import { requirePageActor } from '../../../modules/auth/page-actor';
import { StaffPanel } from '../../../modules/auth/staff-panel';
import { LogoutButton } from '../../../modules/auth/logout-button';
export default async function StaffPage(){
 await requirePageActor('staff.write');
 const staff=await getAuthRuntime().db.select({userId:user.id,email:user.email,role:userRole.roleName}).from(user).leftJoin(userRole,eq(user.id,userRole.userId)).limit(100);
 return <main><h1>Staff access</h1><Link href="/admin">Administration</Link><LogoutButton /><StaffPanel staff={staff} /></main>;
}
