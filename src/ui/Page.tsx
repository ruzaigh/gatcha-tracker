import type { ReactNode } from 'react';
import styles from './Page.module.css';

/** A single centred column for screens with just a message or a short form. */
export function Page({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main className={styles.page}>
      <div className={styles.brand}>
        <img src="/icon.svg" alt="" width="30" height="30" />
        Gacha Tracker
      </div>
      <div className={styles.card}>
        <h1>{title}</h1>
        {children}
      </div>
    </main>
  );
}
