import {NextRequest,NextResponse} from 'next/server';
import {ORDER_COOKIE,commerceRuntime,failure,releaseResponse,rateLimit} from '@/lib/commerce-server';
export const runtime='nodejs';
export async function GET(req:NextRequest){
  try{
    await rateLimit(req,'download',30);
    const entitlement=await commerceRuntime().authorizeDownload(req.cookies.get(ORDER_COOKIE)?.value||'');
    const version=entitlement.releaseVersion;
    const upstream=await releaseResponse(version,'GET');
    return new NextResponse(upstream.body,{headers:{'Content-Type':'application/zip','Content-Length':upstream.headers.get('content-length')!,'Content-Disposition':`attachment; filename="wieman-os-${version}.zip"`,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow'}});
  }catch(e){return failure(e);}
}
