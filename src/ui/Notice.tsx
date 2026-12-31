import type { ReactNode } from 'react';
import styles from './Notice.module.css';

/** An error or status message. role="alert" makes screen readers announce it. */
export function Notice({ children }: { children: ReactNode }) {
  return <p role="alert" className={styles.notice}>{children}</p>;
}
