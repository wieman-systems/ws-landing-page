"use client";

import { useState } from "react";
import Link from "next/link";
import { TRIAL_URL, WIEMAN_OS_OFFER, formatUsd } from "@/lib/product";
import OfferBreakdown from "@/components/purchase/OfferBreakdown";
import styles from "./OsLaunchPage.module.css";

const views = [
  { id: "overview", name: "The overview", heading: "A place to get your bearings.", copy: "Clients, open work, and the next thing that needs you. Start with the whole picture, then go straight to the detail.", alt: "Wieman OS overview showing a synthetic business workspace", image: "overview" },
  { id: "clients", name: "Your clients", heading: "Keep the next conversation in sight.", copy: "A built-in client pipeline gives your relationships a place to live. Keep track of where things stand and what needs to happen next.", alt: "Wieman OS client pipeline with synthetic example clients", image: "clients" },
  { id: "todos", name: "The next move", heading: "Turn a full head into a clear list.", copy: "Capture the work, set priorities, and keep your next steps close to the business they belong to. Less remembering. More following through.", alt: "Wieman OS todos showing synthetic tasks and priorities", image: "todos" },
  { id: "revenue", name: "The money", heading: "Put the numbers next to the work.", copy: "Connect your Stripe account for USD revenue and invoice reporting. See what has come in and what is still open, without losing the wider picture.", alt: "Wieman OS revenue screen displaying synthetic financial data and a scripted AI response", image: "revenue" },
] as const;

const questions = [
  { q: "Is this for my business?", a: "Wieman OS is for a solo operator running a client-service business: an agency, software studio, consulting practice, or automation business. It is one private console per business, not a multi-user team platform. Individual team accounts and permission roles are not included. Use the setup fit check before buying if you are unsure." },
  { q: "Is it a hosted subscription?", a: "No. This is a one-time software purchase that you install in your own Vercel and Supabase accounts. You receive the source package and a license for perpetual use of the delivered version by one business, plus 12 months of released updates. Resale and redistribution are not included. There is no required Wieman subscription; connected services still depend on their providers." },
  { q: "How technical is the setup?", a: "You create your hosting and database accounts, run the guided installation steps, and authorize the tools you want to connect. Self-serve is for someone comfortable following technical instructions. Assisted setup includes help, but still needs your participation in creating accounts and granting permissions. Neither option is an instant, fully managed service." },
  { q: "What connects, and what does not?", a: "Client pipeline and todos are built in. Supported connections include Google for Gmail and Calendar, Stripe for USD-only revenue reporting, Anthropic for the AI copilot, and supported hosting tools for system status. Stripe reporting reads up to 1,000 subscriptions and 1,000 invoices; mixed currencies or incomplete data are withheld, not converted or shown as zero. Permissions, credentials, and any provider approvals are your responsibility." },
  { q: "What are the ongoing costs?", a: "Hosting, database, AI, optional services, usage overages, and taxes are separate from this purchase and paid directly to your providers. Budget approximately $45/month for Vercel Pro and Supabase Pro combined, plus metered AI. Provider pricing may change. A consumer AI subscription does not cover the API usage that powers your console." },
  { q: "What about AI and my data?", a: "Your installation stores its data in your database and reads the services you connect. Using the copilot sends relevant conversation and retrieved records to your selected AI provider. Review responses before acting: AI can be inaccurate or incomplete. Sensitive actions, such as creating an invoice, require confirmation. The public demo uses sample data and sample responses, not your accounts." },
  { q: "What if it is not a fit?", a: "You can request a full refund within 14 days of purchase under the refund policy. Both options include 30 days of installation email support. Assisted setup adds two 60-minute setup and walkthrough sessions, up to three supported integrations, and 14 days of follow-through after those sessions. Custom development, migrations, unlimited consulting, and ongoing account administration are separate." },
];

function Arrow({ diagonal = false }: { diagonal?: boolean }) {
  return <span aria-hidden="true" className={styles.arrow}>{diagonal ? "↗" : "→"}</span>;
}

export default function OsLaunchPage() {
  const [activeView, setActiveView] = useState(0);
  const view = views[activeView];

  return (
    <div className={styles.page}>
      <a href="#os-content" className={styles.skip}>Skip to product</a>
      <main id="os-content">
        <section className={styles.hero} aria-labelledby="os-title">
          <div className={styles.wrap}>
            <div className={styles.masthead}>
              <span><span className={styles.square} aria-hidden="true" /> Wieman OS / Private business console</span>
              <span className={styles.mastheadRight}>Built for the independent operator</span>
            </div>
            <div className={styles.heroTitle}>
              <p className={styles.overline}>Control, without chaos.</p>
              <h1 id="os-title">Your business.<br /><span>In view.</span><span className={styles.titleCross} aria-hidden="true">+</span></h1>
            </div>
            <div className={styles.heroBottom}>
              <p className={styles.heroCopy}>You run the business.<br />This is where you see it.<span>Clients, follow-ups, revenue, and daily work. One private console, installed in accounts you control.</span></p>
              <div className={styles.heroActions}>
                <a className={styles.button} data-cta="os_demo" href={TRIAL_URL}>Explore the live demo <Arrow diagonal /></a>
                <a className={styles.textLink} data-cta="os_pricing" href="#pricing">Own your console from {formatUsd(WIEMAN_OS_OFFER.tiers[0].amountCents)} <Arrow /></a>
                <span className={styles.fineLabel}>Demo uses sample data. No card required.</span>
              </div>
            </div>
          </div>
        </section>

        <section className={styles.productSection} aria-labelledby="product-heading" id="product">
          <div className={styles.wrap}>
            <div className={styles.stageTop}>
              <h2 id="product-heading">One console. <span>A clearer picture.</span></h2>
              <span className={styles.measure}>01—04 / Product views</span>
            </div>
            <div className={styles.productStage}>
              <div className={styles.stageChrome}><span><span className={styles.statusMark} aria-hidden="true" /> WIEMAN OS</span><span>YOUR BUSINESS / IN VIEW</span><span>DEMO DATA</span></div>
              <div className={styles.screenFrame}>
                {/* Reviewed synthetic-data screenshots only; no customer records. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img key={view.image} src={`/assets/wieman-os/${view.image}.jpg`} alt={view.alt} width="1366" height="900" className={styles.productImage} fetchPriority={activeView === 0 ? "high" : "auto"} />
              </div>
              <div className={styles.stageFooter}><span>ACTUAL PRODUCT · SAMPLE DATA{view.id === "revenue" ? " · SCRIPTED AI" : ""}</span><a data-cta="os_demo" href={TRIAL_URL}>Open interactive demo <Arrow diagonal /></a></div>
            </div>
            <div className={styles.viewSelector} role="group" aria-label="Choose a product view">
              {views.map((item, index) => <button key={item.id} type="button" aria-pressed={activeView === index} aria-controls="os-view-description" onClick={() => setActiveView(index)} className={activeView === index ? styles.viewActive : ""}><span className={styles.viewNumber}>0{index + 1}</span><span>{item.name}</span><Arrow /></button>)}
            </div>
            <div className={styles.viewDescription} id="os-view-description" aria-live="polite" aria-atomic="true"><h3>{view.heading}</h3><p>{view.copy}</p></div>
          </div>
        </section>

        <section className={styles.section} aria-labelledby="workflow-title">
          <div className={styles.wrap}>
            <div className={styles.sectionLabel}><span>01 / A working rhythm</span><span aria-hidden="true">+</span></div>
            <div className={styles.editorialHead}><h2 id="workflow-title">Less scattered.<br />More deliberate.</h2><p>For the founder who is also the sales team, the project manager, and the person doing the work.</p></div>
            <div className={styles.workflowGrid}>
              <article><span className={styles.largeIndex}>01</span><h3>See the situation.</h3><p>Your client pipeline, priorities, and connected tools give you a place to check in before the day takes over.</p><span className={styles.railCaption}>CLIENTS + CONTEXT</span></article>
              <article><span className={styles.largeIndex}>02</span><h3>Find the next move.</h3><p>Keep tasks and follow-ups close. Ask the connected AI copilot for help with the context, then review its response.</p><span className={styles.railCaption}>PRIORITIES + FOLLOW-THROUGH</span></article>
              <article><span className={styles.largeIndex}>03</span><h3>Stay the operator.</h3><p>Work from a console you control. You choose the connections, review the output, and make the decisions.</p><span className={styles.railCaption}>YOUR JUDGMENT, ALWAYS</span></article>
            </div>
          </div>
        </section>

        <section className={styles.ownership} aria-labelledby="ownership-title">
          <div className={styles.wrap}>
            <div className={styles.sectionLabel}><span>02 / Built to be yours</span><span aria-hidden="true">+</span></div>
            <div className={styles.ownershipGrid}>
              <div><h2 id="ownership-title">Your stack.<br />Your keys.<br /><span>Your call.</span></h2><p>Buy the software. Run it in your accounts. Keep using the version you receive.</p><Link className={styles.darkLink} data-cta="os_fit" href="/wieman-os/setup#fit-check">Check your setup fit <Arrow /></Link></div>
              <div className={styles.ownershipDiagram}>
                <div className={styles.diagramHeader}><span>INSTALLATION / OWNERSHIP MAP</span><span aria-hidden="true">↗</span></div>
                <div className={styles.diagramCore}><span>THE CONSOLE</span><strong>Wieman OS</strong><small>One business. One operator.</small></div>
                <dl className={styles.stackRows}><div><dt>01 / Software</dt><dd>Your licensed source package</dd></div><div><dt>02 / Hosting</dt><dd>Your Vercel account</dd></div><div><dt>03 / Database</dt><dd>Your Supabase account</dd></div><div><dt>04 / Connections</dt><dd>Your tools and permissions</dd></div></dl>
                <p className={styles.diagramFoot}>No required Wieman subscription.<br />Hosting, database, and AI are billed separately.</p>
              </div>
            </div>
          </div>
        </section>

        <section id="pricing" className={`${styles.section} ${styles.pricing}`} aria-labelledby="pricing-title">
          <div className={styles.wrap}>
            <div className={styles.sectionLabel}><span>03 / Choose your starting point</span><span>One-time purchase / USD</span></div>
            <div className={styles.editorialHead}><h2 id="pricing-title">Same console.<br />Your way in.</h2><p>Comfortable with a technical setup? Go self-serve. Want a person alongside you? Choose assisted.</p></div>
            <div className={styles.priceGrid}>
              {WIEMAN_OS_OFFER.tiers.map((tier, index) => <article key={tier.id} className={`${styles.priceCard} ${tier.featured ? styles.priceFeatured : ""}`}>
                <div className={styles.priceTop}><span>0{index + 1} / {tier.id === "self-serve" ? "FOR THE HANDS-ON FOUNDER" : "WITH A SETUP PARTNER"}</span><span aria-hidden="true">{tier.featured ? "↗" : "+"}</span></div>
                <h3>{tier.name}</h3><p className={styles.tierTagline}>{tier.tagline}</p>
                <p className={styles.price}><strong>{formatUsd(tier.amountCents)}</strong><span>ONE TIME</span></p>
                <p className={styles.breakdown}><OfferBreakdown items={tier.lineItems} />.<br />Provider costs and applicable tax are extra.</p>
                <Link data-cta="os_buy" href={`/wieman-os/buy?tier=${tier.id}`} className={styles.button}>{tier.id === "self-serve" ? "Get Self-serve" : "Get Assisted setup"}<Arrow /></Link>
                <ul>{tier.features.map(feature => <li key={feature}><span aria-hidden="true">+</span>{feature}</li>)}</ul>
                <Link className={styles.textLink} data-cta="os_inquiry" href={`/wieman-os/apply?tier=${tier.id}`}>Ask a setup question <Arrow diagonal /></Link>
              </article>)}
            </div>
            <div className={styles.priceNotes}>
              <p><strong>Know the running costs.</strong> Budget approximately $45/month for Vercel Pro and Supabase Pro combined, plus metered AI paid to your provider. Optional services, usage, and taxes can add to that. Check current <a href="https://vercel.com/pricing">Vercel</a> and <a href="https://supabase.com/pricing">Supabase</a> pricing.</p>
              <p><strong>Check the fit. Keep the choice yours.</strong> Available to U.S. businesses only. One business, one operator. Perpetual use of the delivered version; no resale rights. <Link href="/wieman-os/terms#refunds">14-day full refund policy</Link>. <Link data-cta="os_fit" href="/wieman-os/setup#fit-check">Review setup requirements before buying <span aria-hidden="true">↗</span></Link></p>
            </div>
            <div className={styles.installJourney} aria-labelledby="install-title">
              <h3 id="install-title">What happens after you buy?</h3>
              <ol><li><span>01 / PURCHASE</span><strong>Pay securely with Stripe.</strong><p>Confirmed payment unlocks your private setup workspace and source download.</p></li><li><span>02 / INSTALL</span><strong>Set up your own accounts.</strong><p>Follow the guided checks to deploy in Vercel and Supabase. Installation is required.</p></li><li><span>03 / CONNECT</span><strong>Make it your working console.</strong><p>Authorize your tools, check the connections, and start with your own business data.</p></li></ol>
              <p>Assisted setup follows the same path, with scheduled help. You stay in control of account creation and permissions.</p>
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.faq}`} aria-labelledby="faq-title">
          <div className={styles.wrap}>
            <div className={styles.faqGrid}><div><span className={styles.overline}>04 / Clear expectations</span><h2 id="faq-title">Good questions.<br />Straight answers.</h2><p>A working tool, not a magic button.<br />Here is what you are buying.</p></div><div className={styles.faqList}>{questions.map((item, index) => <details key={item.q}><summary><span className={styles.questionNumber}>0{index + 1}</span><span>{item.q}</span><span className={styles.detailPlus} aria-hidden="true">+</span></summary><p>{item.a}</p></details>)}</div></div>
          </div>
        </section>

        <section className={styles.closing} aria-labelledby="closing-title">
          <div className={styles.wrap}><div className={styles.sectionLabel}><span>WIEMAN OS / NEXT MOVE</span><span aria-hidden="true">↙</span></div><h2 id="closing-title">Get your business<br /><span>in view.</span></h2><div className={styles.closingBottom}><p>Open the demo. Take a look around.<br />Decide whether it belongs in your working day.</p><div className={styles.closingActions}><a data-cta="os_demo" href={TRIAL_URL} className={styles.button}>Explore the demo <Arrow diagonal /></a><a data-cta="os_pricing" href="#pricing" className={styles.textLink}>Choose your setup <Arrow /></a></div></div></div>
        </section>
      </main>
      <footer className={styles.footer}><div className={styles.wrap}><Link href="/" className={styles.footerBrand}>WIEMAN SYSTEMS<span>Built with intent. Run on your terms.</span></Link><nav aria-label="Footer"><Link href="/wieman-os/setup">Setup guide</Link><Link href="/wieman-os/terms">Terms</Link><Link href="/wieman-os/privacy">Privacy</Link><Link href="/wieman-os/terms#refunds">Refunds</Link><a href="https://www.instagram.com/wiemansystems/">Instagram <span aria-hidden="true">↗</span></a></nav><span className={styles.copyright}>© {new Date().getFullYear()} Wieman Systems</span></div></footer>
    </div>
  );
}
