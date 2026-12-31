import styles from './LogPulls.module.css';
import type { ResolvedHit } from './targets';

interface Props {
  title: string;
  hit: ResolvedHit;
  onChoose: (choiceKey: string) => void;
}

export function WhoWasIt({ title, hit, onChoose }: Props) {
  return (
    <section className={styles.who}>
      <h2>{title}</h2>
      <div role="group" aria-label={title} className={styles.choices}>
        {hit.choices.map((choice) => (
          <button
            key={choice.key} type="button" className={styles.choice} aria-pressed={choice === hit.choice}
            onClick={() => onChoose(choice.key)}
          >
            {choice.name}{choice.featured && ' (featured)'}
          </button>
        ))}
      </div>
    </section>
  );
}
