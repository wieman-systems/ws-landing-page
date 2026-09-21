import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, createHash, randomUUID } from "node:crypto";
import { createCommerce, createStripeClient, createSupabaseStore, verifyStripeEvent, CommerceError } from "../lib/commerce/index.ts";

const NOW = 1_800_000_000_000;
const SIGNING_SECRET = "whsec_behavior_tests_only";
const offer = { version: "test-v1", tiers: [
  { id: "self-serve", amountCents: 79900, currency: "usd", stripePriceId: "price_selfserve" },
  { id: "assisted", amountCents: 249900, currency: "usd", stripePriceId: "price_assisted" },
] };
const assistedComponents = [
  { id: 'software', stripe_price_id: 'price_selfserve', amount_cents: 79900, currency: 'usd' },
  { id: 'assistance', stripe_price_id: 'price_assistance', amount_cents: 170000, currency: 'usd' },
];
const itemizedOffer = { version: 'test-v2-itemized', tiers: [
  { ...offer.tiers[0], lineItems: [assistedComponents[0]] },
  { ...offer.tiers[1], stripePriceId: 'price_selfserve', lineItems: assistedComponents },
] };
const clone = (value) => structuredClone(value);
const sha = (value) => createHash("sha256").update(value).digest("hex");
const code = (expected) => (error) => error instanceof CommerceError && error.code === expected;
function signed(event, timestamp = NOW / 1000) {
  const raw = JSON.stringify(event);
  return [raw, `t=${timestamp},v1=${createHmac("sha256", SIGNING_SECRET).update(`${timestamp}.${raw}`).digest("hex")}`];
}

function fixture(options = {}) {
  let currentTime = NOW;
  const orders = new Map(); const events = new Map(); const sessions = new Map(); const charges = new Map(); const items = new Map(); const keys = new Map();
  const calls = { createSession: 0, newSessions: 0, retrieveSession: 0, settle: 0 };
  const failures = { create: false, attach: false, settle: false, stripe: false };
  const prices = new Map(offer.tiers.map((tier) => [tier.stripePriceId, { id: tier.stripePriceId, unit_amount: tier.amountCents, currency: tier.currency, livemode: false, active: true, type: "one_time", tax_behavior: "exclusive" }]));
  prices.set('price_assistance', { ...prices.get('price_selfserve'), id: 'price_assistance', unit_amount: 170000 });
  const store = {
    async create(order) { if (failures.create) throw new CommerceError(503, "commerce_database_failed"); orders.set(order.id, clone(order)); return clone(order); },
    async get(id) { return clone(orders.get(id) ?? null); },
    async byPaymentIntent(id) { return clone([...orders.values()].find((o) => o.payment_intent_id === id) ?? null); },
    async attachSession(id, sessionId) {
      if (failures.attach) throw new CommerceError(503, "commerce_database_failed");
      const order = orders.get(id); if (order.checkout_session_id && order.checkout_session_id !== sessionId) throw new Error("checkout conflict");
      order.checkout_session_id = sessionId; return clone(order);
    },
    async settle(eventId, snapshot) {
      calls.settle++;
      if (failures.settle) throw new CommerceError(503, "commerce_database_failed");
      const order = orders.get(snapshot.order_id);
      if (events.has(eventId)) return { order: clone(order), newlyFulfilled: false };
      events.set(eventId, snapshot.order_id);
      const newlyFulfilled = snapshot.status === "paid" && order.status === "pending" && !order.fulfilled_at;
      if (newlyFulfilled) { order.license_id = randomUUID(); order.fulfilled_at = new Date(currentTime).toISOString(); }
      if (order.status !== "refunded" && !(order.status === "disputed" && snapshot.status === "paid")) order.status = snapshot.status;
      Object.assign(order, { checkout_session_id: snapshot.checkout_session_id, payment_intent_id: snapshot.payment_intent_id, charge_id: snapshot.charge_id });
      Object.assign(order, { amount_tax_cents: snapshot.amount_tax_cents, amount_total_cents: snapshot.amount_total_cents });
      return { order: clone(order), newlyFulfilled };
    },
    async progress(id, steps) { const order = orders.get(id); order.progress = steps; return clone(order); },
    async issueRecovery(email, hash, expiresAt, livemode) {
      const order = [...orders.values()].find((o) => o.email === email && o.livemode === livemode && o.status === "paid");
      if (!order || (order.recovery_requested_at && order.recovery_requested_at > currentTime - 60000)) return null;
      Object.assign(order, { recovery_hash: hash, recovery_expires_at: expiresAt, recovery_requested_at: currentTime }); return clone(order);
    },
    async consumeRecovery(id, hash, accessHash, expiresAt, livemode) {
      const order = orders.get(id);
      if (!order || order.livemode !== livemode || order.status !== "paid" || order.recovery_hash !== hash || Date.parse(order.recovery_expires_at) <= currentTime) return null;
      Object.assign(order, { access_hash: accessHash, access_expires_at: expiresAt, recovery_hash: null, recovery_expires_at: null }); return clone(order);
    },
  };
  const stripe = {
    async retrievePrice(id) { return clone(prices.get(id)); },
    async expireSession(id) { const session = sessions.get(id); if (session.status !== "open") throw new CommerceError(502, "stripe_request_failed"); session.status = "expired"; return clone(session); },
    async createSession(params, key) {
      calls.createSession++;
      if (failures.stripe) throw new CommerceError(503, "stripe_temporarily_unavailable");
      if (keys.has(key)) return clone(sessions.get(keys.get(key)));
      assert.equal(params.get("line_items[0][quantity]"), "1");
      assert.equal(params.get("mode"), "payment");
      assert.equal(params.get("adaptive_pricing[enabled]"), "false");
      assert.equal(params.get("payment_method_types[0]"), "card");
      const restricted=orders.get(params.get('client_reference_id')).business_country==='US';
      assert.equal(params.get('shipping_address_collection[allowed_countries][0]'),restricted?'US':null);
      assert.equal(params.get('custom_text[shipping_address][message]'),restricted?'US business location for this digital license. Nothing is shipped.':null);
      assert.equal(params.get('shipping_options[0][shipping_rate]'),null);
      assert.equal(params.get("success_url"), "https://example.test/wieman-os/onboarding?session_id={CHECKOUT_SESSION_ID}");
      assert.ok(orders.has(params.get("client_reference_id")), "Order must be durable before Stripe checkout");
      calls.lastParams = new URLSearchParams(params);
      const components = [];
      for (let index = 0; params.has(`line_items[${index}][price]`); index++) {
        assert.equal(params.get(`line_items[${index}][quantity]`), '1');
        components.push(prices.get(params.get(`line_items[${index}][price]`)));
      }
      const price = components[0]; const subtotal = components.reduce((sum, item) => sum + item.unit_amount, 0);
      const id = `cs_test_${++calls.newSessions}`;
      const session = { id, url: `https://checkout.stripe.com/c/pay/${id}`, mode: "payment", status: "open", payment_status: "unpaid", livemode: false,
        amount_subtotal: subtotal, amount_total: subtotal, currency: price.currency, customer_email: params.get("customer_email"),
        client_reference_id: params.get("client_reference_id"), metadata: { app: params.get("metadata[app]"), order_id: params.get("metadata[order_id]"),
          tier_id: params.get("metadata[tier_id]"), offer_version: params.get("metadata[offer_version]") }, payment_intent: null,
        total_details: { amount_discount: 0, amount_tax: 0, amount_shipping: 0 },
        automatic_tax: { enabled: params.get("automatic_tax[enabled]") === "true", status: null },
        shipping_address_collection: restricted ? {allowed_countries:['US']} : null,
      };
      sessions.set(id, session); keys.set(key, id);
      items.set(id, { has_more: false, data: components.map(price => ({ quantity: 1, amount_subtotal: price.unit_amount, currency: price.currency, price: clone(price) })) });
      return clone(session);
    },
    async retrieveSession(id) { calls.retrieveSession++; if (failures.stripe) throw new CommerceError(503, "stripe_temporarily_unavailable"); return clone(sessions.get(id)); },
    async retrieveLineItems(id) { return clone(items.get(id)); },
    async retrieveCharge(id) { return clone(charges.get(id)); },
  };
  const service = createCommerce({ offer: options.offer ?? offer, siteUrl: "https://example.test", stripe, store, webhookSecret: SIGNING_SECRET, livemode: false, releaseVersion: "release-123", now: () => currentTime, taxMode: options.taxMode, businessCountry:options.businessCountry });
  const checkout = (input = {}) => service.createCheckout({ tierId: "self-serve", email: "buyer@example.test", acceptedTerms: true, ...input });
  function pay(result) {
    const order = orders.get(result.orderId); const session = sessions.get(order.checkout_session_id);
    const suffix = session.id.replaceAll("_", "");
    const gross = session.amount_total;
    const charge = { id: `ch_${suffix}`, payment_intent: `pi_${suffix}`, amount: gross, amount_captured: gross,
      amount_refunded: 0, currency: order.currency, livemode: false, paid: true, captured: true, disputed: false, metadata: { app: "wieman_os", order_id: order.id } };
    charges.set(charge.id, charge);
    Object.assign(session, { status: "complete", payment_status: "paid", customer_details: { email: order.email },
      automatic_tax: { enabled: order.tax_mode === "automatic", status: order.tax_mode === "automatic" ? "complete" : null },
      collected_information: order.business_country==='US' ? {shipping_details:{address:{country:'US'}}} : null,
      payment_intent: { id: charge.payment_intent, status: "succeeded", amount: gross, amount_received: gross,
        currency: order.currency, livemode: false, latest_charge: charge.id, metadata: { app: "wieman_os", order_id: order.id } } });
    return { session, charge };
  }
  const webhook = (session, id = "evt_completed") => service.handleWebhook(...signed({ id, type: "checkout.session.completed", livemode: false, data: { object: { id: session.id, metadata: session.metadata } } }, currentTime / 1000));
  const chargeEvent = (charge, type = "charge.refunded", id = "evt_refund") => service.handleWebhook(...signed({ id, type, livemode: false, data: { object: type === "charge.refunded" ? { id: charge.id } : { id: "dp_test", charge: charge.id } } }, currentTime / 1000));
  return { service, store, stripe, orders, sessions, charges, items, prices, calls, failures, checkout, pay, webhook, chargeEvent, tick: (ms) => { currentTime += ms; } };
}

test("checkout uses one server-side price and persists only a 256-bit capability hash", async () => {
  const f = fixture(); const result = await f.checkout({ email: " Buyer@Example.Test " });
  const order = f.orders.get(result.orderId); const token = result.orderCookie.split(".")[1];
  assert.equal(Buffer.from(token, "base64url").length, 32); assert.equal(order.access_hash, sha(token));
  assert.ok(!JSON.stringify(order).includes(token)); assert.equal(order.email, "buyer@example.test");
  assert.equal(order.amount_cents, 79900); assert.equal(order.release_version, "release-123");
  assert.equal((await f.service.readOrder(result.orderCookie)).canDownload, false);
});

test('itemized assisted checkout freezes two verified prices, totals exactly $2499 and supports refund revocation', async () => {
  const f = fixture({ offer: itemizedOffer, taxMode: 'automatic' });
  const result = await f.checkout({ tierId: 'assisted' }); const order = f.orders.get(result.orderId);
  assert.equal(order.amount_cents, 249900); assert.equal(order.stripe_price_id, 'price_selfserve');
  assert.deepEqual(order.stripe_line_items, assistedComponents);
  assert.equal(f.calls.lastParams.get('line_items[0][price]'), 'price_selfserve');
  assert.equal(f.calls.lastParams.get('line_items[1][price]'), 'price_assistance');
  assert.equal(f.calls.lastParams.get('line_items[2][price]'), null);
  const { session, charge } = f.pay(result);
  // Provider ordering is not significant; the exact unique set is.
  f.items.get(session.id).data.reverse();
  assert.equal((await f.webhook(session)).status, 'paid');
  const visible = await f.service.readOrder(result.orderCookie);
  assert.deepEqual(visible.lineItems, [{ id: 'software', amountCents: 79900, currency: 'usd' }, { id: 'assistance', amountCents: 170000, currency: 'usd' }]);
  assert.doesNotMatch(JSON.stringify(visible), /price_selfserve|price_assistance/);
  assert.ok((await f.service.authorizeDownload(result.orderCookie)).licenseId);
  charge.amount_refunded = charge.amount;
  assert.equal((await f.chargeEvent(charge)).status, 'refunded');
  await assert.rejects(f.service.authorizeDownload(result.orderCookie), code('paid_order_required'));
});

test('new itemized DIY remains exactly one $799 line', async () => {
  const f = fixture({ offer: itemizedOffer }); const result = await f.checkout();
  assert.deepEqual(f.orders.get(result.orderId).stripe_line_items, [assistedComponents[0]]);
  assert.equal(f.calls.lastParams.get('line_items[1][price]'), null);
  assert.equal((await f.webhook(f.pay(result).session)).status, 'paid');
});

test('each assisted component must match the configured active one-time mode/currency/net price before order creation', async () => {
  for (const [field, value] of [['id', 'price_other'], ['active', false], ['type', 'recurring'], ['unit_amount', 169999], ['currency', 'eur'], ['livemode', true], ['tax_behavior', 'inclusive']]) {
    const f = fixture({ offer: itemizedOffer, taxMode: 'automatic' }); f.prices.get('price_assistance')[field] = value;
    await assert.rejects(f.checkout({ tierId: 'assisted' }), code('stripe_price_configuration_mismatch'));
    assert.equal(f.orders.size, 0); assert.equal(f.calls.createSession, 0);
  }
});

test('itemized fulfillment rejects missing/extra/duplicate/replaced prices, altered quantities and every component amount attribute', async () => {
  for (const variant of ['missing', 'extra', 'duplicate', 'replacement', 'quantity', 'subtotal', 'currency', 'price-amount', 'price-currency', 'price-mode', 'recurring', 'tax-behavior', 'more', 'balanced-wrong-amounts']) {
    const f = fixture({ offer: itemizedOffer, taxMode: 'automatic' }); const result = await f.checkout({ tierId: 'assisted' });
    const { session } = f.pay(result); const list = f.items.get(session.id); const item = list.data[1];
    if (variant === 'missing') list.data.pop();
    if (variant === 'extra') list.data.push(clone(item));
    if (variant === 'duplicate') list.data[1] = clone(list.data[0]);
    if (variant === 'replacement') item.price.id = 'price_unapproved';
    if (variant === 'quantity') item.quantity = 2;
    if (variant === 'subtotal') item.amount_subtotal--;
    if (variant === 'currency') item.currency = 'eur';
    if (variant === 'price-amount') item.price.unit_amount--;
    if (variant === 'price-currency') item.price.currency = 'eur';
    if (variant === 'price-mode') item.price.livemode = true;
    if (variant === 'recurring') item.price.type = 'recurring';
    if (variant === 'tax-behavior') item.price.tax_behavior = 'inclusive';
    if (variant === 'more') list.has_more = true;
    if (variant === 'balanced-wrong-amounts') { item.price.unit_amount--; item.amount_subtotal--; list.data[0].price.unit_amount++; list.data[0].amount_subtotal++; }
    await assert.rejects(f.webhook(session), code('checkout_price_mismatch'));
    assert.equal(f.calls.settle, 0); assert.equal(f.orders.get(result.orderId).license_id, null);
  }
});

test('legacy combined assisted orders reconcile and revoke against their original single price after itemized rollout', async () => {
  const f = fixture(); const result = await f.checkout({ tierId: 'assisted' }); const { session, charge } = f.pay(result);
  assert.equal(f.orders.get(result.orderId).stripe_line_items, null);
  const current = createCommerce({ offer: itemizedOffer, siteUrl: 'https://example.test', stripe: f.stripe, store: f.store, webhookSecret: SIGNING_SECRET, livemode: false, now: () => NOW });
  const paid = await current.readOrder(result.orderCookie, { sessionId: session.id });
  assert.equal(paid.status, 'paid'); assert.equal(paid.amountCents, 249900); assert.equal(paid.lineItems, null);
  assert.ok((await current.authorizeDownload(result.orderCookie)).licenseId);
  charge.amount_refunded = charge.amount;
  await assert.rejects(current.authorizeDownload(result.orderCookie), code('paid_order_required'));
});

test('itemized retry keeps the original durable parameters when the catalog changes', async () => {
  const f = fixture({ offer: itemizedOffer }); f.failures.stripe = true; let cookie;
  await assert.rejects(f.checkout({ tierId: 'assisted' }), error => { cookie = error.orderCookie; return error.code === 'stripe_temporarily_unavailable'; });
  f.failures.stripe = false;
  const changed = clone(itemizedOffer); changed.tiers[1].lineItems[1].stripe_price_id = 'price_newassistance';
  const current = createCommerce({ offer: changed, siteUrl: 'https://example.test', stripe: f.stripe, store: f.store, webhookSecret: SIGNING_SECRET, livemode: false, now: () => NOW });
  const result = await current.createCheckout({ tierId: 'assisted', email: 'buyer@example.test', acceptedTerms: true, orderCookie: cookie });
  assert.equal(result.orderCookie, cookie); assert.equal(f.calls.lastParams.get('line_items[1][price]'), 'price_assistance');
});

test('invalid component configurations cannot create a commerce runtime', () => {
  for (const variant of ['empty', 'extra', 'duplicate', 'sum', 'currency', 'first', 'fraction', 'unknown-key']) {
    const invalid = clone(itemizedOffer); const items = invalid.tiers[1].lineItems;
    if (variant === 'empty') items.length = 0;
    if (variant === 'extra') items.push(clone(items[1]));
    if (variant === 'duplicate') items[1].stripe_price_id = items[0].stripe_price_id;
    if (variant === 'sum') items[1].amount_cents--;
    if (variant === 'currency') items[1].currency = 'eur';
    if (variant === 'first') invalid.tiers[1].stripePriceId = 'price_wrong';
    if (variant === 'fraction') { items[0].amount_cents += .5; items[1].amount_cents -= .5; }
    if (variant === 'unknown-key') items[1].quantity = 2;
    assert.throws(() => fixture({ offer: invalid }), code('invalid_offer_configuration'));
  }
});

test("terms, email, unknown tier and provider price mismatch fail before Checkout", async () => {
  const f = fixture();
  await assert.rejects(f.checkout({ acceptedTerms: false }), code("terms_required"));
  await assert.rejects(f.checkout({ email: "wrong" }), code("invalid_email"));
  await assert.rejects(f.checkout({ tierId: "forged" }), code("invalid_tier"));
  f.prices.get("price_selfserve").unit_amount = 1;
  await assert.rejects(f.checkout(), code("stripe_price_configuration_mismatch"));
  assert.equal(f.calls.createSession, 0); assert.equal(f.orders.size, 0);
});

test('new US-business order snapshots one allowed country, digital-only address text, and no shipping charge',async()=>{
  const f=fixture({businessCountry:'US',taxMode:'automatic'});const result=await f.checkout();const order=f.orders.get(result.orderId);
  assert.equal(order.business_country,'US');const {session}=f.pay(result);assert.deepEqual(session.shipping_address_collection.allowed_countries,['US']);
  assert.equal((await f.webhook(session)).status,'paid');assert.ok((await f.service.authorizeDownload(result.orderCookie)).licenseId);
});

test('US-business fulfillment accepts both Stripe address shapes and rejects missing, foreign or conflicting countries',async()=>{
  for(const variant of ['legacy','missing','foreign','conflict','collection-missing','collection-broader']){
    const f=fixture({businessCountry:'US'});const result=await f.checkout();const {session}=f.pay(result);
    if(variant==='legacy'){session.collected_information=null;session.shipping_details={address:{country:'US'}};assert.equal((await f.webhook(session)).status,'paid');continue;}
    if(variant==='missing')session.collected_information=null;
    if(variant==='foreign')session.collected_information.shipping_details.address.country='CA';
    if(variant==='conflict')session.shipping_details={address:{country:'CA'}};
    if(variant==='collection-missing')session.shipping_address_collection=null;
    if(variant==='collection-broader')session.shipping_address_collection.allowed_countries=['US','CA'];
    await assert.rejects(f.webhook(session),code(variant.startsWith('collection')?'checkout_business_country_configuration':'checkout_business_country_mismatch'));
    assert.equal(f.orders.get(result.orderId).license_id,null);assert.equal(f.calls.settle,0);
  }
});

test('US-only launch leaves previously created orders valid and changing global policy cannot weaken new order snapshots',async()=>{
  const old=fixture();const legacy=await old.checkout();const paid=old.pay(legacy);
  const restricted=createCommerce({offer,siteUrl:'https://example.test',stripe:old.stripe,store:old.store,webhookSecret:SIGNING_SECRET,livemode:false,businessCountry:'US',now:()=>NOW});
  assert.equal((await restricted.readOrder(legacy.orderCookie,{sessionId:paid.session.id})).status,'paid');assert.equal(old.orders.get(legacy.orderId).business_country,null);
  const fresh=fixture({businessCountry:'US'});const recent=await fresh.checkout();const invalid=fresh.pay(recent);invalid.session.collected_information=null;
  const relaxed=createCommerce({offer,siteUrl:'https://example.test',stripe:fresh.stripe,store:fresh.store,webhookSecret:SIGNING_SECRET,livemode:false,now:()=>NOW});
  await assert.rejects(relaxed.readOrder(recent.orderCookie,{sessionId:invalid.session.id}),code('checkout_business_country_mismatch'));
});

test("failed durable order insert never opens Stripe Checkout", async () => {
  const f = fixture(); f.failures.create = true;
  await assert.rejects(f.checkout(), code("commerce_database_failed")); assert.equal(f.calls.createSession, 0);
});

test("Stripe or attach failure preserves cookie and idempotent retry creates only one session", async () => {
  const f = fixture(); f.failures.attach = true;
  let failure; try { await f.checkout(); } catch (error) { failure = error; }
  assert.equal(failure.code, "commerce_database_failed"); assert.ok(failure.orderCookie);
  f.failures.attach = false;
  const result = await f.checkout({ orderCookie: failure.orderCookie });
  assert.equal(f.calls.newSessions, 1); assert.equal(f.orders.size, 1); assert.equal(result.orderCookie, failure.orderCookie);
  const again = await f.checkout({ orderCookie: result.orderCookie }); assert.equal(again.checkoutUrl, result.checkoutUrl);
});

test("network failure before Checkout can be retried with the same durable order", async () => {
  const f = fixture(); f.failures.stripe = true; let cookie;
  try { await f.checkout(); } catch (error) { cookie = error.orderCookie; }
  assert.ok(cookie); f.failures.stripe = false;
  await f.checkout({ orderCookie: cookie }); assert.equal(f.orders.size, 1); assert.equal(f.calls.newSessions, 1);
});

test("orphaned order cannot recreate Checkout after Stripe's idempotency retention window", async () => {
  const f = fixture(); f.failures.attach = true; let cookie;
  try { await f.checkout(); } catch (error) { cookie = error.orderCookie; }
  f.failures.attach = false; f.tick(24 * 60 * 60_000);
  await assert.rejects(f.checkout({ orderCookie: cookie }), code("checkout_recovery_required")); assert.equal(f.calls.newSessions, 1);
});

test('rotated or expired purchase access is not renewed and cannot reset or open another checkout', async () => {
  for (const invalidation of ['rotated', 'expired', 'wrong-mode']) {
    const f = fixture(); const result = await f.checkout(); const { session } = f.pay(result); await f.webhook(session);
    if (invalidation === 'rotated') {
      const recovery = await f.service.issueRecovery('buyer@example.test'); await f.service.consumeRecovery(recovery.token);
    } else if (invalidation === 'expired') f.tick(91 * 24 * 60 * 60_000);
    else f.orders.get(result.orderId).livemode = true;
    await assert.rejects(f.checkout({ orderCookie: result.orderCookie }), error => {
      assert.equal(error.code, 'order_access_required'); assert.equal(error.orderCookie, undefined); return true;
    });
    await assert.rejects(f.service.authorizeRefundedPurchaseReset(result.orderCookie), code('order_access_required'));
    assert.equal(f.orders.size, 1); assert.equal(f.calls.newSessions, 1);
  }
});

test('malformed or unknown cookie never becomes a new checkout or reset credential', async () => {
  const f = fixture();
  for (const cookie of ['', 'malformed', `${randomUUID()}.${'a'.repeat(43)}`]) {
    await assert.rejects(f.service.authorizeRefundedPurchaseReset(cookie), code('order_access_required'));
    if (cookie) await assert.rejects(f.checkout({ orderCookie: cookie }), error => error.code === 'order_access_required' && !error.orderCookie);
  }
  assert.equal(f.orders.size, 0); assert.equal(f.calls.newSessions, 0);
});

test('refunded reset is explicit, does not create a session or revive access, and leaves normal checkout available', async () => {
  const f = fixture(); const result = await f.checkout(); const { session, charge } = f.pay(result); await f.webhook(session);
  charge.amount_refunded = charge.amount; await f.chargeEvent(charge);
  await assert.rejects(f.checkout({ orderCookie: result.orderCookie }), code('order_refunded'));
  const callsBefore = { ...f.calls }; const orderBefore = structuredClone(f.orders.get(result.orderId));
  await f.service.authorizeRefundedPurchaseReset(result.orderCookie);
  await f.service.authorizeRefundedPurchaseReset(result.orderCookie);
  assert.deepEqual(f.calls, callsBefore); assert.deepEqual(f.orders.get(result.orderId), orderBefore);
  assert.equal(f.orders.size, 1);
  await assert.rejects(f.service.authorizeDownload(result.orderCookie), code('paid_order_required'));
  const next = await f.checkout();
  assert.notEqual(next.orderId, result.orderId); assert.equal(f.calls.newSessions, 2);
  assert.equal(f.orders.get(next.orderId).status, 'pending'); assert.equal(f.orders.get(result.orderId).status, 'refunded');
});

test('paid, disputed, and ambiguous pending purchases cannot be abandoned with refunded reset', async () => {
  for (const status of ['pending', 'paid', 'disputed']) {
    const f = fixture(); const result = await f.checkout();
    if (status !== 'pending') {
      const { session, charge } = f.pay(result); await f.webhook(session);
      if (status === 'disputed') { charge.disputed = true; await f.chargeEvent(charge, 'charge.dispute.created'); }
    } else { f.orders.get(result.orderId).checkout_session_id = null; f.tick(24 * 60 * 60_000); }
    await assert.rejects(f.service.authorizeRefundedPurchaseReset(result.orderCookie), code(status === 'paid' ? 'recover_paid_order' : status === 'disputed' ? 'order_disputed' : 'checkout_recovery_required'));
    await assert.rejects(f.checkout({ orderCookie: result.orderCookie }), code(status === 'paid' ? 'recover_paid_order' : status === 'disputed' ? 'order_disputed' : 'checkout_recovery_required'));
    assert.equal(f.orders.size, 1); assert.equal(f.calls.newSessions, 1);
  }
});

test('a checkout paid before its webhook cannot use reset and still reconciles instead of charging twice', async () => {
  const f = fixture(); const result = await f.checkout(); f.pay(result);
  await assert.rejects(f.service.authorizeRefundedPurchaseReset(result.orderCookie), code('checkout_recovery_required'));
  await assert.rejects(f.checkout({ orderCookie: result.orderCookie }), code('recover_paid_order'));
  assert.equal(f.orders.get(result.orderId).status, 'paid'); assert.equal(f.orders.size, 1); assert.equal(f.calls.newSessions, 1);
});

test("checkout redirect rejects external hosts, HTTP, userinfo and nonstandard ports", async () => {
  for (const url of ["http://checkout.stripe.com/pay", "https://evil.test/pay", "https://checkout.stripe.com.evil.test/pay", "https://user:pass@checkout.stripe.com/pay", "https://checkout.stripe.com:444/pay"]) {
    const f = fixture(); const result = await f.checkout(); f.sessions.get(f.orders.get(result.orderId).checkout_session_id).url = url;
    await assert.rejects(f.checkout({ orderCookie: result.orderCookie }), code("invalid_checkout_url"));
  }
});

test("changed buyer or tier expires old checkout before opening a fresh order", async () => {
  const f = fixture(); const result = await f.checkout();
  const changed = await f.checkout({ orderCookie: result.orderCookie, tierId: "assisted", email: "other@example.test" });
  assert.notEqual(result.orderId, changed.orderId); assert.equal(f.sessions.get(f.orders.get(result.orderId).checkout_session_id).status, "expired");
  assert.equal(f.orders.get(changed.orderId).amount_cents, 249900); assert.equal(f.orders.get(changed.orderId).email, "other@example.test");
});

test("expired Checkout restarts; completed Checkout recovers existing purchase without a second charge", async () => {
  const f = fixture(); const expired = await f.checkout(); f.sessions.get(f.orders.get(expired.orderId).checkout_session_id).status = "expired";
  const result = await f.checkout({ orderCookie: expired.orderCookie }); assert.notEqual(result.orderId, expired.orderId);
  f.pay(result); // Stripe paid, but the webhook has not reached this database yet.
  await assert.rejects(f.checkout({ orderCookie: result.orderCookie, tierId: "assisted" }), code("recover_paid_order"));
  assert.equal(f.orders.get(result.orderId).status, "paid"); assert.equal(f.calls.newSessions, 2);
  await assert.rejects(f.checkout({ orderCookie: result.orderCookie }), code("recover_paid_order"));
});

test("payment racing expiration reconciles and cannot open a second payable checkout", async () => {
  const f = fixture(); const result = await f.checkout();
  f.stripe.expireSession = async () => { f.pay(result); throw new CommerceError(502, "stripe_request_failed"); };
  await assert.rejects(f.checkout({ orderCookie: result.orderCookie, tierId: "assisted" }), code("recover_paid_order"));
  assert.equal(f.orders.size, 1); assert.equal(f.orders.get(result.orderId).status, "paid");
});

test("failed expiration leaves old checkout unchanged and never opens a second order", async () => {
  const f = fixture(); const result = await f.checkout(); f.stripe.expireSession = async () => { throw new CommerceError(503, "stripe_temporarily_unavailable"); };
  await assert.rejects(f.checkout({ orderCookie: result.orderCookie, tierId: "assisted" }), code("stripe_temporarily_unavailable"));
  assert.equal(f.orders.size, 1); assert.equal(f.calls.newSessions, 1);
});

test("webhook signature verifies exact bytes, timestamp bounds, rotation signatures and malformed JSON", () => {
  const event = { id: "evt_test", type: "checkout.session.completed", livemode: false, data: { object: {} } };
  const [raw, signature] = signed(event);
  assert.equal(verifyStripeEvent(raw, `v1=${"0".repeat(64)},${signature}`, SIGNING_SECRET, NOW).id, "evt_test");
  for (const bad of [null, signature.replace(/.$/, "z"), `t=${NOW / 1000},v1=abc`, `${signature},t=2`]) assert.throws(() => verifyStripeEvent(raw, bad, SIGNING_SECRET, NOW), code("invalid_webhook_signature"));
  assert.throws(() => verifyStripeEvent(`${raw} `, signature, SIGNING_SECRET, NOW), code("invalid_webhook_signature"));
  for (const offset of [-301, 301]) assert.throws(() => verifyStripeEvent(...signed(event, NOW / 1000 + offset), SIGNING_SECRET, NOW), code("invalid_webhook_signature"));
  const malformed = "{"; const sig = `t=${NOW / 1000},v1=${createHmac("sha256", SIGNING_SECRET).update(`${NOW / 1000}.${malformed}`).digest("hex")}`;
  assert.throws(() => verifyStripeEvent(malformed, sig, SIGNING_SECRET, NOW), code("invalid_webhook_body"));
});

test("valid webhook for pending/unpaid session grants nothing even if event claims completion", async () => {
  const f = fixture(); const result = await f.checkout(); const session = f.sessions.values().next().value;
  await f.webhook(session); assert.equal(f.orders.get(result.orderId).status, "pending"); assert.equal(f.calls.settle, 0);
  await assert.rejects(f.service.authorizeDownload(result.orderCookie), code("paid_order_required"));
});

test("duplicate and concurrent delivery issue one license, preserve identity and report fulfillment once", async () => {
  const f = fixture(); const result = await f.checkout(); const { session } = f.pay(result);
  const responses = await Promise.all([f.webhook(session), f.webhook(session), f.webhook(session, "evt_second")]);
  assert.equal(responses.filter((r) => r.newlyFulfilled).length, 1);
  const license = f.orders.get(result.orderId).license_id;
  await f.webhook(session); assert.equal(f.orders.get(result.orderId).license_id, license);
  const permitted = await f.service.authorizeDownload(result.orderCookie); assert.equal(permitted.licenseId, license); assert.equal(permitted.releaseVersion, "release-123");
});

test("DB settlement failure returns error; retry fulfills and does not lose the event", async () => {
  const f = fixture(); const result = await f.checkout(); const { session } = f.pay(result); f.failures.settle = true;
  await assert.rejects(f.webhook(session), code("commerce_database_failed")); assert.equal(f.orders.get(result.orderId).status, "pending");
  f.failures.settle = false; assert.equal((await f.webhook(session)).newlyFulfilled, true);
});

test("session id alone, expired capability and another buyer's cookie cannot read or reconcile an order", async () => {
  const f = fixture(); const a = await f.checkout(); const b = await f.checkout({ email: "b@example.test" }); const { session } = f.pay(a);
  await assert.rejects(f.service.readOrder(session.id, { sessionId: session.id }), code("order_access_required"));
  await assert.rejects(f.service.readOrder(b.orderCookie, { sessionId: session.id }), code("order_session_mismatch"));
  await assert.rejects(f.service.readOrder(`${a.orderId}.${b.orderCookie.split(".")[1]}`), code("order_access_required"));
  assert.equal(f.calls.retrieveSession, 0);
  f.tick(91 * 86400 * 1000); await assert.rejects(f.service.readOrder(a.orderCookie), code("order_access_required"));
});

test("signed success URL reconciles a paid order only after authenticating its cookie", async () => {
  const f = fixture(); const result = await f.checkout(); const { session } = f.pay(result);
  const order = await f.service.readOrder(result.orderCookie, { sessionId: session.id });
  assert.equal(order.status, "paid"); assert.equal(order.canDownload, true); assert.ok(!("access_hash" in order));
});

for (const [label, mutate, expected] of [
  ["different buyer", (f, s) => { s.customer_details.email = "other@example.test"; }, "checkout_buyer_mismatch"],
  ["different account mode", (f, s) => { s.livemode = true; }, "checkout_order_mismatch"],
  ["different product price", (f, s) => { f.items.get(s.id).data[0].price.id = "price_unrelated"; }, "checkout_price_mismatch"],
  ["wrong total", (f, s) => { s.amount_total = 1; }, "checkout_tax_mismatch"],
  ["wrong currency", (f, s) => { s.currency = "eur"; }, "checkout_order_mismatch"],
  ["subscription", (f, s) => { s.mode = "subscription"; }, "checkout_order_mismatch"],
  ["extra line item", (f, s) => { f.items.get(s.id).data.push(f.items.get(s.id).data[0]); }, "checkout_price_mismatch"],
  ["adjusted quantity", (f, s) => { f.items.get(s.id).data[0].quantity = 2; }, "checkout_price_mismatch"],
  ["hidden extra line items", (f, s) => { f.items.get(s.id).has_more = true; }, "checkout_price_mismatch"],
  ["wrong PI lineage", (f, s) => { s.payment_intent.metadata.order_id = randomUUID(); }, "checkout_payment_mismatch"],
  ["uncaptured charge", (f, s, c) => { c.captured = false; }, "checkout_charge_mismatch"],
]) test(`authoritative re-read rejects ${label}`, async () => {
  const f = fixture(); const result = await f.checkout(); const { session, charge } = f.pay(result); mutate(f, session, charge);
  await assert.rejects(f.webhook(session), code(expected)); assert.equal(f.orders.get(result.orderId).status, "pending");
});

test("unrelated events and orders are ignored; connected-account and live/test events rejected", async () => {
  const f = fixture(); const base = { id: "evt_unrelated", type: "checkout.session.completed", livemode: false, data: { object: { id: "cs_unrelated", metadata: { app: "another_product" } } } };
  assert.equal((await f.service.handleWebhook(...signed(base))).ignored, true);
  assert.equal((await f.service.handleWebhook(...signed({ ...base, type: "customer.created" }))).ignored, true);
  await assert.rejects(f.service.handleWebhook(...signed({ ...base, account: "acct_other" })), code("webhook_account_mismatch"));
  await assert.rejects(f.service.handleWebhook(...signed({ ...base, livemode: true })), code("webhook_account_mismatch"));
  assert.equal(f.calls.retrieveSession, 0);
});

test("full refund revokes source access, retries safely and delayed paid events never restore it", async () => {
  const f = fixture(); const result = await f.checkout(); const { session, charge } = f.pay(result); await f.webhook(session);
  charge.amount_refunded = charge.amount; f.failures.settle = true;
  await assert.rejects(f.chargeEvent(charge), code("commerce_database_failed")); f.failures.settle = false;
  assert.equal((await f.chargeEvent(charge)).status, "refunded"); assert.equal((await f.chargeEvent(charge)).newlyFulfilled, false);
  await f.webhook(session, "evt_latepaid"); await assert.rejects(f.service.authorizeDownload(result.orderCookie), code("paid_order_required"));
  // Even an obsolete positive snapshot can't restore access after the DB has recorded revocation.
  charge.amount_refunded = 0; await f.webhook(session, "evt_stalepaid"); assert.equal(f.orders.get(result.orderId).status, "refunded");
});

test("download rechecks current charge and catches missed refund webhooks", async () => {
  const f = fixture(); const result = await f.checkout(); const { session, charge } = f.pay(result); await f.webhook(session);
  charge.amount_refunded = charge.amount;
  await assert.rejects(f.service.authorizeDownload(result.orderCookie), code("paid_order_required")); assert.equal(f.orders.get(result.orderId).status, "refunded");
});

test("partial refund keeps license while dispute suspends it; no related account order is touched", async () => {
  const f = fixture(); const a = await f.checkout(); const b = await f.checkout({ email: "second@example.test" });
  const { session, charge } = f.pay(a); const second = f.pay(b); await f.webhook(session); await f.webhook(second.session, "evt_other");
  charge.amount_refunded = 100; assert.equal((await f.chargeEvent(charge)).status, "paid");
  charge.disputed = true; assert.equal((await f.chargeEvent(charge, "charge.dispute.created", "evt_dispute")).status, "disputed");
  assert.equal((await f.chargeEvent(charge, "charge.dispute.closed", "evt_disputeclosed")).status, "disputed");
  assert.equal(f.orders.get(b.orderId).status, "paid"); await assert.rejects(f.service.authorizeDownload(a.orderCookie), code("paid_order_required"));
});

test("refund before checkout completion cannot grant a license", async () => {
  const f = fixture(); const result = await f.checkout(); const { session, charge } = f.pay(result); charge.amount_refunded = charge.amount;
  const response = await f.webhook(session); assert.equal(response.status, "refunded"); assert.equal(response.newlyFulfilled, false); assert.equal(f.orders.get(result.orderId).license_id, null);
});

test("automatic tax fixes the exclusive net price, verifies gross payment and records the tax snapshot", async () => {
  const f=fixture({taxMode:"automatic"});const result=await f.checkout();const raw=f.sessions.get(f.orders.get(result.orderId).checkout_session_id);
  assert.equal(raw.automatic_tax.enabled,true);assert.equal(f.orders.get(result.orderId).tax_mode,"automatic");
  raw.total_details.amount_tax=5993;raw.amount_total=85893;
  const {session,charge}=f.pay(result);await f.webhook(session);
  const order=await f.service.readOrder(result.orderCookie);assert.equal(order.amountCents,79900);assert.equal(order.taxCents,5993);assert.equal(order.totalCents,85893);
  charge.amount_refunded=79900;assert.equal((await f.chargeEvent(charge)).status,"paid","net-only refund is still partial");
  charge.amount_refunded=85893;assert.equal((await f.chargeEvent(charge,"charge.refunded","evt_fullgrossrefund")).status,"refunded");
});

test("automatic tax rejects inclusive prices, incomplete calculation, negative tax and wrong gross charge", async () => {
  const inclusive=fixture({taxMode:"automatic"});inclusive.prices.get("price_selfserve").tax_behavior="inclusive";
  await assert.rejects(inclusive.checkout(),code("stripe_price_configuration_mismatch"));
  for(const variant of ["calculation","negative","gross"]){
    const f=fixture({taxMode:"automatic"});const result=await f.checkout();const {session,charge}=f.pay(result);
    if(variant==="calculation")session.automatic_tax.status="requires_location_inputs";
    if(variant==="negative"){session.total_details.amount_tax=-1;session.amount_total=79899;}
    if(variant==="gross")charge.amount=80000;
    await assert.rejects(f.webhook(session),code(variant==="gross"?"checkout_charge_mismatch":"checkout_tax_mismatch"));
  }
});

test("zero-tax orders retain their original tax mode when new purchases enable automatic tax", async () => {
  const f=fixture();const result=await f.checkout();const {session}=f.pay(result);
  const later=createCommerce({offer,siteUrl:"https://example.test",stripe:f.stripe,store:f.store,webhookSecret:SIGNING_SECRET,livemode:false,taxMode:"automatic",now:()=>NOW});
  const paid=await later.readOrder(result.orderCookie,{sessionId:session.id});assert.equal(paid.status,"paid");assert.equal(paid.taxMode,"none");
});

test("onboarding accepts only paid buyer's whitelisted steps", async () => {
  const f = fixture(); const result = await f.checkout(); await assert.rejects(f.service.recordProgress(result.orderCookie, ["owner"]), code("paid_order_required"));
  const { session } = f.pay(result); await f.webhook(session);
  await assert.rejects(f.service.recordProgress(result.orderCookie, ["status=paid"]), code("invalid_progress"));
  assert.deepEqual((await f.service.recordProgress(result.orderCookie, ["downloaded", "owner", "owner"])).progress, ["downloaded", "owner"]);
});

test("recovery token is hashed, rate-limited, one-time, mode-isolated and rotates old browser access", async () => {
  const f = fixture(); const result = await f.checkout(); const { session } = f.pay(result); await f.webhook(session);
  assert.equal(await f.service.issueRecovery("unknown@example.test"), null);
  const recovery = await f.service.issueRecovery("buyer@example.test"); assert.ok(recovery.token);
  assert.equal(f.orders.get(result.orderId).recovery_hash, sha(recovery.token.split(".")[1]));
  assert.equal(await f.service.issueRecovery("buyer@example.test"), null);
  const recovered = await f.service.consumeRecovery(recovery.token); assert.equal(recovered.order.id, result.orderId);
  await assert.rejects(f.service.consumeRecovery(recovery.token), code("recovery_invalid_or_expired"));
  await assert.rejects(f.service.readOrder(result.orderCookie), code("order_access_required"));
  assert.equal((await f.service.readOrder(recovered.orderCookie)).status, "paid");
});

test("expired recovery fails; revoked orders cannot recover access", async () => {
  const f = fixture(); const result = await f.checkout(); const { session, charge } = f.pay(result); await f.webhook(session);
  const recovery = await f.service.issueRecovery("buyer@example.test"); f.tick(16 * 60_000);
  await assert.rejects(f.service.consumeRecovery(recovery.token), code("recovery_invalid_or_expired"));
  charge.amount_refunded = charge.amount; await f.chargeEvent(charge); assert.equal(await f.service.issueRecovery("buyer@example.test"), null);
});

test("Stripe adapter uses auth, no-store, safe endpoint, line-item limit, idempotency and sanitized errors", async () => {
  const requests = [];
  const stripe = createStripeClient({ secretKey: "sk_test_mock_only", fetch: async (url, init) => { requests.push({ url, init }); return new Response(JSON.stringify({ id: "cs_test_1" }), { status: 200 }); } });
  await stripe.createSession(new URLSearchParams({ mode: "payment" }), "unique-order"); await stripe.retrieveLineItems("cs_test_1");
  assert.equal(requests[0].init.headers["Idempotency-Key"], "unique-order"); assert.equal(requests[0].init.cache, "no-store"); assert.ok(requests[1].url.endsWith("/line_items?limit=3"));
  assert.throws(() => stripe.retrieveCharge("../customers"), code("invalid_stripe_id"));
  const bad = createStripeClient({ secretKey: "sk_test_mock_only", fetch: async () => new Response("PRIVATE PROVIDER ERROR", { status: 500 }) });
  await assert.rejects(bad.retrievePrice("price_test"), (error) => error.code === "stripe_request_failed" && !error.message.includes("PRIVATE"));
});

test("Supabase adapter scopes lookups and uses transactional RPC with no raw-error leakage", async () => {
  const requests = [];
  const store = createSupabaseStore({ url: "https://project.supabase.co", serviceKey: "fake-server-key", fetch: async (url, init) => { requests.push({ url, init }); return new Response("[]", { status: 200 }); } });
  await store.get(randomUUID()); await store.settle("evt_1", { order_id: randomUUID(), status: "paid" });
  assert.ok(requests[0].url.includes("os_commerce_orders?id=eq.")); assert.ok(requests[1].url.endsWith("/rpc/os_commerce_settle"));
  assert.equal(JSON.parse(requests[1].init.body).p_event_id, "evt_1"); assert.equal(requests[1].init.headers.apikey, "fake-server-key");
  const broken = createSupabaseStore({ url: "https://project.supabase.co", serviceKey: "fake-server-key", fetch: async () => new Response("PRIVATE DATABASE DETAILS", { status: 500 }) });
  await assert.rejects(broken.get(randomUUID()), (error) => error.code === "commerce_database_failed" && !error.message.includes("PRIVATE"));
});
