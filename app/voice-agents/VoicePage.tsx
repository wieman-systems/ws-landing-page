"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import Header from "@/components/Header";
import BookModal from "@/components/BookModal";
import ClosingBlock from "@/components/ClosingBlock";
import CustomCursor from "@/components/CustomCursor";
import cases from "./calls.json";
import waves from "./waves.json";
import styles from "./voice.module.css";

type Call = (typeof cases)[number];

function CallPlayer({ call }: { call: Call }) {
  const audio = useRef<HTMLAudioElement>(null);
  const [playing, setPlaying] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const [failed, setFailed] = useState(false);
  const { levels, seconds } = waves[call.id as keyof typeof waves];
  const clock = (time: number) => `0:${String(Math.floor(time)).padStart(2, "0")}`;

  useEffect(() => {
    const sample = audio.current;
    return () => { sample?.pause(); };
  }, []);

  async function togglePlayback() {
    if (!audio.current) return;
    if (playing) {
      audio.current.pause();
      return;
    }
    setFailed(false);
    try {
      await audio.current.play();
    } catch {
      setFailed(true);
    }
  }

  return (
    <div className={styles.player}>
      <audio ref={audio} src={`/audio/voice-agents/${call.id}.mp3`} preload="none"
        onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onTimeUpdate={() => setElapsed(audio.current?.currentTime ?? 0)}
        onEnded={() => { setPlaying(false); setElapsed(0); }}
        onError={() => setFailed(true)} />
      <button type="button" className={styles.play} onClick={togglePlayback} aria-label={playing ? "Pause receptionist sample" : "Play receptionist sample"}>
        <span className={playing ? styles.pauseIcon : styles.playIcon} aria-hidden="true" />
      </button>
      <div className={styles.audioBody}>
        <div className={styles.audioLabel}><span>Hear the receptionist</span><span>{clock(elapsed)} / {clock(seconds)}</span></div>
        <div className={styles.wave} aria-hidden="true">{levels.map((height, i) => (
          <i key={i} style={{ height: `${height}%` }} data-played={elapsed > (i / levels.length) * seconds} />
        ))}</div>
      </div>
      {failed && <p role="status" className={styles.audioError}>Audio couldn’t load. Read the receptionist’s reply below.</p>}
    </div>
  );
}

function CallDesk() {
  const [activeId, setActiveId] = useState(cases[0].id);
  const active = cases.find(item => item.id === activeId)!;
  return (
    <div className={styles.demo} id="listen">
      <div className={styles.demoTop}><span>Call desk</span><span>Simulated calls</span></div>
      <div className={styles.choices} role="group" aria-label="Choose a call scenario">
        {cases.map(call => <button key={call.id} type="button" aria-pressed={call.id === active.id}
          onClick={() => setActiveId(call.id)}>{call.tab}</button>)}
      </div>
      <article key={active.id} className={styles.scene} aria-label={active.title}>
        <h2>{active.title}</h2><p className={styles.context}>{active.context}</p>
        <CallPlayer call={active} />
        <div className={styles.lines}>
          <div><span>Caller</span><p>{active.caller}</p></div>
          <div><span>Receptionist</span><p>{active.reply}</p></div>
        </div>
        <details className={styles.transcript}><summary>Finish reading the call</summary>
          <div className={styles.lines}><div><span>Caller</span><p>{active.followup}</p></div>
          <div><span>Receptionist</span><p>{active.close}</p></div></div>
        </details>
        <div className={styles.record}><h3>{active.record}</h3><dl>{active.fields.map(([label,value]) =>
          <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></div>
        <p className={styles.result}>{active.result}</p>
      </article>
    </div>
  );
}

export default function VoicePage() {
  const [booking, setBooking] = useState(false);
  const open = () => setBooking(true);
  return (<>
    <CustomCursor hidden={booking} /><Header onBook={open} />
    <main>
      <section className="ws-wrap">
        <div className={styles.hero}>
          <div className={styles.intro}>
            <p className={styles.kicker}>AI voice agents</p>
            <h1>A receptionist for <em>your front desk.</em></h1>
            <p className={styles.lead}>When your team is with a customer, the next caller can still get a quote, book a visit or reach the right person.</p>
            <a className={styles.listen} data-cta="voice_demo" href="#listen">Explore the call demo <span aria-hidden="true">↓</span></a>
            <button type="button" className={styles.consult} data-cta="voice_consult" onClick={open}>Talk through your phone setup</button>
          </div>
          <CallDesk />
        </div>
      </section>
      <section className={styles.operations} aria-labelledby="after-call">
        <div className="ws-wrap"><div className={styles.opsHead}><h2 id="after-call">After the call.</h2><p>We connect the steps your team uses, from the first inquiry to the finished job.</p></div>
          <div className={styles.opsGrid}>
            <div><h3>Give a consistent quote</h3><p>You set the services, prices and details to collect. The receptionist can ask for a vehicle, service area or job size before quoting. Special cases go to your team.</p></div>
            <div><h3>Keep the calendar accurate</h3><p>Use working hours, service durations, buffers and capacity to offer available times. A connected calendar gives staff the appointment and any preparation notes.</p></div>
            <div><h3>See what needs attention</h3><p>Keep the call summary, quote, transcript and follow-up together. Staff can take over a question, check the terms discussed or see which inquiries turned into bookings.</p></div>
          </div>
          <Link className={styles.back} href="/#services">Explore our websites, dashboards and integrations</Link>
        </div>
      </section>
      <ClosingBlock onBook={open} title="What should happen when your next customer calls?" eyebrow="Plan your call flow" />
    </main>
    <BookModal open={booking} onClose={() => setBooking(false)} />
  </>);
}
