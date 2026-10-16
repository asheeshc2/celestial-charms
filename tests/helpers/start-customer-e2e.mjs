import {spawn} from 'node:child_process';
const smtp=spawn(process.execPath,['tests/helpers/capture-smtp.mjs'],{stdio:'inherit'});
const next=spawn(process.execPath,['node_modules/next/dist/bin/next','dev','--webpack','--hostname','127.0.0.1','--port','3101'],{stdio:'inherit'});
function stop(){smtp.kill('SIGTERM');next.kill('SIGTERM');}
process.on('SIGTERM',stop);process.on('SIGINT',stop);
next.on('exit',code=>{stop();process.exit(code??1);});
smtp.on('exit',code=>{if(code!==null&&code!==0){stop();process.exit(code);}});
