"use client";

import SectionHead from "../SectionHead";
import Reveal from "../Reveal";
import ScrambleText from "../ScrambleText";
import BlueprintGrid from "../BlueprintGrid";
import OsProductPreview from "./OsProductPreview";

const SECTION_MASK =
  "linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)";

const BEATS = [
  {
    id: "01",
    title: "Bring the records into the conversation",
    body: "Ask about unpaid invoices or today's commitments. The copilot can look up your connected accounts and show relevant records alongside its answer, so you can check the details.",
  },
  {
    id: "02",
    title: "Review the next step",
    body: "Use the conversation to prepare a draft or organize a task. Sensitive actions, such as creating an invoice, ask for your confirmation. Available tools depend on the accounts and permissions you connect.",
  },
  {
    id: "03",
    title: "Choose your model and budget",
    body: "Connect your own Anthropic API account for the copilot. AI usage is metered by your provider; you choose the model and manage its budget. Review the answer before you act on it.",
  },
];

// User-facing workflows; these are not provider API names or guaranteed actions.
const TOOLS = [
  "REVENUE SNAPSHOT",
  "OPEN INVOICES",
  "CLIENT PIPELINE",
  "TODAY'S CALENDAR",
  "INBOX LOOKUP",
  "EMAIL DRAFT",
  "TODO QUEUE",
  "SYSTEM STATUS",
];

/**
 * The Intelligence — the page's centerpiece, on the inverted surface. Copy
 * beats + a wall of tool chips that decode into view, beside a clearly
 * labeled fictional conversation and example invoice records.
 */
export default function OsIntelligence() {
  return (
    <section
      style={{
        position: "relative",
        borderTop: "1px solid var(--bg-inverse)",
        overflow: "hidden",
        background: "var(--bg-inverse)",
        color: "var(--fg-inverse)",
      }}
    >
      <BlueprintGrid
        tone="inverse"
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
          padding: "clamp(72px, 11vh, 128px) var(--gutter)",
        }}
      >
        <SectionHead
          index="03"
          label="The Intelligence"
          title="Ask about the work. See the context."
          maxTitle={900}
          dark
        />

        <div className="os-intel-grid">
          <div>
            {BEATS.map((b, i) => (
              <Reveal key={b.id} delay={i * 0.06}>
                <div
                  style={{
                    borderTop: "1px solid rgba(var(--ink-inverse-rgb), 0.16)",
                    padding: "clamp(24px, 3.4vh, 34px) 0",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "baseline",
                      gap: 14,
                      marginBottom: 12,
                    }}
                  >
                    <span
                      style={{
                        fontFamily: "var(--font-mono), monospace",
                        fontSize: 12,
                        letterSpacing: "0.18em",
                        color: "rgba(var(--ink-inverse-rgb), 0.6)",
                      }}
                    >
                      <ScrambleText text={b.id} />
                    </span>
                    <h3
                      style={{
                        fontFamily: "var(--font-display), sans-serif",
                        fontWeight: 700,
                        fontSize: "clamp(19px, 2vw, 24px)",
                        letterSpacing: "-0.02em",
                        color: "var(--fg-inverse)",
                      }}
                    >
                      {b.title}
                    </h3>
                  </div>
                  <p
                    style={{
                      fontFamily: "var(--font-display), sans-serif",
                      fontSize: 16,
                      lineHeight: 1.62,
                      color: "rgba(var(--ink-inverse-rgb), 0.72)",
                      maxWidth: 560,
                    }}
                  >
                    {b.body}
                  </p>
                </div>
              </Reveal>
            ))}

            {/* Tool wall */}
            <Reveal delay={0.1}>
              <div
                style={{
                  borderTop: "1px solid rgba(var(--ink-inverse-rgb), 0.16)",
                  paddingTop: "clamp(24px, 3.4vh, 34px)",
                }}
              >
                <div
                  className="eyebrow"
                  style={{
                    fontFamily: "var(--font-mono), monospace",
                    color: "rgba(var(--ink-inverse-rgb), 0.62)",
                    marginBottom: 18,
                  }}
                >
                  <ScrambleText text="WORK WITH YOUR CONNECTED TOOLS" />
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                  {TOOLS.map((t) => (
                    <span key={t} className="os-chip">
                      <ScrambleText text={t} />
                    </span>
                  ))}
                </div>
              </div>
            </Reveal>
          </div>

          {/* Authored illustration; no real conversation or account data. */}
          <Reveal delay={0.09}>
            <div className="os-frame" style={{ aspectRatio: "9 / 16", borderColor: "var(--fg-inverse)", boxShadow: "8px 8px 0 rgba(var(--ink-inverse-rgb), 0.35)" }}>
              <OsProductPreview variant="intelligence" />
            </div>
            <p
              style={{
                fontFamily: "var(--font-mono), monospace",
                fontSize: 12,
                lineHeight: 1.7,
                letterSpacing: "0.02em",
                color: "rgba(var(--ink-inverse-rgb), 0.6)",
                maxWidth: 480,
                marginTop: 18,
              }}
            >
              ILLUSTRATIVE CONVERSATION WITH SYNTHETIC DATA AND A SAMPLE
              REPLY. NO CUSTOMER RECORDS OR LIVE AI REQUESTS ARE USED HERE.
            </p>
          </Reveal>
        </div>
      </div>
    </section>
  );
}
