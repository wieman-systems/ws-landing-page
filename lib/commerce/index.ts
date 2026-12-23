import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { ORDER_COOKIE_MAX_AGE } from './access-policy.mjs';
export { ORDER_COOKIE_MAX_AGE } from './access-policy.mjs';

export type PriceComponent = { id: 'software' | 'assistance'; stripe_price_id: string; amount_cents: number; currency: string };
export type Tier = { id: string; amountCents: number; currency: string; stripePriceId: string; lineItems?: readonly PriceComponent[] };
export type Offer = { version: string; tiers: readonly Tier[] };
export type OrderStatus = "pending" | "paid" | "refunded" | "disputed";
export type TaxMode = "none" | "automatic";
export type Order = {
  id: string; email: string; tier_id: string; offer_version: string; release_version: string;
  amount_cents: number; currency: string; stripe_price_id: string; livemode: boolean;
  access_hash: string; access_expires_at: string; status: OrderStatus;
  checkout_session_id: string | null; payment_intent_id: string | null; charge_id: string | null;
  license_id: string | null; fulfilled_at: string | null; created_at: string; updated_at: string;
  terms_accepted_at: string; progress: string[];
  tax_mode?: TaxMode; amount_tax_cents?: number; amount_total_cents?: number | null;
  updates_until?: string | null;
  business_country?: 'US' | null;
  stripe_line_items?: PriceComponent[] | null;
};
type Price = { id: string; active?: boolean; type: string; unit_amount: number; currency: string; livemode: boolean; tax_behavior?: string };
type Charge = {
  id: string; payment_intent: string; amount: number; amount_captured: number; amount_refunded: number;
  currency: string; livemode: boolean; paid: boolean; captured: boolean; disputed: boolean;
  metadata?: Record<string, string>;
};
type PaymentIntent = {
  id: string; status: string; amount: number; amount_received: number; currency: string;
  livemode: boolean; latest_charge: Charge | string | null; metadata: Record<string, string>;
};
type Session = {
  id: string; url: string | null; mode: string; status: string; payment_status: string;
  livemode: boolean; amount_subtotal: number; amount_total: number; currency: string;
  client_reference_id: string; customer_email: string | null; customer_details?: { email: string | null };
  metadata: Record<string, string>; payment_intent: PaymentIntent | string | null;
  total_details?: { amount_discount: number; amount_shipping: number; amount_tax: number };
  automatic_tax?: { enabled: boolean; status: string | null; liability?: { type: string } | null };
  shipping_address_collection?: { allowed_countries: string[] } | null;
  shipping_details?: { address?: { country?: string | null } | null } | null;
  collected_information?: { shipping_details?: { address?: { country?: string | null } | null } | null } | null;
};
type LineItems = { has_more: boolean; data: { quantity: number; amount_subtotal: number; currency: string; price: Price }[] };
export type StripeClient = {
  createSession(params: URLSearchParams, idempotencyKey: string): Promise<Session>;
  expireSession(id: string): Promise<Session>;
  retrieveSession(id: string): Promise<Session>;
  retrieveLineItems(id: string): Promise<LineItems>;
  retrieveCharge(id: string): Promise<Charge>;
  retrievePrice(id: string): Promise<Price>;
};
type Settlement = {
  order_id: string; checkout_session_id: string; payment_intent_id: string; charge_id: string;
  status: Exclude<OrderStatus, "pending">; amount_cents: number; currency: string;
  stripe_price_id: string; offer_version: string; livemode: boolean;
  tax_mode: TaxMode; amount_tax_cents: number; amount_total_cents: number;
  business_country: 'US' | null;
  stripe_line_items: PriceComponent[] | null;
};
export type CommerceStore = {
  create(order: Order): Promise<Order>;
  get(id: string): Promise<Order | null>;
  byPaymentIntent(id: string): Promise<Order | null>;
  attachSession(id: string, sessionId: string): Promise<Order>;
  settle(eventId: string, snapshot: Settlement): Promise<{ order: Order; newlyFulfilled: boolean }>;
  progress(id: string, steps: string[]): Promise<Order>;
  issueRecovery(email: string, hash: string, expiresAt: string, livemode: boolean): Promise<Order | null>;
  consumeRecovery(id: string, hash: string, accessHash: string, expiresAt: string, livemode: boolean): Promise<Order | null>;
  prepareNotification(id: string, livemode: boolean, payload: PurchaseEmail): Promise<PurchaseNotification | null>;
  markNotificationSent(id: string, providerId: string): Promise<boolean>;
};
export type PurchaseEmail = { from: string; to: string[]; subject: string; text: string };
export type PurchaseNotification = { order_id: string; kind: string; payload: PurchaseEmail; requires_review?: boolean };

export class CommerceError extends Error {
  status: number;
  code: string;
  orderCookie?: string;
  constructor(status: number, code: string, message = code) { super(message); this.name = "CommerceError"; this.status = status; this.code = code; }
}
const APP = "wieman_os";
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const SECRET = /^[A-Za-z0-9_-]{43}$/;
export const PROGRESS_STEPS = ["downloaded", "accounts", "database", "deployed", "owner", "connected", "verified"] as const;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const secret = () => randomBytes(32).toString("base64url");
const emailAddress = (value: unknown) => {
  if (typeof value !== "string" || value.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())) throw new CommerceError(400, "invalid_email");
  return value.trim().toLowerCase();
};
function parseCapability(value: unknown): [string, string] {
  if (typeof value !== "string" || value.length > 100) throw new CommerceError(401, "order_access_required");
  const parts = value.split(".");
  if (parts.length !== 2 || !UUID.test(parts[0]) || !SECRET.test(parts[1])) throw new CommerceError(401, "order_access_required");
  return [parts[0], parts[1]];
}
function safeEqual(a: string, b: string) {
  const aa = Buffer.from(a); const bb = Buffer.from(b);
  return aa.length === bb.length && timingSafeEqual(aa, bb);
}
function publicOrder(order: Order) {
  return {
    id: order.id, email: order.email, tierId: order.tier_id, offerVersion: order.offer_version,
    releaseVersion: order.release_version, amountCents: order.amount_cents, currency: order.currency,
    lineItems: order.stripe_line_items?.map(item => ({ id: item.id, amountCents: item.amount_cents, currency: item.currency })) ?? null,
    taxMode: order.tax_mode ?? "none", taxCents: order.amount_tax_cents ?? 0,
    totalCents: order.amount_total_cents ?? ((order.tax_mode ?? "none") === "none" ? order.amount_cents : null),
    status: order.status, licenseId: order.status === "paid" ? order.license_id : null,
    fulfilledAt: order.fulfilled_at, createdAt: order.created_at, updatedAt: order.updated_at,
    updatesUntil: order.updates_until ?? null,
    progress: order.progress, canDownload: order.status === "paid" && !!order.license_id,
  };
}
function checkoutUrl(url: string | null) {
  let parsed: URL;
  try { parsed = new URL(url ?? ""); } catch { throw new CommerceError(502, "invalid_checkout_url"); }
  if (parsed.protocol !== "https:" || parsed.hostname !== "checkout.stripe.com" || parsed.port || parsed.username || parsed.password) throw new CommerceError(502, "invalid_checkout_url");
  return parsed.href;
}
function stripeId(id: unknown, prefix: string): asserts id is string {
  if (typeof id !== "string" || !new RegExp(`^${prefix}_[A-Za-z0-9_]{1,240}$`).test(id)) throw new CommerceError(400, "invalid_stripe_id");
}

function validComponents(items: readonly PriceComponent[], amount: number, currency: string, firstPrice: string) {
  return Array.isArray(items) && items.length >= 1 && items.length <= 2 &&
    items.every((item, index) => item && item.id === (index === 0 ? 'software' : 'assistance') && Object.keys(item).length === 4 && /^price_[A-Za-z0-9]+$/.test(item.stripe_price_id) &&
      Number.isSafeInteger(item.amount_cents) && item.amount_cents >= 50 && item.currency === currency) &&
    new Set(items.map(item => item.stripe_price_id)).size === items.length &&
    items[0].stripe_price_id === firstPrice && items.reduce((sum, item) => sum + item.amount_cents, 0) === amount;
}
function orderComponents(order: Order): readonly PriceComponent[] {
  // NULL denotes an issued legacy order, whose original combined price stays exact.
  const items = order.stripe_line_items ?? [{ id: 'software' as const, stripe_price_id: order.stripe_price_id, amount_cents: order.amount_cents, currency: order.currency }];
  if (!validComponents(items, order.amount_cents, order.currency, order.stripe_price_id)) throw new CommerceError(409, 'checkout_price_mismatch');
  return items;
}

/** Raw bytes/string must reach this function before JSON parsing. Stripe uses HMAC-SHA256. */
export function verifyStripeEvent(rawBody: string | Buffer, signature: string | null, webhookSecret: string, now = Date.now()) {
  if (!webhookSecret || !signature || signature.length > 2048 || Buffer.byteLength(rawBody) > 1_000_000) throw new CommerceError(400, "invalid_webhook_signature");
  const fields = signature.split(",").map((part) => part.trim().split("="));
  const timestamps = fields.filter(([name]) => name === "t");
  const timestamp = timestamps[0]?.[1];
  if (timestamps.length !== 1 || !/^\d{1,12}$/.test(timestamp ?? "") || Math.abs(now / 1000 - Number(timestamp)) > 300) throw new CommerceError(400, "invalid_webhook_signature");
  const expected = createHmac("sha256", webhookSecret).update(`${timestamp}.`).update(rawBody).digest("hex");
  const valid = fields.some(([name, value]) => name === "v1" && /^[a-f0-9]{64}$/.test(value ?? "") && safeEqual(value, expected));
  if (!valid) throw new CommerceError(400, "invalid_webhook_signature");
  try {
    const event = JSON.parse(rawBody.toString()) as { id: string; type: string; livemode: boolean; account?: string; data: { object: { id: string; charge?: string; metadata?: Record<string, string> } } };
    if (!/^evt_[A-Za-z0-9]+$/.test(event.id) || typeof event.type !== "string" || !event.data?.object || typeof event.livemode !== "boolean") throw new Error();
    return event;
  } catch { throw new CommerceError(400, "invalid_webhook_body"); }
}

export function createCommerce(options: {
  offer: Offer; siteUrl: string; stripe: StripeClient; store: CommerceStore;
  webhookSecret: string; livemode: boolean; releaseVersion?: string; now?: () => number; taxMode?: TaxMode; businessCountry?: 'US';
}) {
  const { offer, stripe, store, webhookSecret, livemode } = options;
  const taxMode = options.taxMode ?? "none";
  if (!["none", "automatic"].includes(taxMode)) throw new CommerceError(503, "invalid_tax_configuration");
  if (options.businessCountry !== undefined && options.businessCountry !== 'US') throw new CommerceError(503, 'invalid_business_country');
  const now = options.now ?? Date.now;
  const site = new URL(options.siteUrl);
  const localTest = !livemode && site.protocol === "http:" && ["localhost", "127.0.0.1"].includes(site.hostname);
  if ((!localTest && site.protocol !== "https:") || site.username || site.password || site.pathname !== "/" || site.search || site.hash) throw new CommerceError(503, "invalid_commerce_origin");
  if (!offer.version || !offer.tiers.length || new Set(offer.tiers.map((t) => t.id)).size !== offer.tiers.length) throw new CommerceError(503, "invalid_offer_configuration");
  for (const tier of offer.tiers) {
    if (!tier.id || !Number.isSafeInteger(tier.amountCents) || tier.amountCents < 50 || !/^[a-z]{3}$/.test(tier.currency) || !/^price_[A-Za-z0-9]+$/.test(tier.stripePriceId)) throw new CommerceError(503, "invalid_offer_configuration");
    if (tier.lineItems && !validComponents(tier.lineItems, tier.amountCents, tier.currency, tier.stripePriceId)) throw new CommerceError(503, 'invalid_offer_configuration');
  }
  const expires = () => new Date(now() + ORDER_COOKIE_MAX_AGE * 1000).toISOString();
  async function authenticate(cookie: string) {
    const [id, value] = parseCapability(cookie);
    const order = await store.get(id);
    if (!order || !safeEqual(hash(value), order.access_hash) || !(Date.parse(order.access_expires_at) > now())) throw new CommerceError(401, "order_access_required");
    if (order.livemode !== livemode) throw new CommerceError(401, "order_access_required");
    return order;
  }
  function validateSession(order: Order, session: Session) {
    if (order.business_country === 'US' && (session.shipping_address_collection?.allowed_countries?.length !== 1 || session.shipping_address_collection.allowed_countries[0] !== 'US')) throw new CommerceError(409, 'checkout_business_country_configuration');
    const mode = order.tax_mode ?? "none";
    const details = session.total_details;
    const tax = details?.amount_tax ?? 0;
    if (!Number.isSafeInteger(tax) || tax < 0 || (details?.amount_discount ?? 0) !== 0 || (details?.amount_shipping ?? 0) !== 0 ||
      !Number.isSafeInteger(session.amount_total) || session.amount_total !== order.amount_cents + tax ||
      (mode === "none" && (tax !== 0 || session.automatic_tax?.enabled === true)) ||
      (mode === "automatic" && (!details || session.automatic_tax?.enabled !== true ||
        (session.automatic_tax.liability && session.automatic_tax.liability.type !== "self") ||
        (session.status === "complete" && session.payment_status === "paid" && session.automatic_tax.status !== "complete")))) throw new CommerceError(409, "checkout_tax_mismatch");
    if (order.livemode !== livemode || session.livemode !== livemode || session.mode !== "payment" || session.client_reference_id !== order.id ||
      session.metadata?.app !== APP || session.metadata.order_id !== order.id || session.metadata.offer_version !== order.offer_version ||
      session.metadata.tier_id !== order.tier_id || (order.checkout_session_id && session.id !== order.checkout_session_id) ||
      session.amount_subtotal !== order.amount_cents || session.currency !== order.currency) throw new CommerceError(409, "checkout_order_mismatch");
    const email = session.customer_details?.email ?? session.customer_email;
    if (typeof email !== "string" || email.toLowerCase() !== order.email) throw new CommerceError(409, "checkout_buyer_mismatch");
  }
  async function settleSession(order: Order, sessionId: string, eventId: string) {
    stripeId(sessionId, "cs");
    const session = await stripe.retrieveSession(sessionId);
    if (session.id !== sessionId) throw new CommerceError(409, "checkout_order_mismatch");
    validateSession(order, session);
    if (session.status !== "complete" || session.payment_status !== "paid") return { order, newlyFulfilled: false };
    if (order.business_country === 'US') {
      // Acacia exposed both shapes; Basil removed the legacy top-level field. Never
      // trust the webhook's copy or a client-supplied address to grant entitlement.
      const current = session.collected_information?.shipping_details?.address?.country;
      const legacy = session.shipping_details?.address?.country;
      if ((current ?? legacy) !== 'US' || (current != null && legacy != null && current !== legacy)) throw new CommerceError(409, 'checkout_business_country_mismatch');
    }
    const items = await stripe.retrieveLineItems(session.id);
    const expected = orderComponents(order);
    if (items.has_more !== false || !Array.isArray(items.data) || items.data.length !== expected.length ||
      new Set(items.data.map(item => item.price?.id)).size !== expected.length || expected.some(component => {
        const item = items.data.find(item => item.price?.id === component.stripe_price_id);
        return !item || item.quantity !== 1 || item.amount_subtotal !== component.amount_cents || item.currency !== component.currency ||
          item.price.unit_amount !== component.amount_cents || item.price.currency !== component.currency || item.price.type !== 'one_time' ||
          item.price.livemode !== livemode || ((order.tax_mode ?? 'none') === 'automatic' && item.price.tax_behavior !== 'exclusive');
      })) throw new CommerceError(409, "checkout_price_mismatch");
    const gross = session.amount_total;
    const pi = session.payment_intent;
    if (!pi || typeof pi === "string" || pi.status !== "succeeded" || pi.livemode !== livemode || pi.amount !== gross ||
      pi.amount_received !== gross || pi.currency !== order.currency || pi.metadata?.app !== APP || pi.metadata.order_id !== order.id ||
      (order.payment_intent_id && order.payment_intent_id !== pi.id)) throw new CommerceError(409, "checkout_payment_mismatch");
    const charge = typeof pi.latest_charge === "string" ? await stripe.retrieveCharge(pi.latest_charge) : pi.latest_charge;
    if (!charge || charge.paid !== true || charge.captured !== true || typeof charge.disputed !== "boolean" || charge.livemode !== livemode || charge.payment_intent !== pi.id ||
      charge.amount !== gross || charge.amount_captured !== gross || charge.currency !== order.currency ||
      !Number.isSafeInteger(charge.amount_refunded) || charge.amount_refunded < 0) throw new CommerceError(409, "checkout_charge_mismatch");
    const status = charge.amount_refunded >= charge.amount ? "refunded" : charge.disputed ? "disputed" : "paid";
    return store.settle(eventId, {
      order_id: order.id, checkout_session_id: session.id, payment_intent_id: pi.id, charge_id: charge.id,
      status, amount_cents: order.amount_cents, currency: order.currency, stripe_price_id: order.stripe_price_id,
      offer_version: order.offer_version, livemode,
      tax_mode: order.tax_mode ?? "none", amount_tax_cents: session.total_details?.amount_tax ?? 0, amount_total_cents: gross,
      business_country: order.business_country ?? null,
      stripe_line_items: order.stripe_line_items ?? null,
    });
  }
  async function ensureSession(order: Order) {
    let session: Session;
    if (order.checkout_session_id) session = await stripe.retrieveSession(order.checkout_session_id);
    else {
      // Stripe can prune idempotency keys after 24 hours. An unlinked checkout after that
      // window needs reconciliation by support; blindly recreating it risks a second charge.
      if (!(Date.parse(order.created_at) > now() - 23 * 60 * 60_000)) throw new CommerceError(409, "checkout_recovery_required");
      // The durable order snapshot keeps retry parameters stable across offer changes.
      const params = new URLSearchParams({
        mode: "payment", "payment_method_types[0]": "card", "adaptive_pricing[enabled]": "false",
        customer_email: order.email, client_reference_id: order.id,
        success_url: `${site.origin}/wieman-os/onboarding?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${site.origin}/wieman-os/buy?canceled=1`,
        "metadata[app]": APP, "metadata[order_id]": order.id, "metadata[tier_id]": order.tier_id,
        "metadata[offer_version]": order.offer_version,
        "payment_intent_data[metadata][app]": APP, "payment_intent_data[metadata][order_id]": order.id,
        "payment_intent_data[capture_method]": "automatic",
        "payment_intent_data[receipt_email]": order.email,
        "automatic_tax[enabled]": String((order.tax_mode ?? "none") === "automatic"),
        ...((order.tax_mode ?? "none") === "automatic" ? { billing_address_collection: "required" } : {}),
        ...(order.business_country === 'US' ? {
          'shipping_address_collection[allowed_countries][0]': 'US',
          'custom_text[shipping_address][message]': 'US business location for this digital license. Nothing is shipped.',
        } : {}),
      });
      orderComponents(order).forEach((item, index) => {
        params.set(`line_items[${index}][price]`, item.stripe_price_id);
        params.set(`line_items[${index}][quantity]`, '1');
      });
      session = await stripe.createSession(params, `os-checkout-${order.id}`);
    }
    stripeId(session.id, "cs");
    validateSession(order, session);
    if (!order.checkout_session_id) {
      await store.attachSession(order.id, session.id);
      order.checkout_session_id = session.id;
    }
    return session;
  }
  async function completedCheckout(order: Order, session: Session): Promise<never> {
    const settled = await settleSession(order, session.id, `checkout_retry_${randomUUID()}`);
    throw new CommerceError(409, settled.order.status === "paid" ? "recover_paid_order" : "checkout_already_complete");
  }
  return {
    async createCheckout(
      input: { tierId: string; email: string; acceptedTerms: boolean; orderCookie?: string },
      beforeCreate?: (email: string, tierId: string) => Promise<void>,
    ) {
      if (input.acceptedTerms !== true) throw new CommerceError(400, "terms_required");
      const email = emailAddress(input.email);
      const tier = offer.tiers.find((t) => t.id === input.tierId);
      if (!tier) throw new CommerceError(400, "invalid_tier");
      let order: Order | null = null;
      let cookie = input.orderCookie;
      if (cookie !== undefined) {
        try {
          order = await authenticate(cookie);
          if (order.status !== "pending") throw new CommerceError(409, order.status === "paid" ? "recover_paid_order" : order.status === "refunded" ? "order_refunded" : "order_disputed");
          let session = await ensureSession(order);
          if (session.status === "complete") await completedCheckout(order, session);
          const selectionChanged = order.email !== email || order.tier_id !== tier.id || order.offer_version !== offer.version;
          if (selectionChanged && session.status === "open") {
            try { session = await stripe.expireSession(session.id); }
            catch (error) {
              // Payment may race an expiration request. Reconcile that payment before retrying.
              const current = await stripe.retrieveSession(session.id);
              validateSession(order, current);
              if (current.status === "complete") await completedCheckout(order, current);
              if (current.status !== "expired") throw error;
              session = current;
            }
            validateSession(order, session);
          }
          if (session.status === "expired") { order = null; cookie = undefined; }
          else if (session.status !== "open" || selectionChanged) throw new CommerceError(409, "checkout_state_conflict");
          else return { orderId: order.id, orderCookie: cookie, checkoutUrl: checkoutUrl(session.url) };
        } catch (error) {
          const failure = error instanceof CommerceError ? error : new CommerceError(503, "checkout_temporarily_unavailable");
          // Do not renew a rejected/rotated capability. Keep the existing browser
          // state for recovery instead of silently opening a second purchase.
          if (order) failure.orderCookie = cookie;
          throw failure;
        }
      }
      if (!order) {
        // Check a price before recording an order or presenting any payment page.
        const components = tier.lineItems ?? [{ id: 'software' as const, stripe_price_id: tier.stripePriceId, amount_cents: tier.amountCents, currency: tier.currency }];
        await Promise.all(components.map(async component => {
          const price = await stripe.retrievePrice(component.stripe_price_id);
          if (!price || price.id !== component.stripe_price_id || !price.active || price.type !== "one_time" || price.unit_amount !== component.amount_cents || price.currency !== component.currency || price.livemode !== livemode ||
            (taxMode === "automatic" && price.tax_behavior !== "exclusive")) throw new CommerceError(503, "stripe_price_configuration_mismatch");
        }));
        await beforeCreate?.(email, tier.id);
        const value = secret(); const id = randomUUID(); const timestamp = new Date(now()).toISOString();
        cookie = `${id}.${value}`;
        order = await store.create({
          id, email, tier_id: tier.id, offer_version: offer.version, release_version: options.releaseVersion ?? offer.version,
          amount_cents: tier.amountCents, currency: tier.currency, stripe_price_id: tier.stripePriceId, livemode,
          access_hash: hash(value), access_expires_at: expires(), status: "pending", checkout_session_id: null,
          payment_intent_id: null, charge_id: null, license_id: null, fulfilled_at: null,
          created_at: timestamp, updated_at: timestamp, terms_accepted_at: timestamp, progress: [],
          tax_mode: taxMode, amount_tax_cents: 0, amount_total_cents: taxMode === "none" ? tier.amountCents : null,
          business_country: options.businessCountry ?? null,
          stripe_line_items: tier.lineItems ? components.map(item => ({ ...item })) : null,
        });
      }
      try {
        const session = await ensureSession(order);
        if (session.status !== "open") throw new CommerceError(409, session.status === "expired" ? "checkout_expired" : "checkout_already_complete");
        return { orderId: order.id, orderCookie: cookie!, checkoutUrl: checkoutUrl(session.url) };
      } catch (error) {
        const failure = error instanceof CommerceError ? error : new CommerceError(503, "checkout_temporarily_unavailable");
        failure.orderCookie = cookie;
        throw failure;
      }
    },
    async authorizeRefundedPurchaseReset(cookie: string) {
      const order = await authenticate(cookie);
      // Refund is terminal in the store. A pending or disputed payment must never
      // be abandoned via cookie reset, even if the caller asks for a fresh order.
      if (order.status !== "refunded") throw new CommerceError(409,
        order.status === "paid" ? "recover_paid_order" : order.status === "disputed" ? "order_disputed" : "checkout_recovery_required");
    },
    async readOrder(cookie: string, input: { sessionId?: string } = {}) {
      let order = await authenticate(cookie);
      if (input.sessionId) {
        // A session ID is a reconciliation hint, never an authentication credential.
        stripeId(input.sessionId, "cs");
        if (order.checkout_session_id && order.checkout_session_id !== input.sessionId) throw new CommerceError(403, "order_session_mismatch");
        const result = await settleSession(order, input.sessionId, `reconcile_${input.sessionId}_${randomUUID()}`);
        order = result.order;
      }
      return publicOrder(order);
    },
    async recordProgress(cookie: string, steps: string[]) {
      const order = await authenticate(cookie);
      if (order.status !== "paid") throw new CommerceError(403, "paid_order_required");
      if (!Array.isArray(steps) || steps.length > PROGRESS_STEPS.length || steps.some((step) => !(PROGRESS_STEPS as readonly string[]).includes(step))) throw new CommerceError(400, "invalid_progress");
      return publicOrder(await store.progress(order.id, [...new Set(steps)]));
    },
    async authorizeDownload(cookie: string) {
      let order = await authenticate(cookie);
      // A stale/missed webhook must not let a refunded buyer mint another download.
      if (order.status !== "paid" || !order.checkout_session_id) throw new CommerceError(403, "paid_order_required");
      order = (await settleSession(order, order.checkout_session_id, `download_${randomUUID()}`)).order;
      if (order.status !== "paid" || !order.license_id) throw new CommerceError(403, "paid_order_required");
      return { orderId: order.id, tierId: order.tier_id, licenseId: order.license_id, releaseVersion: order.release_version, updatedAt: order.updated_at, updatesUntil: order.updates_until ?? null };
    },
    async handleWebhook(rawBody: string | Buffer, signature: string | null) {
      const event = verifyStripeEvent(rawBody, signature, webhookSecret, now());
      if (event.account || event.livemode !== livemode) throw new CommerceError(400, "webhook_account_mismatch");
      let order: Order | null = null;
      let sessionId: string | null = null;
      const object = event.data.object;
      if (["checkout.session.completed", "checkout.session.async_payment_succeeded"].includes(event.type)) {
        if (object.metadata?.app !== APP || !UUID.test(object.metadata?.order_id ?? "")) return { received: true as const, ignored: true as const };
        order = await store.get(object.metadata.order_id);
        sessionId = object.id;
      } else if (["charge.refunded", "charge.dispute.created", "charge.dispute.updated", "charge.dispute.closed", "refund.created", "refund.updated", "refund.failed"].includes(event.type)) {
        const chargeId = event.type === "charge.refunded" ? object.id : object.charge;
        stripeId(chargeId, "ch");
        const charge = await stripe.retrieveCharge(chargeId);
        if (charge.livemode !== livemode) throw new CommerceError(400, "webhook_account_mismatch");
        order = await store.byPaymentIntent(charge.payment_intent);
        if (!order && UUID.test(charge.metadata?.order_id ?? "") && charge.metadata?.app === APP) order = await store.get(charge.metadata!.order_id);
        sessionId = order?.checkout_session_id ?? null;
      } else return { received: true as const, ignored: true as const };
      if (!order || !sessionId) return { received: true as const, ignored: true as const };
      const result = await settleSession(order, sessionId, event.id);
      return { received: true as const, orderId: order.id, status: result.order.status, newlyFulfilled: result.newlyFulfilled };
    },
    async issueRecovery(email: string) {
      const normalized = emailAddress(email); const token = secret();
      const order = await store.issueRecovery(normalized, hash(token), new Date(now() + 15 * 60_000).toISOString(), livemode);
      return order ? { email: order.email, token: `${order.id}.${token}`, orderId: order.id } : null;
    },
    async consumeRecovery(token: string) {
      const [id, value] = parseCapability(token); const next = secret();
      const order = await store.consumeRecovery(id, hash(value), hash(next), expires(), livemode);
      if (!order || order.livemode !== livemode) throw new CommerceError(401, "recovery_invalid_or_expired");
      return { orderCookie: `${order.id}.${next}`, order: publicOrder(order) };
    },
  };
}

/** Server-only adapters. Never expose either key or the raw provider error response. */
export function createStripeClient(options: { secretKey: string; fetch?: typeof fetch; apiVersion?: string }): StripeClient {
  if (!/^(sk|rk)_(test|live)_/.test(options.secretKey)) throw new CommerceError(503, "stripe_not_configured");
  const fetcher = options.fetch ?? fetch;
  async function request<T>(path: string, body?: URLSearchParams, idempotencyKey?: string): Promise<T> {
    let response: Response;
    try {
      response = await fetcher(`https://api.stripe.com/v1/${path}`, {
        method: body ? "POST" : "GET", cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000),
        headers: { Authorization: `Bearer ${options.secretKey}`, ...(body ? { "Content-Type": "application/x-www-form-urlencoded" } : {}),
          ...(idempotencyKey ? { "Idempotency-Key": idempotencyKey } : {}), ...(options.apiVersion ? { "Stripe-Version": options.apiVersion } : {}) }, body,
      });
    } catch { throw new CommerceError(503, "stripe_temporarily_unavailable"); }
    if (!response.ok) throw new CommerceError(502, "stripe_request_failed");
    try { return await response.json() as T; } catch { throw new CommerceError(502, "stripe_invalid_response"); }
  }
  return {
    createSession: (params, key) => request<Session>("checkout/sessions", params, key),
    expireSession: (id) => { stripeId(id, "cs"); return request<Session>(`checkout/sessions/${id}/expire`, new URLSearchParams(), `os-expire-${id}`); },
    retrieveSession: (id) => { stripeId(id, "cs"); return request<Session>(`checkout/sessions/${id}?expand%5B%5D=payment_intent.latest_charge`); },
    retrieveLineItems: (id) => { stripeId(id, "cs"); return request<LineItems>(`checkout/sessions/${id}/line_items?limit=3`); },
    retrieveCharge: (id) => { stripeId(id, "ch"); return request<Charge>(`charges/${id}`); },
    retrievePrice: (id) => { stripeId(id, "price"); return request<Price>(`prices/${id}`); },
  };
}

export function createSupabaseStore(options: { url: string; serviceKey: string; fetch?: typeof fetch }): CommerceStore {
  const url = new URL(options.url);
  if (url.protocol !== "https:" || url.username || url.password || url.search || url.hash || url.pathname !== "/" || !options.serviceKey) throw new CommerceError(503, "commerce_database_not_configured");
  const fetcher = options.fetch ?? fetch;
  async function request<T>(path: string, method = "GET", body?: unknown): Promise<T> {
    let response: Response;
    try {
      response = await fetcher(`${url.origin}/rest/v1/${path}`, {
        method, cache: "no-store", redirect: "error", signal: AbortSignal.timeout(20_000),
        headers: { apikey: options.serviceKey, Authorization: `Bearer ${options.serviceKey}`, "Content-Type": "application/json", Prefer: "return=representation" },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch { throw new CommerceError(503, "commerce_database_unavailable"); }
    if (!response.ok) throw new CommerceError(503, "commerce_database_failed");
    try { return await response.json() as T; } catch { throw new CommerceError(503, "commerce_database_invalid_response"); }
  }
  const rpc = <T>(name: string, body: unknown) => request<T>(`rpc/${name}`, "POST", body);
  return {
    create: async (order) => { const rows = await request<Order[]>("os_commerce_orders", "POST", order); if (!rows[0]) throw new CommerceError(503, "commerce_order_not_saved"); return rows[0]; },
    get: async (id) => { if (!UUID.test(id)) return null; return (await request<Order[]>(`os_commerce_orders?id=eq.${encodeURIComponent(id)}&limit=1`))[0] ?? null; },
    byPaymentIntent: async (id) => { stripeId(id, "pi"); return (await request<Order[]>(`os_commerce_orders?payment_intent_id=eq.${encodeURIComponent(id)}&limit=1`))[0] ?? null; },
    attachSession: (id, sessionId) => rpc<Order>("os_commerce_attach_session", { p_order_id: id, p_session_id: sessionId }),
    settle: (eventId, snapshot) => rpc<{ order: Order; newlyFulfilled: boolean }>("os_commerce_settle", { p_event_id: eventId, p_snapshot: snapshot }),
    progress: (id, steps) => rpc<Order>("os_commerce_progress", { p_order_id: id, p_steps: steps }),
    issueRecovery: (email, hash, expiresAt, livemode) => rpc<Order | null>("os_commerce_issue_recovery", { p_email: email, p_hash: hash, p_expires: expiresAt, p_livemode: livemode }),
    consumeRecovery: (id, hash, accessHash, expiresAt, livemode) => rpc<Order | null>("os_commerce_consume_recovery", { p_order_id: id, p_hash: hash, p_access_hash: accessHash, p_expires: expiresAt, p_livemode: livemode }),
    prepareNotification: (id, livemode, payload) => rpc<PurchaseNotification | null>("os_commerce_prepare_notification", { p_order_id: id, p_livemode: livemode, p_payload: payload }),
    markNotificationSent: (id, providerId) => rpc<boolean>("os_commerce_mark_notification_sent", { p_order_id: id, p_provider_id: providerId }),
  };
}
