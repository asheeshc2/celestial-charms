// This module is compiled only into the explicit Playwright development server.
// Production uses src/modules/mail/transport.ts and retains public-IP/TLS validation.
import nodemailer from 'nodemailer';
import type { DeliveryConfig } from '../../src/modules/mail/transport';
export async function deliverSmtp(_config:DeliveryConfig,to:string,subject:string,text:string):Promise<void>{
 if(process.env.NODE_ENV!=='development'||process.env.PLAYWRIGHT_CAPTURE_SMTP!=='true')throw Error('Capture transport is test-only');
 const transport=nodemailer.createTransport({host:'127.0.0.1',port:25258,secure:false,ignoreTLS:true});
 try{await transport.sendMail({from:'capture@example.invalid',to,subject,text});}finally{transport.close();}
}
