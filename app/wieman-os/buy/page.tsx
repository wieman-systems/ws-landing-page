import type {Metadata} from 'next';
import PurchaseShell from '@/components/purchase/PurchaseShell';
import BuyForm from '@/components/purchase/BuyForm';
import styles from '@/components/purchase/Purchase.module.css';
import {commerceSettings} from '@/lib/commerce-server';
export const dynamic='force-dynamic';
export const metadata:Metadata={title:'Get Wieman OS',alternates:{canonical:'https://www.wiemansystems.com/wieman-os/buy'}};
export default async function BuyPage({searchParams}:{searchParams:Promise<{tier?:string;canceled?:string}>}){
 const q=await searchParams;const s=commerceSettings();return <PurchaseShell>
  <p className={styles.eyebrow}>Wieman OS / Your business. Your software.</p>
  <div className={styles.buyHero}><h1>Make it<br/>yours.</h1><div className={styles.heroAside}><p className={styles.intro}>A clearer view of your clients, your work, and what comes next. One purchase. A system in your own accounts.</p><p className={styles.heroIndex}>01 BUSINESS · 01 OPERATOR · YOUR CONTROL</p></div></div>
  <div className={styles.journey} aria-label="Purchase steps"><span><b>01</b>Choose your setup</span><i aria-hidden="true"/><span><b>02</b>Pay with Stripe</span><i aria-hidden="true"/><span><b>03</b>Make it yours</span></div>
  {q.canceled&&<p className={styles.message}>Checkout was canceled. Nothing is unlocked until Stripe confirms payment. You can return to your purchase or try again.</p>}
  <BuyForm initialTier={q.tier==='assisted'?'assisted':'self-serve'} enabled={s.configured} testMode={s.mode==='test'&&s.configured}/>
  <section className={styles.nextSection} aria-labelledby="after-purchase"><p className={styles.sectionLabel} id="after-purchase">What happens next</p><div className={styles.nextGrid}><div><span>01 /</span><h3>Your copy, unlocked.</h3><p>Verified payment opens your private download and saved setup workspace. Keep the same browser open through checkout.</p></div><div><span>02 /</span><h3>Your accounts, connected.</h3><p>Follow the included installer and guide in your Vercel and Supabase accounts. Add only the supported tools you need.</p></div><div><span>03 /</span><h3>Your next move, in view.</h3><p>Start with one client and one follow-up. Validate your setup before bringing real business data into the system.</p></div></div></section>
 </PurchaseShell>;
}
