// Server-only, read-only launch evidence. The route owns authentication.
// Never call checkout, tax calculations, email sending, database RPCs, or writes.
import { createHash, timingSafeEqual } from 'node:crypto';

const SITE = 'https://www.wiemansystems.com';
const STORE = 'https://wawulqfecvovmtkhqugc.supabase.co';
const ACCOUNT = 'acct_1Tow4cBA6HfmetnA';
const VERSION = '2026.09.22.1-rc3';
const RELEASE_BYTES = 732180;
const RELEASE_HASH = '66d32be7fb73fa9d9a2e3c6bf32343e7ae1e94d50c0308b90fd43642ad06b0cf';
const BUCKET = 'wieman-os-releases';
const PRICES = [
  ['software', 'OS_STRIPE_PRICE_SELF_SERVE', 'price_1UDASlBA6HfmetnAHWleRSV9', 79900, 'txcd_10202003'],
  ['assistance', 'OS_STRIPE_PRICE_ASSISTANCE', 'price_1UDWKnBA6HfmetnAWLdDvqp1', 170000, 'txcd_20060017'],
];
const TABLES = {
  orders: ['os_commerce_orders', 'id,release_version,tax_mode,amount_tax_cents,amount_total_cents,updates_until,business_country,stripe_line_items'],
  events: ['os_commerce_events', 'event_id,order_id,state'],
  notifications: ['os_commerce_notifications', 'order_id,kind,payload,attempt_count,sent_at,provider_id,canceled_at'],
  rateBuckets: ['os_commerce_rate_buckets', 'key,window_start,hits'],
};
const EVENTS = ['checkout.session.completed', 'checkout.session.async_payment_succeeded', 'charge.refunded',
  'charge.dispute.created', 'charge.dispute.updated', 'charge.dispute.closed', 'refund.created', 'refund.updated', 'refund.failed'];
const JSON_LIMIT = 262144;
const hash = value => createHash('sha256').update(value).digest('hex');
const token = value => typeof value === 'string' && value.length >= 16 && value.length <= 4096 && /^[\x21-\x7e]+$/.test(value);
function senderDomain(value) {
  if (typeof value !== 'string' || value.length > 320 || /[\r\n]/.test(value)) return '';
  const address = value.includes('<') ? /^[^<>]*<([^<>]+)>$/.exec(value)?.[1] : value;
  return /^[A-Za-z0-9.!#$%&'*+/=?^_`{|}~-]+@([A-Za-z0-9.-]+)$/.exec(address || '')?.[1]?.toLowerCase() || '';
}
const ignoreCancel = body => { try { Promise.resolve(body?.cancel()).catch(() => {}); } catch { /* best effort */ } };

export async function runPreflight({ env = {}, fetchImpl = fetch, expectedWebhookSecretHash, timeoutMs = 5000 } = {}) {
  const domain = senderDomain(env.OS_RECOVERY_FROM);
  const expectedHashValid = typeof expectedWebhookSecretHash === 'string' && /^[a-f0-9]{64}$/.test(expectedWebhookSecretHash);
  const config = {
    liveMode: env.OS_STRIPE_MODE === 'live',
    liveKey: token(env.OS_STRIPE_SECRET_KEY) && /^(sk|rk)_live_[A-Za-z0-9_-]+$/.test(env.OS_STRIPE_SECRET_KEY),
    canonicalSite: env.OS_SITE_URL === SITE,
    salesPaused: env.OS_COMMERCE_ENABLED === '0',
    releasePaused: env.OS_RELEASE_VERIFIED === '0',
    releaseVersion: env.OS_RELEASE_VERSION === VERSION,
    commerceTarget: env.OS_COMMERCE_URL === STORE,
    commerceKey: token(env.OS_COMMERCE_SECRET_KEY),
    priceIds: PRICES.every(([, key, id]) => env[key] === id),
    taxMode: ['automatic', 'none'].includes(env.OS_TAX_MODE),
    automaticTax: env.OS_TAX_MODE === 'automatic',
    senderDomain: domain === 'wiemansystems.com',
    emailKey: token(env.RESEND_API_KEY) && /^re_[A-Za-z0-9_-]+$/.test(env.RESEND_API_KEY),
    webhookSecret: token(env.OS_STRIPE_WEBHOOK_SECRET) && /^whsec_[A-Za-z0-9_-]+$/.test(env.OS_STRIPE_WEBHOOK_SECRET),
    webhookHashProvided: expectedWebhookSecretHash !== undefined,
    webhookHashValid: expectedHashValid,
    webhookSecretMatches: false,
  };
  if (config.webhookSecret && expectedHashValid) {
    config.webhookSecretMatches = timingSafeEqual(Buffer.from(hash(env.OS_STRIPE_WEBHOOK_SECRET), 'hex'), Buffer.from(expectedWebhookSecretHash, 'hex'));
  }
  const result = {
    config,
    stripe: { accountChecked: false, accountMatches: false, chargesEnabled: false, payoutsEnabled: false,
      softwarePriceChecked: false, softwarePriceMatches: false, assistancePriceChecked: false, assistancePriceMatches: false,
      webhookChecked: false, webhookListComplete: false, webhookMatches: false,
      taxSettingsChecked: false, taxSettingsActive: false, taxRegistrationsChecked: false, taxRegistrationListComplete: false, activeTaxRegistrations: 0 },
    database: { orders: false, events: false, notifications: false, rateBuckets: false, tablesChecked: 0 },
    release: { bucketChecked: false, privateBucket: false, objectChecked: false, sizeMatches: false, hashMatches: false },
    email: { domainsChecked: false, domainReadPermissionDenied: false, domainListComplete: false, senderDomainVerified: false, senderSendingEnabled: false },
    network: { requests: 0, failedRequests: 0, deadlineExceeded: false },
    configurationValid: false,
    allChecksPassed: false,
  };
  result.configurationValid = ['liveMode', 'liveKey', 'canonicalSite', 'salesPaused', 'releasePaused', 'releaseVersion',
    'commerceTarget', 'commerceKey', 'priceIds', 'taxMode', 'senderDomain', 'emailKey', 'webhookSecret'].every(key => config[key])
    && (!config.webhookHashProvided || expectedHashValid);
  if (!result.configurationValid) return result;

  // Endpoint strings are constructed ONLY from release constants, never env or provider data.
  const accountUrl = 'https://api.stripe.com/v1/account';
  const hooksUrl = 'https://api.stripe.com/v1/webhook_endpoints?limit=100';
  const taxUrl = 'https://api.stripe.com/v1/tax/settings';
  const registrationsUrl = 'https://api.stripe.com/v1/tax/registrations?limit=100';
  const domainsUrl = 'https://api.resend.com/domains?limit=100';
  const bucketUrl = `${STORE}/storage/v1/bucket/${BUCKET}`;
  const zipUrl = `${STORE}/storage/v1/object/authenticated/${BUCKET}/${VERSION}.zip`;
  const tableUrls = Object.fromEntries(Object.entries(TABLES).map(([kind, [table, columns]]) => [kind, `${STORE}/rest/v1/${table}?select=${columns}&limit=0`]));
  const priceUrls = PRICES.map(([, , id]) => `https://api.stripe.com/v1/prices/${id}?expand%5B%5D=product`);
  const allowlist = new Set([accountUrl, hooksUrl, taxUrl, registrationsUrl, domainsUrl, bucketUrl, zipUrl, ...Object.values(tableUrls), ...priceUrls]);
  const stripeHeaders = { Authorization: `Bearer ${env.OS_STRIPE_SECRET_KEY}` };
  const storeHeaders = { Authorization: `Bearer ${env.OS_COMMERCE_SECRET_KEY}`, apikey: env.OS_COMMERCE_SECRET_KEY };
  const end = Date.now() + 30000;
  const perRequest = Number.isFinite(timeoutMs) ? Math.max(1, Math.min(5000, timeoutMs)) : 5000;

  async function get(url, headers, zip = false) {
    if (!allowlist.has(url)) return { ok: false };
    const remaining = end - Date.now();
    if (remaining <= 0) { result.network.deadlineExceeded = true; return { ok: false }; }
    const controller = new AbortController();
    let reader, responseBody, timer;
    result.network.requests++;
    try {
      const deadline = new Promise((_, reject) => { timer = setTimeout(() => {
        result.network.deadlineExceeded = true; controller.abort(); ignoreCancel(reader);
        reject(new Error('deadline'));
      }, Math.min(perRequest, remaining)); });
      return await Promise.race([deadline, (async () => {
        const response = await fetchImpl(url, { method: 'GET', headers, cache: 'no-store', redirect: 'error', signal: controller.signal });
        responseBody = response.body;
        if (controller.signal.aborted) { ignoreCancel(response.body); throw new Error('deadline'); }
        if (response.status !== 200 || response.redirected) {
          ignoreCancel(response.body);
          result.network.failedRequests++;
          return { ok: false, permissionDenied: response.status === 401 || response.status === 403 };
        }
        const limit = zip ? RELEASE_BYTES : JSON_LIMIT;
        const lengthHeader = response.headers.get('content-length');
        const length = lengthHeader === null ? null : Number(lengthHeader);
        if (length !== null && (!Number.isSafeInteger(length) || length < 0 || length > limit)) throw new Error('body_limit');
        const contentType = response.headers.get('content-type')?.split(';')[0].trim().toLowerCase();
        if (zip && (length !== RELEASE_BYTES || !['application/zip', 'application/octet-stream', 'application/x-zip-compressed'].includes(contentType))) {
          ignoreCancel(response.body); throw new Error('release_headers');
        }
        reader = response.body?.getReader();
        if (!reader) throw new Error('missing_body');
        const chunks = []; let size = 0;
        for (;;) {
          const part = await reader.read();
          controller.signal.throwIfAborted();
          if (part.done) break;
          size += part.value.byteLength;
          if (size > limit) throw new Error('body_limit');
          chunks.push(part.value);
        }
        if (length !== null && length !== size) throw new Error('body_length');
        const bytes = Buffer.concat(chunks, size);
        return { ok: true, value: zip ? bytes : JSON.parse(bytes.toString('utf8')) };
      })()]);
    } catch {
      result.network.failedRequests++;
      return { ok: false };
    } finally {
      clearTimeout(timer); ignoreCancel(reader || responseBody);
      try { reader?.releaseLock(); } catch { /* stalled read may retain its lock */ }
    }
  }

  const account = await get(accountUrl, stripeHeaders);
  result.stripe.accountChecked = account.ok;
  result.stripe.accountMatches = account.ok && account.value?.id === ACCOUNT && account.value?.country === 'US';
  result.stripe.chargesEnabled = result.stripe.accountMatches && account.value?.charges_enabled === true;
  result.stripe.payoutsEnabled = result.stripe.accountMatches && account.value?.payouts_enabled === true;
  if (result.stripe.accountMatches) {
    for (let i = 0; i < PRICES.length; i++) {
      const [kind, , id, amount, taxCode] = PRICES[i];
      const fetched = await get(priceUrls[i], stripeHeaders); const price = fetched.value;
      result.stripe[`${kind}PriceChecked`] = fetched.ok;
      result.stripe[`${kind}PriceMatches`] = fetched.ok && price?.id === id && price.active === true && price.livemode === true
        && price.currency === 'usd' && price.type === 'one_time' && price.unit_amount === amount && price.tax_behavior === 'exclusive'
        && price.product?.active === true && price.product?.livemode === true && price.product?.tax_code === taxCode;
    }
    const hooks = await get(hooksUrl, stripeHeaders);
    result.stripe.webhookChecked = hooks.ok;
    result.stripe.webhookListComplete = hooks.ok && Array.isArray(hooks.value?.data) && hooks.value.has_more === false;
    const matching = result.stripe.webhookListComplete ? hooks.value.data.filter(item => item?.url === `${SITE}/api/commerce/webhook`) : [];
    result.stripe.webhookMatches = matching.length === 1 && matching[0].status === 'enabled' && matching[0].livemode === true
      && Array.isArray(matching[0].enabled_events) && (matching[0].enabled_events.includes('*') || EVENTS.every(event => matching[0].enabled_events.includes(event)));
    const tax = await get(taxUrl, stripeHeaders);
    result.stripe.taxSettingsChecked = tax.ok;
    result.stripe.taxSettingsActive = tax.ok && tax.value?.status === 'active' && tax.value?.head_office?.address?.country === 'US' && tax.value?.head_office?.address?.state === 'OK';
    const registrations = await get(registrationsUrl, stripeHeaders);
    result.stripe.taxRegistrationsChecked = registrations.ok;
    result.stripe.taxRegistrationListComplete = registrations.ok && Array.isArray(registrations.value?.data) && registrations.value.has_more === false;
    // Count only: zero is not an assertion about tax obligations or legal compliance.
    if (Array.isArray(registrations.value?.data)) result.stripe.activeTaxRegistrations = registrations.value.data.filter(item => item?.status === 'active').length;
  }
  for (const [kind, url] of Object.entries(tableUrls)) {
    const rows = await get(url, storeHeaders);
    if (rows.ok) result.database.tablesChecked++;
    result.database[kind] = rows.ok && Array.isArray(rows.value) && rows.value.length === 0;
  }
  const bucket = await get(bucketUrl, storeHeaders);
  result.release.bucketChecked = bucket.ok;
  result.release.privateBucket = bucket.ok && bucket.value?.id === BUCKET && bucket.value.public === false;
  if (result.release.privateBucket) {
    const zip = await get(zipUrl, storeHeaders, true);
    result.release.objectChecked = zip.ok;
    result.release.sizeMatches = zip.ok && zip.value.length === RELEASE_BYTES;
    result.release.hashMatches = zip.ok && hash(zip.value) === RELEASE_HASH;
  }
  const domains = await get(domainsUrl, { Authorization: `Bearer ${env.RESEND_API_KEY}` });
  result.email.domainsChecked = domains.ok;
  result.email.domainReadPermissionDenied = domains.permissionDenied === true;
  result.email.domainListComplete = domains.ok && Array.isArray(domains.value?.data) && domains.value.has_more === false;
  result.email.senderDomainVerified = domains.ok && Array.isArray(domains.value?.data)
    && domains.value.data.some(item => item?.name === domain && item?.status === 'verified');
  result.email.senderSendingEnabled = domains.ok && Array.isArray(domains.value?.data)
    && domains.value.data.some(item => item?.name === domain && item?.status === 'verified' && item?.capabilities?.sending === 'enabled');
  result.allChecksPassed = result.configurationValid && config.webhookSecretMatches
    && ['accountMatches', 'chargesEnabled', 'payoutsEnabled', 'softwarePriceMatches', 'assistancePriceMatches', 'webhookMatches', 'taxSettingsActive', 'taxRegistrationListComplete'].every(key => result.stripe[key])
    && Object.keys(TABLES).every(key => result.database[key]) && result.release.privateBucket && result.release.sizeMatches && result.release.hashMatches
    && result.email.senderDomainVerified && result.email.senderSendingEnabled;
  return result;
}
