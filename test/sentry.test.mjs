import test from "node:test";
import assert from "node:assert/strict";
import { beforeSend, listen, monitor } from "../lib/sentry.mjs";

const dsn = "https://example@o1.ingest.us.sentry.io/1";
const privateText = "Jane Doe jane@example.org 405-555-0101 https://example.org/?token=private";

test("scrubbing rebuilds the entire event and drops unreadable errors", () => {
  const event = {
    source: "server", route: privateText, path: "/api/contact?" + privateText,
    error: { name: privateText, message: privateText, stack: privateText },
    user: { email: privateText }, request: { headers: { Authorization: privateText, Cookie: privateText } },
    extra: { [privateText]: [{ transcript: privateText }] },
    breadcrumbs: [{ data: privateText }], contexts: { token: privateText },
  };
  event.cycle = event;
  assert.deepEqual(beforeSend(event), {
    platform: "javascript", level: "error", tags: { source: "server", kind: "request" },
    exception: { values: [{ type: "Error", value: "server request error" }] },
    fingerprint: ["server", "request", "Error"],
  });
  assert.equal(beforeSend({ get error() { throw Error(privateText); } }), null);
});

test("only sanitized error envelopes reach the mocked HTTP transport", async (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => {
    calls.push({ url, options });
    return new Response();
  });
  const error = new TypeError(privateText);
  await monitor(dsn)(error, "server", "route", "/api/commerce/checkout");
  const listeners = {};
  listen(dsn, { addEventListener(name, fn) { listeners[name] = fn; } });
  listeners.error({ error });
  listeners.unhandledrejection({ reason: error });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(calls.length, 3);
  const groups = calls.map(({ url, options }) => {
    assert.equal(new URL(url).pathname, "/api/1/envelope/");
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.equal(options.redirect, "error");
    assert.doesNotMatch(options.body, /Jane|example\.org|405|private|token|transcript/);
    const [, item, event] = options.body.split("\n").map(line => JSON.parse(line));
    assert.equal(item.type, "event");
    return event.fingerprint;
  });
  assert.deepEqual(groups, [
    ["server", "route", "TypeError", "checkout"], ["browser", "uncaught", "TypeError"],
    ["browser", "rejection", "TypeError"],
  ]);
  assert.equal(error.message, privateText);
});

test("missing or invalid DSNs and scrub failures never send, transport failures resolve", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => { throw Error("offline"); });
  const target = { addEventListener: t.mock.fn(() => { throw Error("blocked"); }) };
  listen(undefined, target);
  assert.equal(target.addEventListener.mock.callCount(), 0);
  listen(dsn, target);
  for (const value of [undefined, "", "bad", dsn + "?query"]) await monitor(value)(Error());
  await monitor(dsn)({ get name() { throw Error(); } });
  assert.equal(fetch.mock.callCount(), 0);
  await monitor(dsn)(Error(), "server");
  assert.equal(fetch.mock.callCount(), 1);
});
