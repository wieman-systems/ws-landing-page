import {NextRequest} from 'next/server';
import {boundedBody,commerceRuntime,failure,response} from '@/lib/commerce-server';
export const runtime='nodejs';
export async function POST(req:NextRequest){
  try{return response(await commerceRuntime().handleWebhook(await boundedBody(req,256*1024),req.headers.get('stripe-signature')||''));}catch(e){return failure(e);}
}
