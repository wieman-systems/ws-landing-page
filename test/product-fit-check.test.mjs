import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const file = 'components/purchase/ProductFitCheck.tsx';
const read = relative => readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
function load(relative, overrides = {}) {
  const js = ts.transpileModule(read(relative), { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const compiled = { exports: {} };
  vm.runInNewContext(js, { exports: compiled.exports, module: compiled,
    require: id => overrides[id] ?? require(id) });
  return compiled.exports;
}
const product = load('lib/product.ts');
const overrides = { '@/lib/product': product, './ProductFitCheck.module.css': { default: {} } };
const { default: ProductFitCheck, getProductFit } = load(file, overrides);
const ready = { operator: 'solo', tools: 'supported', hosting: 'yes', setup: 'diy' };

function nodes(tree, predicate) {
  if (!React.isValidElement(tree)) return [];
  return [...(predicate(tree) ? [tree] : []), ...React.Children.toArray(tree.props.children).flatMap(child => nodes(child, predicate))];
}
function interactive(customProduct = product) {
  let state;
  const hooks = { ...React, useId: () => 'fit-test', useState(initial) {
    state ??= initial;
    return [state, next => { state = typeof next === 'function' ? next(state) : next; }];
  } };
  const Component = load(file, { ...overrides, '@/lib/product': customProduct, react: hooks }).default;
  const render = () => Component();
  return {
    render,
    choose(key, value, event) {
      const input = nodes(render(), node => node.type === 'input' && node.props.name === `fit-test-${key}` && node.props.value === value)[0];
      assert.ok(input, `Missing choice ${key}:${value}`);
      input.props.onChange(event);
    },
    answer(answers) { for (const [key, value] of Object.entries(answers)) this.choose(key, value); },
    html() { return renderToStaticMarkup(render()); },
  };
}

test('fit check starts unselected, accessible, and without a purchase recommendation', () => {
  const html = renderToStaticMarkup(React.createElement(ProductFitCheck));
  assert.equal((html.match(/<fieldset/g) ?? []).length, 4);
  assert.equal((html.match(/<legend/g) ?? []).length, 4);
  assert.equal((html.match(/type="radio"/g) ?? []).length, 11);
  assert.equal((html.match(/<label/g) ?? []).length, 11);
  assert.doesNotMatch(html, /checked=""|buy\?tier=/);
  assert.match(html, /role="status" aria-live="polite" aria-atomic="true"/);
  assert.match(html, /aria-labelledby="[^"]+-title"/);
  for (const key of ['tools', 'hosting', 'setup']) assert.match(html, new RegExp(`aria-describedby="[^"]+-${key}-help"`));
  assert.match(html, /Answer all four questions/);
  assert.match(html, /does not send or save your answers/);
  assert.match(html, /<noscript>/);
});

test('only complete closed-choice answers can produce a recommendation', () => {
  for (const key of Object.keys(ready)) {
    for (const value of ['', undefined, 'unexpected', '<script>alert(1)</script>']) {
      assert.equal(getProductFit({ ...ready, [key]: value }).kind, 'incomplete');
    }
  }
});

test('all 54 complete answer combinations preserve product and hosting boundaries', () => {
  let count = 0;
  for (const operator of ['solo', 'team']) for (const tools of ['supported', 'unsupported', 'unsure'])
    for (const hosting of ['yes', 'no', 'unsure']) for (const setup of ['diy', 'assisted', 'unsure']) {
      const fit = getProductFit({ operator, tools, hosting, setup });
      const expected = operator !== 'solo' || tools !== 'supported' || hosting !== 'yes'
        ? 'not-yet-fit' : setup === 'diy' ? 'self-serve' : 'assisted';
      assert.equal(fit.kind, expected);
      assert.equal(fit.reasons.length > 0, expected === 'not-yet-fit');
      count++;
    }
  assert.equal(count, 54);
});

test('DIY interactions produce the exact self-serve review link and unchanged price', () => {
  const h = interactive(); h.answer(ready);
  const html = h.html();
  assert.match(html, /Self-serve may fit your answers/);
  assert.match(html, /\$799 total, one time/);
  assert.match(html, /href="\/wieman-os\/buy\?tier=self-serve"/);
  assert.doesNotMatch(html, /buy\?tier=assisted/);
  assert.match(html, /Compare both editions/);
  assert.match(html, /does not guarantee compatibility or change checkout availability/);
});

test('requesting help or being unsure recommends assistance without forcing checkout', () => {
  for (const setup of ['assisted', 'unsure']) {
    const h = interactive(); h.answer({ ...ready, setup });
    const html = h.html();
    assert.match(html, /Assisted setup may fit your answers/);
    assert.match(html, /\$2,499 total, one time/);
    assert.match(html, /href="\/wieman-os\/buy\?tier=assisted"/);
    assert.match(html, /two 60-minute sessions/);
    assert.match(html, /not ongoing administration or custom development/);
    assert.match(html, /Compare both editions/);
    assert.doesNotMatch(html, /<form|type="submit"|checkout\.stripe\.com/);
  }
});

test('each unsupported or unresolved requirement blocks edition recommendations, including with help selected', () => {
  for (const [key, value, message] of [
    ['operator', 'team', /shared team logins or permission roles/],
    ['tools', 'unsupported', /Outlook and unlisted required connections are not included/],
    ['tools', 'unsure', /Confirm your required connections/],
    ['hosting', 'no', /Neither includes ongoing hosting administration/],
    ['hosting', 'unsure', /Review provider costs and account responsibilities/],
  ]) {
    const h = interactive(); h.answer({ ...ready, setup: 'assisted', [key]: value });
    const html = h.html();
    assert.match(html, /This edition is not a fit yet/);
    assert.match(html, message);
    assert.doesNotMatch(html, /buy\?tier=/);
    assert.match(html, /href="#supported-scope"/);
    assert.match(html, /Ask about product fit/);
  }
  const combined = getProductFit({ operator: 'team', tools: 'unsupported', hosting: 'no', setup: 'assisted' });
  assert.equal(combined.reasons.length, 3, 'all known blockers should be explained, not just the first');
});

test('changing an answer invalidates an earlier recommendation; reset removes all selections', () => {
  const h = interactive(); h.answer(ready);
  assert.match(h.html(), /buy\?tier=self-serve/);
  h.choose('operator', 'team');
  assert.doesNotMatch(h.html(), /buy\?tier=/);
  const reset = nodes(h.render(), node => node.type === 'button')[0];
  reset.props.onClick();
  assert.match(h.html(), /Answer all four questions/);
  assert.doesNotMatch(h.html(), /checked=""|buy\?tier=/);
});

test('choice handlers ignore supplied event text and React escapes displayed edition names', () => {
  const h = interactive(); h.answer(ready);
  h.choose('setup', 'diy', { target: { value: '<img src=x onerror=alert(1)>' } });
  assert.match(h.html(), /Self-serve may fit/);
  assert.doesNotMatch(h.html(), /<img|onerror/);
  const escaped = interactive({ ...product, WIEMAN_OS_OFFER: {
    ...product.WIEMAN_OS_OFFER,
    tiers: product.WIEMAN_OS_OFFER.tiers.map(tier => ({ ...tier, name: '<script>alert(1)</script>' })),
  } });
  escaped.answer(ready);
  assert.match(escaped.html(), /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
  assert.doesNotMatch(escaped.html(), /<script>/);
});

test('fit check has no network/storage behavior and uses scoped keyboard-visible styles', () => {
  assert.doesNotMatch(read(file), /fetch\(|localStorage|sessionStorage|XMLHttpRequest|sendBeacon|dangerouslySetInnerHTML|window\.location/);
  assert.match(read('components/purchase/ProductFitCheck.module.css'), /:focus-visible/);
  assert.match(read('components/purchase/ProductFitCheck.module.css'), /@media\(max-width:760px\)/);
});

test('setup entrypoints reach the fit check; featured choice is visual only with unchanged prices and tier IDs', () => {
  const setup = read('app/wieman-os/setup/page.tsx');
  assert.match(setup, /<ProductFitCheck\s*\/>/);
  assert.match(setup, /id="supported-scope"/);
  for (const path of ['app/wieman-os/page.tsx', 'components/wieman-os/OsLaunchPage.tsx', 'components/wieman-os/OsHero.tsx']) {
    assert.match(read(path), /\/wieman-os\/setup#fit-check/);
    assert.doesNotMatch(read(path), /buy\?tier=self-serve/);
  }
  assert.match(read('components/wieman-os/OsLaunchPage.tsx'), /WIEMAN_OS_OFFER\.tiers\.map/);
  assert.match(read('components/wieman-os/OsPricing.tsx'), /GUIDED SETUP OPTION/);
  assert.equal(product.WIEMAN_OS_OFFER.tiers.find(tier => tier.featured)?.id, 'assisted');
  assert.deepEqual(Array.from(product.WIEMAN_OS_OFFER.tiers, tier => [tier.id, tier.amountCents]), [['self-serve', 79900], ['assisted', 249900]]);
});

test('Stripe reporting limits are disclosed before purchase and non-USD needs do not get a recommendation', () => {
  const h = interactive();
  assert.match(h.html(), /USD-only Stripe reporting/);
  assert.match(h.html(), /Multi-currency reporting is not supported/);
  assert.match(h.html(), /Outlook, non-USD reporting/);
  h.answer({ ...ready, tools: 'unsupported', setup: 'assisted' });
  assert.match(h.html(), /USD-only data, not mixed or non-USD/);
  assert.doesNotMatch(h.html(), /buy\?tier=/);
  const setup = read('app/wieman-os/setup/page.tsx');
  assert.match(setup, /Stripe financial reporting is USD-only/);
  assert.match(setup, /1,000 subscriptions and 1,000 invoices/);
  assert.match(setup, /shared ten-second request budget/);
  assert.match(setup, /assisted setup does not remove these limits/);
});
