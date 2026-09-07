import type { Metadata } from 'next';
import PurchaseShell from '@/components/purchase/PurchaseShell';
import Onboarding from '@/components/purchase/Onboarding';
import styles from '@/components/purchase/Purchase.module.css';
export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Your setup workspace — Wieman OS', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default async function Page({ searchParams }: { searchParams: Promise<{ session_id?: string }> }) {
  const params = await searchParams;
  const sessionId = typeof params.session_id === 'string' && /^cs_[A-Za-z0-9_]{1,240}$/.test(params.session_id) ? params.session_id : undefined;
  return <PurchaseShell><p className={styles.eyebrow}>Purchase / setup</p><h1>Your console starts here.</h1><p className={styles.intro}>Payment verification, your source download, and a saved path through setup.</p><Onboarding sessionId={sessionId} /></PurchaseShell>;
}
