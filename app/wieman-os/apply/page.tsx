"use client";

import { useId, useState, useSyncExternalStore } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import ClosingBlock from "@/components/ClosingBlock";
import BookModal from "@/components/BookModal";
import CustomCursor from "@/components/CustomCursor";
import BlueprintGrid from "@/components/BlueprintGrid";
import ScrambleText from "@/components/ScrambleText";
import Plus from "@/components/Plus";
import { TRIAL_URL, WIEMAN_OS_TIERS, formatUsd, normalizeWiemanOsTierId, type WiemanOsTier } from "@/lib/product";

const SECTION_MASK =
  "linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)";

type Tier = WiemanOsTier;

interface FormState {
  name: string;
  email: string;
  company: string;
  runs: string;
  tier: Tier | "";
  notes: string;
}

const subscribeToLocation = (onChange: () => void) => {
  window.addEventListener("popstate", onChange);
  return () => window.removeEventListener("popstate", onChange);
};

function tierFromLocation(): Tier {
  const id = normalizeWiemanOsTierId(new URLSearchParams(window.location.search).get("tier"));
  return WIEMAN_OS_TIERS.find((tier) => tier.id === id)?.name || "Assisted setup";
}

function Field({
  label,
  type = "text",
  textarea,
  rows = 3,
  value,
  onChange,
  placeholder,
}: {
  label: string;
  type?: string;
  textarea?: boolean;
  rows?: number;
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
}) {
  const id = useId();
  return (
    <div className="field" style={{ marginBottom: 24 }}>
      <label htmlFor={id} style={{ fontFamily: "var(--font-mono), monospace" }}>{label}</label>
      {textarea ? (
        <textarea
          id={id}
          rows={rows}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          style={{ fontFamily: "var(--font-display), sans-serif" }}
        />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          placeholder={placeholder}
          onChange={(e) => onChange(e.target.value)}
          style={{ fontFamily: "var(--font-display), sans-serif" }}
        />
      )}
    </div>
  );
}

export default function Apply() {
  const [modalOpen, setModalOpen] = useState(false);
  const onBook = () => setModalOpen(true);

  const [form, setForm] = useState<FormState>({
    name: "",
    email: "",
    company: "",
    runs: "",
    tier: "",
    notes: "",
  });
  const [sent, setSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hp, setHp] = useState(""); // honeypot

  // URL changes are external state. Keep the server snapshot stable while
  // retaining old Install/Guided/Partner links as current setup intents.
  const suggestedTier = useSyncExternalStore(subscribeToLocation, tierFromLocation, () => "Assisted setup" as Tier);
  const selectedTier = form.tier || suggestedTier;

  const upd = (k: keyof FormState) => (v: string) =>
    setForm((f) => ({ ...f, [k]: v }));

  const valid = form.name.trim() && /\S+@\S+\.\S+/.test(form.email);

  const submit = async () => {
    if (!valid || submitting) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, tier: selectedTier, company_website: hp }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Something went wrong. Please try again.");
      }
      setSent(true);
      window.scrollTo({ top: 0 });
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Something went wrong. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <CustomCursor hidden={modalOpen} />
      <Header onBook={onBook} />
      <main>
        <section style={{ position: "relative", overflow: "hidden" }}>
          <BlueprintGrid
            opacity={0.05}
            unit={52}
            fade={false}
            style={{ maskImage: SECTION_MASK, WebkitMaskImage: SECTION_MASK }}
          />
          <div
            className="ws-wrap"
            style={{
              position: "relative",
              zIndex: 1,
              padding: "clamp(64px, 9vh, 112px) var(--gutter) clamp(72px, 11vh, 128px)",
            }}
          >
            {sent ? (
              <div style={{ maxWidth: 560, padding: "clamp(24px, 6vh, 72px) 0" }}>
                <Plus size={22} opacity={0.6} style={{ marginBottom: 26 }} />
                <div
                  className="eyebrow"
                  style={{ fontFamily: "var(--font-mono), monospace", marginBottom: 18 }}
                >
                  <ScrambleText text="Question received" trigger="load" />
                </div>
                <h1
                  style={{
                    fontFamily: "var(--font-display), sans-serif",
                    fontWeight: 700,
                    fontSize: "clamp(30px, 4vw, 46px)",
                    letterSpacing: "-0.03em",
                    lineHeight: 1.1,
                    marginBottom: 16,
                  }}
                >
                  We&rsquo;ll be in touch.
                </h1>
                <p
                  style={{
                    fontFamily: "var(--font-display), sans-serif",
                    fontSize: 16,
                    lineHeight: 1.62,
                    color: "rgba(var(--ink-rgb), 0.72)",
                    marginBottom: 36,
                  }}
                >
                  Your question has been sent. We&rsquo;ll reply by email.
                  In the meantime, you can explore the demo.
                </p>
                <a
                  href={TRIAL_URL}
                  data-cursor
                  style={{
                    fontFamily: "var(--font-mono), monospace",
                    fontSize: 13,
                    letterSpacing: "0.04em",
                    color: "rgba(var(--ink-rgb), 0.66)",
                    textDecoration: "underline",
                    textUnderlineOffset: 4,
                  }}
                >
                  Explore the demo &rarr;
                </a>
              </div>
            ) : (
              <>
                <div
                  className="eyebrow"
                  style={{
                    fontFamily: "var(--font-mono), monospace",
                    marginBottom: 20,
                  }}
                >
                  <Plus size={12} color="var(--fg)" opacity={0.55} />
                  <ScrambleText
                    text="Wieman OS"
                    style={{ color: "var(--fg)", fontWeight: 700 }}
                  />
                  <span
                    style={{
                      width: 22,
                      height: 1,
                      background: "var(--fg)",
                      opacity: 0.35,
                      display: "inline-block",
                    }}
                  />
                  <ScrambleText text="Setup questions" />
                </div>
                <h1
                  style={{
                    fontFamily: "var(--font-display), sans-serif",
                    fontWeight: 700,
                    fontSize: "clamp(30px, 4.4vw, 52px)",
                    letterSpacing: "-0.03em",
                    lineHeight: 1.08,
                    maxWidth: 720,
                    textWrap: "balance" as never,
                  }}
                >
                  Find the setup that fits.
                </h1>
                <p
                  style={{
                    fontFamily: "var(--font-display), sans-serif",
                    fontSize: 16,
                    lineHeight: 1.62,
                    color: "rgba(var(--ink-rgb), 0.72)",
                    maxWidth: 560,
                    margin: "20px 0 0",
                  }}
                >
                  Tell us which tools you use and where you want help.
                  Self-serve is for following the setup guide at your own pace;
                  Assisted setup adds two 60-minute sessions and help with up to
                  three supported connections. This form is optional and does
                  not place an order or reserve a session.
                </p>
                <p style={{ marginTop: 18, fontFamily: "var(--font-mono), monospace", fontSize: 13 }}>
                  <Link href="/wieman-os#pricing" style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>
                    Compare the two purchase options &rarr;
                  </Link>
                </p>

                <div style={{ maxWidth: 560, marginTop: "clamp(40px, 6vh, 56px)" }}>
                  <Field
                    label="Name"
                    value={form.name}
                    onChange={upd("name")}
                    placeholder="Your name"
                  />
                  <Field
                    label="Work email"
                    type="email"
                    value={form.email}
                    onChange={upd("email")}
                    placeholder="you@company.com"
                  />
                  <Field
                    label="Company"
                    value={form.company}
                    onChange={upd("company")}
                    placeholder="Company name"
                  />
                  <Field
                    label="What do you run today?"
                    textarea
                    rows={4}
                    value={form.runs}
                    onChange={upd("runs")}
                    placeholder="Tools, spreadsheets, inboxes — how the business actually runs…"
                  />
                  <div className="field field--select" style={{ marginBottom: 24 }}>
                    <label htmlFor="setup-tier" style={{ fontFamily: "var(--font-mono), monospace" }}>
                      Which setup option?
                    </label>
                    <select
                      id="setup-tier"
                      value={selectedTier}
                      onChange={(e) => upd("tier")(e.target.value)}
                      style={{ fontFamily: "var(--font-display), sans-serif" }}
                    >
                      {WIEMAN_OS_TIERS.map((tier) => (
                        <option key={tier.name} value={tier.name}>
                          {tier.name} — {formatUsd(tier.amountCents)} one time
                        </option>
                      ))}
                    </select>
                  </div>
                  <Field
                    label="Anything else?"
                    textarea
                    value={form.notes}
                    onChange={upd("notes")}
                    placeholder="Timelines, must-haves, questions…"
                  />
                  {/* Honeypot: hidden from people, catches bots that fill every field */}
                  <input
                    type="text"
                    name="company_website"
                    tabIndex={-1}
                    autoComplete="off"
                    aria-hidden
                    value={hp}
                    onChange={(e) => setHp(e.target.value)}
                    style={{
                      position: "absolute",
                      left: "-9999px",
                      width: 1,
                      height: 1,
                      opacity: 0,
                    }}
                  />
                  <div style={{ marginTop: 32 }}>
                    <button
                      disabled={!valid || submitting}
                      onClick={submit}
                      data-cursor
                      style={{
                        width: "100%",
                        fontFamily: "var(--font-display), sans-serif",
                        fontWeight: 600,
                        fontSize: 13,
                        letterSpacing: "0.08em",
                        textTransform: "uppercase",
                        padding: "15px 24px",
                        background:
                          valid && !submitting ? "var(--fg)" : "var(--border-mid)",
                        color: valid && !submitting ? "var(--bg)" : "var(--text-muted)",
                        border: "1px solid",
                        borderColor:
                          valid && !submitting ? "var(--fg)" : "var(--border-mid)",
                        cursor: valid && !submitting ? "pointer" : "default",
                        transition: "background 80ms linear, color 80ms linear",
                      }}
                    >
                      {submitting ? "Sending…" : "Send setup question"}
                    </button>
                    {error && (
                      <p
                        style={{
                          marginTop: 14,
                          fontFamily: "var(--font-mono), monospace",
                          fontSize: 12,
                          lineHeight: 1.5,
                          color: "var(--danger)",
                        }}
                      >
                        {error}
                      </p>
                    )}
                    <p
                      style={{
                        marginTop: 18,
                        fontFamily: "var(--font-mono), monospace",
                        fontSize: 11,
                        letterSpacing: "0.14em",
                        textTransform: "uppercase",
                        color: "var(--text-eyebrow)",
                      }}
                    >
                      A question, not a purchase &middot; No credentials needed
                    </p>
                  </div>
                </div>
              </>
            )}
          </div>
        </section>

        <ClosingBlock
          onBook={onBook}
          eyebrow="Wieman OS"
          title="Bring your business into view."
          cta={{ label: "Explore the demo", href: TRIAL_URL }}
        />
      </main>
      <BookModal open={modalOpen} onClose={() => setModalOpen(false)} />
    </>
  );
}
