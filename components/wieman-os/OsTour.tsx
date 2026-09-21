"use client";

import SectionHead from "../SectionHead";
import Reveal from "../Reveal";
import ScrambleText from "../ScrambleText";
import BlueprintGrid from "../BlueprintGrid";
import OsProductPreview, { type OsPreviewVariant } from "./OsProductPreview";

const SECTION_MASK =
  "linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)";

interface Tile {
  id: string;
  name: string;
  desc: string;
  preview: OsPreviewVariant;
}

const TILES: Tile[] = [
  {
    id: "01",
    name: "Overview",
    desc: "Review a daily brief and the items needing your attention, using the accounts you connect.",
    preview: "brief",
  },
  {
    id: "02",
    name: "Todos",
    desc: "Keep a task queue with priorities and dates. Connected email triage can suggest actions for you to review.",
    preview: "todos",
  },
  {
    id: "03",
    name: "Revenue",
    desc: "Connect Stripe with a restricted key for USD-only balances, recurring revenue, and open invoices. Reporting limits apply; incomplete reports are withheld.",
    preview: "revenue",
  },
  {
    id: "04",
    name: "Systems",
    desc: "Add your supported sites and hosting accounts to inspect uptime, deployments, and configuration checks.",
    preview: "systems",
  },
];

const MORE = "ALSO IN THE CONSOLE — CLIENT PIPELINE · CONNECTED CALENDAR · COMMAND PALETTE";

/** Module previews, framed as portrait crops in the existing visual style. */
export default function OsTour() {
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
          index="02"
          label="The console"
          title="Follow-ups, money, and work in view."
          maxTitle={820}
        />

        <div className="os-tour-grid">
          {TILES.map((t, i) => (
            <Reveal key={t.id} delay={i * 0.09}>
              <div className="os-frame os-frame--chip" style={{ aspectRatio: "9 / 13.2" }}>
                <OsProductPreview variant={t.preview} />
              </div>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 12,
                  marginTop: 22,
                  marginBottom: 10,
                }}
              >
                <span
                  style={{
                    fontFamily: "var(--font-mono), monospace",
                    fontSize: 12,
                    letterSpacing: "0.18em",
                    color: "var(--text-muted)",
                  }}
                >
                  <ScrambleText text={t.id} />
                </span>
                <h3 className="wd-title" style={{ fontFamily: "var(--font-display), sans-serif" }}>
                  <ScrambleText text={t.name} />
                </h3>
              </div>
              <p
                style={{
                  fontFamily: "var(--font-display), sans-serif",
                  fontSize: 15,
                  lineHeight: 1.6,
                  color: "rgba(var(--ink-rgb), 0.72)",
                  maxWidth: 300,
                }}
              >
                {t.desc}
              </p>
            </Reveal>
          ))}
        </div>

        <Reveal>
          <p
            style={{
              fontFamily: "var(--font-mono), monospace",
              fontSize: 11,
              letterSpacing: "0.14em",
              color: "var(--text-eyebrow)",
              marginTop: "clamp(40px, 6vh, 56px)",
              paddingTop: 22,
              borderTop: "1px solid var(--border-soft)",
            }}
          >
            <ScrambleText text={MORE} />
          </p>
        </Reveal>
      </div>
    </section>
  );
}
