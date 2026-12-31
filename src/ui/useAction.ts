import { useState } from 'react';
import { toDataError, type DataError } from '../data/errors';

/** Runs one async action at a time and tracks whether it's busy or failed. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<DataError | null>(null);

  async function run(action: () => Promise<void>): Promise<void> {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch (cause) {
      const failure = toDataError(cause);
      setError(failure.code === 'cancelled' ? null : failure);
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, run };
}
