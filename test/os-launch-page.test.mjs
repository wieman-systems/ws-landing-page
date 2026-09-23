import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const read = relative => readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
const file = 'components/wieman-os/OsLaunchPage.tsx';
function load(relative, overrides = {}) {
  const compiled = { exports: {} };
  const js = ts.transpileModule(read(relative), { compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022 } }).outputText;
  vm.runInNewContext(js, { exports: compiled.exports, module: compiled, require: id => overrides[id] ?? require(id) });
  return compiled.exports;
}
const product = load('lib/product.ts');
const baseOverrides = {
  '@/lib/product': product,
  '@/components/purchase/OfferBreakdown': load('components/purchase/OfferBreakdown.tsx', { '@/lib/product': product }),
  './OsLaunchPage.module.css': { default: {} },
  'next/link': { default: ({ children, ...props }) => React.createElement('a', props, children) },
};
function markup() { return renderToStaticMarkup(React.createElement(load(file, baseOverrides).default)); }
function nodes(tree, predicate) {
  if (!React.isValidElement(tree)) return [];
  return [...(predicate(tree) ? [tree] : []), ...React.Children.toArray(tree.props.children).flatMap(child => nodes(child, predicate))];
}

test('landing renders a real product, shared offer, setup fit and demo without JavaScript', () => {
  const html = markup();
  assert.match(html, /Your business\.<br\/>/);
  assert.match(html, /href="https:\/\/try\.wiemansystems\.com"/);
  assert.match(html, /href="\/wieman-os\/setup#fit-check"/);
  assert.match(html, /href="\/wieman-os\/buy\?tier=self-serve"/);
  assert.match(html, /href="\/wieman-os\/buy\?tier=assisted"/);
  assert.match(html, /\$799/);
  assert.match(html, /\$2,499/);
  assert.match(html, /\$1,700/);
  assert.match(html, /<details><summary>/);
  assert.doesNotMatch(read('app/wieman-os/page.tsx'), /CustomCursor/);
});

test('customer expectations and provider costs remain visible in server markup', () => {
  const html = markup();
  for (const expected of [/U\.S\. businesses only/, /14-day full refund/, /12 months of released updates/, /30 days of installation email support/, /No required Wieman subscription/, /\$45\/month/, /metered AI/, /Installation is required/, /no resale rights/, /USD-only revenue reporting/, /1,000 subscriptions and 1,000 invoices/, /mixed currencies or incomplete data are withheld/]) assert.match(html, expected);
});

test('four native product-view buttons switch the screenshot, description and demo disclosure', () => {
  let selected = 0;
  const Component = load(file, { ...baseOverrides, react: { ...React, useState: () => [selected, next => { selected = next; }] } }).default;
  const expected = ['overview', 'clients', 'todos', 'revenue'];
  for (let index = 0; index < 4; index++) {
    const before = Component();
    const buttons = nodes(before, n => n.type === 'button');
    assert.equal(buttons.length, 4);
    assert.equal(buttons[index].props.type, 'button');
    assert.equal(buttons[index].props['aria-controls'], 'os-view-description');
    buttons[index].props.onClick();
    const after = Component();
    const active = nodes(after, n => n.type === 'button' && n.props['aria-pressed']);
    assert.equal(active.length, 1);
    const image = nodes(after, n => n.type === 'img')[0];
    assert.equal(image.props.src, `/assets/wieman-os/${expected[index]}.jpg`);
    assert.match(image.props.alt, /synthetic/);
    const html = renderToStaticMarkup(after);
    assert.match(html, /ACTUAL PRODUCT · SAMPLE DATA/);
    if (index === 3) assert.match(html, /SCRIPTED AI/);
  }
});

test('every product screenshot is an existing small JPEG, not a remote or customer-data dependency', () => {
  for (const view of ['overview', 'clients', 'todos', 'revenue']) {
    const bytes = readFileSync(new URL(`../public/assets/wieman-os/${view}.jpg`, import.meta.url));
    assert.equal(bytes.subarray(0, 3).toString('hex'), 'ffd8ff');
    assert.ok(bytes.length > 10000 && bytes.length < 1000000);
  }
  assert.doesNotMatch(read(file), /fetch\(|XMLHttpRequest|localStorage|sessionStorage|process\.env/);
});

test('landing styles include touch layouts, reduced motion and keyboard-visible focus without hiding content', () => {
  const css = read('components/wieman-os/OsLaunchPage.module.css');
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /hover: hover\) and \(pointer: fine/);
  assert.match(css, /max-width: 700px/);
  assert.doesNotMatch(css, /cursor:\s*none|opacity:\s*0(?:\s|;)|visibility:\s*hidden/);
});
