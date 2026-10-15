import { randomBytes, randomUUID } from 'node:crypto';
import { hashPassword } from 'better-auth/crypto';
import type { AppDb } from '../../src/db/client';
import { account } from '../../src/db/schema';
import type { Role } from '../../src/modules/shared/types';
import { seedActor } from './fixtures';
import { assertTestDb } from './db';
// No operational fixture: guard BEFORE writing an identity; never print secrets.
export async function seedStaff(db:AppDb, roles:Role[]) {
 await assertTestDb(db);
 const actor=await seedActor(db,roles);
 const email=`synthetic-${actor.id}@example.invalid`;
 const password=randomBytes(24).toString('base64url');
 await db.insert(account).values({id:randomUUID(),userId:actor.id,accountId:actor.id,providerId:'credential',password:await hashPassword(password)});
 return {actor,email,password};
}
