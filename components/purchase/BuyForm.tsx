'use client';
import {useState} from 'react';
import Link from 'next/link';
import {WIEMAN_OS_OFFER,formatUsd} from '@/lib/product';
import {checkoutGuidance} from '@/lib/commerce/checkout-guidance';
import styles from './Purchase.module.css';
import OfferBreakdown from './OfferBreakdown';

export default function BuyForm({initialTier,enabled,testMode}:{initialTier:string;enabled:boolean;testMode:boolean}) {
 const [tierId,setTierId]=useState(initialTier);const [email,setEmail]=useState('');const [accepted,setAccepted]=useState(false);const [busy,setBusy]=useState(false);const [error,setError]=useState('');const [errorCode,setErrorCode]=useState('');const [notice,setNotice]=useState('');
 const tier=WIEMAN_OS_OFFER.tiers.find(t=>t.id===tierId)||WIEMAN_OS_OFFER.tiers[0];
 const guidance=checkoutGuidance(errorCode);
 async function resetRefundedPurchase(){if(busy)return;setBusy(true);setNotice('');try{
  const r=await fetch('/api/commerce/checkout/reset',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({confirmRefundedPurchaseReset:true})});const data=await r.json();
  if(!r.ok){setErrorCode(typeof data.code==='string'?data.code:'');throw new Error(data.error||'Could not start a new purchase.');}
  setError('');setErrorCode('');setAccepted(false);setNotice('Ready for a new purchase. No payment has been made. Review your edition and email, then accept the terms again to continue.');
 }catch(e){setError(e instanceof Error?e.message:'Could not start a new purchase.');}finally{setBusy(false);}}
 async function checkout(e:React.FormEvent){e.preventDefault();if(busy||guidance)return;setBusy(true);setError('');setErrorCode('');setNotice('');try{
  const r=await fetch('/api/commerce/checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({tierId:tier.id,email,acceptedTerms:accepted})});const data=await r.json();
  if(!r.ok){setErrorCode(typeof data.code==='string'?data.code:'');throw new Error(data.error||'Checkout could not start.');}const url=new URL(data.checkoutUrl);if(url.protocol!=='https:'||url.hostname!=='checkout.stripe.com')throw new Error('Checkout returned an unexpected address.');window.location.assign(url.href);
 }catch(e){setError(e instanceof Error?e.message:'Checkout could not start.');setBusy(false);}}

 return <div className={styles.buyGrid}>
  <section aria-label="Choose your edition">
   <p className={styles.sectionLabel}>01 / Choose your setup</p>
   <div className={styles.editionList}>{WIEMAN_OS_OFFER.tiers.map(t=><button className={styles.edition} key={t.id} type="button" aria-pressed={tier.id===t.id} disabled={busy} onClick={()=>setTierId(t.id)}>
    <span className={styles.editionIndicator} aria-hidden="true"/>
    <span><span className={styles.editionName}>{t.name}</span><span className={styles.editionDescription}>{t.id==='self-serve'?'Follow the guide. Build it on your terms.':'The same system. A builder in your corner.'}</span></span>
    <span className={styles.editionPrice}>{formatUsd(t.amountCents)}<small>ONE PAYMENT</small></span>
   </button>)}</div>
   <div className={styles.included}>
    <div className={styles.includedHeader}><h2>Inside your edition</h2><span>{tier.id==='assisted'?'SOFTWARE + SETUP':'SOFTWARE LICENSE'}</span></div>
    <ul className={styles.featureList}>{tier.features.map(f=><li key={f}>{f}</li>)}</ul>
   </div>
   <div className={styles.ownership}><span className={styles.ownershipMark} aria-hidden="true">↗</span><div><h3>Your infrastructure. Your running costs.</h3><p>Installed in your own provider accounts. Hosting, AI usage, domains, and optional providers are billed separately. A paid production hosting baseline is about $45/month before AI and other usage.</p><Link className={styles.textLink} href="/wieman-os/setup">Read the setup requirements <span aria-hidden="true">↗</span></Link></div></div>
   <div className={styles.scopeNote}><p>Optional Stripe reporting is USD-only, reading up to 1,000 subscriptions and 1,000 invoices. Unsupported currencies or incomplete reports are withheld. Assisted setup does not remove these limits.</p><details><summary>More about the supported scope</summary><p>One business, one operator. No multi-user roles, Outlook integration, or custom development included. <Link href="/wieman-os/setup#supported-scope">Review supported scope →</Link></p></details></div>
  </section>

  <section className={styles.orderPanel} aria-label="Your order">
   <p className={styles.sectionLabel}>02 / Your system starts here</p>
   <div className={styles.orderTop}><h2>Wieman OS</h2><span className={styles.orderIcon} aria-hidden="true">↗</span></div>
   <p className={styles.orderDescription}>One payment in USD. No Wieman subscription.<br/>Your download unlocks after verified payment.</p>
   <div className={styles.orderBreakdown}><OfferBreakdown items={tier.lineItems}/></div>
   <div className={styles.orderTotal}><span>Total before tax</span><strong>{formatUsd(tier.amountCents)}</strong></div>
   <p className={styles.orderTax}>Applicable tax is shown in Stripe before payment.</p>
   {testMode&&<p className={styles.message}>Test checkout. This environment cannot collect a real payment.</p>}
   {!enabled&&<p className={styles.message}>Checkout is not open yet. You can explore the demo and review the setup guide now.</p>}
   <form onSubmit={checkout}>
    <label className={styles.label} htmlFor="purchase-email">Email for your purchase</label>
    <input className={styles.input} id="purchase-email" type="email" autoComplete="email" placeholder="you@yourbusiness.com" required maxLength={254} value={email} onChange={e=>setEmail(e.target.value)}/>
    <label className={styles.check}><input type="checkbox" required checked={accepted} onChange={e=>setAccepted(e.target.checked)}/><span>I am buying for a U.S. business, agree to the <Link href="/wieman-os/terms" target="_blank">product terms</Link>, and have read the <Link href="/wieman-os/privacy" target="_blank">privacy notice</Link>. I understand this is software I install in my own provider accounts, with separate running costs.</span></label>
    {error&&<div className={`${styles.message} ${styles.error}`} role="alert"><p>{error}</p><div className={styles.row}>{guidance?.workspace&&<Link href="/wieman-os/onboarding">Open my purchase</Link>}{guidance?.recovery&&<Link href="/wieman-os/recover">Recover access by email</Link>}<a href="mailto:caleb@wiemansystems.com?subject=Wieman%20OS%20checkout%20help">Contact checkout support</a></div>{guidance?.resetRefunded&&<p><button className={`${styles.button} ${styles.secondary}`} type="button" disabled={busy||!enabled} onClick={resetRefundedPurchase}>{busy?'Preparing…':'Start a new purchase after my refund'}</button></p>}</div>}
    {notice&&<p className={styles.message} role="status">{notice}</p>}
    <button className={styles.button} disabled={!enabled||busy||!accepted||Boolean(guidance)}><span>{busy?'Working…':`Continue to Stripe · ${formatUsd(tier.amountCents)}`}</span><span aria-hidden="true">↗</span></button>
   </form>
   <p className={styles.checkoutFoot}><svg aria-hidden="true" viewBox="0 0 12 14" fill="none"><path d="M3 6V4a3 3 0 0 1 6 0v2M1 6h10v7H1z" stroke="currentColor"/></svg>SECURE CHECKOUT WITH STRIPE</p>
   <p className={styles.orderRefund}>14-day full refund window for either edition.<br/>Initial availability: U.S. businesses only. Stripe asks for your actual business/use location. Nothing is shipped.</p>
  </section>
 </div>;
}
