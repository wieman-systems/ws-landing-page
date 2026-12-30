import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { NextRequest } from 'next/server.js';

registerHooks({
  resolve(specifier, context, next) {
    if (specifier === '@/lib/product') return next(new URL('../lib/product.ts', import.meta.url).href, context);
    return next(specifier === 'next/server' ? 'next/server.js' : specifier, context);
  },
});
const routes = { contact: await import('../app/api/contact/route.ts'), apply: await import('../app/api/apply/route.ts') };
const marker = 'provider-message-should-stay-private';
const origin = 'https://wiemansystems.com';
const requestId = '12345678-1234-4012-8912-123456789012';

// The handlers keep their own per-IP counters across requests and tests.
let sequence = 0;
function inquiry(t, path, POST) {
  const previous = process.env.RESEND_API_KEY;
  process.env.RESEND_API_KEY = 'synthetic';
  t.after(() => {
    if (previous === undefined) delete process.env.RESEND_API_KEY;
    else process.env.RESEND_API_KEY = previous;
  });
  const mail = t.mock.method(globalThis, 'fetch', async () => Response.json({ id: 'receipt' }));
  const logs = t.mock.method(console, 'error', () => {});
  const send = (fields = {}, source = origin, ip = '198.51.100.' + ++sequence) => {
    const headers = { 'Content-Type': 'application/json', 'x-forwarded-for': ip };
    if (source !== null) headers.origin = source;
    return POST(new NextRequest(origin + '/api/' + path, {
      method: 'POST', headers,
      body: JSON.stringify({ name: 'Sample', email: 'buyer@example.test', tier: 'assisted', ...fields }),
    }));
  };
  return { mail, logs, send };
}

for (const [path, { POST }] of Object.entries(routes)) {
  test(path + ' only accepts first-party and team preview origins before counting sends', async t => {
    const { send, mail } = inquiry(t, path, POST);
    const ip = '203.0.113.10';
    for (const source of [null, 'null', 'http://wiemansystems.com', origin + '.example',
      'https://website-preview.vercel.app', 'https://ws-landing-page-branch-other-team.vercel.app',
      'https://ws-landing-page-branch-wieman-systems.vercel.app.example']) {
      assert.equal((await send({}, source, ip)).status, 403, String(source));
    }
    assert.equal(mail.mock.callCount(), 0);
    for (const source of [origin, 'https://www.wiemansystems.com',
      'https://ws-landing-page-feature-42-wieman-systems.vercel.app']) {
      assert.equal((await send({}, source, ip)).status, 200, source);
    }
    assert.equal(mail.mock.callCount(), 3);
  });

  test(path + ' limits the first forwarded IP to five requests per ten-minute window', async t => {
    const { send, mail } = inquiry(t, path, POST);
    let now = Date.now();
    t.mock.method(Date, 'now', () => now);
    const submit = proxy => send({}, origin, '203.0.113.20, ' + proxy);
    for (let n = 0; n < 5; n++) assert.equal((await submit('192.0.2.1')).status, 200);
    now += 599999;
    assert.equal((await submit('192.0.2.2')).status, 429);
    assert.equal(mail.mock.callCount(), 5);
    assert.equal((await send({}, origin, '203.0.113.21, 192.0.2.1')).status, 200);
    now++;
    assert.equal((await submit('192.0.2.1')).status, 200);
    assert.equal(mail.mock.callCount(), 7);
  });

  test(path + ' validates required fields and enforces inclusive length limits before sending', async t => {
    const { send, mail } = inquiry(t, path, POST);
    const max = {
      name: 'n'.repeat(120), company: 'c'.repeat(120), email: 'a'.repeat(241) + '@example.test',
      ...(path === 'apply' ? { runs: 'r'.repeat(5000), notes: 'n'.repeat(5000) } : { need: 'n'.repeat(5000) }),
    };
    const invalid = [{ name: '  ' }, { email: 'not-an-email' },
      ...Object.entries(max).map(([key, value]) => ({ [key]: value + 'x' }))];
    if (path === 'apply') invalid.push({ tier: 'free' }, { tier: ['assisted'] });
    for (const fields of invalid) {
      assert.equal((await send(fields)).status, 422, Object.keys(fields)[0]);
    }
    assert.equal(mail.mock.callCount(), 0);
    assert.equal((await send(max)).status, 200);
    assert.equal(mail.mock.callCount(), 1);
  });

  test(path + ' escapes HTML, ignores recipient overrides and replaces invalid request IDs', async t => {
    const { send, mail } = inquiry(t, path, POST);
    const text = '<b>"A&B"</b>\nnext';
    const response = await send({ name: ' <Sample> ', need: text, notes: text, runs: '<img>',
      tier: ' ASSISTED ', email: ' buyer@example.test ', to: 'other@example.test', requestId: 'private-input' });
    assert.equal(response.status, 200);
    const [url, options] = mail.mock.calls[0].arguments;
    assert.equal(url, 'https://api.resend.com/emails');
    assert.match(options.headers['Idempotency-Key'], new RegExp('^' + path + '-[0-9a-f-]{36}$'));
    const message = JSON.parse(options.body);
    assert.equal(message.reply_to, 'buyer@example.test');
    assert.deepEqual(message.to, [process.env.CONTACT_TO || 'caleb@wiemansystems.com']);
    assert.ok(message.text.includes(text));
    assert.ok(message.html.includes('&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;<br>next'));
    assert.ok(message.html.includes('&lt;Sample&gt;'));
    assert.doesNotMatch(message.html, /<Sample>|<img>|<b>/);
    if (path === 'apply') assert.match(message.subject, /Assisted setup$/);
  });

  test(path + ' fails closed without email configuration and keeps input private', async t => {
    const { send, mail, logs } = inquiry(t, path, POST);
    delete process.env.RESEND_API_KEY;
    const response = await send({ name: marker });
    assert.equal(response.status, 503);
    assert.equal(mail.mock.callCount(), 0);
    assert.ok(!(await response.text()).includes(marker));
    assert.ok(!JSON.stringify(logs.mock.calls.map(call => call.arguments)).includes(marker));
  });

  test(path + ' accepts only confirmed deliveries, safely handles autofill, and reuses the provider request ID', async t => {
    const logs = [], deliveries = new Map();
    let status = 'failed', count = 0;
    process.env.RESEND_API_KEY = 'synthetic';
    t.mock.method(console, 'error', (...args) => logs.push(args.map(String)));
    t.mock.method(globalThis, 'fetch', async (_, opts) => {
      assert.ok(opts.signal);
      assert.equal(opts.redirect, 'error');
      const key = opts.headers['Idempotency-Key'];
      assert.equal(key, path + '-' + requestId);
      if (status === 'failed') return new Response(marker, { status: 502 });
      if (status === 'thrown') throw Error(marker);
      if (status === 'html') return new Response('<html>'+marker+'</html>');
      deliveries.set(key, opts.body);
      return Response.json({ id: 'synthetic-mail-id' });
    });
    async function send(company_website = '') {
      return POST(new NextRequest(origin + '/api/' + path, {
        method: 'POST', headers: { origin, 'Content-Type':'application/json', 'x-forwarded-for': '192.0.2.' + (++count) },
        body: JSON.stringify({ requestId, company_website, name: 'QA', email: 'sample@example.test', need: marker,
          tier: 'Assisted setup', notes: marker }),
      }));
    }
    const trap = await send('Autofill');
    assert.equal(trap.status, 422);
    assert.equal((await trap.json()).ok, false);
    for (status of ['failed', 'thrown', 'html']) {
      const response = await send();
      assert.equal(response.status, 502);
      assert.ok(!(await response.text()).includes(marker));
    }
    assert.ok(!JSON.stringify(logs).includes(marker));
    assert.equal(logs.length, 3);
    status = 'accepted';
    for (let i=0; i<2; i++) assert.deepEqual(await (await send()).json(), {ok:true});
    assert.equal(deliveries.size, 1);
  });
}
