import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';
import test from 'node:test';
import { NextRequest } from 'next/server.js';

registerHooks({
  resolve(specifier, context, next) {
    return next(specifier === 'next/server' ? 'next/server.js' : specifier, context);
  },
});
const { POST } = await import('../app/api/contact/route.ts');

test('contact rejects JSON null like malformed JSON before attempting delivery', async (t) => {
  const send = t.mock.method(globalThis, 'fetch', async () => new Response());
  const origin = 'https://wiemansystems.com';
  for (const body of ['null', '{']) {
    const res = await POST(new NextRequest(origin + '/api/contact', {
      method: 'POST', headers: { origin, 'Content-Type': 'application/json' }, body,
    }));
    assert.equal(res.status, 400);
    assert.deepEqual(await res.json(), { error: 'Invalid request.' });
  }
  assert.equal(send.mock.callCount(), 0);
});
