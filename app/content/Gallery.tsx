"use client";

import { useEffect, useLayoutEffect, useRef, useState } from "react";
import AmbientLight from "./AmbientLight";
import { applyPageTheme } from "@/lib/page-theme";
import ThemeToggle from "@/components/ThemeToggle";
import films from "./films.json";
import styles from "./content.module.css";

const media = "/content-media/";
const indexedFilms = films.map((film, index) => ({ ...film, index }));
const sections = Array.from(new Set(films.map(film => film.section)));

function duration(seconds: number) {
  const total = Math.round(seconds);
  return Math.floor(total / 60) + ":" + String(total % 60).padStart(2, "0");
}
const size = (bytes: number) => (bytes / 1_000_000).toFixed(1) + " MB";

export default function Gallery() {
  const [selected, select] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const film = films[selected];
  const poster = media + film.id + ".webp";
  const original = media + "originals/" + film.id + ".mp4";
  const portrait = film.height > film.width;

  useLayoutEffect(() => {
    applyPageTheme("/content");
    return () => applyPageTheme("/");
  }, []);

  useEffect(() => {
    function selectFromHash() {
      const id = window.location.hash.slice(1);
      const index = films.findIndex((entry) => entry.id === id);
      if (index >= 0) { select(index); setPlaying(false); setFailed(false); }
    }
    selectFromHash();
    window.addEventListener("hashchange", selectFromHash);
    return () => window.removeEventListener("hashchange", selectFromHash);
  }, []);

  function choose(index: number) {
    if (index !== selected) {
      video.current?.pause();
      select(index);
      setPlaying(false);
      setFailed(false);
      history.replaceState(null, "", "#" + films[index].id);
    }
    if (matchMedia("(max-width: 800px)").matches) {
      stage.current?.scrollIntoView({ behavior: "instant", block: "start" });
      stage.current?.focus({ preventScroll: true });
    }
  }

  function play() {
    const player = video.current;
    if (!player) return;
    player.src = media + film.id + ".mp4";
    player.controls = true;
    setFailed(false);
    setPlaying(true);
    player.play().catch((error: DOMException) => {
      if (video.current === player && error.name !== "AbortError") {
        setFailed(true);
        setPlaying(false);
      }
    });
  }

  return (
    <div className={styles.page}>
      <a className={styles.skip} href="#player">Skip to player</a>
      <header className={styles.mast}>
        <a className={styles.brand} href="https://www.wiemansystems.com/" aria-label="Wieman Systems home">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/logo-mark.png" width="34" height="34" alt="" data-logo />
          <span><b>WIEMAN</b><small>SYSTEMS</small></span>
        </a>
        <div className={styles.mastActions}><a href="#film-list">Film index</a><ThemeToggle /></div>
      </header>
      <main className={styles.main}>
        <div className={styles.intro}>
          <div><p className={styles.eyebrow}>Video portfolio</p><h1>Selected edits<span>.</span></h1></div>
          <p className={styles.lede}>Talking heads, creator reels, and short films by Caleb Wieman. Choose an edit to watch or download the original.</p>
        </div>
        <div className={styles.workspace}>
          <section id="player" ref={stage} className={styles.feature} tabIndex={-1} aria-label="Selected film">
            <div className={styles.stage + (portrait ? " " + styles.portrait : "")}>
              {portrait && <AmbientLight key={"ambient-" + film.id} player={video} poster={poster} />}
              <video key={film.id} ref={video} className={styles.video} playsInline controls={playing} preload="none" poster={poster}
                aria-label={film.title + " video"} onError={() => { setPlaying(false); setFailed(true); }} />
              {!playing && <button className={styles.curtain} type="button" onClick={play} aria-label={"Play " + film.title}>
                <span className={styles.playDisc} aria-hidden="true"><span /></span>
              </button>}
            </div>
            <div aria-live="polite" className={styles.details}>
              <p className={styles.meta}>{film.category} <span aria-hidden="true">/</span> {film.client}</p>
              <h2>{film.title}</h2>
              <p className={styles.caption}>{film.caption}</p>
              {failed && <p role="status" className={styles.error}>Playback is unavailable in this browser. Download the original below.</p>}
              <div className={styles.fileBar}>
                <a href={original} download={film.originalName} className={styles.download}>
                  <svg width="15" height="16" viewBox="0 0 16 17" fill="none" aria-hidden="true"><path d="M8 1v9m-3.5-3L8 10.5 11.5 7M2 11.5V15h12v-3.5" stroke="currentColor" strokeWidth="1.5" /></svg>
                  Download original
                </a>
                <span>{film.width} × {film.height} · {size(film.bytes)} · MP4</span>
              </div>
            </div>
          </section>
          <section id="film-list" className={styles.index} aria-labelledby="index-title">
            <h2 id="index-title">Film index <span>{String(films.length).padStart(2, "0")} edits</span></h2>
            {sections.map(section => (
              <div className={styles.indexGroup} key={section}>
                <h3>{section}</h3>
                <ol aria-label={section}>
                  {indexedFilms.filter(entry => entry.section === section).map(entry => (
                    <li key={entry.id}>
                      <button type="button" className={styles.film} aria-pressed={entry.index === selected}
                        aria-controls="player" onClick={() => choose(entry.index)}>
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={media + entry.id + "-thumb.webp"} alt="" width="88" height="62" />
                        <span className={styles.filmCopy}>
                          <small>{entry.category}</small><strong>{entry.title}</strong><span>{entry.client}</span>
                        </span>
                        <span className={styles.time}>{duration(entry.seconds)}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </div>
            ))}
          </section>
        </div>
        <noscript><section><h2>Original downloads</h2><ul>{films.map(f => <li key={f.id}><a download={f.originalName} href={media+"originals/"+f.id+".mp4"}>{f.title}</a> — {f.caption}</li>)}</ul></section></noscript>
      </main>
      <footer className={styles.footer}><span>Wieman Systems</span><a href="https://www.wiemansystems.com/">wiemansystems.com ↗</a></footer>
    </div>
  );
}
