import {NextRequest} from 'next/server';
import {ORDER_COOKIE,commerceRuntime,failure,jsonBody,response,sameOrigin} from '@/lib/commerce-server';
export const runtime='nodejs';
export async function GET(req:NextRequest){
  try{return response(await commerceRuntime().readOrder(req.cookies.get(ORDER_COOKIE)?.value||'',{sessionId:req.nextUrl.searchParams.get('session_id')||undefined}));}catch(e){return failure(e);}
}
export async function POST(req:NextRequest){
  try{sameOrigin(req);const body=await jsonBody(req);return response(await commerceRuntime().recordProgress(req.cookies.get(ORDER_COOKIE)?.value||'',body.steps));}catch(e){return failure(e);}
}
