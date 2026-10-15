import {ServiceError} from '../../lib/errors';
export function assertMutationOrigin(request:Request,expected:string):void{
 let origin:string;try{origin=new URL(expected).origin;}catch{throw new ServiceError('CONFIGURATION','Invalid application origin');}
 if(request.headers.get('origin')!==origin)throw new ServiceError('FORBIDDEN','Invalid mutation origin');
}
