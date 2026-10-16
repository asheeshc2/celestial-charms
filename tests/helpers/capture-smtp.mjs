// An isolated loopback SMTP receiver for the enabled-customer Playwright project.
import { createServer } from 'node:net';
import { appendFileSync,mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
const file=process.env.CAPTURE_MAIL_FILE;
if(process.env.TEST_PURPOSE!=='celestial-charms-foundation'||!file)throw Error('Test-only SMTP fixture requires isolated test environment');
mkdirSync(dirname(file),{recursive:true});
const server=createServer(socket=>{
 let buffer='',data=false,lines=[];
 socket.write('220 capture.test ESMTP\r\n');
 socket.on('data',chunk=>{
  buffer+=chunk.toString('utf8');
  let index;
  while((index=buffer.indexOf('\n'))!==-1){
   const line=buffer.slice(0,index).replace(/\r$/,'');buffer=buffer.slice(index+1);
   if(data){
    if(line==='.'){
     appendFileSync(file,JSON.stringify({raw:lines.join('\n')})+'\n',{mode:0o600});
     data=false;lines=[];socket.write('250 queued\r\n');
    }else lines.push(line.startsWith('..')?line.slice(1):line);
    continue;
   }
   if(/^EHLO\b/i.test(line))socket.write('250-capture.test\r\n250 SIZE 100000\r\n');
   else if(/^HELO\b/i.test(line))socket.write('250 capture.test\r\n');
   else if(/^MAIL FROM:|^RCPT TO:/i.test(line))socket.write('250 accepted\r\n');
   else if(/^DATA$/i.test(line)){data=true;socket.write('354 send data\r\n');}
   else if(/^QUIT$/i.test(line)){socket.write('221 bye\r\n');socket.end();}
   else socket.write('500 unsupported\r\n');
  }
 });
});
server.listen(25258,'127.0.0.1');
