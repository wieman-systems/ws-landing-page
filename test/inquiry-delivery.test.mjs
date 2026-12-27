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

for (const [path, { POST }] of Object.entries(routes)) {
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
