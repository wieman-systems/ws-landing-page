import type {Metadata} from 'next';
import PurchaseShell from '@/components/purchase/PurchaseShell';
import BuyForm from '@/components/purchase/BuyForm';
import styles from '@/components/purchase/Purchase.module.css';
import {commerceSettings} from '@/lib/commerce-server';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Get Wieman OS',alternates:{canonical:'https://www.wiemansystems.com/wieman-os/buy'}};
export default async function BuyPage({searchParams}:{searchParams:Promise<{tier?:string;canceled?:string}>}){
 const q=await searchParams;const s=commerceSettings();return <PurchaseShell><p className={styles.eyebrow}>Your business. Your software.</p><h1>One purchase.<br/>Your own command center.</h1><p className={styles.intro}>Bring your clients, priorities, and revenue into a private console you control. Choose a guided install you can follow yourself or setup help from the builder.</p>{q.canceled&&<p className={styles.message}>Checkout was canceled. Nothing is unlocked until Stripe confirms payment. You can return to your purchase or try again.</p>}<BuyForm initialTier={q.tier==='assisted'?'assisted':'self-serve'} enabled={s.configured} testMode={s.mode==='test'&&s.configured}/></PurchaseShell>;
}
