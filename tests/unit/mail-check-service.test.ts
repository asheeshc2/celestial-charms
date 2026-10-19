import {afterEach,expect,it,vi} from 'vitest';
import type {AppDb} from '../../src/db/client';
import type {Actor} from '../../src/modules/shared/types';
import {SmtpCheckError} from '../../src/modules/mail/transport';
const verify=vi.hoisted(()=>vi.fn());
const consume=vi.hoisted(()=>vi.fn().mockResolvedValue({allowed:true}));
vi.mock('../../src/modules/mail/transport',async(importOriginal)=>({
 ...(await importOriginal<typeof import('../../src/modules/mail/transport')>()),verifySmtp:verify,
}));
vi.mock('../../src/modules/auth/rate-limit',()=>({persistentAuthLimiter:()=>({consume})}));
vi.mock('../../src/modules/mail/crypto',()=>({mailKeyAvailable:()=>true,decryptPassword:()=> 'secret'}));
vi.mock('../../src/db/transaction',()=>({appendAudit:vi.fn()}));
import {checkOwnerSmtp,saveMailSettings} from '../../src/modules/mail/service';
const actor:Actor={id:'owner-id',roles:['OWNER']};
function database(){
 let version=2;
 const row=()=>({id:'primary',version,host:'smtp.example.com',port:587,tlsMode:'starttls',username:'operator',senderAddress:'sender@example.com',senderName:'Sender',passwordCiphertext:'ciphertext'});
 const db={select:()=>({from:()=>({
  innerJoin:()=>({where:()=>({limit:async()=>[{email:'owner@example.com'}]})}),
  where:()=>({limit:async()=>[row()]}),
 })})} as unknown as AppDb;
 return {db,setVersion:(next:number)=>{version=next;}};
}
afterEach(()=>{verify.mockReset();consume.mockReset().mockResolvedValue({allowed:true});});
it('rejects a stale tab before consuming the check limit or contacting SMTP',async()=>{
 const {db,setVersion}=database();setVersion(3);
 await expect(checkOwnerSmtp(db,actor,2)).rejects.toMatchObject({code:'CONFLICT'});
 expect(verify).not.toHaveBeenCalled();expect(consume).not.toHaveBeenCalled();
});
it('returns a conflict if a second tab saves while SMTP verification is in flight',async()=>{
 const {db,setVersion}=database();let finish!:()=>void;
 verify.mockImplementation(()=>new Promise<void>(resolve=>{finish=resolve;}));
 const checking=checkOwnerSmtp(db,actor,2);
 await vi.waitFor(()=>expect(verify).toHaveBeenCalledOnce());
 setVersion(3);finish();
 await expect(checking).rejects.toMatchObject({code:'CONFLICT'});
});
it('returns a conflict over an authentication failure when another tab saves during verification',async()=>{
 const {db,setVersion}=database();let fail!:(error:unknown)=>void;
 verify.mockImplementation(()=>new Promise<void>((_resolve,reject)=>{fail=reject;}));
 const checking=checkOwnerSmtp(db,actor,2);
 await vi.waitFor(()=>expect(verify).toHaveBeenCalledOnce());
 setVersion(3);fail(new SmtpCheckError('AUTH'));
 await expect(checking).rejects.toMatchObject({code:'CONFLICT'});
});
it('does not reset delivery proof, version, or issue an update on a canonical no-op save',async()=>{
 const proof=new Date('2026-01-01T00:00:00.000Z');
 const row={id:'primary',version:2,host:'smtp.example.com',port:587,tlsMode:'starttls',username:'operator',senderAddress:'sender@example.com',senderName:'Sender',passwordCiphertext:'ciphertext',deliveryConfirmedAt:proof};
 const update=vi.fn(()=>({set:()=>({where:async()=>undefined})}));
 const tx={
  select:()=>({from:()=>({
   innerJoin:()=>({where:()=>({limit:async()=>[{email:'owner@example.com'}]})}),
   where:()=>({for:async()=>[row]}),
  })}),
  update,
 };
 const db={transaction:async(fn:(transaction:typeof tx)=>Promise<unknown>)=>fn(tx)} as unknown as AppDb;
 const saved=await saveMailSettings(db,actor,{host:'SMTP.EXAMPLE.COM',port:587,tlsMode:'starttls',username:'operator',senderAddress:'sender@example.com',senderName:' Sender ',password:'',removePassword:false},2);
 expect(saved.version).toBe(2);
 expect(saved.deliveryConfirmedAt).toBe(proof.toISOString());
 expect(update).not.toHaveBeenCalled();
});
it('checks the expected saved version without mutating delivery proof',async()=>{
 const {db}=database();verify.mockResolvedValue(undefined);
 await expect(checkOwnerSmtp(db,actor,2)).resolves.toBeUndefined();
 expect(verify).toHaveBeenCalledWith(expect.objectContaining({host:'smtp.example.com',password:'secret'}));
});
