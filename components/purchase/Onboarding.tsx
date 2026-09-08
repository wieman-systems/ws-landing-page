'use client';
import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { WIEMAN_OS_OFFER, formatUsd } from '@/lib/product';
import RecoveryForm from './RecoveryForm';
import styles from './Purchase.module.css';
import OfferBreakdown from './OfferBreakdown';

type Order = { id: string; email: string; tierId: string; status: string; licenseId: string | null; releaseVersion: string; amountCents: number; taxCents: number; totalCents: number | null; updatesUntil: string | null; canDownload: boolean; progress: string[]; lineItems?: { id: 'software' | 'assistance'; amountCents: number; currency: string }[] | null };
const steps = [
  { id: 'downloaded', title: 'Download and keep your copy', text: 'Save the source ZIP and unzip it into a private folder. Do not upload your copy to a public repository. The included license allows one business and one operator.' },
  { id: 'accounts', title: 'Prepare your own provider accounts', text: 'Create or select your own Vercel team and Supabase organization. Plan for paid commercial hosting, separate AI usage, and optional providers. You control those accounts and bills.' },
  { id: 'database', title: 'Create an isolated database', text: 'Use a new Supabase project for this installation. Follow the included setup guide; never point it at a client’s or another installation’s database.' },
  { id: 'deployed', title: 'Deploy your private console', text: 'Follow docs/product-install.md in your download. Configure the owner, application address, authentication, and secrets in your own hosting account. Keep API keys out of public files and chat.' },
  { id: 'owner', title: 'Secure your sign-in', text: 'Sign in, enroll your authenticator, and verify that a signed-out browser cannot access your business data. Keep recovery information somewhere private.' },
  { id: 'connected', title: 'Connect only what you need', text: 'Start with your client pipeline and todos. Then configure supported connections such as Google, Stripe reporting, and Anthropic using the permissions in the integration guide. Provider approvals can take additional time.' },
  { id: 'verified', title: 'Finish with one real workflow', text: 'Create a test client and follow-up, refresh and sign in again, and verify they persist. Verify each connected tool before using customer data. These checkboxes are your checklist, not an automated security certification.' },
] as const;

export default function Onboarding({ sessionId }: { sessionId?: string }) {
  const [order, setOrder] = useState<Order | null>(null);
  const [message, setMessage] = useState('Verifying your purchase…');
  const [busy, setBusy] = useState(true);
  const refresh = useCallback(() => {
    const url = '/api/commerce/order' + (sessionId ? `?session_id=${encodeURIComponent(sessionId)}` : '');
    return fetch(url, { cache: 'no-store', referrerPolicy: 'no-referrer' }).then(async res => {
      const data = await res.json();
      if (!res.ok) { setMessage(data.error || 'Unable to verify your purchase.'); return; }
      setOrder(data); setMessage('');
    }).catch(() => setMessage('Unable to connect. Your payment will not be repeated here. Please try again.'))
      .finally(() => setBusy(false));
  }, [sessionId]);
  useEffect(() => { void refresh(); }, [refresh]);
  async function save(id: string, checked: boolean) {
    if (!order || busy) return;
    setBusy(true);
    const progress = checked ? [...new Set([...order.progress, id])] : order.progress.filter(step => step !== id);
    try {
      const res = await fetch('/api/commerce/order', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ steps: progress }) });
      const data = await res.json();
      if (res.ok) { setOrder(data); setMessage(''); } else setMessage(data.error || 'Checklist could not be saved.');
    } catch { setMessage('Checklist could not be saved. Please try again.'); }
    finally { setBusy(false); }
  }
  const tier = WIEMAN_OS_OFFER.tiers.find(t => t.id === order?.tierId);
  return <>{message && <p className={styles.message} role="status">{message}</p>}{order ? <>
    <div className={styles.grid}><section className={styles.card}><h2>{tier?.name || 'Your purchase'}</h2><p>{order.email}<br />{formatUsd(order.totalCents ?? order.amountCents)}{order.totalCents === null ? ' before tax' : ' total'} · {order.status}</p>{order.taxCents > 0 && <p className={styles.note}>Includes {formatUsd(order.taxCents)} tax.</p>}<p className={styles.note}>Order {order.id}<br />Release {order.releaseVersion}{order.licenseId && <><br />License {order.licenseId}</>}{order.updatesUntil && <><br />Released updates included through {new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(order.updatesUntil))}. Contact support for an eligible newer release.</>}</p>
      {order.lineItems && <p className={styles.note}><OfferBreakdown items={order.lineItems} /> (before tax).</p>}
      {order.canDownload ? <><a className={styles.link} href="/api/commerce/download">Download my source ZIP ↓</a><p className={styles.note}>Paid access is checked again when you download. Keep a local backup of your purchased version.</p></> : <p className={styles.message}>{order.status === 'pending' ? 'Waiting for confirmed payment. If Stripe showed success, refresh the status in a moment. Do not purchase again.' : 'Download access is unavailable because this purchase was refunded or disputed. Contact support if that is unexpected.'}</p>}
      <button type="button" className={`${styles.button} ${styles.secondary}`} onClick={() => void refresh()} disabled={busy}>Refresh payment status</button></section>
      <section className={styles.card}><h2>A clear path to first use.</h2><p>Your software runs in your accounts. The download contains the source and installation guide. Your data and provider credentials do not belong in this purchase workspace.</p><Link href="/wieman-os/setup">Read the setup guide →</Link><p className={styles.note}>Installation support: email <a href={`mailto:caleb@wiemansystems.com?subject=${encodeURIComponent(`Wieman OS support · ${order.id}`)}`}>caleb@wiemansystems.com</a> from your purchase email. Include your order ID and a description, never API keys or client records.</p>{order.tierId === 'assisted' && <p><a href={`mailto:caleb@wiemansystems.com?subject=${encodeURIComponent(`Schedule assisted setup · ${order.id}`)}`}>Schedule your two included setup sessions →</a><br /><span className={styles.note}>Send your timezone and two available windows. Scheduling is confirmed by email.</span></p>}</section></div>
      {order.canDownload && <section className={styles.card} style={{ marginTop: 36 }}><h2>Your setup checklist</h2><p className={styles.note}>{order.progress.length} of {steps.length} marked complete by you. Saved with this purchase.</p><progress className={styles.progress} value={order.progress.length} max={steps.length} aria-label="Setup checklist completion" /><ol className={styles.steps}>{steps.map(step => <li className={styles.step} key={step.id}><input type="checkbox" id={`setup-${step.id}`} checked={order.progress.includes(step.id)} disabled={busy} onChange={e => void save(step.id, e.target.checked)} /><div><h3><label htmlFor={`setup-${step.id}`}>{step.title}</label></h3><p>{step.text}</p></div></li>)}</ol></section>}
    </> : <section className={styles.card}><h2>Find your purchase</h2><p>Return in the browser you used to pay, or recover access using your purchase email.</p><RecoveryForm /><button className={`${styles.button} ${styles.secondary}`} disabled={busy} onClick={() => void refresh()}>Check this browser again</button></section>}</>;
}
