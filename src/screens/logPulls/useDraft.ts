import { useEffect, useState } from 'react';
import { newPullId } from '../../data/pulls';
import type { BatchSize } from '../../domain/pullRules';
import { pityKey, type Pity } from '../../domain/types';
import type { MarkedHit, Target } from './targets';

export interface Draft {
  pullId: string;
  targetKey: string;
  size: BatchSize;
  marked: MarkedHit[];
}

export const emptyDraft = (targetKey: string, size: BatchSize): Draft =>
  ({ pullId: newPullId(), targetKey, size, marked: [] });

/**
 * The entry being filled in. Kept in sessionStorage, so a reload with no signal doesn't
 * lose it. `wantedPool` is the pool the player came from, if they tapped through from one.
 */
export function useDraft(uid: string, targets: Target[], pity: Map<string, Pity>, wantedPool: string | null) {
  const storageKey = `log-pulls/${uid}`;

  const [draft, setDraft] = useState<Draft>(() => {
    const wanted = targets.find((t) => pityKey(t.game.id, t.poolKey) === wantedPool);
    try {
      const stored = JSON.parse(sessionStorage.getItem(storageKey) ?? 'null') as Draft | null;
      const target = targets.find((t) => t.key === stored?.targetKey);
      const alreadySaved = [...pity.values()].some((p) => p.lastPullId === stored?.pullId);
      const samePool = !wanted || (target?.game === wanted.game && target.poolKey === wanted.poolKey);
      if (stored && target && samePool && !alreadySaved) return stored;
    } catch {
      // Unreadable: start again.
    }
    return emptyDraft((wanted ?? targets[0]!).key, 10);
  });

  useEffect(() => {
    sessionStorage.setItem(storageKey, JSON.stringify(draft));
  }, [storageKey, draft]);

  return [draft, setDraft] as const;
}
