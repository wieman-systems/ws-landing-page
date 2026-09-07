import type { Metadata } from 'next';
import PurchaseShell from '@/components/purchase/PurchaseShell';
import RecoverAccess from '@/components/purchase/RecoverAccess';
import styles from '@/components/purchase/Purchase.module.css';
export const metadata: Metadata = { title: 'Recover purchase access — Wieman OS', robots: { index: false, follow: false }, referrer: 'no-referrer' };
export default function Page() { return <PurchaseShell><p className={styles.eyebrow}>Purchase access</p><h1>Back to your workspace.</h1><RecoverAccess /></PurchaseShell>; }
