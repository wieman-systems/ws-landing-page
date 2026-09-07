import styles from "./OsProductPreview.module.css";

export type OsPreviewVariant = "overview" | "brief" | "todos" | "revenue" | "systems" | "intelligence";

const TITLES: Record<OsPreviewVariant, string> = {
  overview: "Overview",
  brief: "Daily brief",
  todos: "Your next steps",
  revenue: "Revenue",
  systems: "System status",
  intelligence: "The Intelligence",
};

// Fictional, authored examples only. No customer data, accounts, provider
// requests, screenshots, or production configuration enter these previews.
const TASKS = [
  { title: "Follow up on the invoice", detail: "Lumen Example Co", when: "TODAY", done: false },
  { title: "Review the project outline", detail: "Orbit Example Co", when: "TODAY", done: false },
  { title: "Prepare the handoff notes", detail: "Cedar Example Co", when: "FRIDAY", done: false },
  { title: "Send the meeting recap", detail: "Lumen Example Co", when: "DONE", done: true },
];

function Stats() {
  return (
    <dl className={styles.stats}>
      <div><dt>Clients</dt><dd>03</dd></div>
      <div><dt>Open invoices</dt><dd>02</dd></div>
      <div><dt>Due today</dt><dd>02</dd></div>
    </dl>
  );
}

function Tasks({ compact = false }: { compact?: boolean }) {
  return (
    <ul className={styles.taskList}>
      {TASKS.slice(0, compact ? 2 : 4).map((task) => (
        <li key={task.title} className={task.done ? styles.done : undefined}>
          <span className={styles.check} aria-hidden="true">{task.done ? "✓" : ""}</span>
          <span className={styles.taskCopy}><strong>{task.title}</strong><small>{task.detail}</small></span>
          <span className={styles.tag}>{task.when}</span>
        </li>
      ))}
    </ul>
  );
}

function InvoiceRows() {
  return (
    <dl className={styles.invoiceRows}>
      <div><dt>Lumen Example Co<small>Due today</small></dt><dd>$1,200</dd></div>
      <div><dt>Orbit Example Co<small>Due Friday</small></dt><dd>$800</dd></div>
    </dl>
  );
}

function Overview() {
  return (
    <div className={styles.overviewBody}>
      <div className={styles.greeting}><p>Good morning, founder.</p><span>MONDAY / DEMO</span></div>
      <Stats />
      <div className={styles.overviewColumns}>
        <div className={styles.briefCard}>
          <span className={styles.eyebrow}>Your daily brief</span>
          <p>Two follow-ups worth making.</p>
          <small>An open invoice needs a nudge. Your next project is ready for review.</small>
        </div>
        <div><span className={styles.eyebrow}>Next up</span><Tasks compact /></div>
      </div>
    </div>
  );
}

function Brief() {
  return (
    <div className={styles.panel}>
      <span className={styles.eyebrow}>Monday / example workspace</span>
      <p className={styles.bigTitle}>Start with<br/>what needs you.</p>
      <div className={styles.briefCard}>
        <span className={styles.eyebrow}>01 / Money</span>
        <p>One invoice is due today.</p>
        <small>Lumen Example Co · $1,200</small>
      </div>
      <div className={styles.briefCard}>
        <span className={styles.eyebrow}>02 / Work</span>
        <p>Review the project outline.</p>
        <small>Orbit Example Co · next step</small>
      </div>
      <div className={styles.note}>A short brief, with the records close by.</div>
    </div>
  );
}

function Todos() {
  return (
    <div className={styles.panel}>
      <div className={styles.titleRow}><p className={styles.bigTitle}>A clear<br/>next step.</p><span className={styles.largeCount}>03</span></div>
      <div className={styles.tabs}><span>OPEN 03</span><span>DONE 01</span></div>
      <Tasks />
      <div className={styles.note}>Example queue · priorities and dates in view.</div>
    </div>
  );
}

function Revenue() {
  return (
    <div className={styles.panel}>
      <span className={styles.eyebrow}>Example payments this month</span>
      <p className={styles.amount}>$4,800</p>
      <div className={styles.bars} role="img" aria-label="Illustrative weekly payments: $600, $1,400, $1,200, and $1,600">
        {[600, 1400, 1200, 1600].map((amount, i) => (
          <div key={i}><span style={{ height: `${amount / 16}%` }} /><small>W{i + 1}</small></div>
        ))}
      </div>
      <div className={styles.subheading}><span>Open invoices</span><strong>$2,000</strong></div>
      <InvoiceRows />
    </div>
  );
}

function Systems() {
  return (
    <div className={styles.panel}>
      <span className={styles.eyebrow}>Example status snapshot</span>
      <p className={styles.bigTitle}>Your work.<br/>Within view.</p>
      <div className={styles.statusSummary}><span className={styles.statusDot} />2 available<span>1 to configure</span></div>
      <ul className={styles.systemList}>
        {[
          { name: "Studio website", host: "studio.example", state: "AVAILABLE", bars: [35, 50, 45, 70, 40, 55] },
          { name: "Client portal", host: "portal.example", state: "AVAILABLE", bars: [45, 30, 55, 35, 65, 45] },
          { name: "Project monitor", host: "Connection not configured", state: "SETUP", bars: [] },
        ].map((system) => (
          <li key={system.name}>
            <div><strong>{system.name}</strong><small>{system.host}</small></div>
            <div className={styles.systemMeta}><span>{system.state}</span><span className={styles.sparkBars} aria-hidden="true">{system.bars.map((height, i) => <i key={i} style={{ height: `${height}%` }} />)}</span></div>
          </li>
        ))}
      </ul>
      <div className={styles.note}>Illustrative statuses. No sites are being monitored here.</div>
    </div>
  );
}

function Intelligence() {
  return (
    <div className={`${styles.panel} ${styles.chat}`}>
      <span className={styles.eyebrow}>A conversation with context</span>
      <p className={styles.userMessage}>Who should I follow up with?</p>
      <div className={styles.lookup}><span aria-hidden="true">◇</span> Sample invoice lookup</div>
      <div className={styles.answerCard}>
        <div className={styles.subheading}><span>Open invoices</span><strong>02</strong></div>
        <InvoiceRows />
      </div>
      <p className={styles.answer}>Start with Lumen Example Co. Its $1,200 invoice is due today. Orbit Example Co is due Friday.</p>
      <div className={styles.suggestion}><span className={styles.eyebrow}>A next step to review</span><p>Prepare an invoice follow-up draft.</p></div>
      <div className={styles.chatInput}>A sample reply. No AI request was made.<span aria-hidden="true">↗</span></div>
    </div>
  );
}

export default function OsProductPreview({ variant }: { variant: OsPreviewVariant }) {
  return (
    <figure className={`${styles.preview} ${variant === "intelligence" ? styles.dark : ""} ${variant === "overview" ? styles.wide : ""}`} aria-label={`${TITLES[variant]} illustrative preview with synthetic business data`}>
      <figcaption className={styles.disclosure}><span>Illustrative preview</span><span>Synthetic data</span></figcaption>
      <div className={styles.toolbar}><span className={styles.brandMark} aria-hidden="true">▥</span><strong>{TITLES[variant]}</strong><span className={styles.toolbarDetail}>NORTHSTAR / DEMO</span></div>
      {variant === "overview" && <Overview />}
      {variant === "brief" && <Brief />}
      {variant === "todos" && <Todos />}
      {variant === "revenue" && <Revenue />}
      {variant === "systems" && <Systems />}
      {variant === "intelligence" && <Intelligence />}
      <div className={styles.footer}><span>WIEMAN OS</span><span>NO ACCOUNTS CONNECTED</span></div>
    </figure>
  );
}
