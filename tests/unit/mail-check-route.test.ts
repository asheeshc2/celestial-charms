import {afterEach,expect,it,vi} from 'vitest';
import {ServiceError} from '../../src/lib/errors';
import {SmtpCheckError} from '../../src/modules/mail/transport';
const actor={id:'owner-id',roles:['OWNER']};
const authorize=vi.hoisted(()=>vi.fn());
const check=vi.hoisted(()=>vi.fn());
vi.mock('../../src/modules/auth/http',async(importOriginal)=>{
 const actual=await importOriginal<typeof import('../../src/modules/auth/http')>();
 return {...actual,authorizeAdminRequest:authorize};
});
vi.mock('../../src/modules/auth/runtime',()=>({getAuthRuntime:()=>({db:{},origin:'https://admin.example.com'})}));
vi.mock('../../src/modules/mail/service',()=>({checkOwnerSmtp:check}));
import {POST} from '../../src/app/api/admin/mail/check/route';
const request=(origin='https://admin.example.com',body:unknown={expectedVersion:2})=>new Request('https://admin.example.com/api/admin/mail/check',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify(body)});
afterEach(()=>{vi.resetAllMocks();});
it('denies anonymous and non-owner requests before connection check',async()=>{
 authorize.mockRejectedValueOnce(new ServiceError('UNAUTHENTICATED','no session')).mockResolvedValueOnce(actor);
 check.mockRejectedValueOnce(new ServiceError('FORBIDDEN','owner access required'));
 expect((await POST(request())).status).toBe(401);
 expect((await POST(request())).status).toBe(403);
 expect(check).toHaveBeenCalledTimes(1);
});
it('rejects wrong origin before checking saved SMTP',async()=>{
 authorize.mockResolvedValue(actor);
 expect((await POST(request('https://evil.example.com'))).status).toBe(403);
 expect(check).not.toHaveBeenCalled();
});
it('returns rate limits and missing-key failures without connection categories',async()=>{
 authorize.mockResolvedValue(actor);
 check.mockRejectedValueOnce(new ServiceError('RATE_LIMITED','Try again later.')).mockRejectedValueOnce(new ServiceError('CONFIGURATION','Mail is not configured.'));
 const limited=await POST(request());
 expect(limited.status).toBe(429);
 expect(JSON.stringify(await limited.json())).not.toMatch(/smtp\.example\.com|password|category/);
 const unconfigured=await POST(request());
 expect(unconfigured.status).toBe(500);
 expect(JSON.stringify(await unconfigured.json())).not.toMatch(/smtp\.example\.com|password|category/);
});
it('requires a safe expected version and passes it to the service',async()=>{
 authorize.mockResolvedValue(actor);
 for(const value of [-1,1.5,'2',null]){
  expect((await POST(request(undefined,{expectedVersion:value}))).status).toBe(400);
 }
 expect(check).not.toHaveBeenCalled();
 const response=await POST(request());
 expect(response.status).toBe(200);
 expect(check).toHaveBeenCalledWith(expect.anything(),actor,2);
});
it('returns a conflict instead of another tab’s SMTP check result',async()=>{
 authorize.mockResolvedValue(actor);
 check.mockRejectedValueOnce(new ServiceError('CONFLICT','SMTP settings changed.'));
 const response=await POST(request());
 expect(response.status).toBe(409);
 expect(await response.json()).toEqual({error:{code:'CONFLICT',message:'The resource changed. Please retry.'}});
});
it('returns safe connection category without exposing provider response',async()=>{
 authorize.mockResolvedValue(actor);
 check.mockRejectedValueOnce(new SmtpCheckError('AUTH')).mockResolvedValueOnce(undefined);
 const failed=await POST(request());
 expect(await failed.json()).toEqual({data:{verified:false,category:'AUTH'}});
 expect(failed.headers.get('Cache-Control')).toContain('no-store');
 const succeeded=await POST(request());
 expect(await succeeded.json()).toEqual({data:{verified:true}});
});
