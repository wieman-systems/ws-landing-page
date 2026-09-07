import {NextRequest} from 'next/server';
import {boundedBody,commerceRuntime,commerceSettings,failure,response} from '@/lib/commerce-server';
import {createSupabaseStore} from '@/lib/commerce/index';
import {deliverPurchaseNotification} from '@/lib/commerce/notifications';
export const runtime='nodejs';
export async function POST(req:NextRequest){
  try{
    const result=await commerceRuntime().handleWebhook(await boundedBody(req,256*1024),req.headers.get('stripe-signature')||'');
    // Always check the durable outbox. Browser reconciliation or an earlier duplicate
    // may already have fulfilled the order while delivery is still pending.
    if('orderId' in result && typeof result.orderId==='string'){
      const settings=commerceSettings();
      await deliverPurchaseNotification({orderId:result.orderId,livemode:settings.mode==='live',siteUrl:settings.siteUrl,
        store:createSupabaseStore({url:process.env.OS_COMMERCE_URL!,serviceKey:process.env.OS_COMMERCE_SECRET_KEY!}),
        from:process.env.OS_RECOVERY_FROM||'',apiKey:process.env.RESEND_API_KEY||''});
    }
    return response(result);
  }catch(e){return failure(e);}
}
