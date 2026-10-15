import {writeFileSync} from 'node:fs';
import {readFileSync} from 'node:fs';
import mysql from 'mysql2/promise';
import type {RowDataPacket} from 'mysql2';
import {assertOwnedContainer, configurationError} from './test-target';

// Run only after Compose has started the independent, loopback-only recovery server.
assertOwnedContainer('mysql-restore');
const secret=readFileSync('.tools/secrets/mysql-root','utf8').trim();
const conn=await mysql.createConnection({host:'127.0.0.1',port:3319,user:'root',password:secret});
try{
 const [rows]=await conn.query<RowDataPacket[]>('SELECT @@server_uuid uuid');
 const uuid=rows[0]?.uuid;
 if(typeof uuid!=='string'||!uuid)configurationError();
 writeFileSync('.tools/restore-target.json',JSON.stringify({serverUuid:uuid}),{mode:0o600});
 console.log('Independent guarded restore server recorded.');
}finally{await conn.end();}
