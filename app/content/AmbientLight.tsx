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
    const nativeFrames = typeof video.requestVideoFrameCallback === "function";
    let pending: number | undefined;

    const paint = () => {
      if (!document.hidden && !reduced.matches && video.readyState >= 2)
        context.drawImage(video, 0, 0, surface.width, surface.height);
    };
    const tick = () => {
      pending = undefined;
      paint();
      schedule();
    };
    function schedule() {
      if (pending !== undefined || video!.paused || video!.ended || document.hidden || reduced.matches) return;
      pending = nativeFrames ? video!.requestVideoFrameCallback(tick) : requestAnimationFrame(tick);
    }
    const stop = () => {
      if (pending === undefined) return;
      if (nativeFrames) video.cancelVideoFrameCallback(pending);
      else cancelAnimationFrame(pending);
      pending = undefined;
    };
    const refresh = () => { stop(); paint(); schedule(); };
    video.addEventListener("playing", refresh);
    video.addEventListener("pause", stop);
    video.addEventListener("seeked", refresh);
    reduced.addEventListener("change", refresh);
    document.addEventListener("visibilitychange", refresh);
    refresh();
    return () => {
      stop();
      video.removeEventListener("playing", refresh);
      video.removeEventListener("pause", stop);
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
