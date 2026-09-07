import Link from 'next/link';
import styles from './Purchase.module.css';
export default function PurchaseShell({children}:{children:React.ReactNode}) {
 return <main className={styles.page}><nav className={styles.nav} aria-label="Purchase navigation"><Link href="/wieman-os" className={styles.brand}>WIEMAN OS</Link><div className={styles.row}><Link href="/wieman-os/setup">Setup guide</Link><Link href="/wieman-os/onboarding">My purchase</Link></div></nav><div className={styles.content}>{children}<footer className={styles.footer}><span>Wieman Systems LLC</span><Link href="/wieman-os/terms">Product terms</Link><Link href="/wieman-os/privacy">Product privacy</Link><a href="mailto:caleb@wiemansystems.com">Contact support</a></footer></div></main>;
}
