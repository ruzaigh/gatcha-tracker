import { previewPulls, type BatchSize } from '../../domain/pullRules';
import type { Banner, Game, Item, PityState, Pool } from '../../domain/types';

/** Something you can pull on: a current banner, or a permanent pool. */
export interface Target {
  key: string;
  game: Game;
  poolKey: string;
  pool: Pool;
  banner: Banner | null;
  title: string;
}

/** An answer to "Who was it?" */
export interface Choice {
  key: string;
  itemId: string | null;
  name: string;
  featured: boolean;
}

export interface MarkedHit {
  position: number;
  choiceKey: string | null;
}

export interface ResolvedHit {
  position: number;
  choices: Choice[];
  choice: Choice | null;
  featured: boolean | null;
}

export function buildTargets(games: Game[], banners: Banner[]): Target[] {
  return games.flatMap((game) =>
    Object.entries(game.pools).flatMap(([poolKey, pool]): Target[] => {
      const target = (banner: Banner | null): Target => ({
        key: [game.id, poolKey, banner?.id ?? ''].join('/'),
        game, poolKey, pool, banner,
        title: banner?.name ?? pool.name,
      });
      const running = banners.filter((b) => b.gameId === game.id && b.poolKey === poolKey);
      // With no banner in our data you can still log, just without the featured name.
      return running.length ? running.map(target) : [target(null)];
    }),
  ).sort((a, b) => a.game.order - b.game.order || poolRank(a) - poolRank(b));
}

/** Firestore returns map keys in alphabetical order, so put banners first, characters before weapons. */
const poolRank = ({ pool }: Target) => (pool.hasBanners ? 0 : 2) + (pool.kinds.includes('character') ? 0 : 1);

export function buildChoices({ pool, banner }: Target, standard: Item[]): Choice[] {
  const featured: Choice[] = !pool.hasBanners
    ? []
    : banner?.featured.length
      ? banner.featured.map((item) => ({ key: item.itemId, itemId: item.itemId, name: item.name, featured: true }))
      : [{ key: 'featured', itemId: null, name: 'Featured item', featured: true }];
  if (pool.featuredOdds === 'always') return featured;
  return [
    ...featured,
    ...standard
      .filter((item) => pool.kinds.includes(item.kind))
      .map((item) => ({ key: item.id, itemId: item.id, name: item.name, featured: false })),
    { key: 'other', itemId: null, name: 'Not listed', featured: false },
  ];
}

/** Works out who each marked pull can be. A guarantee leaves only the featured item, so it's picked for you. */
export function resolveHits(
  pool: Pool, before: PityState, size: BatchSize, marked: MarkedHit[], choices: Choice[],
): ResolvedHit[] {
  const resolved: ResolvedHit[] = [];
  for (const { position, choiceKey } of [...marked].sort((a, b) => a.position - b.position)) {
    const preview = previewPulls(pool, before, size, [...resolved, { position, featured: null }]);
    const available = preview.hits.at(-1)?.mustBeFeatured ? choices.filter((c) => c.featured) : choices;
    const choice = available.find((c) => c.key === choiceKey) ?? (available.length === 1 ? available[0]! : null);
    resolved.push({ position, choices: available, choice, featured: choice?.featured ?? null });
  }
  return resolved;
}
