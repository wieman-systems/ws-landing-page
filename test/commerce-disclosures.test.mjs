import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import * as policy from '../lib/commerce/access-policy.mjs';
import { ORDER_COOKIE_MAX_AGE as runtimeCookieMaxAge } from '../lib/commerce/index.ts';

const require = createRequire(import.meta.url);
const read = relative => readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
function privacyMarkup(accessPolicy = policy) {
  const compiled = { exports: {} };
  const js = ts.transpileModule(read('app/wieman-os/privacy/page.tsx'), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const overrides = {
    '@/components/purchase/PurchaseShell': { default: ({ children }) => React.createElement('main', null, children) },
    '@/components/purchase/Purchase.module.css': { default: {} },
    '@/lib/commerce/access-policy.mjs': accessPolicy,
  };
  vm.runInNewContext(js, { exports: compiled.exports, module: compiled,
    require: id => overrides[id] ?? require(id) });
  return renderToStaticMarkup(React.createElement(compiled.exports.default));
}

function load(relative, overrides = {}) {
  const compiled = { exports: {} };
  const js = ts.transpileModule(read(relative), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  vm.runInNewContext(js, { exports: compiled.exports, module: compiled,
    require: id => overrides[id] ?? require(id) });
  return compiled.exports;
}

test('public purchase-cookie disclosure matches the runtime access duration', () => {
  assert.equal(policy.ORDER_ACCESS_DAYS, 90);
  assert.equal(runtimeCookieMaxAge, policy.ORDER_ACCESS_DAYS * 24 * 60 * 60);
  assert.equal(policy.ORDER_COOKIE_MAX_AGE, runtimeCookieMaxAge);
  assert.match(privacyMarkup(), /for up to 90 days/);
  assert.doesNotMatch(privacyMarkup(), /for up to 30 days/);
  assert.match(read('lib/commerce-server.ts'), /maxAge:ORDER_COOKIE_MAX_AGE/);
  assert.match(read('lib/commerce/index.ts'), /now\(\) \+ ORDER_COOKIE_MAX_AGE \* 1000/);
});

test('privacy rendering follows the shared policy instead of duplicating a duration', () => {
  const html = privacyMarkup({ ...policy, ORDER_ACCESS_DAYS: 7 });
  assert.match(html, /for up to 7 days/);
  assert.doesNotMatch(html, /for up to (30|90) days/);
  assert.match(html, /HTTP-only/);
  assert.match(html, /not an advertising cookie/);
  assert.match(html, /Recovery links expire after 15 minutes and work once/);
});

test('public access-policy module has no runtime secrets or provider dependencies', () => {
  assert.doesNotMatch(read('lib/commerce/access-policy.mjs'), /\bimport\s|\brequire\s*\(|process\.env|fetch\s*\(|node:/);
  assert.doesNotMatch(read('app/wieman-os/privacy/page.tsx'), /from ['"][^'"]*(?:commerce-server|commerce\/index)['"]/);
});

test('direct buyers see material Stripe reporting limits for either edition before checkout', () => {
  const product = load('lib/product.ts');
  const overrides = {
    '@/lib/product': product,
    '@/lib/commerce/checkout-guidance': load('lib/commerce/checkout-guidance.ts'),
    './Purchase.module.css': { default: {} },
    './OfferBreakdown': load('components/purchase/OfferBreakdown.tsx', { '@/lib/product': product }),
    'next/link': { default: ({ children, ...props }) => React.createElement('a', props, children) },
  };
  const BuyForm = load('components/purchase/BuyForm.tsx', overrides).default;
  for (const initialTier of ['self-serve', 'assisted']) {
    const html = renderToStaticMarkup(React.createElement(BuyForm, { initialTier, enabled: false, testMode: false }));
    assert.match(html, /Optional Stripe reporting is USD-only/);
    assert.match(html, /1,000 subscriptions and 1,000 invoices/);
    assert.match(html, /Unsupported currencies or incomplete reports are withheld/);
    assert.match(html, /Assisted setup does not remove these limits/);
    assert.match(html, /href="\/wieman-os\/setup#supported-scope"/);
    assert.ok(html.indexOf('Optional Stripe reporting') < html.indexOf('<form'));
    assert.match(html, /Checkout is not open yet/);
  }
});

test('marketing revenue entrypoints state USD-only reporting without promising complete coverage', () => {
  const liveEntry = read('app/wieman-os/page.tsx');
  assert.match(liveEntry, /<OsLaunchPage\s*\/>/);
  const liveMarketing = read('components/wieman-os/OsLaunchPage.tsx');
  assert.match(liveMarketing, /USD-only revenue reporting/);
  assert.match(liveMarketing, /1,000 subscriptions and 1,000 invoices/);
  assert.match(liveMarketing, /mixed currencies or incomplete data are withheld/);
  assert.match(read('components/wieman-os/OsTour.tsx'), /USD-only balances/);
  assert.match(read('components/wieman-os/OsTour.tsx'), /incomplete reports are withheld/);
  assert.match(read('components/wieman-os/OsFaq.tsx'), /USD-only revenue reporting/);
  assert.match(read('components/wieman-os/OsFaq.tsx'), /mixed currencies or incomplete data are withheld/);
});
