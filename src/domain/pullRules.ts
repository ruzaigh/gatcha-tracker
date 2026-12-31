/**
 * Pity, 50/50 and duplicate rules. Pure functions: no Firebase, no React.
 * The Log pulls preview and the save transaction both call previewPulls, so what
 * the player sees is always what gets saved.
 */
import type { Outcome, PityState, Pool } from './types';

export type BatchSize = 1 | 10;

/** The most top-rarity items one batch can hold. Firestore's rules can't check more. */
export const MAX_HITS = 6;

export interface Hit {
  /** 1-based place in the batch. */
  position: number;
  /** null until the player says who they got. */
  featured: boolean | null;
}

export interface HitResult {
  position: number;
  /** Pull count this item landed at. */
  atPity: number;
  mustBeFeatured: boolean;
  outcome: Outcome | null;
}

export type Problem =
  | { kind: 'mustHit'; position: number }
  | { kind: 'chooseItem'; position: number }
  | { kind: 'mustBeFeatured'; position: number };

export interface Preview {
  /** The pull count at each place in the batch. */
  counts: number[];
  hits: HitResult[];
  after: PityState;
  /** Why this can't be saved yet, or null if it can. */
  problem: Problem | null;
}

/** Can missing the featured item guarantee the next one? */
export const hasGuarantee = (pool: Pool) =>
  pool.featuredOdds === '50/50' || pool.featuredOdds === '75/25';

export function previewPulls(pool: Pool, before: PityState, size: BatchSize, hits: Hit[]): Preview {
  const byPosition = new Map(hits.map((hit) => [hit.position, hit]));
  const counts: number[] = [];
  const results: HitResult[] = [];
  let { count, guaranteed } = before;
  let problem: Problem | null = null;

  for (let position = 1; position <= size; position++) {
    count += 1;
    counts.push(count);

    const hit = byPosition.get(position);
    if (!hit) {
      if (pool.resetsOnTop && count >= pool.hardPity) problem ??= { kind: 'mustHit', position };
      continue;
    }

    const mustBeFeatured = pool.featuredOdds === 'always' || (hasGuarantee(pool) && guaranteed);
    if (hit.featured === null) problem ??= { kind: 'chooseItem', position };
    else if (mustBeFeatured && !hit.featured) problem ??= { kind: 'mustBeFeatured', position };

    results.push({
      position,
      atPity: count,
      mustBeFeatured,
      outcome: outcomeOf(pool, guaranteed, hit.featured),
    });
    if (hasGuarantee(pool)) guaranteed = hit.featured === false;
    if (pool.resetsOnTop) count = 0;
  }

  return { counts, hits: results, after: { count, guaranteed }, problem };
}

function outcomeOf(pool: Pool, guaranteed: boolean, featured: boolean | null): Outcome | null {
  if (!hasGuarantee(pool)) return 'none';
  if (guaranteed) return 'guaranteed';
  if (featured === null) return null;
  return featured ? 'won' : 'lost';
}

/** How many copies of each item a batch gave. Unlisted items (null) aren't collected. */
export function countCopies(itemIds: (string | null)[]): Map<string, number> {
  const gained = new Map<string, number>();
  for (const id of itemIds) if (id) gained.set(id, (gained.get(id) ?? 0) + 1);
  return gained;
}

/** Every copy after the first is a duplicate. */
export const duplicates = (copies: number) => Math.max(0, copies - 1);

/**
 * Copies left after undoing a pull. Subtracting, rather than restoring the old number,
 * keeps any correction made since. null means the pull created the entry and nothing
 * else has been added to it, so it can go.
 */
export function copiesAfterUndo(
  current: number,
  gained: number,
  before: number | null,
  hasPlayerNotes: boolean,
): number | null {
  const copies = Math.max(0, current - gained);
  return copies === 0 && before === null && !hasPlayerNotes ? null : copies;
}
