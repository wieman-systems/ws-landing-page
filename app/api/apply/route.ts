import { NextRequest, NextResponse } from "next/server";
import { WIEMAN_OS_TIERS, normalizeWiemanOsTierId } from "@/lib/product";

// Where optional setup inquiries are delivered. Overridable via env
// without a code change — same recipient as the contact form.
const TO = process.env.CONTACT_TO || "caleb@wiemansystems.com";
// Until wiemansystems.com is verified in Resend, the shared sender works.
const FROM = process.env.CONTACT_FROM || "Wieman Systems <onboarding@resend.dev>";

const escapeHtml = (s: string) =>
  s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");

// This endpoint relays mail on our Resend-verified domain, so it must not be an
// open relay: reject genuine cross-site POSTs and throttle floods before we ever
// call Resend (protects the inbox and the shared daily/monthly send quota).
const ALLOWED_ORIGINS = ["https://wiemansystems.com", "https://www.wiemansystems.com"];
// THIS project's own preview/branch deploys. Vercel preview URLs for the Wieman
// Systems team end in the team slug — ws-landing-page-<hash>-wieman-systems
// .vercel.app — so we require that suffix. Anything wider would let arbitrary
// *.vercel.app projects (first-come, globally unique subdomains) POST here
// cross-origin on our Resend quota.
const PREVIEW_ORIGIN = /^https:\/\/ws-landing-page(-[a-z0-9-]+)?-wieman-systems\.vercel\.app$/;
function originAllowed(o: string | null): boolean {
  // Require an Origin on the allowlist: our own domains or THIS project's own
  // preview deploys. The form always sends a same-origin Origin on POST; a
  // missing or third-party Origin (a bare curl relay, or an attacker page on
  // some other *.vercel.app) is rejected before we ever call Resend.
  return !!o && (ALLOWED_ORIGINS.includes(o) || PREVIEW_ORIGIN.test(o));
}

// Best-effort in-memory rate limit: 5 sends / 10 min / IP.
//
// KNOWN LIMITATION — this counter lives in the module scope of ONE warm serverless
// instance. Vercel runs many concurrently and recycles cold ones, so the effective
// ceiling is 5 sends per 10 min per IP *per instance*, not per IP. Parallel
// requests, or simply waiting out a cold start, each get a fresh budget. Treat it
// as friction against casual abuse, NOT as a spend control on the Resend quota.
//
// Fixing it properly needs a request-shared store (Vercel KV / Upstash Redis /
// Supabase). This project has none — its only env vars are RESEND_API_KEY and
// CONTACT_FROM — so adding one is a new dependency + cost decision, deliberately
// not taken here. Residual risk is documented in SECURITY.md ("Known limitations").
const HITS = new Map<string, number[]>();
function rateLimited(ip: string): boolean {
  const now = Date.now();
  const win = 6e5;
  const arr = (HITS.get(ip) || []).filter((t) => now - t < win);
  arr.push(now);
  HITS.set(ip, arr);
  if (HITS.size > 5000) HITS.clear();
  return arr.length > 5;
}

export async function POST(req: NextRequest) {
  // CSRF/origin guard — reject genuine cross-site POSTs.
  if (!originAllowed(req.headers.get("origin"))) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const ip = (req.headers.get("x-forwarded-for") || "").split(",")[0].trim() || "unknown";
  if (rateLimited(ip)) {
    return NextResponse.json(
      { error: "Too many requests — please try again in a few minutes." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed: unknown = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }

  const name = String(body.name ?? "").trim();
  const email = String(body.email ?? "").trim();
  const company = String(body.company ?? "").trim();
  const runs = String(body.runs ?? "").trim();
  const tierId = normalizeWiemanOsTierId(body.tier);
  const tier = WIEMAN_OS_TIERS.find((candidate) => candidate.id === tierId)?.name;
  const notes = String(body.notes ?? "").trim();
  const honeypot = String(body.company_website ?? "").trim();

  if (honeypot) return NextResponse.json(
    { ok: false, code: "autofill", error: "Check autofill and try again." }, { status: 422 }
  );
  const requestId = typeof body.requestId === "string" &&
    /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/i.test(body.requestId)
      ? body.requestId : crypto.randomUUID();

  if (!name || !/^\S+@\S+\.\S+$/.test(email)) {
    return NextResponse.json(
      { error: "Please provide your name and a valid email." },
      { status: 422 }
    );
  }
  if (!tier) {
    return NextResponse.json(
      { error: "Please choose a setup option." },
      { status: 422 }
    );
  }

  // Length caps at the trust boundary — keep subjects sane and the inbox tidy.
  if (
    name.length > 120 ||
    email.length > 254 ||
    company.length > 120 ||
    runs.length > 5000 ||
    notes.length > 5000
  ) {
    return NextResponse.json(
      { error: "One or more fields are too long." },
      { status: 422 }
    );
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.error("RESEND_API_KEY is not set — cannot send setup inquiry.");
    return NextResponse.json(
      { error: "Email isn't configured yet. Please email us directly." },
      { status: 503 }
    );
  }

  const subject = `Wieman OS setup question — ${name}${company ? ` (${company})` : ""} — ${tier}`;
  const html = `
    <div style="font-family:system-ui,-apple-system,sans-serif;font-size:15px;line-height:1.6;color:#111">
      <h2 style="margin:0 0 18px;font-size:18px;font-weight:700">New Wieman OS setup inquiry</h2>
      <p style="margin:0 0 8px"><strong>Name:</strong> ${escapeHtml(name)}</p>
      <p style="margin:0 0 8px"><strong>Email:</strong> <a href="mailto:${escapeHtml(email)}">${escapeHtml(email)}</a></p>
      ${company ? `<p style="margin:0 0 8px"><strong>Company:</strong> ${escapeHtml(company)}</p>` : ""}
      <p style="margin:0 0 8px"><strong>Tier:</strong> ${escapeHtml(tier)}</p>
      ${runs ? `<p style="margin:16px 0 0"><strong>What they run today:</strong><br>${escapeHtml(runs).replace(/\n/g, "<br>")}</p>` : ""}
      ${notes ? `<p style="margin:16px 0 0"><strong>Anything else:</strong><br>${escapeHtml(notes).replace(/\n/g, "<br>")}</p>` : ""}
      <hr style="border:none;border-top:1px solid #eee;margin:22px 0" />
      <p style="color:#888;font-size:13px;margin:0">Sent from the wiemansystems.com/wieman-os/apply form.</p>
    </div>`;
  const text = `New Wieman OS setup inquiry

Name: ${name}
Email: ${email}${company ? `\nCompany: ${company}` : ""}
Tier: ${tier}${runs ? `\n\nWhat they run today:\n${runs}` : ""}${notes ? `\n\nAnything else:\n${notes}` : ""}

— wiemansystems.com/wieman-os/apply`;

  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST", redirect: "error", signal: AbortSignal.timeout(10000),
      headers: {
        "Idempotency-Key": "apply-" + requestId,
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: FROM,
        to: [TO],
        reply_to: email,
        subject,
        html,
        text,
      }),
    });

    const receipt = res.ok && !res.redirected ? await res.json().catch(() => null) : null;
    if (!res.ok || typeof receipt?.id !== "string" || !receipt.id.trim()) {
      console.error("apply_delivery_rejected", res.status, requestId);
      return NextResponse.json(
        { error: "Could not send your question. Please email us directly." },
        { status: 502 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch {
    console.error("setup_delivery_unavailable", requestId);
    return NextResponse.json(
      { error: "Could not send your question. Please email us directly." },
      { status: 502 }
    );
  }
}
