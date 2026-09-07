import { createHash } from 'node:crypto';
import { NextRequest, after } from 'next/server';
import { CommerceError } from '@/lib/commerce/index';
import { attachOrderCookie, commerceRuntime, commerceSettings, failure, jsonBody, rateLimit, response, sameOrigin } from '@/lib/commerce-server';

export const runtime = 'nodejs';
export async function POST(req: NextRequest) {
  try {
    sameOrigin(req);
    const body = await jsonBody(req);
    const commerce = commerceRuntime();
    await rateLimit(req, 'recovery', 12);
    if (typeof body.token === 'string') {
      const result = await commerce.consumeRecovery(body.token);
      return attachOrderCookie(response({ recovered: true, order: result.order }), result.orderCookie);
    }
    if (!process.env.RESEND_API_KEY || !process.env.OS_RECOVERY_FROM) throw new CommerceError(503, 'recovery_mail_not_configured');
    if(typeof body.email!=='string'||body.email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()))throw new CommerceError(400,'invalid_email');
    // Matching and unknown addresses schedule the same background lookup, so provider
    // errors and latency cannot reveal a matching purchase through the response.
    const email=body.email;
    after(async()=>{
      try{
        const recovery=await commerce.issueRecovery(email);
        if(!recovery)return;
      // Fragment is consumed in the browser and never included in HTTP request logs.
      const url = `${commerceSettings().siteUrl}/wieman-os/recover#${recovery.token}`;
      const sent = await fetch('https://api.resend.com/emails', {
        method: 'POST', cache: 'no-store', redirect: 'error', signal: AbortSignal.timeout(15000),
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json', 'Idempotency-Key': `os-recovery-${createHash('sha256').update(recovery.token).digest('hex')}` },
        body: JSON.stringify({ from: process.env.OS_RECOVERY_FROM, to: [recovery.email], subject: 'Your Wieman OS purchase access', text: `You requested access to your Wieman OS purchase. Open this link within 15 minutes:\n\n${url}\n\nThis link works once. Do not forward it. If you did not request it, ignore this email.\n\nWieman Systems` }),
      });
      // Do not reveal account existence through different success/error responses.
      if (!sent.ok) console.error('Wieman OS recovery delivery failed:', sent.status);
      }catch{console.error('Wieman OS recovery delivery failed');}
    });
    return response({ message: 'If a purchase matches, a one-use link will arrive shortly. Check spam too. Wait one minute before requesting another link.' });
  } catch (e) { return failure(e); }
}
