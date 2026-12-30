import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const config = JSON.parse(readFileSync(new URL('../vercel.json', import.meta.url), 'utf8'));
const global = config.headers.find(rule => rule.source === '/(.*)');
const headers = new Headers(global.headers.map(({ key, value }) => [key, value]));

test('global platform headers limit cross-origin access, embedding and browser permissions', () => {
  assert.equal(headers.get('access-control-allow-origin'), 'https://www.wiemansystems.com');
  assert.equal(headers.get('x-frame-options'), 'DENY');
  assert.equal(headers.get('x-content-type-options'), 'nosniff');
  assert.equal(headers.get('referrer-policy'), 'strict-origin-when-cross-origin');
  assert.match(headers.get('strict-transport-security'), /^max-age=63072000;\s*includeSubDomains$/i);
  const denied = headers.get('permissions-policy').split(/,\s*/);
  for (const feature of ['camera', 'microphone', 'geolocation', 'payment']) {
    assert.ok(denied.includes(feature + '=()'), feature);
  }
});

test('CSP keeps forms and scripts on-site and restricts outbound connections to telemetry and self', () => {
  const directives = new Map();
  for (const entry of headers.get('content-security-policy').split(';')) {
    const [name, ...values] = entry.trim().split(/\s+/);
    assert.ok(!directives.has(name), 'duplicate directive: ' + name);
    directives.set(name, values.sort());
  }
  for (const name of ['default-src', 'base-uri', 'form-action', 'font-src']) {
    assert.deepEqual(directives.get(name), ["'self'"], name);
  }
  for (const name of ['object-src', 'frame-ancestors']) {
    assert.deepEqual(directives.get(name), ["'none'"], name);
  }
  assert.deepEqual(directives.get('script-src'), ["'self'", "'unsafe-inline'"]);
  assert.deepEqual(directives.get('connect-src'),
    ["'self'", 'https://*.ingest.us.sentry.io', 'https://us.i.posthog.com']);
  assert.ok(directives.has('upgrade-insecure-requests'));
});
