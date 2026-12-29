import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import ts from 'typescript';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
function load(relative, overrides = {}, globals = {}) {
  const source = readFileSync(new URL(`../${relative}`, import.meta.url), 'utf8');
  const js = ts.transpileModule(source, { compilerOptions: {
    module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2022,
  } }).outputText;
  const compiledModule = { exports: {} };
  vm.runInNewContext(js, { exports: compiledModule.exports, module: compiledModule,
    require: (id) => overrides[id] ?? require(id), ...globals });
  return compiledModule.exports;
}

// Small deterministic hook/RAF harness: tests subscriptions and lifecycle
// callbacks without installing a browser DOM or changing production dependencies.
function harness({ reduced = false, fine = true } = {}) {
  const slots = []; const pending = []; const frames = new Map(); const observers = [];
  let cursor = 0; let nextFrame = 1; let now = 100;
  const changed = (a, b) => !a || a.length !== b.length || a.some((v, i) => v !== b[i]);
  const hooks = {
    ...React,
    useRef(value) { const i = cursor++; return slots[i] ??= { current: value }; },
    useState(value) { const i = cursor++; slots[i] ??= { value };
      return [slots[i].value, (next) => { slots[i].value = typeof next === 'function' ? next(slots[i].value) : next; }]; },
    useCallback(fn, deps) { const i = cursor++; if (changed(slots[i]?.deps, deps)) slots[i] = { fn, deps }; return slots[i].fn; },
    useMemo(fn, deps) { const i = cursor++; if (changed(slots[i]?.deps, deps)) slots[i] = { value: fn(), deps }; return slots[i].value; },
    useEffect(fn, deps) { const i = cursor++; if (changed(slots[i]?.deps, deps)) pending.push(() => {
      slots[i]?.cleanup?.(); slots[i] = { deps, cleanup: fn() };
    }); },
  };
  const env = {
    performance: { now: () => now },
    requestAnimationFrame(fn) { const id = nextFrame++; frames.set(id, fn); return id; },
    cancelAnimationFrame(id) { frames.delete(id); },
    IntersectionObserver: class {
      constructor(fn) { this.fn = fn; observers.push(this); }
      observe() {} disconnect() { this.disconnected = true; }
    },
    ResizeObserver: class { observe() {} disconnect() {} },
    window: { matchMedia: (query) => ({ matches: query.includes('reduced') ? reduced : fine }),
      devicePixelRatio: 1, addEventListener() {}, removeEventListener() {} },
    document: { hidden: false, addEventListener() {}, removeEventListener() {} },
  };
  return {
    hooks, env, slots, frames, observers,
    motion: { prefersReducedMotion: () => reduced, isFinePointer: () => fine },
    render(Component, props) { cursor = 0; return Component(props); },
    effects() { while (pending.length) pending.shift()(); },
    step(time) { now = time; const callbacks = [...frames.values()]; frames.clear(); callbacks.forEach((fn) => fn(time)); },
    unmount() { slots.forEach((s) => s?.cleanup?.()); },
  };
}

test('SSR keeps real scramble text and deterministic light/not-ready theme markup', () => {
  const Scramble = load('components/ScrambleText.tsx', { '@/lib/motion': {} }).default;
  const theme = load('components/ThemeProvider.tsx');
  function Probe() { const value = theme.useTheme(); return React.createElement('output', null, `${value.theme}:${value.ready}`); }
  assert.match(renderToStaticMarkup(React.createElement(Scramble, { text: 'Ready to work' })), /aria-hidden="true">Ready to work/);
  assert.equal(renderToStaticMarkup(React.createElement(theme.ThemeProvider, null, React.createElement(Probe))), '<output>light:false</output>');
});

test('scramble load starts in RAF, resolves text, and cancels on cleanup', () => {
  const h = harness();
  const Scramble = load('components/ScrambleText.tsx', { react: h.hooks, '@/lib/motion': h.motion }, h.env).default;
  const props = { text: 'READY NOW', trigger: 'load', duration: 760 };
  let tree = h.render(Scramble, props); tree.props.ref.current = {};
  h.effects(); assert.equal(h.frames.size, 1);
  assert.equal(tree.props.children[0].props.children, props.text);
  h.step(100); h.step(300); tree = h.render(Scramble, props);
  assert.equal(tree.props.children[0].props.children.length, props.text.length);
  assert.equal(tree.props.children[0].props.children[5], ' ');
  h.step(1000); tree = h.render(Scramble, props);
  assert.equal(tree.props.children[0].props.children, props.text);
  assert.equal(h.frames.size, 0);
  h.unmount(); assert.equal(h.frames.size, 0);
});

test('reduced-motion scramble is static and touch ignores hover', () => {
  for (const options of [{ reduced: true, fine: true }, { reduced: false, fine: false }]) {
    const h = harness(options);
    const Scramble = load('components/ScrambleText.tsx', { react: h.hooks, '@/lib/motion': h.motion }, h.env).default;
    const props = { text: 'UNCHANGED', trigger: options.reduced ? 'load' : 'hover' };
    const tree = h.render(Scramble, props); tree.props.ref.current = {}; h.effects();
    tree.props.onMouseEnter?.();
    assert.equal(tree.props.children[0].props.children, props.text);
    assert.equal(h.frames.size, 0); h.unmount();
  }
});

test('changed text or disabled duration never leaves a cancelled scrambled frame visible', () => {
  const h = harness();
  const Scramble = load('components/ScrambleText.tsx', { react: h.hooks, '@/lib/motion': h.motion }, h.env).default;
  let tree = h.render(Scramble, { text: 'ORIGINAL', trigger: 'load' }); tree.props.ref.current = {}; h.effects();
  h.step(100); h.step(300);
  tree = h.render(Scramble, { text: 'ORIGINAL', trigger: 'load', duration: 0 });
  assert.equal(tree.props.children[0].props.children, 'ORIGINAL'); h.effects(); assert.equal(h.frames.size, 0);
  tree = h.render(Scramble, { text: 'UPDATED', trigger: 'hover' });
  assert.equal(tree.props.children[0].props.children, 'UPDATED'); h.effects(); h.unmount();
});

test('view scramble runs once per text, replays on fine-pointer hover, and disconnects', () => {
  const h = harness();
  const Scramble = load('components/ScrambleText.tsx', { react: h.hooks, '@/lib/motion': h.motion }, h.env).default;
  const tree = h.render(Scramble, { text: 'A CLEAR NEXT STEP' }); tree.props.ref.current = {}; h.effects();
  const io = h.observers[0]; io.fn([{ isIntersecting: true }]); assert.equal(h.frames.size, 1);
  h.step(1000); assert.equal(h.frames.size, 0);
  io.fn([{ isIntersecting: true }]); assert.equal(h.frames.size, 0);
  tree.props.onMouseEnter(); assert.equal(h.frames.size, 1);
  h.unmount(); assert.equal(h.frames.size, 0); assert.equal(io.disconnected, true);
});

test('theme follows the no-flash DOM state and cleans up its subscription', () => {
  const h = harness(); const attrs = { 'data-theme': 'dark' };
  const stored = {}; const meta = {}; const mutationObservers = []; let subscription;
  h.env.document.documentElement = { getAttribute: (key) => attrs[key], setAttribute: (key, value) => { attrs[key] = value; } };
  h.env.document.querySelector = () => ({ setAttribute: (key, value) => { meta[key] = value; } });
  h.env.localStorage = { setItem: (key, value) => { stored[key] = value; } };
  h.env.MutationObserver = class { constructor(fn) { this.fn = fn; mutationObservers.push(this); } observe(target, options) { this.options = options; } disconnect() { this.disconnected = true; } };
  h.hooks.useSyncExternalStore = (subscribe, getSnapshot, serverSnapshot) => {
    subscription ??= { cleanup: subscribe(() => {}), serverSnapshot }; return getSnapshot();
  };
  const { ThemeProvider } = load('components/ThemeProvider.tsx', { react: h.hooks }, h.env);
  let tree = h.render(ThemeProvider, { children: null }); h.effects();
  assert.equal(tree.props.value.theme, 'dark'); assert.equal(tree.props.value.ready, true);
  assert.equal(subscription.serverSnapshot(), null); assert.equal(attrs['data-theme'], 'dark');
  tree.props.value.toggle(); assert.equal(attrs['data-theme'], 'light'); assert.equal(stored['ws-theme'], 'light'); assert.equal(meta.content, '#ffffff');
  tree = h.render(ThemeProvider, { children: null }); assert.equal(tree.props.value.theme, 'light');
  assert.equal(mutationObservers[0].options.attributeFilter[0], 'data-theme');
  subscription.cleanup(); h.unmount(); assert.equal(mutationObservers[0].disconnected, true);
});

test('reduced-motion plinth updates focused plate after commit without an animation loop', () => {
  const h = harness({ reduced: true }); const translations = [];
  const ctx = new Proxy({}, { get: (_, key) => key === 'translate' ? (...args) => translations.push(args) : () => {} });
  const canvas = { getContext: () => ctx };
  const Plinth = load('components/faq/PlinthDiagram.tsx', { react: h.hooks, '../ThemeProvider': { useThemeInk: () => '0, 0, 0' } }, h.env).default;
  let tree = h.render(Plinth, { activeIndex: null }); tree.props.ref.current = { offsetWidth: 400, offsetHeight: 500 };
  tree.props.children.props.ref.current = canvas; h.effects(); assert.equal(h.frames.size, 0);
  assert.equal(h.slots[2].current, null);
  tree = h.render(Plinth, { activeIndex: 2 });
  assert.equal(h.slots[2].current, null, 'render must not mutate the active ref');
  h.effects(); assert.equal(h.frames.size, 1); translations.length = 0; h.step(116);
  assert.equal(translations.filter(([x, y]) => x === 14 && y === -4).length, 1);
  assert.equal(h.frames.size, 0); h.unmount();
});

test('first paint defaults to light under either system scheme unless a valid choice is stored', () => {
  for (const dark of [true, false]) {
    for (const saved of [null, 'invalid', 'light', 'dark', 'blocked']) {
      const attrs = {};
      const { applyPageTheme } = load('lib/page-theme.ts', {}, {
        window: { matchMedia: query => ({ matches: dark && query === '(prefers-color-scheme: dark)' }) },
        localStorage: { getItem(key) {
          if (saved === 'blocked') throw new Error('Storage disabled');
          return key === 'ws-theme' ? saved : null;
        } },
        document: {
          documentElement: { setAttribute: (key, value) => { attrs[key] = value; } },
          querySelector: () => ({ setAttribute: (_, value) => { attrs.chrome = value; } }),
        },
      });
      const expected = ['light', 'dark'].includes(saved) ? saved : 'light';
      for (const path of ['/', '/wieman-os']) {
        applyPageTheme(path);
        assert.equal(attrs['data-theme'], expected);
        assert.equal(attrs.chrome, expected === 'dark' ? '#000000' : '#ffffff');
      }
      applyPageTheme('/content');
      assert.equal(attrs['data-theme-key'], 'ws-content-theme');
      assert.equal(attrs['data-theme'], 'dark');
    }
  }
});
