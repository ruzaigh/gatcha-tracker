import type { Pity } from '../../domain/types';
import { describePity } from '../../domain/describe';
import styles from './LogPulls.module.css';
import type { Target } from './targets';

interface Props {
  targets: Target[];
  selected: Target;
  pity: Pity;
  onSelect: (targetKey: string) => void;
}

/** A styled card with the phone's own select on top, so choosing uses the native picker. */
export function TargetPicker({ targets, selected, pity, onSelect }: Props) {
  const games = [...new Set(targets.map((target) => target.game))];
  return (
    <div className={styles.picker}>
      <span aria-hidden="true">
        <span className={styles.pickerTitle}>{selected.title}</span>
        <span className="muted">{selected.game.name}. {describePity(selected.pool, pity)}</span>
      </span>
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 6l5 5 5-5" />
      </svg>
      <select
        className={styles.pickerSelect} aria-label="Banner or pool"
        value={selected.key} onChange={(event) => onSelect(event.target.value)}
      >
        {games.map((game) => (
          <optgroup key={game.id} label={game.name}>
            {targets.filter((target) => target.game === game).map((target) => (
              <option key={target.key} value={target.key}>{target.title}</option>
            ))}
          </optgroup>
        ))}
      </select>
    </div>
  );
}
