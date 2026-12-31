import { MAX_HITS } from '../../domain/pullRules';
import styles from './LogPulls.module.css';

interface Props {
  prompt: string;
  topRarity: string;
  /** The pull count each dot stands for. */
  counts: number[];
  marked: number[];
  onToggle: (position: number) => void;
}

export function PullDots({ prompt, topRarity, counts, marked, onToggle }: Props) {
  return (
    <section className={styles.sheet} aria-label={prompt}>
      <p className={styles.prompt}>{prompt}</p>
      <div className={styles.dots}>
        {counts.map((count, index) => {
          const position = index + 1;
          const hit = marked.includes(position);
          return (
            <button
              key={position} type="button" className={styles.dot} aria-pressed={hit}
              aria-label={`Pull ${position}, count ${count}${hit ? `, marked as ${topRarity}` : ''}`}
              disabled={!hit && marked.length >= MAX_HITS}
              onClick={() => onToggle(position)}
            >
              {hit ? topRarity.replace('-Rank', '') : count}
            </button>
          );
        })}
      </div>
    </section>
  );
}
