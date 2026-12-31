import type { ComponentProps } from 'react';
import styles from './TextField.module.css';

type Props = ComponentProps<'input'> & { label: string; hint?: string };

export function TextField({ label, hint, ...input }: Props) {
  return (
    <label className={styles.field}>
      <span className={styles.label}>{label}</span>
      <input className={styles.input} {...input} />
      {hint && <span className="muted">{hint}</span>}
    </label>
  );
}
