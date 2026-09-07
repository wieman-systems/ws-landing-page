"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isFinePointer, prefersReducedMotion } from "@/lib/motion";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&/<>*+=";

interface ScrambleTextProps {
  text: string;
  className?: string;
  style?: React.CSSProperties;
  /** Total decode time in ms. */
  duration?: number;
  /** What kicks off the decode. "view" also re-runs on hover. */
  trigger?: "view" | "hover" | "load";
}

/**
 * Matrix-style "decode" effect: characters resolve left-to-right out of random
 * glyphs. Renders the real text for assistive tech and ships the final string
 * on the server so there is never layout shift.
 */
export default function ScrambleText({
  text,
  className,
  style,
  duration = 760,
  trigger = "view",
}: ScrambleTextProps) {
  const ref = useRef<HTMLSpanElement>(null);
  const raf = useRef<number | null>(null);
  const [frame, setFrame] = useState<{ source: string; duration: number; trigger: string; display: string } | null>(null);
  const display = frame?.source === text && frame.duration === duration && frame.trigger === trigger
    ? frame.display : text;

  const run = useCallback(() => {
    if (raf.current !== null) cancelAnimationFrame(raf.current);
    raf.current = null;
    if (prefersReducedMotion() || duration <= 0) {
      setFrame(null);
      return;
    }
    const start = performance.now();
    const len = text.length;
    const tick = (now: number) => {
      if (prefersReducedMotion()) {
        setFrame(null);
        raf.current = null;
        return;
      }
      const p = Math.min(1, (now - start) / duration);
      const revealed = Math.floor(p * len);
      let out = "";
      for (let i = 0; i < len; i++) {
        const ch = text[i];
        if (ch === " ") out += " ";
        else if (i < revealed) out += ch;
        else out += GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      if (p < 1) {
        setFrame({ source: text, duration, trigger, display: out });
        raf.current = requestAnimationFrame(tick);
      } else {
        setFrame(null);
        raf.current = null;
      }
    };
    raf.current = requestAnimationFrame(tick);
  }, [text, duration, trigger]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (prefersReducedMotion() || duration <= 0) return;
    let observer: IntersectionObserver | undefined;

    if (trigger === "load") {
      // Begin in an animation callback, never synchronously update React state
      // from effect setup. Until that frame the server-rendered text stays put.
      raf.current = requestAnimationFrame(run);
    }
    if (trigger === "view") {
      let started = false;
      observer = new IntersectionObserver(
        (entries) => {
          for (const e of entries) {
            if (e.isIntersecting && !started) {
              started = true;
              run();
            }
          }
        },
        { threshold: 0.6 }
      );
      observer.observe(el);
    }
    return () => {
      observer?.disconnect();
      if (raf.current !== null) cancelAnimationFrame(raf.current);
      raf.current = null;
    };
  }, [run, trigger, duration]);

  return (
    <span
      ref={ref}
      className={`ws-scramble${className ? ` ${className}` : ""}`}
      style={style}
      onMouseEnter={trigger !== "load" ? () => { if (isFinePointer()) run(); } : undefined}
    >
      <span aria-hidden="true">{display}</span>
      <span className="ws-visually-hidden">{text}</span>
    </span>
  );
}
