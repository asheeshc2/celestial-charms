import { afterEach, describe, expect, it, vi } from 'vitest';
import { verifySmtp } from '../../src/modules/mail/transport';
import type { DeliveryConfig } from '../../src/modules/mail/transport';

const config: DeliveryConfig = {host:'smtp.example.com',port:587,tlsMode:'starttls',username:'operator',senderAddress:'sender@example.com',senderName:'Sender',password:'private-app-password'};
afterEach(()=>vi.restoreAllMocks());
describe('SMTP connection check',()=>{
 it('pins public DNS, uses mandatory TLS and auth, verifies and closes without sending',async()=>{
  const verify=vi.fn().mockResolvedValue(true),close=vi.fn(),sendMail=vi.fn();
  const create=vi.fn().mockReturnValue({verify,close,sendMail});
  await expect(verifySmtp(config,async()=> '93.184.215.14',create)).resolves.toBeUndefined();
  expect(create).toHaveBeenCalledWith(expect.objectContaining({host:'93.184.215.14',port:587,secure:false,requireTLS:true,auth:{user:'operator',pass:'private-app-password'},tls:expect.objectContaining({servername:'smtp.example.com',rejectUnauthorized:true})}));
  expect(verify).toHaveBeenCalledOnce();expect(close).toHaveBeenCalledOnce();expect(sendMail).not.toHaveBeenCalled();
 });
 it.each([
  [{code:'ENOTFOUND',message:'smtp.example.com private-app-password'},'DNS'],
  [{code:'ECONNREFUSED',message:'smtp.example.com private-app-password'},'CONNECT'],
  [{code:'ETIMEDOUT'},'CONNECT'],
  [{code:'ETLS'},'TLS'],
  [{code:'ESOCKET',reason:'certificate verify failed'},'TLS'],
  [{code:'EAUTH',response:'535 smtp.example.com private-app-password'},'AUTH'],
  [{code:'ESOMETHING',response:'smtp.example.com private-app-password'},'UNKNOWN'],
 ] as const)('reports safe %s failures as %s and closes',async(error,category)=>{
  const close=vi.fn(),sendMail=vi.fn();
  const create=vi.fn().mockReturnValue({verify:vi.fn().mockRejectedValue(error),close,sendMail});
  await expect(verifySmtp(config,async()=> '93.184.215.14',create)).rejects.toMatchObject({code:'CONFIGURATION',message:expect.not.stringContaining('smtp.example.com'),category});
  expect(close).toHaveBeenCalledOnce();expect(sendMail).not.toHaveBeenCalled();
 });
 it('requires login even when EHLO omits AUTH instead of treating a connection as verified',async()=>{
  const commands:string[]=[];
  const create:typeof import('nodemailer').default.createTransport=vi.fn((options)=>({
   verify:async()=>{
    // A no-AUTH greeting used to skip login in Nodemailer's verify path.
    if(!options.forceAuth)return true;
    commands.push('AUTH PLAIN');
    throw {code:'EAUTH',response:'502 AUTH unavailable private-app-password'};
   },
   close:vi.fn(),
  })) as unknown as typeof import('nodemailer').default.createTransport;
  await expect(verifySmtp(config,async()=> '93.184.215.14',create)).rejects.toMatchObject({category:'AUTH',message:expect.not.stringContaining('private-app-password')});
  expect(commands).toEqual(['AUTH PLAIN']);
  expect(create).toHaveBeenCalledWith(expect.objectContaining({forceAuth:true}));
 });
 it('turns transport construction failures into a safe unknown category',async()=>{
  const create=vi.fn(()=>{throw Error('smtp.example.com private-app-password');});
  await expect(verifySmtp(config,async()=> '93.184.215.14',create)).rejects.toMatchObject({category:'UNKNOWN',message:expect.not.stringContaining('smtp.example.com')});
 });
 it('classifies blocked or failed DNS without connecting',async()=>{
  const create=vi.fn();
  await expect(verifySmtp(config,async()=>{throw Error('private network smtp.example.com');},create)).rejects.toMatchObject({category:'DNS'});
  expect(create).not.toHaveBeenCalled();
 });
});
