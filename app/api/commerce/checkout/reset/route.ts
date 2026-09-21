import { NextRequest } from 'next/server';
import { CommerceError } from '@/lib/commerce/index';
import { ORDER_COOKIE, clearOrderCookie, commerceRuntime, failure, jsonBody, rateLimit, response, sameOrigin } from '@/lib/commerce-server';

export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    const body = await jsonBody(req);
    if (body.confirmRefundedPurchaseReset !== true) throw new CommerceError(400, 'reset_confirmation_required');
    const service = commerceRuntime();
    await rateLimit(req, 'checkout-reset');
    await service.authorizeRefundedPurchaseReset(req.cookies.get(ORDER_COOKIE)?.value || '');
    // No order or Stripe session is created. The buyer must review the current
    // offer and submit the normal checkout form again, with fresh terms consent.
    return clearOrderCookie(response({ reset: true }));
  } catch (error) { return failure(error); }
}
