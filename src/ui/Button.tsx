import type { ComponentProps } from 'react';
import styles from './Button.module.css';

type Props = ComponentProps<'button'> & { variant?: 'primary' | 'outline' | 'link' };

export function Button({ variant = 'primary', type = 'button', ...props }: Props) {
  return <button type={type} className={styles[variant]} {...props} />;
}
