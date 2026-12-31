import { useCallback } from 'react';
import { getStandardItems } from '../../data/games';
import { useLoad } from '../../ui/useLoad';

/** Names for "Who was it?". Pass null while they aren't needed, and nothing is read. */
export function useStandardItems(gameId: string | null) {
  const load = useCallback(async () => (gameId ? getStandardItems(gameId) : []), [gameId]);
  return useLoad(load);
}
