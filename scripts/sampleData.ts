/** Made-up banners, dates and pity for the emulator. Names are real, schedules are not. */
import type { FeaturedItem, Item, ItemKind, PityState } from '../src/domain/types';

const slug = (name: string) => name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const itemId = (gameId: string, name: string) => `${gameId}_${slug(name)}`;

type Names = Partial<Record<ItemKind, string[]>>;

const STANDARD: Record<string, { rarity: string } & Names> = {
  hsr: {
    rarity: '5★',
    character: ['Bailu', 'Bronya', 'Clara', 'Gepard', 'Himeko', 'Welt', 'Yanqing'],
    weapon: ['But the Battle Isn\'t Over', 'In the Name of the World', 'Moment of Victory',
      'Night on the Milky Way', 'Sleep Like the Dead', 'Something Irreplaceable', 'Time Waits for No One'],
  },
  zzz: {
    rarity: 'S-Rank',
    character: ['Grace', 'Koleda', 'Lycaon', 'Nekomata', 'Rina', 'Soldier 11'],
    weapon: ['Fusion Compiler', 'Hellfire Gears', 'Steel Cushion', 'The Brimstone', 'The Restrained', 'Weeping Cradle'],
    bangboo: ['Amillion', 'Butler', 'Plugboo', 'Safety', 'Sharkboo'],
  },
  wuwa: {
    rarity: '5★',
    character: ['Calcharo', 'Encore', 'Jianxin', 'Lingyang', 'Verina'],
    weapon: ['Abyss Surges', 'Cosmic Ripples', 'Emerald of Genesis', 'Lustrous Razor', 'Static Mist'],
  },
  nikke: {
    rarity: 'SSR',
    character: ['Centi', 'Liter', 'Noir', 'Privaty', 'Scarlet'],
  },
};

const LIMITED: [gameId: string, poolKey: string, kind: ItemKind, name: string, endsInDays: number][] = [
  ['hsr', 'character', 'character', 'Acheron', 6],
  ['hsr', 'weapon', 'weapon', 'Along the Passing Shore', 6],
  ['zzz', 'character', 'character', 'Miyabi', 2],
  ['zzz', 'weapon', 'weapon', 'Hailstorm Shrine', 2],
  ['wuwa', 'character', 'character', 'Jinhsi', 13],
  ['wuwa', 'weapon', 'weapon', 'Ages of Harvest', 13],
  ['nikke', 'character', 'character', 'Cinderella', 9],
];

export const SAMPLE_ITEMS: ({ gameId: string } & Item)[] = [
  ...Object.entries(STANDARD).flatMap(([gameId, { rarity, ...kinds }]) =>
    (Object.entries(kinds) as [ItemKind, string[]][]).flatMap(([kind, names]) =>
      names.map((name) => ({ gameId, id: itemId(gameId, name), name, kind, rarity, inStandardPool: true })))),
  ...LIMITED.map(([gameId, , kind, name]) => ({
    gameId, id: itemId(gameId, name), name, kind, rarity: STANDARD[gameId]!.rarity, inStandardPool: false,
  })),
];

export const SAMPLE_BANNERS = LIMITED.map(([gameId, poolKey, kind, name, endsInDays]) => ({
  id: `sample-${poolKey}`,
  gameId,
  poolKey,
  name: `${name} banner`,
  featured: [{ itemId: itemId(gameId, name), name, kind }] satisfies FeaturedItem[],
  endsInDays,
}));

/** Matches the designs: 72 of 90 with a 50/50 still to play. */
export const SAMPLE_PITY: ({ gameId: string; poolKey: string } & PityState)[] = [
  { gameId: 'hsr', poolKey: 'character', count: 72, guaranteed: false },
  { gameId: 'hsr', poolKey: 'weapon', count: 31, guaranteed: false },
  { gameId: 'zzz', poolKey: 'character', count: 57, guaranteed: true },
  { gameId: 'wuwa', poolKey: 'character', count: 8, guaranteed: false },
  { gameId: 'nikke', poolKey: 'character', count: 144, guaranteed: false },
];

export const SAMPLE_INVITE = 'sample-invite-code-for-emulator';
export const SAMPLE_PASSWORD = 'password123';
