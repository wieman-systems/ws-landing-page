import 'server-only';
import { createHash, timingSafeEqual } from 'node:crypto';
import { NextRequest, NextResponse } from 'next/server';
import { WIEMAN_OS_OFFER } from './product';
import { createCommerce, createStripeClient, createSupabaseStore, CommerceError, ORDER_COOKIE_MAX_AGE } from './commerce/index';
import { checkoutGuidance } from './commerce/checkout-guidance';

export const ORDER_COOKIE = 'wo_order';
export const RELEASE_BUCKET = 'wieman-os-releases';
export const RELEASE_MAX_BYTES = 32 * 1024 * 1024;
export function validReleaseVersion(value: unknown): value is string {
  return typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(value);
}
export function commerceSettings() {
  const siteUrl = process.env.OS_SITE_URL || 'https://www.wiemansystems.com';
  const mode = process.env.OS_STRIPE_MODE || 'test';
  const key = process.env.OS_STRIPE_SECRET_KEY || '';
  const taxMode = process.env.OS_TAX_MODE || 'none';
  const releaseVersion = process.env.OS_RELEASE_VERSION || '';
  const backendConfigured = Boolean(
    key && process.env.OS_STRIPE_WEBHOOK_SECRET && process.env.OS_COMMERCE_URL &&
    process.env.OS_COMMERCE_SECRET_KEY
  );
  const recoveryConfigured = Boolean(process.env.RESEND_API_KEY && process.env.OS_RECOVERY_FROM);
  const configured = Boolean(backendConfigured && recoveryConfigured && process.env.OS_COMMERCE_ENABLED === '1' &&
    process.env.OS_RELEASE_VERIFIED === '1' && validReleaseVersion(releaseVersion) && ['none','automatic'].includes(taxMode) &&
    process.env.OS_STRIPE_PRICE_SELF_SERVE && process.env.OS_STRIPE_PRICE_ASSISTANCE &&
    (mode==='live'||(process.env.OS_TEST_ACCESS_TOKEN||'').length>=32));
  return { siteUrl, mode, key, taxMode, releaseVersion, backendConfigured, recoveryConfigured, configured };
}
function databaseSettings() {
  const key = process.env.OS_COMMERCE_SECRET_KEY || '';
  let url: URL;
  try { url = new URL(process.env.OS_COMMERCE_URL || ''); } catch { throw new CommerceError(503,'store_config'); }
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash||!key)throw new CommerceError(503,'store_config');
  return {url:url.origin,key};
}
export function commerceRuntime() {
  const s = commerceSettings();
  // Pausing new sales must not disable paid downloads, recovery, or payment webhooks.
  if (!s.backendConfigured) throw new CommerceError(503, 'commerce_not_configured');
  if (!['test','live'].includes(s.mode) || !new RegExp(`^(sk|rk)_${s.mode}_`).test(s.key)) throw new CommerceError(503, 'mode_mismatch', 'Checkout is temporarily unavailable.');
  if (!['none','automatic'].includes(s.taxMode)) throw new CommerceError(503,'tax_config');
  const url = new URL(s.siteUrl);
  if (url.origin !== s.siteUrl || (url.protocol !== 'https:' && !(s.mode === 'test' && ['localhost','127.0.0.1'].includes(url.hostname)))) throw new CommerceError(503, 'site_config', 'Checkout is temporarily unavailable.');
  const db=databaseSettings();
  return createCommerce({
    offer: { version: WIEMAN_OS_OFFER.version, tiers: WIEMAN_OS_OFFER.tiers.map(t => ({
      id:t.id, amountCents:t.amountCents, currency:WIEMAN_OS_OFFER.currency,
      // Catalog configuration is needed for new sales only. Legacy order access
      // uses its own durable prices, even while catalog settings are being changed.
      stripePriceId:process.env.OS_STRIPE_PRICE_SELF_SERVE || 'price_unconfiguredsoftware',
      lineItems:t.lineItems.map(item => ({ id:item.id, amount_cents:item.amountCents, currency:WIEMAN_OS_OFFER.currency,
        stripe_price_id:(item.id==='software'?process.env.OS_STRIPE_PRICE_SELF_SERVE:process.env.OS_STRIPE_PRICE_ASSISTANCE) || `price_unconfigured${item.id}`,
      })),
    })) },
    siteUrl:s.siteUrl, livemode:s.mode==='live', releaseVersion:s.releaseVersion||undefined, taxMode:s.taxMode as 'none'|'automatic', businessCountry:'US',
    webhookSecret:process.env.OS_STRIPE_WEBHOOK_SECRET!,
    stripe:createStripeClient({secretKey:s.key}),
    store:createSupabaseStore({url:db.url,serviceKey:db.key}),
  });
}
export function requireSalesReady() {
  const settings=commerceSettings();
  if(!settings.configured)throw new CommerceError(503,'launch_pending');
  return settings;
}
export function requireCheckoutTestAccess(req:NextRequest) {
  if(commerceSettings().mode!=='test')return;
  const expected=process.env.OS_TEST_ACCESS_TOKEN||'';const supplied=req.headers.get('x-wieman-test-key')||'';
  if(expected.length<32||supplied.length>1024||!timingSafeEqual(createHash('sha256').update(expected).digest(),createHash('sha256').update(supplied).digest()))throw new CommerceError(403,'test_access_required');
}
export async function releaseResponse(version:string,method:'HEAD'|'GET'='HEAD') {
  if(!validReleaseVersion(version))throw new CommerceError(503,'release_config');
  const {url,key}=databaseSettings();let upstream:Response;
  try {
    upstream=await fetch(`${url}/storage/v1/object/authenticated/${RELEASE_BUCKET}/${encodeURIComponent(version)}.zip`,{method,headers:{apikey:key,Authorization:`Bearer ${key}`},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(method==='HEAD'?10000:30000)});
  } catch {throw new CommerceError(503,'release_unavailable');}
  const type=upstream.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
  const length=Number(upstream.headers.get('content-length'));
  if(upstream.status!==200||upstream.redirected||!['application/zip','application/octet-stream','application/x-zip-compressed'].includes(type||'')||!Number.isSafeInteger(length)||length<22||length>RELEASE_MAX_BYTES){await upstream.body?.cancel();throw new CommerceError(503,'release_unavailable');}
  return upstream;
}
export function response(body: unknown, status=200) {
  return NextResponse.json(body,{status,headers:{'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Robots-Tag':'noindex, nofollow','X-Content-Type-Options':'nosniff'}});
}
export function attachOrderCookie(res:NextResponse,value:string) {
  res.cookies.set(ORDER_COOKIE,value,{httpOnly:true,secure:commerceSettings().siteUrl.startsWith('https:'),sameSite:'lax',path:'/',maxAge:ORDER_COOKIE_MAX_AGE});
  return res;
}
export function clearOrderCookie(res:NextResponse) {
  res.cookies.set(ORDER_COOKIE,'',{httpOnly:true,secure:commerceSettings().siteUrl.startsWith('https:'),sameSite:'lax',path:'/',maxAge:0});
  return res;
}
export function sameOrigin(req:NextRequest) {
  if (req.headers.get('origin') !== commerceSettings().siteUrl) throw new CommerceError(403,'forbidden','Please use the checkout on this website.');
}
export async function boundedBody(req:Request,limit=16384) {
  if (Number(req.headers.get('content-length')) > limit) throw new CommerceError(413,'too_large','Request is too large.');
  const reader=req.body?.getReader(); if(!reader) return '';
  const chunks:Uint8Array[]=[];let size=0;
  for (;;) { const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>limit){await reader.cancel();throw new CommerceError(413,'too_large','Request is too large.');}chunks.push(value); }
  return Buffer.concat(chunks).toString('utf8');
}
export async function jsonBody(req:Request) {
  if(req.headers.get('content-type')?.split(';')[0].trim().toLowerCase()!=='application/json')throw new CommerceError(415,'content_type','Use JSON.');
  const raw=await boundedBody(req);let b;
  try{b=JSON.parse(raw);}catch{throw new CommerceError(400,'invalid_json','Invalid request.');}
  if(!b||typeof b!=='object'||Array.isArray(b))throw new CommerceError(400,'invalid_json','Invalid request.');return b;
}
export function failure(e:unknown) {
  const err=e instanceof CommerceError?e:new CommerceError(503,'unavailable');
  const status=typeof err.status==='number'&&err.status>=400&&err.status<600?err.status:503;
  const messages:Record<number,string>={400:'Please check your details and try again.',401:'Open your purchase in the original browser, or recover access by email.',403:'This request is not allowed.',404:'Purchase not found.',409:'This purchase cannot be completed in its current state.',413:'Request is too large.',415:'Use JSON.',422:'Please check your details.',429:'Too many attempts. Please try again later.',503:'The service is temporarily unavailable. Your payment will not be repeated by this page.'};
  const code=/^[a-z_]+$/.test(err.code)?err.code:'unavailable';
  console.error('Wieman OS commerce:',status,code);
  const res=response({error:checkoutGuidance(code)?.message||messages[status]||'Request failed.',code},status);
  if(err.orderCookie)attachOrderCookie(res,err.orderCookie);return res;
}
export async function rateLimit(req:NextRequest,kind:string,max=8,windowSeconds=3600) {
  const {url,key}=databaseSettings();
  // Store only a salted digest; Vercel overwrites x-real-ip at its edge.
  const ip=req.headers.get('x-real-ip')||'unknown';
  const bucket=createHash('sha256').update(`${key}:${kind}:${ip}`).digest('hex');
  const r=await fetch(`${url}/rest/v1/rpc/os_commerce_rate_limit`,{method:'POST',headers:{apikey:key,Authorization:`Bearer ${key}`,'Content-Type':'application/json'},body:JSON.stringify({bucket_key:bucket,max_hits:max,window_seconds:windowSeconds}),cache:'no-store',redirect:'error',signal:AbortSignal.timeout(10000)});
  if(!r.ok)throw new CommerceError(503,'rate_store','Service unavailable.');
  if(await r.json()!==true)throw new CommerceError(429,'rate_limited','Too many requests.');
}
