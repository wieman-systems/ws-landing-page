'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import RecoveryForm from './RecoveryForm';
import styles from './Purchase.module.css';
export default function RecoverAccess() {
  const started = useRef(false);
  const [status, setStatus] = useState('Open the secure link from your purchase email, or request a new one below.');
  const [recovered, setRecovered] = useState(false);
  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const token = window.location.hash.slice(1);
    window.history.replaceState(null, '', window.location.pathname);
    if (!token) return;
    async function consume() {
      try {
        const res = await fetch('/api/commerce/recovery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) });
        const data = await res.json();
        setRecovered(res.ok); setStatus(res.ok ? 'Access restored on this browser. Your old access link has been replaced.' : data.error || 'This link is invalid or expired. Request another below.');
      } catch { setStatus('Unable to connect. Request a new link and try again.'); }
    }
    void consume();
  }, []);
  return <section className={styles.card}><p role="status">{status}</p>{recovered ? <Link className={styles.link} href="/wieman-os/onboarding">Open my setup workspace →</Link> : <RecoveryForm />}</section>;
}
