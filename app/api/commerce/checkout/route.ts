import {NextRequest} from 'next/server';
import {ORDER_COOKIE,attachOrderCookie,commerceRuntime,failure,jsonBody,rateLimit,response,sameOrigin,requireSalesReady,releaseResponse,requireCheckoutTestAccess} from '@/lib/commerce-server';
import {CommerceError} from '@/lib/commerce/index';
export const runtime='nodejs';
export async function POST(req:NextRequest){
  try{sameOrigin(req);const body=await jsonBody(req);const settings=requireSalesReady();requireCheckoutTestAccess(req);const service=commerceRuntime();await rateLimit(req,'checkout');
    if(typeof body.tierId!=='string'||typeof body.email!=='string'||body.acceptedTerms!==true)throw new CommerceError(400,'invalid_checkout');
    await releaseResponse(settings.releaseVersion,'HEAD');
    const orderCookie = req.cookies.get(ORDER_COOKIE)?.value;
    const result = await service.createCheckout(
      { tierId: body.tierId, email: body.email, acceptedTerms: body.acceptedTerms, orderCookie },
      // Block rapid repeats across instances before the new cookie arrives.
      // Include the previous cookie so an expired session can be replaced immediately.
      (email, tierId) => rateLimit(req, JSON.stringify(['checkout-create', settings.mode, email, tierId, orderCookie]), 1, 60),
    );
    return attachOrderCookie(response({checkoutUrl:result.checkoutUrl}),result.orderCookie);
  }catch(e){return failure(e);}
}
