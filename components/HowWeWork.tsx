import SectionHead from "./SectionHead";
import Plus from "./Plus";
import Reveal from "./Reveal";
import ScrambleText from "./ScrambleText";
import BlueprintGrid from "./BlueprintGrid";

const SECTION_MASK =
  "linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)";

const steps = [
  {
    id: "01",
    title: "Install",
    desc: "Set up the software in your Vercel and Supabase accounts. Follow the guided steps yourself or choose assisted setup.",
  },
  {
    id: "02",
    title: "Connect",
    desc: "Start with the built-in client pipeline and task list. Connect Gmail, Google Calendar, or Stripe when you need them.",
  },
  {
    id: "03",
    title: "Review",
    desc: "Ask the optional AI copilot about your work. Review its answers and confirm sensitive actions like creating an invoice.",
  },
];

export default function HowWeWork() {
  return (
    <section
      style={{
        position: "relative",
        background: "var(--surface-2)",
        borderTop: "1px solid var(--fg)",
        overflow: "hidden",
      }}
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
          index="01"
          label="Setup"
          title="Run Wieman OS in your own accounts."
        />
        <p
          style={{
            fontFamily: "var(--font-display), sans-serif",
            fontSize: "clamp(16px, 1.4vw, 19px)",
            lineHeight: 1.6,
            color: "rgba(var(--ink-rgb), 0.72)",
            maxWidth: 560,
            marginTop: -28,
            marginBottom: "clamp(48px, 7vh, 72px)",
          }}
        >
          A one-time purchase includes the licensed software. You pay your
          providers separately for hosting, database services, and AI usage.
        </p>
        <div className="proc-grid">
          {steps.map((s, i) => (
            <Reveal className="proc-step" key={s.id} delay={i * 0.09}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 12,
                  marginBottom: 22,
                }}
              >
                <ScrambleText
                  text={s.id}
                  style={{
                    fontFamily: "var(--font-mono), monospace",
                    fontWeight: 700,
                    fontSize: 13,
                    letterSpacing: "0.12em",
                  }}
                />
                <span
                  style={{
                    flex: 1,
                    height: 1,
                    background: "var(--fg)",
                    opacity: 0.18,
                  }}
                />
                <Plus size={11} opacity={0.4} />
              </div>
              <h3
                style={{
                  fontFamily: "var(--font-display), sans-serif",
                  fontWeight: 700,
                  fontSize: "clamp(24px, 2.4vw, 30px)",
                  letterSpacing: "-0.02em",
                  marginBottom: 14,
                }}
              >
                <ScrambleText text={s.title} />
              </h3>
              <p
                style={{
                  fontFamily: "var(--font-display), sans-serif",
                  fontSize: 16,
                  lineHeight: 1.6,
                  color: "rgba(var(--ink-rgb), 0.72)",
                  maxWidth: 320,
                }}
              >
                {s.desc}
              </p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}
