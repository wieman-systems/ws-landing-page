import { createHash, timingSafeEqual } from 'node:crypto';

const hexDigest = /^[a-f0-9]{64}$/;
const maxLeaseMs = 2 * 60 * 60 * 1000;
const headers = {
  'Content-Type': 'application/json', 'Cache-Control': 'no-store',
  'Referrer-Policy': 'no-referrer', 'X-Robots-Tag': 'noindex, nofollow',
  'X-Content-Type-Options': 'nosniff',
};
const reply = (value, status) => new Response(JSON.stringify(value), { status, headers });

// Next's Node adapter represents an empty POST with a non-null body stream.
// Require actual EOF, not null identity, without letting an operator request
// leave the function waiting on a body or cancellation indefinitely.
async function emptyBody(body) {
  if (body === null) return true;
  let reader, timer, expired = false;
  const cancel = () => { try { Promise.resolve(reader?.cancel()).catch(() => {}); } catch { /* best effort */ } };
  try {
    reader = body.getReader();
    return await Promise.race([
      (async () => {
        // Empty chunks are legal; an endless stream of them is not a probe.
        for (let reads = 0; reads < 32; reads++) {
          const part = await reader.read();
          if (expired) return false;
          if (part.done) return true;
          if (part.value.byteLength !== 0) return false;
        }
        return false;
      })(),
      new Promise(resolve => { timer = setTimeout(() => { expired = true; cancel(); resolve(false); }, 1000); }),
    ]);
  } catch { return false; }
  finally {
    clearTimeout(timer); cancel();
    try { reader?.releaseLock(); } catch { /* a stalled read may still hold it */ }
  }
}

// A separate, short-lived operator credential. Never accepts purchase cookies,
// query-string tokens, Stripe keys, or the public checkout test credential.
export function preflightAuthorized({ authorization, env, now = Date.now() }) {
  const digest = env.OS_PREFLIGHT_TOKEN_HASH || '';
  const token = /^Bearer ([a-f0-9]{64})$/.exec(authorization || '')?.[1];
  const start = Date.parse(env.OS_PREFLIGHT_STARTED_AT || '');
  const expiry = Date.parse(env.OS_PREFLIGHT_EXPIRES_AT || '');
  if (!token || !hexDigest.test(digest) || !Number.isFinite(now) ||
      !Number.isFinite(start) || !Number.isFinite(expiry) ||
      start > now || expiry <= now || expiry <= start || expiry - start > maxLeaseMs) return false;
  return timingSafeEqual(createHash('sha256').update(token).digest(), Buffer.from(digest, 'hex'));
}

export function createPreflightHandler({ env, run, now = Date.now }) {
  let cached, pending;
  return async request => {
    let timestamp = now();
    if (request.method !== 'POST' || new URL(request.url).search ||
        !preflightAuthorized({ authorization: request.headers.get('authorization'), env, now: timestamp })) {
      return reply({ error: 'Not found.' }, 404);
    }
    // The trusted operator derives this digest from the original encrypted
    // signing-secret record. Do not return either hash or secret to the client.
    const expectedWebhookSecretHash = request.headers.get('x-wieman-webhook-hash') ?? undefined;
    if ((expectedWebhookSecretHash !== undefined && !hexDigest.test(expectedWebhookSecretHash)) || !await emptyBody(request.body)) return reply({ error: 'Invalid probe.' }, 400);
    // Body validation can wait up to one second. Do not start provider reads if
    // the lease expired during that wait, even if an old cached result exists.
    timestamp = now();
    if (!preflightAuthorized({ authorization: request.headers.get('authorization'), env, now: timestamp })) return reply({ error: 'Not found.' }, 404);
    if (env.VERCEL_ENV !== 'production') return reply({ error: 'Unavailable.' }, 503);
    try {
      if (!cached || cached.hash !== expectedWebhookSecretHash || timestamp - cached.at >= 60000) {
        if (pending) return reply({ error: 'Probe already running.' }, 429);
        pending = run({ env, expectedWebhookSecretHash });
        try { cached = { hash: expectedWebhookSecretHash, at: timestamp, result: await pending }; }
        finally { pending = undefined; }
      }
      const revision = /^[a-f0-9]{40}$/.test(env.VERCEL_GIT_COMMIT_SHA || '') ? env.VERCEL_GIT_COMMIT_SHA : null;
      return reply({ revision, production: true, checkedAt: new Date(cached.at).toISOString(), checks: cached.result }, 200);
    } catch {
      return reply({ error: 'Probe unavailable.' }, 503);
    }
  };
}
