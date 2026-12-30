import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks, createRequire } from 'node:module';
import { existsSync } from 'node:fs';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { createHmac, randomUUID } from 'node:crypto';

// Run the actual App Router adapters with actual NextRequest/NextResponse, faking only
// external fetch and Next's post-response scheduler. No real provider is contacted.
const ROOT = new URL('../', import.meta.url);
const require = createRequire(import.meta.url);
const nextUrl = pathToFileURL(require.resolve('next/server')).href;
const nextWrapper = 'data:text/javascript,' + encodeURIComponent(`export {NextRequest,NextResponse} from ${JSON.stringify(nextUrl)}; export function after(fn){globalThis.__commerceAfter.push(fn);}`);
globalThis.__commerceAfter = [];
registerHooks({ resolve(specifier, context, next) {
  if (specifier === 'server-only') return { url: 'data:text/javascript,export {}', shortCircuit: true };
  if (specifier === 'next/server') return { url: nextWrapper, shortCircuit: true };
  if (specifier.startsWith('@/')) return { url: new URL(specifier.slice(2) + '.ts', ROOT).href, shortCircuit: true };
  if (specifier.startsWith('.') && context.parentURL?.startsWith('file:')) {
    const ts = new URL(specifier + '.ts', context.parentURL);
    if (existsSync(fileURLToPath(ts))) return { url: ts.href, shortCircuit: true };
  }
  return next(specifier, context);
} });
const { NextRequest } = await import('next/server');
const checkoutRoute = await import('../app/api/commerce/checkout/route.ts');
const resetCheckoutRoute = await import('../app/api/commerce/checkout/reset/route.ts');
const downloadRoute = await import('../app/api/commerce/download/route.ts');
const recoveryRoute = await import('../app/api/commerce/recovery/route.ts');
const orderRoute = await import('../app/api/commerce/order/route.ts');
const webhookRoute = await import('../app/api/commerce/webhook/route.ts');
const { commerceSettings, commerceRuntime, releaseResponse } = await import('../lib/commerce-server.ts');
const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

function fixture(t) {
  const env = { OS_SITE_URL: 'https://store.example', OS_STRIPE_MODE: 'test', OS_STRIPE_SECRET_KEY: 'sk_test_adapter_only', OS_STRIPE_WEBHOOK_SECRET: 'whsec_adapter_only',
    OS_COMMERCE_URL: 'https://store-db.supabase.co', OS_COMMERCE_SECRET_KEY: 'service-key-adapter-only', OS_STRIPE_PRICE_SELF_SERVE: 'price_selfserve', OS_STRIPE_PRICE_ASSISTANCE: 'price_assistance',
    OS_COMMERCE_ENABLED: '1', OS_RELEASE_VERIFIED: '1', OS_RELEASE_VERSION: 'release-v1', OS_RECOVERY_FROM: 'Wieman Systems <support@example.com>', RESEND_API_KEY: 're_adapter_only', OS_TAX_MODE: 'none', OS_TEST_ACCESS_TOKEN: 'test-only-capability-'.repeat(3) };
  const prior = Object.fromEntries(Object.keys(env).map((key) => [key, process.env[key]])); Object.assign(process.env, env);
  const oldFetch = globalThis.fetch; const oldError = console.error; const logs = []; const calls = []; const orders = new Map(); const sessions = new Map(); const charges = new Map(); const notifications = new Map();
  const controls = { storageStatus: 200, storageType: 'application/zip', storageSize: '128', storageThrow: false, mailThrow: false, mailStatus: 200, lookupThrow: false, notificationAckThrow: false };
  const buckets = new Map();
  controls.elapsedSeconds = 0;
  const zip = Buffer.alloc(128); zip.write('PK'); globalThis.__commerceAfter = [];
  console.error = (...args) => logs.push(args.join(' '));
  globalThis.fetch = async (rawUrl, init = {}) => {
    const url = new URL(String(rawUrl)); calls.push({ url: url.href, init });
    if (init.headers?.Authorization || init.headers?.apikey) assert.equal(init.redirect, 'error', 'Authenticated upstream requests must not follow redirects');
    if (url.pathname.includes('/storage/v1/object/authenticated/')) {
      if (controls.storageThrow) throw new Error('Sensitive storage error');
      return new Response(init.method === 'HEAD' ? null : zip, { status: controls.storageStatus, headers: { 'Content-Type': controls.storageType, 'Content-Length': controls.storageSize } });
    }
    if (url.pathname.endsWith('/rpc/os_commerce_rate_limit')) {
      if (controls.rateStatus) return json({ detail: 'Sensitive DB error' }, controls.rateStatus);
      const { bucket_key, max_hits, window_seconds } = JSON.parse(init.body);
      let bucket = buckets.get(bucket_key);
      if (!bucket || controls.elapsedSeconds > bucket.start + window_seconds) {
        bucket = { start: controls.elapsedSeconds, hits: 0 };
        buckets.set(bucket_key, bucket);
      }
      return json(++bucket.hits <= max_hits);
    }
    if (url.hostname === 'api.resend.com') { if (controls.mailThrow) throw new Error('Sensitive mail error'); return json({id:'mail_adapter'}, controls.mailStatus); }
    if (url.pathname.startsWith('/v1/prices/')) {
      const id = url.pathname.split('/').at(-1); return json({ id, active: true, type: 'one_time', unit_amount: id === 'price_selfserve' ? 79900 : id === 'price_assistance' ? 170000 : 249900, currency: 'usd', livemode: false, tax_behavior: 'exclusive' });
    }
    if (url.pathname === '/rest/v1/os_commerce_orders') {
      if (init.method === 'POST') { const order = JSON.parse(init.body); orders.set(order.id, order); return json([order]); }
      const id = url.searchParams.get('id')?.replace('eq.', ''); return json(orders.has(id) ? [orders.get(id)] : []);
    }
    if (url.pathname.endsWith('/rpc/os_commerce_attach_session')) {
      const body = JSON.parse(init.body); const order = orders.get(body.p_order_id); order.checkout_session_id = body.p_session_id; return json(order);
    }
    if (url.pathname.endsWith('/rpc/os_commerce_settle')) {
      const snapshot = JSON.parse(init.body).p_snapshot; const order = orders.get(snapshot.order_id);
      if (order.status !== 'refunded') order.status = snapshot.status;
      return json({ order, newlyFulfilled: false });
    }
    if (url.pathname.endsWith('/rpc/os_commerce_prepare_notification')) {
      const body=JSON.parse(init.body);const order=orders.get(body.p_order_id);if(order.status!=='paid'||order.livemode!==body.p_livemode)return json(null);
      let notification=notifications.get(order.id);if(notification?.sent_at)return json(null);
      if(!notification){notification={order_id:order.id,kind:'purchase-welcome-v1',payload:body.p_payload};notifications.set(order.id,notification);}return json(notification);
    }
    if (url.pathname.endsWith('/rpc/os_commerce_mark_notification_sent')) {
      if(controls.notificationAckThrow)throw new Error('Sensitive notification DB error');
      const body=JSON.parse(init.body);Object.assign(notifications.get(body.p_order_id),{sent_at:'now',provider_id:body.p_provider_id});return json(true);
    }
    if (url.pathname.endsWith('/rpc/os_commerce_issue_recovery')) {
      if (controls.lookupThrow) throw new Error('Sensitive DB error');
      const body = JSON.parse(init.body); const order = [...orders.values()].find((item) => item.email === body.p_email && item.status === 'paid');
      if (order) Object.assign(order, { recovery_hash: body.p_hash, recovery_expires_at: body.p_expires });
      return json(order ?? null);
    }
    if (url.pathname.endsWith('/rpc/os_commerce_consume_recovery')) {
      const body = JSON.parse(init.body);
      const order = orders.get(body.p_order_id);
      if (order?.status !== 'paid' || order.livemode !== body.p_livemode ||
          order.recovery_hash !== body.p_hash || Date.parse(order.recovery_expires_at) <= Date.now()) return json(null);
      Object.assign(order, { access_hash: body.p_access_hash, access_expires_at: body.p_expires,
        recovery_hash: null, recovery_expires_at: null });
      return json(order);
    }
    if (url.pathname.endsWith('/rpc/os_commerce_progress')) {
      const body = JSON.parse(init.body);
      const order = orders.get(body.p_order_id);
      order.progress = body.p_steps;
      return json(order);
    }
    if (url.pathname === '/v1/checkout/sessions' && init.method === 'POST') {
      const params = init.body; const id = `cs_test_${sessions.size + 1}`;
      const prices = [params.get('line_items[0][price]'), params.get('line_items[1][price]')].filter(Boolean);
      const amount = prices.reduce((sum, price) => sum + (price === 'price_selfserve' ? 79900 : price === 'price_assistance' ? 170000 : 249900), 0);
      const session = { id, url: `https://checkout.stripe.com/c/pay/${id}`, mode: 'payment', status: 'open', payment_status: 'unpaid', livemode: false,
        amount_subtotal: amount, amount_total: amount, currency: 'usd', client_reference_id: params.get('client_reference_id'), customer_email: params.get('customer_email'),
        metadata: { app: params.get('metadata[app]'), order_id: params.get('metadata[order_id]'), tier_id: params.get('metadata[tier_id]'), offer_version: params.get('metadata[offer_version]') },
        total_details: { amount_discount: 0, amount_shipping: 0, amount_tax: 0 }, automatic_tax: { enabled: false, status: null }, payment_intent: null, prices,
        shipping_address_collection: params.get('shipping_address_collection[allowed_countries][0]')==='US'?{allowed_countries:['US']}:null };
      sessions.set(id, session); return json(session);
    }
    if (url.pathname.endsWith('/line_items')) {
      const session = sessions.get(url.pathname.split('/').at(-2)); return json({ has_more: false, data: session.prices.map(id => {
        const amount = id === 'price_selfserve' ? 79900 : id === 'price_assistance' ? 170000 : 249900;
        return { quantity: 1, amount_subtotal: amount, currency: 'usd', price: { id, type: 'one_time', unit_amount: amount, currency: 'usd', livemode: false, tax_behavior: 'exclusive' } };
      }) });
    }
    if (url.pathname.startsWith('/v1/checkout/sessions/')) return json(sessions.get(url.pathname.split('/').at(-1)));
    if (url.pathname.startsWith('/v1/charges/')) return json(charges.get(url.pathname.split('/').at(-1)));
    throw new Error('Unexpected test provider endpoint: ' + url.pathname);
  };
  t.after(() => { globalThis.fetch = oldFetch; console.error = oldError; globalThis.__commerceAfter = []; for (const [key, value] of Object.entries(prior)) { if (value === undefined) delete process.env[key]; else process.env[key] = value; } });
  const request = (path, body, opts = {}) => new NextRequest(`https://store.example/api/commerce/${path}`, { method: body === undefined ? 'GET' : 'POST',
    headers: { ...(body === undefined ? {} : { Origin: env.OS_SITE_URL, 'Content-Type': 'application/json', 'x-wieman-test-key': env.OS_TEST_ACCESS_TOKEN }), ...(opts.cookie ? { Cookie: `wo_order=${opts.cookie}` } : {}), ...opts.headers }, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
  const create = async () => {
    const response = await checkoutRoute.POST(request('checkout', { tierId: 'self-serve', email: 'buyer@example.com', acceptedTerms: true }));
    assert.equal(response.status, 200); const cookie = response.cookies.get('wo_order').value; return { response, cookie, order: [...orders.values()].at(-1) };
  };
  const pay = (created) => {
    const order = created.order; const session = sessions.get(order.checkout_session_id); const charge = { id: 'ch_test', payment_intent: 'pi_test', amount: order.amount_cents, amount_captured: order.amount_cents, amount_refunded: 0, currency: 'usd', livemode: false, paid: true, captured: true, disputed: false };
    charges.set(charge.id, charge); Object.assign(order, { status: 'paid', license_id: randomUUID(), fulfilled_at: new Date().toISOString(), payment_intent_id: 'pi_test', charge_id: 'ch_test' });
    Object.assign(session, { status: 'complete', payment_status: 'paid', collected_information:{shipping_details:{address:{country:'US'}}}, payment_intent: { id: 'pi_test', status: 'succeeded', amount: order.amount_cents, amount_received: order.amount_cents, currency: 'usd', livemode: false, latest_charge: 'ch_test', metadata: { app: 'wieman_os', order_id: order.id } } });
    return charge;
  };
  return { env, controls, calls, logs, request, create, pay, zip, orders, sessions, notifications, runAfter: async () => { const queued = globalThis.__commerceAfter.splice(0); for (const callback of queued) await callback(); } };
}

test('new checkout requires verified release, email delivery config and explicit enablement before touching providers', async (t) => {
  const f = fixture(t);
  for (const [name, value] of [['OS_COMMERCE_ENABLED', '0'], ['OS_RELEASE_VERIFIED', '0'], ['OS_RELEASE_VERSION', '../private'], ['OS_RECOVERY_FROM', ''], ['RESEND_API_KEY', ''], ['OS_TEST_ACCESS_TOKEN', ''], ['OS_STRIPE_PRICE_SELF_SERVE', ''], ['OS_STRIPE_PRICE_ASSISTANCE', '']]) {
    process.env[name] = value; const response = await checkoutRoute.POST(f.request('checkout', { tierId: 'self-serve', email: 'buyer@example.com', acceptedTerms: true }));
    assert.equal(response.status, 503); assert.equal((await response.json()).code, 'launch_pending'); assert.equal(f.calls.length, 0); process.env[name] = f.env[name];
  }
});

test('test-mode checkout requires a server-only test capability; public visitors cannot buy with test cards', async (t) => {
  const f = fixture(t); const response = await checkoutRoute.POST(f.request('checkout', { tierId: 'self-serve', email: 'buyer@example.com', acceptedTerms: true }, { headers: { 'x-wieman-test-key': 'wrong' } }));
  assert.equal(response.status, 403); assert.equal(f.calls.length, 0);
});

test('private ZIP HEAD validation precedes every order and Checkout creation', async (t) => {
  const f = fixture(t);
  for (const change of [{ storageStatus: 404 }, { storageStatus: 302 }, { storageType: 'text/html' }, { storageSize: '0' }, { storageSize: '999999999' }, { storageThrow: true }]) {
    Object.assign(f.controls, { storageStatus: 200, storageType: 'application/zip', storageSize: '128', storageThrow: false }, change);
    const response = await checkoutRoute.POST(f.request('checkout', { tierId: 'self-serve', email: 'buyer@example.com', acceptedTerms: true })); assert.equal(response.status, 503);
    assert.equal(f.calls.filter((call) => call.url.includes('api.stripe.com')).length, 0); assert.equal(f.orders.size, 0);
  }
});

test('valid checkout sets a secure capability cookie, uses server prices, and reveals no provider key', async (t) => {
  const f = fixture(t); const result = await f.create(); const body = await result.response.json();
  assert.ok(body.checkoutUrl.startsWith('https://checkout.stripe.com/')); assert.equal(result.order.amount_cents, 79900);
  assert.equal(result.order.business_country,'US');
  const checkout=f.calls.find(call=>call.url==='https://api.stripe.com/v1/checkout/sessions');
  assert.equal(checkout.init.body.get('shipping_address_collection[allowed_countries][0]'),'US');
  assert.equal(checkout.init.body.get('custom_text[shipping_address][message]'),'US business location for this digital license. Nothing is shipped.');
  const cookie = result.response.headers.get('set-cookie'); for (const flag of ['HttpOnly', 'Secure', 'SameSite=lax', 'Max-Age=7776000']) assert.ok(cookie.includes(flag));
  assert.ok(f.calls.findIndex((call) => call.init.method === 'HEAD') < f.calls.findIndex((call) => call.url.includes('api.stripe.com')));
  assert.ok(!JSON.stringify(body).includes(f.env.OS_COMMERCE_SECRET_KEY)); assert.ok(!JSON.stringify(body).includes(result.cookie));
});

test('concurrent first checkouts create one order and allow its cookie to resume', async (t) => {
  const f = fixture(t);
  const body = { tierId: 'self-serve', email: 'buyer@example.com', acceptedTerms: true };
  const responses = await Promise.all([
    checkoutRoute.POST(f.request('checkout', body)),
    checkoutRoute.POST(f.request('checkout', { ...body, email: ' Buyer@EXAMPLE.com ' })),
  ]);
  assert.deepEqual(responses.map(r => r.status).sort(), [200, 429]);
  const blocked = responses.find(r => r.status === 429);
  assert.equal(blocked.headers.get('set-cookie'), null);
  assert.equal((await blocked.json()).code, 'rate_limited');
  const first = responses.find(r => r.status === 200);
  const cookie = first.cookies.get('wo_order').value;
  const retry = await checkoutRoute.POST(f.request('checkout', body, { cookie }));
  assert.equal(retry.status, 200);
  assert.deepEqual(await retry.json(), await first.json());
  assert.equal(f.orders.size, 1);
  assert.equal(f.sessions.size, 1);
  const other = await checkoutRoute.POST(f.request('checkout', { ...body, email: 'another@example.com' }));
  assert.equal(other.status, 200);
});

test('stale checkout capability receives actionable recovery guidance without renewing the cookie', async (t) => {
  const f = fixture(t); const created = await f.create(); f.pay(created); created.order.access_hash = '0'.repeat(64);
  const res = await checkoutRoute.POST(f.request('checkout', { tierId: 'self-serve', email: 'buyer@example.com', acceptedTerms: true }, { cookie: created.cookie }));
  assert.equal(res.status, 401); const body = await res.json(); assert.equal(body.code, 'order_access_required');
  assert.match(body.error, /Recover access by email/); assert.equal(res.headers.get('set-cookie'), null);
  assert.equal(f.orders.size, 1); assert.equal(f.sessions.size, 1);
});

test('verified refunded reset clears only the browser cookie and requires a separate fresh terms checkout', async (t) => {
  const f = fixture(t); const created = await f.create(); f.pay(created); created.order.status = 'refunded';
  f.controls.elapsedSeconds = 61; // The original checkout's one-minute window has passed.
  const body = { tierId: 'self-serve', email: 'buyer@example.com', acceptedTerms: true };
  const blocked = await checkoutRoute.POST(f.request('checkout', body, { cookie: created.cookie }));
  assert.equal(blocked.status, 409); assert.equal((await blocked.json()).code, 'order_refunded');
  const before = f.calls.length;
  const reset = await resetCheckoutRoute.POST(f.request('checkout/reset', { confirmRefundedPurchaseReset: true }, { cookie: created.cookie }));
  assert.equal(reset.status, 200); assert.deepEqual(await reset.json(), { reset: true });
  const cookie = reset.headers.get('set-cookie'); for (const flag of ['wo_order=;', 'Max-Age=0', 'HttpOnly', 'Secure', 'SameSite=lax', 'Path=/']) assert.ok(cookie.includes(flag));
  assert.equal(f.orders.size, 1); assert.equal(f.sessions.size, 1); assert.equal(created.order.status, 'refunded');
  assert.ok(f.calls.slice(before).every(call => !call.url.includes('stripe.com') && !call.url.includes('/storage/')));
  const noConsent = await checkoutRoute.POST(f.request('checkout', { ...body, acceptedTerms: false }));
  assert.equal(noConsent.status, 400); assert.equal(f.orders.size, 1);
  const next = await checkoutRoute.POST(f.request('checkout', body)); assert.equal(next.status, 200);
  assert.notEqual(next.cookies.get('wo_order').value, created.cookie); assert.equal(f.orders.size, 2); assert.equal(f.sessions.size, 2);
});

test('refunded reset rejects bad origin, absent confirmation, absent/stale access and non-refunded orders', async (t) => {
  const f = fixture(t); const created = await f.create(); const body = { confirmRefundedPurchaseReset: true };
  const before = f.calls.length;
  for (const [input, opts, expected] of [
    [body, { cookie: created.cookie, headers: { Origin: 'https://evil.example' } }, 403],
    [{}, { cookie: created.cookie }, 400],
    [{ confirmRefundedPurchaseReset: 'true' }, { cookie: created.cookie }, 400],
    [body, { cookie: created.cookie, headers: { 'Content-Type': 'text/plain' } }, 415],
  ]) {
    const res = await resetCheckoutRoute.POST(f.request('checkout/reset', input, opts)); assert.equal(res.status, expected); assert.equal(res.headers.get('set-cookie'), null);
  }
  assert.equal(f.calls.length, before);
  for (const cookie of [undefined, 'invalid', `${created.order.id}.${'a'.repeat(43)}`]) {
    const res = await resetCheckoutRoute.POST(f.request('checkout/reset', body, { cookie })); assert.equal(res.status, 401); assert.equal(res.headers.get('set-cookie'), null);
  }
  for (const [status, code] of [['pending', 'checkout_recovery_required'], ['paid', 'recover_paid_order'], ['disputed', 'order_disputed']]) {
    created.order.status = status;
    const res = await resetCheckoutRoute.POST(f.request('checkout/reset', body, { cookie: created.cookie })); assert.equal(res.status, 409); assert.equal((await res.json()).code, code); assert.equal(res.headers.get('set-cookie'), null);
  }
  assert.equal(f.orders.size, 1); assert.equal(f.sessions.size, 1);
});

test('a refunded reset never grants paid order access or bypasses revoked-download protection', async (t) => {
  const f = fixture(t); const created = await f.create(); f.pay(created); created.order.status = 'refunded';
  const reset = await resetCheckoutRoute.POST(f.request('checkout/reset', { confirmRefundedPurchaseReset: true }, { cookie: created.cookie })); assert.equal(reset.status, 200);
  assert.equal((await downloadRoute.GET(f.request('download', undefined, { cookie: created.cookie }))).status, 403);
  assert.equal((await downloadRoute.GET(f.request('download'))).status, 401);
  assert.equal(created.order.status, 'refunded'); assert.equal(f.orders.size, 1);
});

test('origin and content-type validation reject requests before storage or Stripe access', async (t) => {
  const f = fixture(t); const body = { tierId: 'self-serve', email: 'buyer@example.com', acceptedTerms: true };
  assert.equal((await checkoutRoute.POST(f.request('checkout', body, { headers: { Origin: 'https://evil.example' } }))).status, 403);
  assert.equal((await checkoutRoute.POST(f.request('checkout', body, { headers: { 'Content-Type': 'application/json-not-valid' } }))).status, 415);
  assert.equal(f.calls.length, 0);
});

function assertPrivate(response) {
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
  assert.equal(response.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
}

test('commerce rejects malformed and oversized input before any provider work', async t => {
  const f = fixture(t);
  for (const [path, route] of [['order', orderRoute], ['checkout', checkoutRoute],
    ['checkout/reset', resetCheckoutRoute], ['recovery', recoveryRoute]]) {
    for (const raw of ['{', 'null', '[]', 'false', '"string"']) {
      const response = await route.POST(f.request(path, raw));
      assert.equal(response.status, 400, path);
      assert.equal((await response.json()).code, 'invalid_json');
      assertPrivate(response);
    }
  }
  for (const [path, route, limit] of [['checkout', checkoutRoute, 16384], ['webhook', webhookRoute, 256 * 1024]]) {
    for (const [raw, length] of [['{}', limit + 1], ['é'.repeat(limit / 2) + 'x', 2]]) {
      const req = f.request(path, raw, { headers: { 'content-length': String(length) } });
      const response = await route.POST(req);
      assert.equal(response.status, 413, path);
      assert.equal((await response.json()).code, 'too_large');
      assert.equal(req.bodyUsed, length <= limit, 'reject an oversized declaration before reading the body');
      assertPrivate(response);
    }
  }
  assert.equal(f.calls.length, 0);
});

test('checkout throttles per edge IP, keeps the IP out of storage and fails closed on RPC failure', async t => {
  const f = fixture(t);
  const submit = ip => checkoutRoute.POST(f.request('checkout', { acceptedTerms: false },
    { headers: { 'x-real-ip': ip } }));
  const ip = '192.0.2.15';
  for (let i = 0; i < 8; i++) assert.equal((await submit(ip)).status, 400);
  const blocked = await submit(ip);
  assert.equal(blocked.status, 429);
  assertPrivate(blocked);
  assert.equal((await submit('192.0.2.16')).status, 400);
  const buckets = f.calls.map(call => JSON.parse(call.init.body).bucket_key);
  assert.match(buckets[0], /^[a-f0-9]{64}$/);
  assert.equal(new Set(buckets.slice(0, 9)).size, 1);
  assert.notEqual(buckets[0], buckets[9]);
  assert.ok(f.calls.every(call => !call.init.body.includes(ip)));
  f.controls.rateStatus = 500;
  const unavailable = await checkoutRoute.POST(f.request('checkout',
    { tierId: 'self-serve', email: 'buyer@example.test', acceptedTerms: true }));
  assert.equal(unavailable.status, 503);
  assert.equal((await unavailable.json()).code, 'rate_store');
  assert.ok(f.calls.every(call => call.url.endsWith('/rpc/os_commerce_rate_limit')));
  assert.ok(!f.logs.join(' ').includes('Sensitive'));
});

test('progress writes require same-origin paid access and only persist unique known steps for that order', async t => {
  const f = fixture(t);
  const created = await f.create();
  const post = (steps, cookie = created.cookie, headers) => orderRoute.POST(
    f.request('order', { steps, orderId: randomUUID() }, { cookie, headers }));
  const steps = ['downloaded', 'accounts', 'downloaded'];
  assert.equal((await post(steps, '')).status, 401);
  assert.equal((await post(steps)).status, 403);
  f.pay(created);
  assert.equal((await post(steps, created.cookie, { origin: 'https://other.example' })).status, 403);
  for (const invalid of [null, 'verified', ['unknown'], Array(8).fill('verified')]) {
    assert.equal((await post(invalid)).status, 400);
  }
  const writes = () => f.calls.filter(call => call.url.endsWith('/rpc/os_commerce_progress'));
  assert.equal(writes().length, 0);
  const response = await post(steps);
  assert.equal(response.status, 200);
  assertPrivate(response);
  assert.deepEqual((await response.json()).progress, ['downloaded', 'accounts']);
  assert.deepEqual(writes().map(call => JSON.parse(call.init.body)), [
    { p_order_id: created.order.id, p_steps: ['downloaded', 'accounts'] },
  ]);
});

test('redeeming the emailed fragment rotates browser access once and never exposes credentials in JSON', async t => {
  const f = fixture(t);
  const created = await f.create();
  f.pay(created);
  const recover = body => recoveryRoute.POST(f.request('recovery', body));
  const request = await recover({ email: ' BUYER@example.com ' });
  assert.equal(request.status, 200);
  assertPrivate(request);
  await f.runAfter();
  const mail = f.calls.find(call => call.url === 'https://api.resend.com/emails');
  const token = JSON.parse(mail.init.body).text.match(/recover#(\S+)/)[1];
  const digest = created.order.recovery_hash;
  assert.match(digest, /^[a-f0-9]{64}$/);
  assert.equal(token.split('.')[0], created.order.id);
  assert.ok(!mail.init.headers['Idempotency-Key'].includes(token));
  const redeemed = await recover({ token });
  assert.equal(redeemed.status, 200);
  assertPrivate(redeemed);
  const cookie = redeemed.cookies.get('wo_order');
  assert.ok(cookie.secure && cookie.httpOnly && cookie.sameSite === 'lax');
  assert.notEqual(cookie.value, created.cookie);
  const result = await redeemed.json();
  assert.equal(result.recovered, true);
  assert.equal(result.order.id, created.order.id);
  assert.equal(result.order.canDownload, true);
  const replay = await recover({ token });
  assert.equal(replay.status, 401);
  assert.equal(replay.headers.has('set-cookie'), false);
  const read = cookie => orderRoute.GET(f.request('order', undefined, { cookie }));
  assert.equal((await read(created.cookie)).status, 401);
  assert.equal((await read(cookie.value)).status, 200);
  const visible = JSON.stringify([result, await replay.json(), f.logs]);
  for (const sensitive of [token, digest, created.cookie, cookie.value, created.order.access_hash,
    created.order.checkout_session_id, created.order.payment_intent_id]) {
    assert.ok(!visible.includes(sensitive));
  }
});

test('actual assisted route creates the exact two-line server-owned price snapshot', async (t) => {
  const f = fixture(t);
  const res = await checkoutRoute.POST(f.request('checkout', { tierId: 'assisted', email: 'buyer@example.com', acceptedTerms: true, amount: 1, priceId: 'price_attacker' }));
  assert.equal(res.status, 200); const order = [...f.orders.values()][0];
  assert.equal(order.amount_cents, 249900);
  assert.deepEqual(order.stripe_line_items, [
    { id: 'software', stripe_price_id: 'price_selfserve', amount_cents: 79900, currency: 'usd' },
    { id: 'assistance', stripe_price_id: 'price_assistance', amount_cents: 170000, currency: 'usd' },
  ]);
  const params = f.calls.find(call => call.url === 'https://api.stripe.com/v1/checkout/sessions').init.body;
  assert.equal(params.get('line_items[0][price]'), 'price_selfserve'); assert.equal(params.get('line_items[0][quantity]'), '1');
  assert.equal(params.get('line_items[1][price]'), 'price_assistance'); assert.equal(params.get('line_items[1][quantity]'), '1');
  assert.equal(params.get('line_items[2][price]'), null);
  assert.equal(order.offer_version, '2026-09-08-itemized');
});

test('pausing sales leaves paid order lookup, recovery and original-version downloads available', async (t) => {
  const f = fixture(t); const result = await f.create(); f.pay(result); process.env.OS_COMMERCE_ENABLED = '0'; process.env.OS_RELEASE_VERIFIED = '0'; process.env.OS_RELEASE_VERSION = 'new-version';
  assert.equal(commerceSettings().configured, false); assert.doesNotThrow(() => commerceRuntime());
  // A catalog migration must not take away existing paid access.
  delete process.env.OS_STRIPE_PRICE_SELF_SERVE; delete process.env.OS_STRIPE_PRICE_ASSISTANCE;
  assert.doesNotThrow(() => commerceRuntime());
  const order = await orderRoute.GET(f.request('order', undefined, { cookie: result.cookie })); assert.equal(order.status, 200); assert.equal((await order.json()).status, 'paid');
  const download = await downloadRoute.GET(f.request('download', undefined, { cookie: result.cookie })); assert.equal(download.status, 200); assert.deepEqual(Buffer.from(await download.arrayBuffer()), f.zip);
  const storage = f.calls.filter((call) => call.init.method === 'GET' && call.url.includes('/storage/')).at(-1); assert.ok(storage.url.endsWith('/release-v1.zip'));
  assert.equal((await recoveryRoute.POST(f.request('recovery', { email: 'buyer@example.com' }))).status, 200); await f.runAfter();
});

test('missing buyer cookie never becomes authenticated through a Stripe session URL', async (t) => {
  const f = fixture(t); const result = await f.create(); f.pay(result); const before = f.calls.length;
  const response = await orderRoute.GET(f.request(`order?session_id=${result.order.checkout_session_id}`)); assert.equal(response.status, 401); assert.equal(f.calls.length, before);
});

test('download catches a missed full-refund webhook before any source ZIP is fetched', async (t) => {
  const f = fixture(t); const result = await f.create(); const charge = f.pay(result); charge.amount_refunded = charge.amount;
  const response = await downloadRoute.GET(f.request('download', undefined, { cookie: result.cookie })); assert.equal(response.status, 403);
  assert.equal(f.calls.filter((call) => call.init.method === 'GET' && call.url.includes('/storage/')).length, 0);
});

test('recovery response is identical for unknown email, matching email, lookup failure and mail network failure', async (t) => {
  const f = fixture(t); const result = await f.create(); f.pay(result); const responses = [];
  for (const item of [{ email: 'unknown@example.com' }, { email: 'buyer@example.com' }, { email: 'buyer@example.com', mailThrow: true }, { email: 'buyer@example.com', lookupThrow: true }]) {
    Object.assign(f.controls, { mailThrow: false, lookupThrow: false }, item);
    const before = f.calls.filter((call) => call.url.includes('issue_recovery') || call.url.includes('resend.com')).length;
    const response = await recoveryRoute.POST(f.request('recovery', { email: item.email })); responses.push({ status: response.status, body: await response.text() });
    assert.equal(f.calls.filter((call) => call.url.includes('issue_recovery') || call.url.includes('resend.com')).length, before, 'Lookup and email wait until after the generic response');
    await f.runAfter();
  }
  for (const response of responses) assert.deepEqual(response, responses[0]); assert.equal(responses[0].status, 200);
  assert.ok(f.logs.every((line) => !line.includes('buyer@example.com') && !line.includes('Sensitive') && !line.includes(result.cookie)));
  const mail = f.calls.find((call) => call.url.includes('resend.com')); const body = JSON.parse(mail.init.body); assert.ok(body.text.includes('/recover#')); assert.ok(!mail.url.includes('#'));
});

test('webhook receives unmodified bytes and remains available while sales are disabled', async (t) => {
  const f = fixture(t); process.env.OS_COMMERCE_ENABLED = '0';
  const raw = JSON.stringify({ id: 'evt_adapter', type: 'customer.created', livemode: false, data: { object: { id: 'cus_test' } } }); const time = Math.floor(Date.now() / 1000);
  const signature = `t=${time},v1=${createHmac('sha256', f.env.OS_STRIPE_WEBHOOK_SECRET).update(`${time}.${raw}`).digest('hex')}`;
  const valid = await webhookRoute.POST(f.request('webhook', raw, { headers: { 'stripe-signature': signature } })); assert.equal(valid.status, 200); assert.equal((await valid.json()).ignored, true);
  const invalid = await webhookRoute.POST(f.request('webhook', raw + ' ', { headers: { 'stripe-signature': signature } })); assert.equal(invalid.status, 400); assert.equal(f.calls.length, 0);
});

test('storage paths validate release version and refuse upstream redirects with service credentials', async (t) => {
  const f = fixture(t); await assert.rejects(releaseResponse('../private'), (error) => error.code === 'release_config'); assert.equal(f.calls.length, 0);
  f.controls.storageStatus = 302; await assert.rejects(releaseResponse('release-v1'), (error) => error.code === 'release_unavailable');
  assert.equal(f.calls[0].init.redirect, 'error');
});

test('verified duplicate webhook delivers browser-first purchase once and retries provider or DB acknowledgment failures',async(t)=>{
  const f=fixture(t);const created=await f.create();f.pay(created);process.env.OS_COMMERCE_ENABLED='0';
  const session=f.sessions.get(created.order.checkout_session_id);const raw=JSON.stringify({id:'evt_paidadapter',type:'checkout.session.completed',livemode:false,data:{object:{id:session.id,metadata:session.metadata}}});
  const time=Math.floor(Date.now()/1000);const signature=`t=${time},v1=${createHmac('sha256',f.env.OS_STRIPE_WEBHOOK_SECRET).update(`${time}.${raw}`).digest('hex')}`;
  const send=()=>webhookRoute.POST(f.request('webhook',raw,{headers:{'stripe-signature':signature}}));
  f.controls.mailThrow=true;const initial=await send();assert.equal(initial.status,503,await initial.text());assert.equal(created.order.status,'paid');assert.equal(f.notifications.get(created.order.id).sent_at,undefined);
  f.controls.mailThrow=false;f.controls.notificationAckThrow=true;assert.equal((await send()).status,503);
  f.controls.notificationAckThrow=false;const response=await send();assert.equal(response.status,200);assert.equal((await response.json()).newlyFulfilled,false);assert.ok(f.notifications.get(created.order.id).sent_at);
  const mails=f.calls.filter(call=>call.url==='https://api.resend.com/emails');assert.equal(new Set(mails.map(call=>call.init.headers['Idempotency-Key'])).size,1);assert.equal(new Set(mails.map(call=>call.init.body)).size,1);
  const count=mails.length;assert.equal((await send()).status,200);assert.equal(f.calls.filter(call=>call.url==='https://api.resend.com/emails').length,count);
  assert.ok(f.logs.every(line=>!line.includes(created.cookie)&&!line.includes('buyer@example.com')&&!line.includes('Sensitive')));
});
