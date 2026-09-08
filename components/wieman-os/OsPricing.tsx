"use client";

import Link from "next/link";
import SectionHead from "../SectionHead";
import Reveal from "../Reveal";
import ScrambleText from "../ScrambleText";
import BlueprintGrid from "../BlueprintGrid";
import MagneticLink from "../MagneticLink";
import { WIEMAN_OS_TIERS, formatUsd } from "@/lib/product";
import OfferBreakdown from "../purchase/OfferBreakdown";

const SECTION_MASK =
  "linear-gradient(to bottom, transparent, #000 16%, #000 84%, transparent)";

const TIERS = WIEMAN_OS_TIERS;

interface OsPricingProps {
  trialUrl: string;
}

/** One-time licenses with a clearly scoped optional setup service. */
export default function OsPricing({ trialUrl }: OsPricingProps) {
  return (
    <section
      id="pricing"
      style={{ position: "relative", borderTop: "1px solid var(--fg)", overflow: "hidden", scrollMarginTop: 74 }}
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
          index="06"
          label="Choose your setup"
          title="Own your console. Start your way."
          maxTitle={760}
        />

        <Reveal>
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              border: "1px solid var(--fg)",
              padding: "8px 14px",
              marginBottom: "clamp(32px, 5vh, 44px)",
              fontFamily: "var(--font-mono), monospace",
              fontSize: 11,
              letterSpacing: "0.16em",
              color: "var(--fg)",
            }}
          >
            <ScrambleText text="ONE-TIME PURCHASE · YOUR HOSTING AND AI BILLED SEPARATELY" />
          </div>
        </Reveal>

        <div className="os-price-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 320px), 1fr))" }}>
          {TIERS.map((t, i) => (
            <Reveal
              key={t.name}
              delay={i * 0.09}
              className={`os-price-card${t.featured ? " os-price-card--featured" : ""}`}
            >
              {t.featured && (
                <span
                  style={{
                    position: "absolute",
                    top: -1,
                    right: 18,
                    transform: "translateY(-50%)",
                    background: "var(--fg)",
                    color: "var(--bg)",
                    fontFamily: "var(--font-mono), monospace",
                    fontSize: 10,
                    letterSpacing: "0.18em",
                    padding: "5px 10px",
                  }}
                >
                  GUIDED SETUP OPTION
                </span>
              )}
              <h3 className="wd-title" style={{ fontFamily: "var(--font-display), sans-serif" }}>
                <ScrambleText text={t.name} />
              </h3>
              <p
                style={{
                  fontFamily: "var(--font-mono), monospace",
                  fontSize: 12,
                  letterSpacing: "0.04em",
                  color: "var(--text-muted)",
                  margin: "10px 0 26px",
                }}
              >
                {t.tagline}
              </p>
              <div
                style={{
                  display: "flex",
                  alignItems: "baseline",
                  gap: 8,
                  fontVariantNumeric: "tabular-nums",
                }}
              >
                <span
                  style={{
                    fontFamily: "var(--font-display), sans-serif",
                    fontWeight: 700,
                    fontSize: "clamp(30px, 3vw, 38px)",
                    letterSpacing: "-0.03em",
                  }}
                >
                  {formatUsd(t.amountCents)}
                </span>
                <span
                  style={{
                    fontFamily: "var(--font-mono), monospace",
                    fontSize: 12,
                    letterSpacing: "0.1em",
                    color: "var(--text-muted)",
                  }}
                >
                  ONE TIME
                </span>
              </div>
              <p
                style={{
                  fontFamily: "var(--font-mono), monospace",
                  fontSize: 12,
                  lineHeight: 1.6,
                  color: "var(--text-muted)",
                  margin: "10px 0 26px",
                }}
              >
                <OfferBreakdown items={t.lineItems} />.<br />
                No required Wieman subscription. Provider costs and applicable tax are extra.
              </p>
              <ul style={{ listStyle: "none", margin: "0 0 30px", padding: 0, flex: 1 }}>
                {t.features.map((f) => (
                  <li
                    key={f}
                    style={{
                      display: "flex",
                      gap: 12,
                      alignItems: "baseline",
                      padding: "9px 0",
                      borderTop: "1px solid var(--border-soft)",
                      fontFamily: "var(--font-display), sans-serif",
                      fontSize: 15,
                      lineHeight: 1.5,
                      color: "rgba(var(--ink-rgb), 0.78)",
                    }}
                  >
                    <span
                      aria-hidden
                      style={{
                        fontFamily: "var(--font-mono), monospace",
                        fontSize: 11,
                        color: "var(--text-muted)",
                      }}
                    >
                      +
                    </span>
                    {f}
                  </li>
                ))}
              </ul>
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "flex-start",
                  gap: 14,
                }}
              >
                <MagneticLink
                  variant={t.featured ? "solid-dark" : "outline-dark"}
                  href={`/wieman-os/buy?tier=${t.id}`}
                  style={{ padding: "13px 24px", fontSize: 12 }}
                >
                  {t.id === "self-serve" ? "Get Self-serve" : "Get Assisted setup"}
                </MagneticLink>
                  <Link
                    href={`/wieman-os/apply?tier=${t.id}`}
                    data-cursor
                    style={{
                      fontFamily: "var(--font-mono), monospace",
                      fontSize: 12,
                      letterSpacing: "0.04em",
                      color: "rgba(var(--ink-rgb), 0.66)",
                      textDecoration: "underline",
                      textUnderlineOffset: 4,
                    }}
                  >
                    Ask a setup question &rarr;
                  </Link>
              </div>
            </Reveal>
          ))}
        </div>

        <Reveal delay={0.12}>
          <p
            style={{
              fontFamily: "var(--font-mono), monospace",
              fontSize: 12,
              lineHeight: 1.7,
              letterSpacing: "0.02em",
              color: "var(--text-muted)",
              maxWidth: 820,
              marginTop: "clamp(32px, 5vh, 44px)",
            }}
          >
            Plan for about $45/month for Vercel Pro and Supabase Pro combined,
            plus metered AI paid directly to your provider. Usage, optional
            services, and taxes can add to that. Both options cover one private
            console per business; you manage the accounts it runs in.
          </p>
          <p style={{ fontFamily: "var(--font-mono), monospace", fontSize: 12, lineHeight: 1.7, marginTop: 14 }}>
            <a href={trialUrl} style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>Explore the demo</a>
            {" · "}
            <Link href="/wieman-os/setup" style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>Read the setup requirements</Link>
            {" · "}
            <a href="https://vercel.com/pricing" style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>Vercel pricing</a>
            {" · "}
            <a href="https://supabase.com/pricing" style={{ textDecoration: "underline", textUnderlineOffset: 4 }}>Supabase pricing</a>
          </p>
        </Reveal>
      </div>
    </section>
  );
}
