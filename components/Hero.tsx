"use client";

import { useRef } from "react";
import { useGSAP } from "@gsap/react";
import { gsap, SplitText, prefersReducedMotion } from "@/lib/motion";
import InteractiveBrandGrid from "./InteractiveBrandGrid";
import MagneticLink from "./MagneticLink";
import MagneticButton from "./MagneticButton";

interface HeroProps {
  onBook: () => void;
}

export default function Hero({ onBook }: HeroProps) {
  const heroRef = useRef<HTMLElement>(null);
  const heroBtnRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const leadRef = useRef<HTMLParagraphElement>(null);

  // Staggered, line-by-line clip-mask reveal for the headline.
  useGSAP(
    () => {
      const h1 = headingRef.current;
      if (!h1 || prefersReducedMotion()) return;

      gsap.set(h1, { autoAlpha: 0 });
      let split: SplitText | null = null;
      let ran = false;

      const run = () => {
        if (ran) return;
        ran = true;
        split = new SplitText(h1, {
          type: "lines",
          mask: "lines",
          linesClass: "ws-h1-line",
        });
        gsap.set(h1, { autoAlpha: 1 });
        gsap.from(split.lines, {
          yPercent: 118,
          duration: 1.05,
          ease: "power4.out",
          stagger: 0.14,
          onComplete: () => split?.revert(),
        });
      };

      // Split only once webfonts are ready so line breaks are measured right,
      // with a timeout fallback so the headline can never get stuck hidden.
      document.fonts?.ready.then(run);
      const t = window.setTimeout(run, 400);

      return () => {
        window.clearTimeout(t);
        split?.revert();
      };
    },
    { scope: heroRef }
  );

  return (
    <section
      ref={heroRef}
      id="top"
      className="hero-shell"
      style={{
        position: "relative",
        overflow: "hidden",
        background: "var(--bg)",
        color: "var(--fg)",
        borderBottom: "1px solid var(--fg)",
        display: "flex",
        flexDirection: "column",
      }}
    >
      {/* Dynamic, cursor-reactive brand grid that draws itself in on load. */}
      <InteractiveBrandGrid
        tone="primary"
        height="100%"
        opacity={1}
        unit={20}
        offsetX={0}
        fragRate={0.044}
        rightBias={1}
        interactive
        drawIn
        clearTargets={[
          { ref: headingRef, padX: 6, padTop: 2, padBottom: 4, mp: 6 },
          { ref: leadRef, padX: 14, padTop: 8, padBottom: 10 },
          { ref: heroBtnRef, padX: 10, padTop: 8, padBottom: 8 },
        ]}
      />

      {/* Pitch content */}
      <div
        className="ws-wrap"
        style={{
          position: "relative",
          flex: 1,
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          alignItems: "flex-start",
          paddingTop: "clamp(40px, 7vh, 96px)",
          paddingBottom: "clamp(40px, 7vh, 96px)",
        }}
      >
        <h1
          ref={headingRef}
          className="hero-h1"
          style={{
            maxWidth: 1080,
            margin: 0,
            fontFamily: "var(--font-display), sans-serif",
          }}
        >
          <span className="hl">
            <strong>Wieman OS</strong>
          </span>
          <span className="hl">
            Your daily console.
          </span>
        </h1>

        <div
          style={{
            width: 48,
            height: 2,
            background: "var(--fg)",
            margin: "clamp(26px,3.6vh,38px) 0 clamp(22px,3vh,30px)",
          }}
        />

        <p
          ref={leadRef}
          style={{
            fontFamily: "var(--font-display), sans-serif",
            fontSize: "clamp(16px, 1.4vw, 19px)",
            lineHeight: 1.55,
            color: "rgba(var(--ink-rgb), 0.72)",
            maxWidth: 530,
            marginBottom: "clamp(32px,4.5vh,44px)",
          }}
        >
          Wieman OS is an operations platform for solo service founders.
          Track client follow-ups, open invoices, and today&rsquo;s tasks in
          one private workspace built by Wieman Systems, LLC.
        </p>

        <div ref={heroBtnRef} style={{ display: "inline-flex", flexWrap: "wrap", gap: 14 }}>
          <MagneticLink variant="solid-dark" data-cta="os_overview" href="/wieman-os">
            Explore Wieman OS
            <span style={{ fontSize: 16, lineHeight: 1 }}>&rarr;</span>
          </MagneticLink>
          <MagneticButton
            variant="outline-dark"
            data-cta="hero_book" onClick={onBook}
            style={{ letterSpacing: "0.16em" }}
          >
            Book a call
          </MagneticButton>
        </div>
      </div>
    </section>
  );
}
