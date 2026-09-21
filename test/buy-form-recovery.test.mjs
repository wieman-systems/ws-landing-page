import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { checkoutGuidance } from '../lib/commerce/checkout-guidance.ts';

const require = createRequire(import.meta.url);
function load(relative, overrides = {}, globals = {}) {
  const source = readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  const compiled = { exports: {} };
  vm.runInNewContext(js, { exports: compiled.exports, module: compiled, require: id => overrides[id] ?? require(id), ...globals });
  return compiled.exports;
}
const product = load('lib/product.ts');
function nodes(tree, predicate) {
  if (!React.isValidElement(tree)) return [];
  return [...(predicate(tree) ? [tree] : []), ...React.Children.toArray(tree.props.children).flatMap(child => nodes(child, predicate))];
}
function interactive() {
  const state = []; let cursor = 0; const calls = []; const responses = []; const navigations = [];
  const hooks = { ...React, useState(initial) {
    const index = cursor++; if (!(index in state)) state[index] = initial;
    return [state[index], value => { state[index] = typeof value === 'function' ? value(state[index]) : value; }];
  } };
  const Component = load('components/purchase/BuyForm.tsx', {
    react: hooks, '@/lib/product': product, '@/lib/commerce/checkout-guidance': { checkoutGuidance },
    './Purchase.module.css': { default: {} }, './OfferBreakdown': { default: () => React.createElement('span', null, 'Offer breakdown') },
    'next/link': { default: props => React.createElement('a', props) },
  }, {
    URL, window: { location: { assign: url => navigations.push(url) } },
    fetch: async (url, init) => { calls.push({ url, body: JSON.parse(init.body) }); const response = responses.shift(); assert.ok(response, 'Every request must use a queued mock'); return response; },
  }).default;
  const render = () => { cursor = 0; return Component({ initialTier: 'self-serve', enabled: true, testMode: true }); };
  const choose = (predicate, value) => nodes(render(), predicate)[0].props.onChange({ target: value });
  return {
    calls, navigations, render,
    response(status, body) { responses.push({ ok: status >= 200 && status < 300, json: async () => body }); },
    accept() { choose(node => node.type === 'input' && node.props.type === 'checkbox', { checked: true }); },
    fill() { choose(node => node.type === 'input' && node.props.type === 'email', { value: 'buyer@example.test' }); this.accept(); },
    submit() { return nodes(render(), node => node.type === 'form')[0].props.onSubmit({ preventDefault() {} }); },
    reset() { const button = nodes(render(), node => node.type === 'button' && node.props.type === 'button' && typeof node.props.onClick === 'function').find(node => String(node.props.children).includes('Start a new purchase')); assert.ok(button); return button.props.onClick(); },
    continueDisabled() { return nodes(render(), node => node.type === 'button' && node.props.type === undefined)[0].props.disabled; },
    html() { return renderToStaticMarkup(render()); },
  };
}

test('actual buy form shows stale-cookie recovery and prevents blind checkout retries', async () => {
  const h = interactive(); h.fill(); h.response(401, { code: 'order_access_required', error: checkoutGuidance('order_access_required').message }); await h.submit();
  assert.match(h.html(), /href="\/wieman-os\/recover"/); assert.match(h.html(), /Contact checkout support/); assert.doesNotMatch(h.html(), /Start a new purchase after my refund/);
  assert.equal(h.continueDisabled(), true); await h.submit(); assert.equal(h.calls.length, 1); assert.equal(h.navigations.length, 0);
});

test('actual buy form requires explicit refund reset and renewed consent before another checkout', async () => {
  const h = interactive(); h.fill(); h.response(409, { code: 'order_refunded', error: checkoutGuidance('order_refunded').message }); await h.submit();
  assert.match(h.html(), /Start a new purchase after my refund/); assert.equal(h.continueDisabled(), true);
  h.response(200, { reset: true }); await h.reset();
  assert.equal(h.calls.length, 2); assert.equal(h.calls[1].url, '/api/commerce/checkout/reset'); assert.deepEqual(h.calls[1].body, { confirmRefundedPurchaseReset: true });
  assert.match(h.html(), /No payment has been made/); assert.equal(h.continueDisabled(), true); assert.equal(h.navigations.length, 0);
  h.accept(); assert.equal(h.continueDisabled(), false); h.response(200, { checkoutUrl: 'https://checkout.stripe.com/c/pay/cs_synthetic' }); await h.submit();
  assert.equal(h.calls[2].body.acceptedTerms, true); assert.deepEqual(h.navigations, ['https://checkout.stripe.com/c/pay/cs_synthetic']);
});

test('actual buy form routes paid, disputed, and ambiguous payment failures to recovery or support without reset', async () => {
  for (const code of ['recover_paid_order', 'order_disputed', 'checkout_recovery_required', 'checkout_already_complete']) {
    const h = interactive(); h.fill(); h.response(409, { code, error: checkoutGuidance(code).message }); await h.submit();
    assert.match(h.html(), /Contact checkout support/); assert.doesNotMatch(h.html(), /Start a new purchase after my refund/); assert.equal(h.continueDisabled(), true);
    if (code !== 'order_disputed') assert.match(h.html(), /href="\/wieman-os\/onboarding"/);
    assert.equal(h.calls.length, 1); assert.equal(h.navigations.length, 0);
  }
});

test('server rejection of refund reset removes the reset action instead of pretending access was reset', async () => {
  const h = interactive(); h.fill(); h.response(409, { code: 'order_refunded', error: checkoutGuidance('order_refunded').message }); await h.submit();
  h.response(401, { code: 'order_access_required', error: checkoutGuidance('order_access_required').message }); await h.reset();
  assert.match(h.html(), /Recover access by email/); assert.doesNotMatch(h.html(), /No payment has been made|Start a new purchase after my refund/);
  assert.equal(h.continueDisabled(), true); assert.equal(h.navigations.length, 0);
});
