import {isIP} from 'node:net';
import {timingSafeEqual} from 'node:crypto';
import {scopedHash} from '../../modules/requests/idempotency';
// A forwarding header is not a source of identity unless an explicitly configured
// trusted ingress overwrites both headers and protects its shared assertion.
export function trustedIpHash(request:Request):string{
 const secret=process.env.TRUSTED_PROXY_SHARED_SECRET;
 const assertion=request.headers.get('x-cc-proxy-secret');
 const candidate=request.headers.get('x-cc-client-ip');
 if(secret&&Buffer.byteLength(secret,'utf8')>=32&&assertion&&candidate&&isIP(candidate)&&Buffer.byteLength(assertion)===Buffer.byteLength(secret)&&timingSafeEqual(Buffer.from(assertion),Buffer.from(secret)))return scopedHash('ip',candidate);
 // A single conservative unknown-IP bucket; never trust spoofable X-Forwarded-For.
 return scopedHash('ip','unknown');
}
