import {eq} from 'drizzle-orm';
import type {AppDb} from '../../db/client';
import {customerProfile,customerUser} from '../../db/schema';
import {ServiceError} from '../../lib/errors';
const states=new Set('AN AP AR AS BR CG CH DD DL DN GA GJ HR HP JH JK KA KL LA LD MH ML MN MP MZ NL OD PB PY RJ SK TN TR TS UK UP WB'.split(' '));
export type ProfileInput={name:string;phone:string;stateCode:string;pinCode:string};
export async function getCustomerProfile(db:AppDb,customerId:string){
 const [row]=await db.select({name:customerProfile.name,phone:customerProfile.phone,stateCode:customerProfile.state,pinCode:customerProfile.pinCode,email:customerUser.email}).from(customerUser).leftJoin(customerProfile,eq(customerUser.id,customerProfile.customerId)).where(eq(customerUser.id,customerId)).limit(1);
 if(!row)throw new ServiceError('UNAUTHENTICATED','Customer not found');
 return row;
}
export async function saveCustomerProfile(db:AppDb,customerId:string,input:unknown){
 if(!input||typeof input!=='object'||Array.isArray(input))throw new ServiceError('VALIDATION','Invalid profile');
 const value=input as Record<string,unknown>;
 if(Object.keys(value).some(key=>!['name','phone','stateCode','pinCode'].includes(key))||typeof value.name!=='string'||!value.name.trim()||Buffer.byteLength(value.name,'utf8')>255||!(/^[\p{L}\p{M}\s.'-]+$/u).test(value.name)||typeof value.phone!=='string'||!(/^(?:\+91|0)?[6-9][0-9]{9}$/).test(value.phone)||typeof value.stateCode!=='string'||!states.has(value.stateCode)||typeof value.pinCode!=='string'||!(/^[1-9][0-9]{5}$/).test(value.pinCode))throw new ServiceError('VALIDATION','Invalid profile');
 const {name,phone,stateCode,pinCode}=value as ProfileInput;
 await db.insert(customerProfile).values({customerId,name,phone,state:stateCode,pinCode}).onDuplicateKeyUpdate({set:{name,phone,state:stateCode,pinCode}});
 return getCustomerProfile(db,customerId);
}
