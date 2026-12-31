import { describe, expect, it } from 'vitest';
import { GAMES } from '../../scripts/gameData';
import { describeHeadline, describeOdds, describeRemaining } from './describe';
import { timeLeft } from './time';

const pool = (game: string, key: string) => GAMES.find((g) => g.id === game)!.pools[key]!;
const at = (count: number, guaranteed = false) => ({ count, guaranteed });
const title = (game: string, key: string, count: number) => describeHeadline(pool(game, key), at(count)).title;

describe('headline', () => {
  it.each([
    ['hsr', 'character', 72, '2 pulls until soft pity'],
    ['hsr', 'character', 73, '1 pull until soft pity'],
    ['hsr', 'character', 74, '16 pulls until hard pity'],
    ['hsr', 'character', 89, 'Your next pull is a 5★'],
    ['zzz', 'character', 89, 'Your next pull is an S-Rank'],
    ['nikke', 'character', 199, '1 ticket until an exchange'],
    ['nikke', 'character', 205, 'You can exchange for an SSR'],
  ])('%s %s at %i', (game, key, count, expected) => expect(title(game, key, count)).toBe(expected));
});

it('labels every kind of pool', () => {
  expect(describeOdds(pool('hsr', 'weapon'), at(1))).toBe('75/25');
  expect(describeOdds(pool('hsr', 'weapon'), at(1, true))).toBe('Guaranteed');
  expect(describeOdds(pool('wuwa', 'weapon'), at(1))).toBe('Always featured');
  expect(describeOdds(pool('hsr', 'standard'), at(1))).toBe('No featured item');
  expect(describeRemaining(pool('hsr', 'character'), at(72))).toBe('Hard pity in 18');
  expect(describeRemaining(pool('nikke', 'character'), at(200))).toBe('Ready to exchange');
});

it('rounds time left down', () => {
  const now = new Date('2026-12-31T12:00:00Z');
  const left = (hours: number) => timeLeft(new Date(now.getTime() + hours * 3_600_000), now);
  expect(left(47)).toEqual({ amount: 1, unit: 'day' });
  expect(left(49)).toEqual({ amount: 2, unit: 'days' });
  expect(left(5.9)).toEqual({ amount: 5, unit: 'hours' });
  expect(left(0.5)).toEqual({ amount: 30, unit: 'minutes' });
  expect(left(-1)).toEqual({ amount: 0, unit: 'minutes' });
});
