"use client";

import SectionHead from "../SectionHead";
import Reveal from "../Reveal";
import ScrambleText from "../ScrambleText";
import BlueprintGrid from "../BlueprintGrid";
import MagneticLink from "../MagneticLink";

const SECTION_MASK =
  "linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)";

const STEPS = [
  {
    id: "01",
    title: "Explore the demo",
    body: "Open a browser preview with example clients, invoices, and tasks. No card or account connection is needed to explore the console.",
  },
  {
    id: "02",
    title: "Try a daily workflow",
    body: "Look through open invoices, find a client to follow up with, and organize the next task. Demo conversations use sample responses so you can see how the workflow feels.",
  },
  {
    id: "03",
    title: "Make it yours",
    body: "Choose Self-serve or Assisted setup. Install your copy in your own hosting accounts, connect your tools, and begin with your real business data.",
  },
];

interface OsTrialProps {
  trialUrl: string;
}

/** A synthetic-data demo followed by a separate customer-owned installation. */
export default function OsTrial({ trialUrl }: OsTrialProps) {
  return (
    <section
      style={{ position: "relative", borderTop: "1px solid var(--fg)", overflow: "hidden" }}
    >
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
          padding: "clamp(72px, 11vh, 128px) var(--gutter)",
        }}
      >
        <SectionHead
          index="05"
          label="Explore before you buy"
          title="See how your day could fit together."
          maxTitle={760}
        />

        <div className="proc-grid">
          {STEPS.map((s, i) => (
            <Reveal className="proc-step" key={s.id} delay={i * 0.09}>
              <div
                style={{
                  fontFamily: "var(--font-mono), monospace",
                  fontSize: 12,
                  letterSpacing: "0.18em",
                  color: "var(--text-muted)",
                  marginBottom: 24,
                }}
              >
                <ScrambleText text={s.id} />
              </div>
              <h3
                className="wd-title"
                style={{ marginBottom: 16, fontFamily: "var(--font-display), sans-serif" }}
              >
                <ScrambleText text={s.title} />
              </h3>
              <p
                style={{
                  fontFamily: "var(--font-display), sans-serif",
                  fontSize: 16,
                  lineHeight: 1.62,
                  color: "rgba(var(--ink-rgb), 0.72)",
                  maxWidth: 340,
                }}
              >
                {s.body}
              </p>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.12}>
          <div
            style={{
              display: "flex",
              alignItems: "center",
              gap: "clamp(18px, 3vw, 30px)",
              flexWrap: "wrap",
              marginTop: "clamp(44px, 7vh, 64px)",
            }}
          >
            <MagneticLink variant="solid-dark" href={trialUrl} style={{ letterSpacing: "0.16em" }}>
              Explore the demo
              <span style={{ fontSize: 16, lineHeight: 1 }}>&rarr;</span>
            </MagneticLink>
            <span
              style={{
                fontFamily: "var(--font-mono), monospace",
                fontSize: 11,
                letterSpacing: "0.14em",
                color: "var(--text-eyebrow)",
              }}
            >
              <ScrambleText text="NO CARD · EXAMPLE DATA · SAMPLE RESPONSES" />
            </span>
          </div>
        </Reveal>
      </div>
    </section>
  );
}
