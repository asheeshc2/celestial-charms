import { createAuthEndpoint } from 'better-auth/api';
import { z } from 'zod';
// Supported server-only plugin API: never registered as an HTTP endpoint.
// Uses Better Auth's configured password codec and internal adapter, exactly
// like the pinned admin/create-user and admin/set-user-password implementations.
export const credentialPlugin = {
 id:'staff-credentials',
 endpoints:{
  createStaffCredential:createAuthEndpoint.serverOnly({method:'POST',body:z.object({email:z.email(),password:z.string().min(12).max(128)})},async ctx=>{
   const created=await ctx.context.internalAdapter.createUser({email:ctx.body.email,name:'Staff',emailVerified:false},{method:'admin'});
   await ctx.context.internalAdapter.createAccount({userId:created.id,accountId:created.id,providerId:'credential',password:await ctx.context.password.hash(ctx.body.password)});
   return {userId:created.id};
  }),
  resetStaffCredential:createAuthEndpoint.serverOnly({method:'POST',body:z.object({userId:z.string(),password:z.string().min(12).max(128)})},async ctx=>{
   await ctx.context.internalAdapter.updatePassword(ctx.body.userId,await ctx.context.password.hash(ctx.body.password));
   return {success:true};
  }),
 },
};
