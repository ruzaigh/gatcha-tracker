import { useCallback, useEffect, useState } from 'react';
import { toDataError, type DataError } from '../data/errors';

interface Result<T> { load: () => Promise<T>; data?: T; error?: DataError }

/**
 * Loads data when a component appears. `load` must keep the same identity between
 * renders (wrap it in useCallback), because a new one means "load again".
 */
export function useLoad<T>(load: () => Promise<T>) {
  const [result, setResult] = useState<Result<T>>({ load });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true; // Like switchMap: ignore a reply that's no longer wanted.
    load().then(
      (data) => { if (current) setResult({ load, data }); },
      (error: unknown) => { if (current) setResult({ load, error: toDataError(error) }); },
    );
    return () => { current = false; };
  }, [load, attempt]);

  const retry = useCallback(() => {
    setResult({ load });
    setAttempt((n) => n + 1);
  }, [load]);

  /** Loads again but keeps the old data on screen until the new data arrives. */
  const reload = useCallback(async () => {
    const data = await load();
    setResult({ load, data });
  }, [load]);

  const { data, error } = result.load === load ? result : {};
  return { data, error, retry, reload };
}
