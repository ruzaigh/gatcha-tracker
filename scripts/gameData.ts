/**
 * Pity numbers for each game. Looked up on 31 December 2026.
 *
 * Hard pity and the 50/50 or 75/25 split come from the games' own rate pages, as
 * reported by the guides below. Soft pity isn't published by any of the games: these
 * are the starting points that community pull trackers agree on.
 *
 * Star Rail   https://hsr-build.com/warp-calculator
 *             https://manabuy.com/blog/honkai-star-rail/hsr-pity-guarantee-guide
 * Zenless     https://gacha-tracker.com/zzz/pity-calculator
 *             https://gachafans.com/zzz/guides/signal-search-and-pity
 * Wuthering   https://rerollaccount.com/blog/wuwa-pity/
 *             https://wuwa.uk/articles/pity-system-explained
 * NIKKE       https://nikke.gg/soft-pity-and-guaranteed-pull-mechanics-in-nikke-recruitment
 */
import type { Game, Pool } from '../src/domain/types';

const pool = (topRarity: string) =>
  (name: string, softPity: number, hardPity: number, rest: Pick<Pool, 'featuredOdds' | 'kinds' | 'hasBanners'>): Pool =>
    ({ name, topRarity, softPity, hardPity, resetsOnTop: true, ...rest });

const star = pool('5★');
const sRank = pool('S-Rank');

export const GAMES: Game[] = [
  {
    id: 'hsr', name: 'Honkai: Star Rail', order: 1,
    pools: {
      character: star('Character event', 74, 90, { featuredOdds: '50/50', kinds: ['character'], hasBanners: true }),
      weapon: star('Light Cone event', 66, 80, { featuredOdds: '75/25', kinds: ['weapon'], hasBanners: true }),
      standard: star('Standard', 74, 90, { featuredOdds: 'none', kinds: ['character', 'weapon'], hasBanners: false }),
    },
  },
  {
    id: 'zzz', name: 'Zenless Zone Zero', order: 2,
    pools: {
      character: sRank('Exclusive channel', 74, 90, { featuredOdds: '50/50', kinds: ['character'], hasBanners: true }),
      weapon: sRank('W-Engine channel', 65, 80, { featuredOdds: '75/25', kinds: ['weapon'], hasBanners: true }),
      standard: sRank('Stable channel', 74, 90, { featuredOdds: 'none', kinds: ['character', 'weapon'], hasBanners: false }),
      // You pick the Bangboo, so there is nothing to lose.
      bangboo: sRank('Bangboo channel', 65, 80, { featuredOdds: 'none', kinds: ['bangboo'], hasBanners: false }),
    },
  },
  {
    id: 'wuwa', name: 'Wuthering Waves', order: 3,
    pools: {
      character: star('Character event', 66, 80, { featuredOdds: '50/50', kinds: ['character'], hasBanners: true }),
      weapon: star('Weapon event', 66, 80, { featuredOdds: 'always', kinds: ['weapon'], hasBanners: true }),
      standard: star('Standard character', 66, 80, { featuredOdds: 'none', kinds: ['character'], hasBanners: false }),
      // You pick the weapon.
      standardWeapon: star('Standard weapon', 66, 80, { featuredOdds: 'none', kinds: ['weapon'], hasBanners: false }),
    },
  },
  {
    id: 'nikke', name: 'NIKKE', order: 4,
    pools: {
      // No pity: a flat 4%, plus a Gold Mileage ticket per pull. 200 buy the featured SSR,
      // and an SSR doesn't reset them.
      character: {
        name: 'Special recruit', topRarity: 'SSR', softPity: null, hardPity: 200, resetsOnTop: false,
        featuredOdds: 'none', kinds: ['character'], hasBanners: true,
      },
    },
  },
];
