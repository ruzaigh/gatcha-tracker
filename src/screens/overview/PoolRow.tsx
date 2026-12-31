import { describeOdds, describeRemaining } from '../../domain/describe';
import type { PoolRef } from '../../domain/pools';
import type { PityState } from '../../domain/types';
import styles from './Overview.module.css';

/** One pool in "Pity across your games". Tapping it shows its pull sheet. */
export function PoolRow({ target: { game, pool }, pity, onSelect }: { target: PoolRef; pity: PityState; onSelect: () => void }) {
  const share = Math.min(100, (pity.count / pool.hardPity) * 100);
  return (
    <li>
      <button type="button" className={styles.poolRow} onClick={onSelect}>
        <span className={styles.poolName}><b>{game.name}</b><span className="muted">{pool.name}</span></span>
        <span className={styles.poolCount}>{pity.count} / {pool.hardPity}</span>
        <span className={styles.bar} aria-hidden="true"><span style={{ width: `${share}%` }} /></span>
        <span className={pity.guaranteed ? styles.guaranteed : undefined}>{describeOdds(pool, pity)}</span>
        <span className={styles.remaining}>{describeRemaining(pool, pity)}</span>
      </button>
    </li>
  );
}
