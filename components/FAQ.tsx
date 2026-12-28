"use client";

import { useRef, useState } from "react";
import SectionHead from "./SectionHead";
import Reveal from "./Reveal";
import BlueprintGrid from "./BlueprintGrid";
import CaliperGauge from "./faq/CaliperGauge";

const SECTION_MASK =
  "linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)";

const faqs = [
  {
    q: "Who is Wieman OS for?",
    a: "Solo founders running a service business, including agencies, software businesses, and automation shops. Each installation is a private console for one business.",
  },
  {
    q: "What comes with the software?",
    a: "You get a licensed source package with a client pipeline and task list. You choose which supported accounts to connect. Stripe reporting covers USD only.",
  },
  {
    q: "Where does my data live?",
    a: "Your installation stores data in your own database. If you use the AI copilot, it sends relevant conversation and records to your AI provider.",
  },
  {
    q: "Can I get help installing it?",
    a: "Yes. Assisted setup includes help with installation. You still create your accounts and authorize the connections.",
  },
  {
    q: "Is there a monthly subscription?",
    a: "Wieman OS is a one-time purchase. You pay your providers separately for hosting, database services, AI usage, and any optional services.",
  },
];

export default function FAQ() {
  const [active, setActive] = useState<number | null>(null);
  const itemRefs = useRef<(HTMLElement | null)[]>([]);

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
        <SectionHead index="03" label="FAQ" title="Before you install Wieman OS." />

        <div className="faq-grid">
          <div className="faq-list">
            {faqs.map((f, i) => (
              <Reveal key={f.q} delay={i * 0.05}>
                <div
                  ref={(el) => { itemRefs.current[i] = el; }}
                  onMouseEnter={() => setActive(i)}
                  onMouseLeave={() => setActive((a) => (a === i ? null : a))}
                  style={{
                    borderTop: "1px solid rgba(var(--ink-rgb), 0.12)",
                    padding: "clamp(22px, 3vh, 30px) 0",
                  }}
                >
                  <h3
                    style={{
                      fontFamily: "var(--font-display), sans-serif",
                      fontWeight: 600,
                      fontSize: "clamp(18px, 1.9vw, 23px)",
                      letterSpacing: "-0.02em",
                      marginBottom: 12,
                      color: "var(--fg)",
                    }}
                  >
                    {f.q}
                  </h3>
                  <p
                    style={{
                      fontFamily: "var(--font-display), sans-serif",
                      fontSize: 16,
                      lineHeight: 1.62,
                      color: "rgba(var(--ink-rgb), 0.72)",
                      maxWidth: 620,
                      margin: 0,
                    }}
                  >
                    {f.a}
                  </p>
                </div>
              </Reveal>
            ))}
          </div>

          {/* Interactive caliper — measures whichever question you hover.
              Desktop-only; collapses on mobile via CSS. */}
          <div className="faq-aside" aria-hidden>
            <CaliperGauge activeIndex={active} itemsRef={itemRefs} count={faqs.length} />
          </div>
        </div>
      </div>
    </section>
  );
}
