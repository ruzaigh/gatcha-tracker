import type { Pool } from '../../domain/types';
import styles from './Overview.module.css';

/** One dot per pull and 10 per row, so each row is one 10-pull. */
export function PullSheet({ pool, count }: { pool: Pool; count: number }) {
  const { hardPity, softPity } = pool;
  const limit = pool.resetsOnTop ? 'Hard pity' : 'Exchange';

  const kindOf = (pull: number) => {
    if (pull <= count) return styles.pulled;
    if (pull === hardPity) return styles.hard;
    return softPity && pull >= softPity ? styles.soft : styles.unused;
  };

  return (
    <div className={styles.sheetWrap}>
      <div
        role="img" className={hardPity > 100 ? `${styles.sheet} ${styles.longSheet}` : styles.sheet}
        aria-label={`Pull sheet: ${Math.min(count, hardPity)} of ${hardPity} used. ${softPity ? `Soft pity starts at ${softPity}. ` : ''}${limit} is ${hardPity}.`}
      >
        {Array.from({ length: hardPity }, (_, index) => <span key={index} className={kindOf(index + 1)} />)}
      </div>
      <p className={styles.legend} aria-hidden="true">
        <span><i className={styles.pulled} />Pulled</span>
        {softPity && <span><i className={styles.soft} />Soft pity, from {softPity}</span>}
        <span><i className={styles.hard} />{limit}, {hardPity}</span>
      </p>
    </div>
  );
}
