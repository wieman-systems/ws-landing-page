'use client';
import { useState } from 'react';
import styles from './Purchase.module.css';
export default function RecoveryForm() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  async function recover(event: React.FormEvent) {
    event.preventDefault(); setBusy(true); setMessage('');
    try {
      const res = await fetch('/api/commerce/recovery', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) });
      const data = await res.json(); setMessage(data.message || data.error || 'Please try again later.');
    } catch { setMessage('Unable to connect. Please try again.'); }
    finally { setBusy(false); }
  }
  return <form onSubmit={recover}><label className={styles.label} htmlFor="recovery-email">Purchase email</label><input className={styles.input} id="recovery-email" type="email" autoComplete="email" maxLength={254} required value={email} onChange={e => setEmail(e.target.value)} /><p><button className={`${styles.button} ${styles.secondary}`} disabled={busy}>{busy ? 'Requesting…' : 'Email me a secure access link'}</button></p>{message && <p className={styles.message} role="status">{message}</p>}</form>;
}
