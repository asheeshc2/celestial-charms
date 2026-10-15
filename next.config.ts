import type { NextConfig } from 'next';
const config: NextConfig = { poweredByHeader: false, agentRules: false,
 async headers(){return ['/admin/:path*','/api/admin/:path*','/api/auth/:path*'].map(source=>({source,headers:[{key:'Cache-Control',value:'private, no-store, max-age=0'},{key:'X-Robots-Tag',value:'noindex, nofollow'},{key:'Referrer-Policy',value:'no-referrer'},{key:'X-Content-Type-Options',value:'nosniff'}]}));}
};
export default config;
