import Link from 'next/link';
import Image from 'next/image';
import ThemeToggle from '@/components/ThemeToggle';
import styles from './Purchase.module.css';
export default function PurchaseShell({children}:{children:React.ReactNode}) {
 return <div className={styles.page}>
  <a className={styles.skip} href="#purchase-content">Skip to content</a>
  <header className={styles.masthead}><nav className={styles.nav} aria-label="Purchase navigation">
   <Link href="/wieman-os" className={styles.brand} aria-label="Wieman OS home"><Image src="/assets/logo-mark.png" alt="" width={32} height={32} data-logo/><span>WIEMAN<span className={styles.brandSuffix}>OS / BY WIEMAN SYSTEMS</span></span></Link>
   <div className={styles.navLinks}><Link href="/wieman-os/setup">Setup guide</Link><Link href="/wieman-os/onboarding">My purchase ↗</Link><ThemeToggle/></div>
  </nav></header>
  <main id="purchase-content" className={styles.content}>{children}</main>
  <footer className={styles.footer}><div className={styles.footerTop}><Link href="/wieman-os" className={styles.footerWordmark}>Built for<br/>your next move.</Link><span className={styles.footerIndex}>SOFTWARE YOU CONTROL.<br/>BUILT BY WIEMAN SYSTEMS.</span></div><div className={styles.footerLinks}><span>© {new Date().getFullYear()} Wieman Systems LLC</span><Link href="/wieman-os/terms">Product terms</Link><Link href="/wieman-os/privacy">Privacy</Link><a href="mailto:caleb@wiemansystems.com">Contact the builder ↗</a></div></footer>
 </div>;
}
