/** Shapes shared by the app, the scripts and the tests. Times are plain Dates here;
 *  only the data layer knows about Firestore Timestamps. */

/** What happens when a top-rarity pull lands. 'none' also covers pools with no guarantee. */
export type FeaturedOdds = '50/50' | '75/25' | 'always' | 'none';
export type ItemKind = 'character' | 'weapon' | 'bangboo';

export interface Pool {
  name: string;
  topRarity: string;
  /** Pull where the odds start to rise, or null if the pool has no soft pity. */
  softPity: number | null;
  /** Pull that guarantees a top-rarity item. For NIKKE, the tickets needed for an exchange. */
  hardPity: number;
  /** False for NIKKE: an SSR doesn't reset the ticket count. */
  resetsOnTop: boolean;
  featuredOdds: FeaturedOdds;
  kinds: ItemKind[];
  /** False for permanent pools, which have no dates. */
  hasBanners: boolean;
}

export interface Game {
  id: string;
  name: string;
  order: number;
  pools: Record<string, Pool>;
}

export interface Item {
  id: string;
  name: string;
  kind: ItemKind;
  rarity: string;
  /** Can appear when you miss the featured item. */
  inStandardPool: boolean;
}

export interface FeaturedItem {
  itemId: string;
  name: string;
  kind: ItemKind;
}

export interface Banner {
  id: string;
  gameId: string;
  poolKey: string;
  name: string;
  featured: FeaturedItem[];
  startsAt: Date;
  endsAt: Date;
}

export interface PityState {
  count: number;
  guaranteed: boolean;
}

export interface Pity extends PityState {
  /** The pull that produced this state. Only that one can be undone. */
  lastPullId: string | null;
}

export type Outcome = 'won' | 'lost' | 'guaranteed' | 'none';

export const EMPTY_PITY: Pity = { count: 0, guaranteed: false, lastPullId: null };
export const pityKey = (gameId: string, poolKey: string) => `${gameId}_${poolKey}`;

export type EventKind = 'event' | 'banner' | 'challenge';

/** A row from the daily sync. Players only see it once an admin approves it. */
export interface SyncedEvent {
  gameId: string;
  kind: EventKind;
  externalId: string;
  name: string;
  startsAt: Date;
  endsAt: Date | null;
}

export interface SyncedCharacter {
  gameId: string;
  externalId: string;
  name: string;
  rarity: number;
  element: string;
  weaponType: string;
}
