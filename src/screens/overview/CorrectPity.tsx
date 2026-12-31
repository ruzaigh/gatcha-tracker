import { useEffect, useRef, type FormEvent } from 'react';
import type { PoolRef } from '../../domain/pools';
import { hasGuarantee } from '../../domain/pullRules';
import type { PityState } from '../../domain/types';
import { Button } from '../../ui/Button';
import { Notice } from '../../ui/Notice';
import { TextField } from '../../ui/TextField';
import { useAction } from '../../ui/useAction';
import styles from './Overview.module.css';

interface Props {
  target: PoolRef;
  pity: PityState;
  onSave: (pity: PityState) => Promise<void>;
  onClose: () => void;
}

export function CorrectPity({ target: { game, pool }, pity, onSave, onClose }: Props) {
  // A ref is React's ViewChild: showModal() has to be called on the real element.
  const dialog = useRef<HTMLDialogElement>(null);
  const { busy, error, run } = useAction();
  useEffect(() => {
    if (!dialog.current?.open) dialog.current?.showModal();
  }, []);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void run(() => onSave({ count: Number(form.get('count')), guaranteed: form.has('guaranteed') }));
  }

  return (
    <dialog ref={dialog} className={styles.dialog} aria-labelledby="correct-title" onClose={onClose}>
      <form onSubmit={submit}>
        <h2 id="correct-title">Correct {pool.resetsOnTop ? 'pity' : 'tickets'}</h2>
        <p className="muted">{game.name}, {pool.name}. You won't be able to undo pulls you've already logged here.</p>
        <TextField
          label={pool.resetsOnTop ? `Pulls since your last ${pool.topRarity}` : 'Tickets you have'}
          name="count" type="number" inputMode="numeric" required step={1} min={0}
          max={pool.resetsOnTop ? pool.hardPity - 1 : 9999} defaultValue={pity.count}
        />
        {hasGuarantee(pool) && (
          <label className={styles.check}>
            <input type="checkbox" name="guaranteed" defaultChecked={pity.guaranteed} />
            Next {pool.topRarity} is guaranteed featured
          </label>
        )}
        {error && <Notice>{error.message}</Notice>}
        <Button type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save'}</Button>
        <Button variant="outline" onClick={() => dialog.current?.close()}>Cancel</Button>
      </form>
    </dialog>
  );
}
