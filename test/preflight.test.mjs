import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { runPreflight as productionPreflight } from '../lib/commerce/preflight.mjs';

const source = readFileSync(new URL('../lib/commerce/preflight.mjs', import.meta.url), 'utf8');
const releaseHash = '66d32be7fb73fa9d9a2e3c6bf32343e7ae1e94d50c0308b90fd43642ad06b0cf';
const zip = Buffer.alloc(732180, 7); zip.write('PK');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
// A repository test must not need a private, customer-delivery ZIP. Substitute
// ONLY its fixed digest in an in-memory module, never in production source.
// Separate tests run the unmodified module and reject this synthetic archive.
assert.equal(source.split(releaseHash).length, 2);
const { runPreflight } = await import('data:text/javascript,' + encodeURIComponent(source.replace(releaseHash, hash(zip))));
const software = 'price_1UDASlBA6HfmetnAHWleRSV9';
const assistance = 'price_1UDWKnBA6HfmetnAWLdDvqp1';
const db = 'https://wawulqfecvovmtkhqugc.supabase.co';
const secrets = {
  OS_STRIPE_SECRET_KEY: 'sk_live_SYNTHETIC_ONLY_123456789', OS_STRIPE_WEBHOOK_SECRET: 'whsec_SYNTHETIC_ONLY_123456789',
  OS_COMMERCE_SECRET_KEY: 'synthetic_database_secret_123456789', RESEND_API_KEY: 're_SYNTHETIC_ONLY_123456789',
};
const config = () => ({ ...secrets, OS_STRIPE_MODE: 'live', OS_SITE_URL: 'https://www.wiemansystems.com',
  OS_COMMERCE_ENABLED: '0', OS_RELEASE_VERIFIED: '0', OS_RELEASE_VERSION: '2026.09.22.1-rc3',
  OS_COMMERCE_URL: db, OS_STRIPE_PRICE_SELF_SERVE: software, OS_STRIPE_PRICE_ASSISTANCE: assistance,
  OS_TAX_MODE: 'automatic', OS_RECOVERY_FROM: 'Wieman Systems <support@wiemansystems.com>' });
const expectedWebhookSecretHash = hash(secrets.OS_STRIPE_WEBHOOK_SECRET);
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: { 'content-type': 'application/json' } });
function fixture(override) {
  const calls = [];
  const fetchImpl = async (raw, init) => {
    const url = new URL(raw); calls.push({ url, init });
    assert.equal(init.method, 'GET'); assert.equal(init.redirect, 'error'); assert.equal(init.cache, 'no-store'); assert.equal(init.body, undefined);
    assert.ok(init.signal instanceof AbortSignal);
    assert.ok(['api.stripe.com', 'api.resend.com', 'wawulqfecvovmtkhqugc.supabase.co'].includes(url.hostname));
    if (url.hostname === 'api.stripe.com') assert.equal(init.headers.Authorization, `Bearer ${secrets.OS_STRIPE_SECRET_KEY}`);
    if (url.hostname === 'api.resend.com') assert.equal(init.headers.Authorization, `Bearer ${secrets.RESEND_API_KEY}`);
    if (url.hostname.endsWith('.supabase.co')) {
      assert.equal(init.headers.Authorization, `Bearer ${secrets.OS_COMMERCE_SECRET_KEY}`);
      assert.equal(init.headers.apikey, secrets.OS_COMMERCE_SECRET_KEY);
    }
    const replacement = override && await override(url, init);
    if (replacement !== undefined) return replacement;
    if (url.pathname === '/v1/account') return json({ id: 'acct_1Tow4cBA6HfmetnA', country: 'US', charges_enabled: true, payouts_enabled: true });
    if (url.pathname.startsWith('/v1/prices/')) {
      const isSoftware = url.pathname.endsWith(software);
      assert.equal(url.searchParams.get('expand[]'), 'product');
      return json({ id: isSoftware ? software : assistance, active: true, livemode: true, currency: 'usd', unit_amount: isSoftware ? 79900 : 170000,
        type: 'one_time', tax_behavior: 'exclusive', product: { active: true, livemode: true, tax_code: isSoftware ? 'txcd_10202003' : 'txcd_20060017' } });
    }
    if (url.pathname === '/v1/webhook_endpoints') return json({ has_more: false, data: [{ url: 'https://www.wiemansystems.com/api/commerce/webhook', status: 'enabled', livemode: true, enabled_events: ['*'] }] });
    if (url.pathname === '/v1/tax/settings') return json({ status: 'active', head_office: { address: { country: 'US', state: 'OK' } } });
    if (url.pathname === '/v1/tax/registrations') return json({ has_more: false, data: [] });
    if (url.pathname.startsWith('/rest/v1/')) {
      assert.equal(url.searchParams.get('limit'), '0'); assert.ok(url.searchParams.get('select'));
      assert.ok(!url.pathname.includes('/rpc/')); return json([]);
    }
    if (url.pathname === '/storage/v1/bucket/wieman-os-releases') return json({ id: 'wieman-os-releases', public: false });
    if (url.pathname === '/storage/v1/object/authenticated/wieman-os-releases/2026.09.22.1-rc3.zip') return new Response(zip, { headers: { 'content-type': 'application/zip', 'content-length': String(zip.length) } });
    if (url.pathname === '/domains') return json({ has_more: false, data: [{ name: 'wiemansystems.com', status: 'verified', capabilities: { sending: 'enabled' } }] });
    throw new Error('Unexpected read-only endpoint');
  };
  return { calls, fetchImpl };
}
async function run(f = fixture(), options = {}) {
  return runPreflight({ env: config(), fetchImpl: f.fetchImpl, expectedWebhookSecretHash, ...options });
}
function safeOutput(value) {
  for (const item of Object.values(value)) {
    if (item && typeof item === 'object') safeOutput(item);
    else assert.ok(typeof item === 'boolean' || (typeof item === 'number' && Number.isFinite(item)), 'result must contain only booleans/counts');
  }
  for (const secret of Object.values(secrets)) assert.ok(!JSON.stringify(value).includes(secret));
}

test('valid read-only runtime evidence checks exact catalog, account, tables, private archive, sender and paused flags', async () => {
  const f = fixture(); const out = await run(f);
  assert.equal(out.allChecksPassed, true); assert.equal(out.network.requests, 13); assert.equal(out.network.failedRequests, 0);
  assert.equal(out.database.tablesChecked, 4); assert.equal(out.stripe.activeTaxRegistrations, 0);
  assert.equal(out.release.hashMatches, true); assert.equal(out.config.webhookSecretMatches, true);
  assert.equal(out.email.senderDomainVerified, true); safeOutput(out);
  assert.ok(f.calls.every(call => !/checkout|sessions|calculations|\/emails|\/rpc\//.test(call.url.pathname)));
});

for (const [key, value] of [
  ['OS_STRIPE_MODE', 'test'], ['OS_STRIPE_SECRET_KEY', 'sk_test_NOT_LIVE_123456789'], ['OS_STRIPE_SECRET_KEY', 'sk_live_secret\r\nx: injected'],
  ['OS_COMMERCE_ENABLED', '1'], ['OS_RELEASE_VERIFIED', '1'], ['OS_RELEASE_VERSION', '2026.09.21.1-rc2'],
  ['OS_SITE_URL', 'https://evil.example'], ['OS_SITE_URL', 'https://www.wiemansystems.com/'],
  ['OS_COMMERCE_URL', 'https://evil.example'], ['OS_COMMERCE_URL', `${db}/extra`], ['OS_COMMERCE_SECRET_KEY', ''],
  ['OS_STRIPE_PRICE_SELF_SERVE', 'price_wrong'], ['OS_STRIPE_PRICE_ASSISTANCE', '../../checkout/sessions'],
  ['OS_TAX_MODE', 'invalid'], ['OS_RECOVERY_FROM', 'support@other.example'], ['OS_RECOVERY_FROM', 'support@wiemansystems.com\nBcc:x@y.com'],
  ['RESEND_API_KEY', ''], ['OS_STRIPE_WEBHOOK_SECRET', ''],
]) test(`malformed ${key} blocks every outbound request (${value.slice(0, 25)})`, async () => {
  const f = fixture(); const out = await run(f, { env: { ...config(), [key]: value } });
  assert.equal(out.configurationValid, false); assert.equal(out.allChecksPassed, false); assert.equal(f.calls.length, 0); safeOutput(out);
});

test('malformed expected secret fingerprint blocks outbound; absent or wrong fingerprint never passes verification', async () => {
  const invalid = fixture(); assert.equal((await run(invalid, { expectedWebhookSecretHash: 'bad' })).configurationValid, false); assert.equal(invalid.calls.length, 0);
  for (const expected of [undefined, '0'.repeat(64)]) {
    const out = await run(fixture(), { expectedWebhookSecretHash: expected });
    assert.equal(out.config.webhookSecretMatches, false); assert.equal(out.allChecksPassed, false); safeOutput(out);
  }
});

test('wrong Stripe account stops further Stripe reads, never accepting another account catalog', async () => {
  const f = fixture(url => url.pathname === '/v1/account' ? json({ id: 'acct_other', country: 'US', charges_enabled: true, payouts_enabled: true }) : undefined);
  const out = await run(f); assert.equal(out.stripe.accountMatches, false); assert.equal(out.stripe.softwarePriceChecked, false);
  assert.equal(f.calls.filter(call => call.url.hostname === 'api.stripe.com').length, 1); assert.equal(out.allChecksPassed, false);
});

for (const changed of [{ unit_amount: 79800 }, { currency: 'eur' }, { active: false }, { livemode: false }, { type: 'recurring' }, { tax_behavior: 'inclusive' }, { product: { active: true, livemode: true, tax_code: 'wrong' } }, { product: 'prod_unexpanded' }]) {
  test(`wrong price metadata is rejected: ${JSON.stringify(changed)}`, async () => {
    const f = fixture(url => url.pathname.endsWith(software) ? json({ id: software, active: true, livemode: true, currency: 'usd', unit_amount: 79900, type: 'one_time', tax_behavior: 'exclusive', product: { active: true, livemode: true, tax_code: 'txcd_10202003' }, ...changed }) : undefined);
    const out = await run(f); assert.equal(out.stripe.softwarePriceMatches, false); assert.equal(out.allChecksPassed, false);
  });
}

test('disabled payouts and incomplete webhook/event inventory are not accepted', async () => {
  const f = fixture(url => {
    if (url.pathname === '/v1/account') return json({ id: 'acct_1Tow4cBA6HfmetnA', country: 'US', charges_enabled: true, payouts_enabled: false });
    if (url.pathname === '/v1/webhook_endpoints') return json({ has_more: true, data: [] });
  });
  const out = await run(f); assert.equal(out.stripe.payoutsEnabled, false); assert.equal(out.stripe.webhookListComplete, false); assert.equal(out.stripe.webhookMatches, false); assert.equal(out.allChecksPassed, false);
});

test('tax counts are explicitly incomplete when pagination is unfinished, never used as legal proof', async () => {
  const f = fixture(url => url.pathname === '/v1/tax/registrations' ? json({ has_more: true, data: [{ status: 'active' }, { status: 'expired' }] }) : undefined);
  const out = await run(f); assert.equal(out.stripe.activeTaxRegistrations, 1); assert.equal(out.stripe.taxRegistrationListComplete, false); assert.equal(out.allChecksPassed, false);
});

test('denied provider reads and their raw error bodies never leak', async () => {
  const f = fixture(() => json({ error: `secret ${secrets.OS_STRIPE_SECRET_KEY}`, extra: 'private customer body' }, 403));
  const out = await run(f); assert.equal(out.allChecksPassed, false); assert.equal(out.email.domainReadPermissionDenied, true); assert.equal(out.email.senderDomainVerified, false);
  assert.equal(out.network.failedRequests, f.calls.length); safeOutput(out); assert.ok(!JSON.stringify(out).includes('private customer'));
});

test('send-only Resend permissions are reported as unverified, not as a working sender', async () => {
  const f = fixture(url => url.hostname === 'api.resend.com' ? json({ message: 'only send permission' }, 403) : undefined);
  const out = await run(f); assert.equal(out.email.domainReadPermissionDenied, true); assert.equal(out.email.domainsChecked, false); assert.equal(out.email.senderDomainVerified, false); assert.equal(out.allChecksPassed, false);
});

test('verified receiving-only domain does not imply that outbound sending is enabled', async () => {
  const f = fixture(url => url.hostname === 'api.resend.com' ? json({ has_more: false, data: [{ name: 'wiemansystems.com', status: 'verified', capabilities: { sending: 'disabled', receiving: 'enabled' } }] }) : undefined);
  const out = await run(f); assert.equal(out.email.senderDomainVerified, true); assert.equal(out.email.senderSendingEnabled, false); assert.equal(out.allChecksPassed, false);
});

test('public bucket prevents archive request even if other checks pass', async () => {
  const f = fixture(url => url.pathname.includes('/storage/v1/bucket/') ? json({ id: 'wieman-os-releases', public: true }) : undefined);
  const out = await run(f); assert.equal(out.release.privateBucket, false); assert.equal(out.release.objectChecked, false);
  assert.ok(!f.calls.some(call => call.url.pathname.includes('/object/')));
});

test('unmodified production digest rejects the synthetic ZIP even at exact RC3 byte length', async () => {
  const f = fixture(); const out = await productionPreflight({ env: config(), fetchImpl: f.fetchImpl, expectedWebhookSecretHash });
  assert.equal(out.release.sizeMatches, true); assert.equal(out.release.hashMatches, false); assert.equal(out.allChecksPassed, false);
});

for (const headers of [{ 'content-length': '732181', 'content-type': 'application/zip' }, { 'content-length': '732179', 'content-type': 'application/zip' }, { 'content-type': 'application/zip' }, { 'content-length': '732180', 'content-type': 'text/html' }]) {
  test(`bad release headers reject and cancel without reading: ${JSON.stringify(headers)}`, async () => {
    let reads = 0, canceled = false;
    const f = fixture(url => url.pathname.includes('/object/') ? { status: 200, redirected: false, headers: new Headers(headers), body: { cancel() { canceled = true; }, getReader() { reads++; throw new Error('must not consume'); } } } : undefined);
    const out = await run(f); assert.equal(out.release.objectChecked, false); assert.equal(reads, 0); assert.equal(canceled, true);
  });
}

test('streamed ZIP overrun is bounded and canceled even with an exact-length header', async () => {
  let canceled = false;
  const f = fixture(url => url.pathname.includes('/object/') ? { status: 200, redirected: false, headers: new Headers({ 'content-type': 'application/zip', 'content-length': String(zip.length) }), body: { getReader: () => ({ read: async () => ({ done: false, value: Buffer.alloc(zip.length + 1) }), cancel() { canceled = true; }, releaseLock() {} }) } } : undefined);
  const out = await run(f); assert.equal(out.release.objectChecked, false); assert.equal(out.release.hashMatches, false); assert.equal(canceled, true);
});

test('oversized JSON Content-Length cancels the body before acquiring a reader', async () => {
  let canceled = false, reads = 0;
  const f = fixture(url => url.pathname === '/domains' ? { status: 200, redirected: false, headers: new Headers({ 'content-length': '262145' }), body: { cancel() { canceled = true; }, getReader() { reads++; throw new Error('must not consume'); } } } : undefined);
  const out = await run(f); assert.equal(out.email.domainsChecked, false); assert.equal(canceled, true); assert.equal(reads, 0);
});

test('truncated ZIP body and oversized JSON cannot pass', async () => {
  const f = fixture(url => {
    if (url.pathname.includes('/object/')) return new Response(zip.subarray(0, -1), { headers: { 'content-type': 'application/zip', 'content-length': String(zip.length) } });
    if (url.pathname === '/domains') return new Response(' '.repeat(262145));
  });
  const out = await run(f); assert.equal(out.release.objectChecked, false); assert.equal(out.email.domainsChecked, false); assert.equal(out.network.failedRequests, 2);
});

test('full-body deadline bounds readers that ignore AbortSignal and never settle cancellation', async () => {
  let canceled = false;
  const f = fixture(url => url.pathname === '/domains' ? { status: 200, redirected: false, headers: new Headers(), body: { getReader: () => ({ read: () => new Promise(() => {}), cancel() { canceled = true; return new Promise(() => {}); }, releaseLock() {} }) } } : undefined);
  const out = await run(f, { timeoutMs: 20 });
  assert.equal(out.network.deadlineExceeded, true); assert.equal(out.email.domainsChecked, false); assert.equal(canceled, true); assert.equal(out.allChecksPassed, false);
});

test('fetch header deadline is bounded, and thrown secret-bearing errors remain private', async () => {
  const f = fixture(url => url.pathname === '/domains' ? new Promise(() => {}) : undefined);
  const out = await run(f, { timeoutMs: 20 }); assert.equal(out.network.deadlineExceeded, true); assert.equal(out.email.domainsChecked, false);
  const denied = fixture(() => { throw new Error(secrets.OS_COMMERCE_SECRET_KEY); });
  const failed = await run(denied); assert.equal(failed.allChecksPassed, false); safeOutput(failed);
});

test('overall thirty-second budget prevents later requests, rather than resetting for every provider', async t => {
  let now = 100000; t.mock.method(Date, 'now', () => now);
  const f = fixture(() => { now += 6000; });
  const out = await run(f);
  assert.equal(out.network.requests, 5); assert.equal(f.calls.length, 5); assert.equal(out.network.deadlineExceeded, true);
  assert.equal(out.release.objectChecked, false); assert.equal(out.allChecksPassed, false);
});

test('redirect responses are refused and never followed', async () => {
  const f = fixture(url => url.pathname === '/domains' ? new Response(null, { status: 302, headers: { location: 'https://evil.example/collect' } }) : undefined);
  const out = await run(f); assert.equal(out.email.domainsChecked, false); assert.equal(out.allChecksPassed, false); assert.ok(f.calls.every(call => call.init.redirect === 'error'));
});

test('table permission or schema failure and nonempty limit-zero result fail database verification', async () => {
  const f = fixture(url => {
    if (url.pathname.endsWith('os_commerce_orders')) return json({ message: 'column does not exist' }, 400);
    if (url.pathname.endsWith('os_commerce_events')) return json([{ event_id: 'not allowed to expose' }]);
  });
  const out = await run(f); assert.equal(out.database.orders, false); assert.equal(out.database.events, false); assert.equal(out.allChecksPassed, false); safeOutput(out);
});
