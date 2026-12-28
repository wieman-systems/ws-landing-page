import test from "node:test";
import assert from "node:assert/strict";
import { createAnalytics } from "../lib/posthog.mjs";

const host = "https://us.i.posthog.com";
const privateData = "https://example.org/private?token=secret&email=jane@example.org";
function nestedTarget(action) {
  return {
    closest(selector) {
      assert.equal(selector, "a[data-cta],button[data-cta]");
      return {
        textContent: privateData,
        href: privateData,
        getAttribute(name) {
          assert.equal(name, "data-cta");
          return action;
        },
      };
    },
  };
}

test("missing key and untrusted hosts disable tracking", () => {
  for (const key of [undefined, "", "  "]) assert.equal(createAnalytics(key, host), undefined);
  for (const url of [host + ".example.org", host + "/?token=x", "http://us.i.posthog.com"])
    assert.equal(createAnalytics("mock", url), undefined);
});

test("navigation and nested CTA clicks only send fixed labels", (t) => {
  const calls = [];
  t.mock.method(globalThis, "fetch", async (url, options) => calls.push({ url, options }));
  const tracker = createAnalytics("mock", host + "/");
  tracker.view("/");
  tracker.view("/");
  tracker.view("/wieman-os");
  tracker.click("/wieman-os", nestedTarget("os_buy"));
  for (const path of ["/wieman-os/buy", "/wieman-os/onboarding", "/wieman-os/recover",
    "/wieman-os/apply", "/about/private", "/?token=x", privateData, "__proto__"]) {
    tracker.view(path);
    tracker.click(path, nestedTarget("os_buy"));
  }
  tracker.view("/wieman-os");
  tracker.click("/", nestedTarget(privateData));
  tracker.click("/", { value: privateData });
  tracker.click("/", { closest: () => null });
  createAnalytics("mock").view("/about");

  const events = calls.map(({ url, options }) => {
    assert.equal(url, host + "/capture/");
    assert.equal(options.method, "POST");
    assert.equal(options.credentials, "omit");
    assert.equal(options.referrerPolicy, "no-referrer");
    assert.equal(options.redirect, "error");
    assert.equal(options.keepalive, true);
    return JSON.parse(options.body);
  });
  assert.equal(events.length, 5);
  const id = events[0].properties.distinct_id;
  assert.match(id, /^[a-f0-9-]{36}$/);
  assert.notEqual(events[4].properties.distinct_id, id);
  assert.deepEqual(events.slice(0, 4), [
    ["home"], ["wieman_os"], ["wieman_os", "os_buy"], ["wieman_os"],
  ].map(([page, cta]) => ({
    api_key: "mock",
    event: cta ? "cta_clicked" : "$pageview",
    properties: {
      distinct_id: id, $process_person_profile: false, $geoip_disable: true,
      $ip: "0.0.0.0", page, ...(cta ? { cta } : {}),
    },
  })));
});

test("blocked requests and rejected fetches do not interrupt clicks", async (t) => {
  const fetchMock = t.mock.method(globalThis, "fetch", () => { throw Error("blocked"); });
  const tracker = createAnalytics("mock");
  tracker.view("/");
  fetchMock.mock.mockImplementation(async () => { throw Error("offline"); });
  tracker.click("/", nestedTarget("hero_book"));
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fetchMock.mock.callCount(), 2);
});
