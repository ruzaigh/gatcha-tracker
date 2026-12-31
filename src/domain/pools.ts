import type { Game, Pool } from './types';

export interface PoolRef {
  game: Game;
  poolKey: string;
  pool: Pool;
}

/** Firestore returns map keys in alphabetical order, so put banners first, and characters before weapons. */
const rank = ({ pool }: PoolRef) => (pool.hasBanners ? 0 : 2) + (pool.kinds.includes('character') ? 0 : 1);

export const poolsOf = (game: Game): PoolRef[] =>
  Object.entries(game.pools).map(([poolKey, pool]) => ({ game, poolKey, pool })).sort((a, b) => rank(a) - rank(b));
