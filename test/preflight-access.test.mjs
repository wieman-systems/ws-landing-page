import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { Readable } from 'node:stream';
import { createRequire } from 'node:module';
import { createPreflightHandler, preflightAuthorized } from '../lib/commerce/preflight-access.mjs';

const timestamp = Date.parse('2026-09-22T20:00:00Z');
const token = 'a'.repeat(64), hookHash = 'b'.repeat(64);
const env = {
  OS_PREFLIGHT_TOKEN_HASH: createHash('sha256').update(token).digest('hex'),
  OS_PREFLIGHT_STARTED_AT: new Date(timestamp - 1000).toISOString(),
  OS_PREFLIGHT_EXPIRES_AT: new Date(timestamp + 3600000).toISOString(),
  VERCEL_ENV: 'production', VERCEL_GIT_COMMIT_SHA: 'c'.repeat(40),
};
const request = (options = {}) => new Request('https://www.wiemansystems.com/api/commerce/preflight', {
  method: 'POST', headers: { authorization: `Bearer ${token}`, 'x-wieman-webhook-hash': hookHash }, ...options,
});
const require = createRequire(import.meta.url);
const { NodeNextRequest } = require('next/dist/server/base-http/node.js');
const { NextRequestAdapter } = require('next/dist/server/web/spec-extension/adapters/next-request.js');

test('separate high-entropy credential is required inside a bounded lease', () => {
  assert.equal(preflightAuthorized({ authorization: `Bearer ${token}`, env, now: timestamp }), true);
  for (const authorization of [undefined, '', token, `Bearer ${'d'.repeat(64)}`, 'Bearer sk_live_fixture', `Bearer ${token} `, `Bearer ${token}\n`]) {
    assert.equal(preflightAuthorized({ authorization, env, now: timestamp }), false);
  }
});
test('missing, malformed, future, expired, and overlong leases fail closed', () => {
  const changes = [{ OS_PREFLIGHT_TOKEN_HASH: '' }, { OS_PREFLIGHT_TOKEN_HASH: 'z'.repeat(64) },
    { OS_PREFLIGHT_STARTED_AT: '' }, { OS_PREFLIGHT_EXPIRES_AT: '' },
    { OS_PREFLIGHT_STARTED_AT: new Date(timestamp + 1).toISOString() },
    { OS_PREFLIGHT_EXPIRES_AT: new Date(timestamp).toISOString() },
    { OS_PREFLIGHT_EXPIRES_AT: new Date(timestamp + 7200000).toISOString() }];
  for (const change of changes) assert.equal(preflightAuthorized({ authorization: `Bearer ${token}`, env: { ...env, ...change }, now: timestamp }), false);
});
test('anonymous, query token, and cookie credentials never invoke providers', async () => {
  let calls = 0;
  const handler = createPreflightHandler({ env, now: () => timestamp, run: async () => { calls++; } });
  const requests = [request({ headers: {} }), request({ method: 'GET' }),
    request({ headers: { cookie: `wo_order=${token}`, 'x-wieman-test-key': token } }),
    new Request(`https://www.wiemansystems.com/api/commerce/preflight?token=${token}`, { method: 'POST', headers: { authorization: `Bearer ${token}` } })];
  for (const req of requests) assert.equal((await handler(req)).status, 404);
  assert.equal(calls, 0);
});
test('malformed expected hash, body, and nonproduction runtime cannot invoke providers', async () => {
  let calls = 0;
  const run = async () => { calls++; };
  const handler = createPreflightHandler({ env, now: () => timestamp, run });
  assert.equal((await handler(request({ headers: { authorization: `Bearer ${token}`, 'x-wieman-webhook-hash': 'malformed' } }))).status, 400);
  assert.equal((await handler(request({ body: '{}' }))).status, 400);
  const preview = createPreflightHandler({ env: { ...env, VERCEL_ENV: 'preview' }, now: () => timestamp, run });
  assert.equal((await preview(request())).status, 503);
  assert.equal(calls, 0);
});

test('an absent trusted fingerprint stays undefined and cannot imply secret verification', async () => {
  const seen = [];
  const handler = createPreflightHandler({ env, now: () => timestamp, run: async input => {
    seen.push(input.expectedWebhookSecretHash);
    return { webhookSecretMatches: input.expectedWebhookSecretHash === hookHash };
  } });
  const without = () => request({ headers: { authorization: `Bearer ${token}` } });
  const first = await handler(without());
  assert.equal(first.status, 200); assert.equal((await first.json()).checks.webhookSecretMatches, false);
  await handler(without()); assert.deepEqual(seen, [undefined]);
  const verified = await handler(request());
  assert.equal((await verified.json()).checks.webhookSecretMatches, true);
  assert.deepEqual(seen, [undefined, hookHash], 'adding a real digest cannot reuse the no-digest cache');
  assert.equal((await handler(request({ headers: { authorization: `Bearer ${token}`, 'x-wieman-webhook-hash': '' } }))).status, 400);
});

test('actual Next Node adapter accepts an authenticated zero-byte POST after EOF', async () => {
  const incoming = Readable.from([]);
  Object.assign(incoming, { method: 'POST', url: 'https://www.wiemansystems.com/api/commerce/preflight',
    headers: { authorization: `Bearer ${token}`, 'x-wieman-webhook-hash': hookHash, 'content-length': '0' } });
  const adapted = NextRequestAdapter.fromNodeNextRequest(new NodeNextRequest(incoming), new AbortController().signal);
  assert.notEqual(adapted.body, null, 'the real Node adapter supplies a stream, even for an empty POST');
  let calls = 0;
  const handler = createPreflightHandler({ env, now: () => timestamp, run: async () => { calls++; return {}; } });
  assert.equal((await handler(adapted)).status, 200); assert.equal(calls, 1);
});

test('first nonempty body chunk is rejected and cancelled without provider reads', async () => {
  let canceled = false, calls = 0;
  const body = new ReadableStream({ start(controller) { controller.enqueue(new Uint8Array([1])); }, cancel() { canceled = true; } });
  const handler = createPreflightHandler({ env, now: () => timestamp, run: async () => { calls++; } });
  assert.equal((await handler(request({ body, duplex: 'half' }))).status, 400);
  assert.equal(canceled, true); assert.equal(calls, 0);
});

test('stalled empty-body reads and cancellation are bounded to one second', async t => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let canceled = false, calls = 0;
  const body = new ReadableStream({ cancel() { canceled = true; return new Promise(() => {}); } });
  const handler = createPreflightHandler({ env, now: () => timestamp, run: async () => { calls++; } });
  const pending = handler(request({ body, duplex: 'half' }));
  t.mock.timers.tick(1000);
  assert.equal((await pending).status, 400); assert.equal(canceled, true); assert.equal(calls, 0);
});

test('lease expiry during empty-body validation prevents later provider reads', async () => {
  let current = timestamp, close, calls = 0;
  const body = new ReadableStream({ start(controller) { close = () => controller.close(); } });
  const handler = createPreflightHandler({ env, now: () => current, run: async () => { calls++; } });
  const pending = handler(request({ body, duplex: 'half' }));
  current = Date.parse(env.OS_PREFLIGHT_EXPIRES_AT); close();
  assert.equal((await pending).status, 404); assert.equal(calls, 0);
});

test('authentication fails before an untrusted body is consumed', async () => {
  let reads = 0;
  const req = { method: 'POST', url: 'https://www.wiemansystems.com/api/commerce/preflight', headers: new Headers(),
    body: { getReader() { reads++; throw new Error('must not read'); } } };
  const handler = createPreflightHandler({ env, now: () => timestamp, run: async () => assert.fail('must not call providers') });
  assert.equal((await handler(req)).status, 404); assert.equal(reads, 0);
});
test('successful output is no-store and cached briefly without returning credentials', async () => {
  let calls = 0;
  const handler = createPreflightHandler({ env, now: () => timestamp, run: async input => {
    calls++; assert.equal(input.expectedWebhookSecretHash, hookHash); return { safe: true };
  } });
  for (let n = 0; n < 2; n++) {
    const response = await handler(request());
    assert.equal(response.status, 200); assert.equal(response.headers.get('cache-control'), 'no-store');
    assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
    const body = await response.text(); assert.equal(body.includes(token), false); assert.equal(body.includes(hookHash), false);
    assert.deepEqual(JSON.parse(body).checks, { safe: true });
  }
  assert.equal(calls, 1);
});
test('expiry is checked before cached results; cache is not a permanent credential', async () => {
  let current = timestamp, calls = 0;
  const handler = createPreflightHandler({ env, now: () => current, run: async () => { calls++; return {}; } });
  assert.equal((await handler(request())).status, 200);
  current = Date.parse(env.OS_PREFLIGHT_EXPIRES_AT);
  assert.equal((await handler(request())).status, 404); assert.equal(calls, 1);
});
test('concurrent probe is bounded; errors never disclose provider text or credentials', async () => {
  let reject;
  const handler = createPreflightHandler({ env, now: () => timestamp, run: () => new Promise((_, r) => { reject = r; }) });
  const first = handler(request());
  assert.equal((await handler(request())).status, 429);
  reject(new Error(`Provider returned secret ${token}`));
  const failure = await first;
  assert.equal(failure.status, 503); assert.deepEqual(await failure.json(), { error: 'Probe unavailable.' });
});
