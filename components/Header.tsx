"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import Image from "next/image";
import MagneticButton from "./MagneticButton";
import MagneticLink from "./MagneticLink";
import ThemeToggle from "./ThemeToggle";

interface HeaderProps {
  onBook: () => void;
  /**
   * Optional link CTA that replaces the default "Book a call" button
   * (e.g. the Wieman OS trial). `shortLabel` swaps in below 760px so the
   * 74px bar never wraps. Existing pages omit this and are unchanged.
   */
  cta?: { label: string; shortLabel?: string; href: string };
}

export default function Header({ onBook, cta }: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);
  const pathname = usePathname();
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const f = () => setScrolled(window.scrollY > 8);
    f();
    window.addEventListener("scroll", f, { passive: true });
    return () => window.removeEventListener("scroll", f);
  }, []);

  return (
    <header
      data-theme-anim
      style={{
        position: "sticky",
        top: 0,
        zIndex: 100,
        background: "var(--bg)",
        borderBottom: `1px solid ${scrolled ? "var(--fg)" : "var(--border-soft)"}`,
        transition: "border-color 140ms linear",
      }}
    >
      <div
        className="ws-header-bar"
        style={{
          height: 74,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        {/* Logo — links home; on the home page it just smooth-scrolls to top. */}
        <Link
          href="/"
          onClick={(e) => {
            if (pathname === "/") {
              e.preventDefault();
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          }}
          aria-label="Wieman Systems home"
          className="ws-home-link"
          style={{
            display: "inline-flex",
            alignItems: "center",
            textDecoration: "none",
          }}
        >
          <Image
            src="/assets/logo-mark.png"
            alt=""
            width={34}
            height={34}
            data-logo
            style={{ height: 34, width: "auto" }}
          />
          <span style={{ display: "flex", flexDirection: "column", lineHeight: 1 }}>
            <span
              style={{
                fontFamily: "var(--font-display), sans-serif",
                fontWeight: 700,
                fontSize: 15.6,
                letterSpacing: "0.13em",
                color: "var(--fg)",
              }}
            >
              WIEMAN
            </span>
            <span
              style={{
                fontFamily: "var(--font-display), sans-serif",
                fontWeight: 500,
                fontSize: 9.2,
                letterSpacing: "0.44em",
                color: "var(--fg)",
                opacity: 0.92,
                marginTop: 4.4,
              }}
            >
              SYSTEMS
            </span>
          </span>
        </Link>

        {/* Nav + CTA */}
        <nav aria-label="Main navigation" className="main-navigation">
          <Link
            href="/wieman-os"
            aria-current={pathname === "/wieman-os" ? "page" : undefined}
            data-cursor
            // The compact menu also links to this destination on phones.
            className={`ws-nav hide-mobile${pathname?.startsWith("/wieman-os") ? " is-active" : ""}`}
          >
            Wieman OS
          </Link>
          <Link href="/voice-agents" data-cursor aria-current={pathname === "/voice-agents" ? "page" : undefined}
            className={`ws-nav hide-mobile${pathname === "/voice-agents" ? " is-active" : ""}`}>Voice agents</Link>
          <Link
            href="/about"
            data-cursor
            className={`ws-nav hide-mobile${pathname === "/about" ? " is-active" : ""}`}
          >
            About
          </Link>
          <details className="mobile-menu" ref={menu}
            onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget as Node)) event.currentTarget.open = false; }}
            onKeyDown={event => { if (event.key === "Escape" && menu.current) { menu.current.open = false; menu.current.querySelector("summary")?.focus(); } }}>
            <summary aria-label="Site menu"><span className="menu-glyph" aria-hidden="true" /></summary>
            <div onClick={() => { if (menu.current) menu.current.open = false; }}>
              <Link href="/wieman-os">Wieman OS</Link>
              <Link href="/voice-agents">Voice agents</Link>
              <Link href="/#services">Other services</Link>
              <Link href="/about">About</Link>
            </div>
          </details>
          <ThemeToggle />
          {cta ? (
            <MagneticLink
              variant="solid-dark"
              href={cta.href}
            >
              {cta.shortLabel ? (
                <>
                  <span className="hide-mobile">{cta.label}</span>
                  <span className="show-mobile">{cta.shortLabel}</span>
                </>
              ) : (
                cta.label
              )}
            </MagneticLink>
          ) : (
            <MagneticButton
              variant={pathname === "/" ? "outline-dark" : "solid-dark"}
              data-cta="header_book" onClick={onBook}
            >
              Book a call
            </MagneticButton>
          )}
        </nav>
      </div>
    </header>
  );
}
