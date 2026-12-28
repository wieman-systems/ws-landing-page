// Equivalent to sendDefaultPii: false. Use only Sentry's envelope and transport
// primitives. No global SDK integrations, request collection or session tracking.
const types = new Set(["TypeError", "RangeError", "ReferenceError", "SyntaxError", "URIError", "EvalError"]);
const routes = new Set(["render", "route", "action", "proxy", "middleware"]);
const areas = new Map([
  ["/api/apply", "application"], ["/api/contact", "contact"],
  ["/api/commerce/checkout", "checkout"], ["/api/commerce/checkout/reset", "reset"],
  ["/api/commerce/download", "download"], ["/api/commerce/order", "order"],
  ["/api/commerce/preflight", "preflight"], ["/api/commerce/recovery", "recovery"],
  ["/api/commerce/webhook", "webhook"],
]);

// Rebuild from fixed labels. Never forward even partially scrubbed input,
// including arbitrary keys, error messages, stacks, request data or breadcrumbs.
export function beforeSend(event) {
  try {
    const name = event.error?.name;
    const type = types.has(name) ? name : "Error";
    const source = event.source === "server" ? "server" : "browser";
    const route = event.route;
    const kind = source === "server"
      ? (routes.has(route) ? route : "request")
      : (route === "rejection" ? "rejection" : "uncaught");
    const area = source === "server" && areas.get(event.path);
    return {
      platform: "javascript",
      level: "error",
      tags: area ? { source, kind, area } : { source, kind },
      exception: { values: [{ type, value: source + " " + kind + " error" }] },
      fingerprint: area ? [source, kind, type, area] : [source, kind, type],
    };
  } catch {
    return null;
  }
}

async function connect(dsn) {
  const { createTransport, createEventEnvelope, makeDsn, getEnvelopeEndpointWithUrlEncodedAuth, uuid4 } =
    await import("@sentry/core");
  const parsed = makeDsn(dsn);
  if (!parsed) return;
  const url = getEnvelopeEndpointWithUrlEncodedAuth(parsed);
  const transport = createTransport({ url, bufferSize: 8, recordDroppedEvent() {} }, async ({ body }) => {
    const response = await fetch(url, {
      method: "POST", body, credentials: "omit", redirect: "error",
      referrerPolicy: "no-referrer", signal: AbortSignal.timeout(1000),
    });
    return {
      statusCode: response.status,
      headers: {
        "x-sentry-rate-limits": response.headers.get("x-sentry-rate-limits"),
        "retry-after": response.headers.get("retry-after"),
      },
    };
  });
  return (event) => transport.send(createEventEnvelope({
    ...event, event_id: uuid4(), timestamp: Date.now() / 1000,
  }));
}

export function monitor(dsn) {
  let pending;
  return async (error, source, route, path) => {
    try {
      if (!dsn || !/^https:\/\/[a-zA-Z0-9]+@[a-zA-Z0-9-]+\.ingest\.us\.sentry\.io\/\d+$/.test(dsn)) return;
      const event = beforeSend({ error, source, route, path });
      if (!event) return;
      pending ??= connect(dsn);
      const send = await pending;
      await send?.(event);
    } catch {
      // Never replace the application's error or log sensitive diagnostics.
    }
  };
}

export function listen(dsn, target) {
  if (!dsn) return;
  try {
    const report = monitor(dsn);
    target.addEventListener("error", (event) => { void report(event.error, "browser", "uncaught"); });
    target.addEventListener("unhandledrejection", (event) => { void report(event.reason, "browser", "rejection"); });
  } catch {
    // Browser instrumentation is optional.
  }
}
