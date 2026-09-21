"use client";

import { useRef, useState } from "react";
import SectionHead from "../SectionHead";
import Reveal from "../Reveal";
import BlueprintGrid from "../BlueprintGrid";
import CaliperGauge from "../faq/CaliperGauge";

const SECTION_MASK =
  "linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)";

const faqs = [
  {
    q: "Who is Wieman OS built for?",
    a: "A solo founder running a service business: an agency, software studio, or automation practice with clients and work to track. Each business gets its own private console. The current version is for one operator; it does not include individual team logins or team permission roles.",
  },
  {
    q: "What can it connect to?",
    a: "Start with the built-in client pipeline and todos. Connect Google for Gmail and Calendar, Stripe for USD-only revenue reporting, and Anthropic for the AI copilot. Stripe reporting reads up to 1,000 subscriptions and 1,000 invoices; mixed currencies or incomplete data are withheld, not converted or shown as zero. Supported hosting connections can add system status. Each connection needs your own account and permissions; provider availability and any required approvals still apply.",
  },
  {
    q: "What will it cost after I buy it?",
    a: "There is no required Wieman subscription. You pay your providers directly. Vercel Pro and Supabase Pro currently start at about $45 per month combined. AI is metered separately; its cost depends on your model and usage. Optional services, taxes, and usage overages are extra. A consumer AI subscription does not include the API usage that powers the console.",
  },
  {
    q: "What do I own?",
    a: "You receive a source package licensed for one business and perpetual use of the delivered version. It runs in your Vercel and Supabase accounts, which you control and pay for. Your purchase includes 12 months of released updates. Continued use of your copy does not require renewing with Wieman, but connected services still depend on their providers. The license does not include reselling or redistributing Wieman OS.",
  },
  {
    q: "What does setup involve?",
    a: "You create your hosting and database accounts, follow the installation guide and checks, and connect the tools you want using their setup guides. Google and Stripe connections require permissions and credentials from your own accounts. Self-serve suits someone comfortable following technical setup steps. Choose Assisted setup if you want help through those steps; either option still needs your participation in account creation and authorization.",
  },
  {
    q: "How much help is included?",
    a: "Self-serve includes 30 days of installation email support. Assisted setup includes the same product plus two 60-minute setup and walkthrough sessions, help with up to three supported integrations, and 14 days of follow-through after your setup sessions. Both include 12 months of released updates. Custom modules, migrations, ongoing account administration, and unlimited consulting are outside these offers.",
  },
  {
    q: "Can I try it before buying?",
    a: "Yes. The free browser demo uses example business data and sample responses, with no card required. It shows the console and its workflows without connecting your accounts. Your purchased installation starts with your own data and requires setup; the demo is not evidence that your connections are already configured.",
  },
  {
    q: "Where does my data go when I use the copilot?",
    a: "Your console stores data in your database and reads the services you connect. Using the copilot sends the relevant conversation and retrieved records to your selected AI provider. Keep credentials private and review AI responses before acting: they can be inaccurate or incomplete. The console asks for confirmation on sensitive actions such as creating an invoice.",
  },
];

/** Product FAQ, measured by the house caliper on desktop. */
export default function OsFaq() {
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
        <SectionHead index="07" label="FAQ" title="The fine print, out loud." />

        <div className="faq-grid">
          <div className="faq-list">
            {faqs.map((f, i) => (
              <Reveal key={f.q} delay={i * 0.05}>
                <div
                  ref={(el) => {
                    itemRefs.current[i] = el;
                  }}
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

          {/* The house caliper measures whichever question you hover. */}
          <div className="faq-aside" aria-hidden>
            <CaliperGauge activeIndex={active} itemsRef={itemRefs} count={faqs.length} />
          </div>
        </div>
      </div>
    </section>
  );
}
