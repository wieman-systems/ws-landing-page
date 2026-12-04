"use client";

import { useEffect, useRef, type RefObject } from "react";
import styles from "./content.module.css";

type Props = { player: RefObject<HTMLVideoElement | null>; poster: string };

export default function AmbientLight({ player, poster }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const video = player.current;
    const surface = canvas.current;
    const context = surface?.getContext("2d");
    if (!video || !surface || !context) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    let painted = false;

    const paint = (blend: boolean) => {
      if (reduced.matches || document.hidden || video.readyState < 2) return;
      // Smooth color changes between cuts without decoding a second video.
      context.globalAlpha = painted && blend ? 0.55 : 1;
      context.drawImage(video, 0, 0, surface.width, surface.height);
      painted = true;
    };

    const follow = () => paint(true);
    const refresh = () => paint(false);
    video.addEventListener("loadeddata", refresh);
    video.addEventListener("timeupdate", follow);
    video.addEventListener("seeked", refresh);
    reduced.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      video.removeEventListener("loadeddata", refresh);
      video.removeEventListener("timeupdate", follow);
      video.removeEventListener("seeked", refresh);
      reduced.removeEventListener("change", refresh);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [player, poster]);

  return (
    <div aria-hidden="true" className={styles.ambient}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={poster} alt="" />
      <canvas ref={canvas} width={24} height={40} />
    </div>
  );
}
