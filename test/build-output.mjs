// Run explicitly after next build. Unit tests never depend on a stale .next.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const manifest = name => JSON.parse(read('.next/' + name + '.json'));
const routes = new Set(Object.values(manifest('app-path-routes-manifest')));
const prerendered = manifest('prerender-manifest').routes;
const rules = manifest('routes-manifest').headers;
const vercel = JSON.parse(read('vercel.json')).headers;
const origin = 'https://www.wiemansystems.com';

function headersFor(path, entries = rules) {
  const headers = new Headers();
  for (const rule of entries) {
    if (new RegExp(rule.regex ?? '^' + rule.source + '$').test(path)) {
      for (const { key, value } of rule.headers) headers.set(key, value);
    }
  }
  return headers;
}

test('the production build keeps every API dynamic and applies private headers to nested commerce routes', () => {
  for (const path of ['/api/contact', '/api/apply', ...['checkout', 'checkout/reset', 'download',
    'order', 'recovery', 'preflight', 'webhook'].map(name => '/api/commerce/' + name)]) {
    assert.ok(routes.has(path), path);
  }
  for (const path of routes) {
    if (!path.startsWith('/api/')) continue;
    assert.ok(!Object.hasOwn(prerendered, path), path);
    if (!path.startsWith('/api/commerce/')) continue;
    const headers = headersFor(path);
    assert.equal(headers.get('cache-control'), 'no-store', path);
    assert.equal(headers.get('referrer-policy'), 'no-referrer', path);
    assert.equal(headers.get('x-content-type-options'), 'nosniff', path);
  }
});

test('buyer pages suppress indexing, referrers and shared caching without hiding public pages', () => {
  for (const path of ['/wieman-os/buy', '/wieman-os/onboarding', '/wieman-os/recover']) {
    assert.ok(routes.has(path), path);
    for (const headers of [headersFor(path), headersFor(path, vercel)]) {
      assert.equal(headers.get('referrer-policy'), 'no-referrer', path);
      assert.equal(headers.get('x-robots-tag'), 'noindex, nofollow', path);
    }
    assert.equal(headersFor(path, vercel).get('cache-control'), 'private, no-store', path);
  }
  assert.equal(headersFor('/content').get('x-robots-tag'), 'noindex, nofollow, noarchive');
  for (const path of ['/wieman-os/buy', '/wieman-os/onboarding']) {
    assert.ok(!Object.hasOwn(prerendered, path), path);
  }
});

test('robots and sitemap point only to published, canonical, indexable HTML on www', () => {
  const robots = read('.next/server/app/robots.txt.body').split(/\r?\n/);
  assert.ok(robots.includes('Sitemap: ' + origin + '/sitemap.xml'));
  assert.ok(robots.includes('Host: ' + origin));
  const xml = read('.next/server/app/sitemap.xml.body');
  const links = Array.from(xml.matchAll(/<loc>([^<]+)<\/loc>/g), match => match[1]);
  const paths = ['/', '/about', '/privacy', '/terms', '/voice-agents', '/wieman-os', '/wieman-os/apply'];
  assert.deepEqual(links.sort(), paths.map(path => origin + path).sort());
  for (const path of paths) {
    assert.ok(Object.hasOwn(prerendered, path), path);
    const html = read('.next/server/app' + (path === '/' ? '/index' : path) + '.html');
    const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1];
    assert.ok(canonical, path);
    assert.equal(new URL(canonical).href, origin + path);
    assert.doesNotMatch(html, /<meta name="robots"[^>]*noindex/i);
    assert.equal(headersFor(path).has('x-robots-tag'), false);
    assert.equal(headersFor(path, vercel).has('x-robots-tag'), false);
  }
});
