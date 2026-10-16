import { handleCustomerAuth } from '../../../../modules/customer-auth/http';
export const dynamic='force-dynamic';
export async function GET(request:Request){return handleCustomerAuth(request);}
export async function POST(request:Request){return handleCustomerAuth(request);}
