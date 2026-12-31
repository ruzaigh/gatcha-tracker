import { describe, expect, it } from 'vitest';
import { copiesAfterUndo, countCopies, duplicates, previewPulls } from './pullRules';
import type { Pool } from './types';

const character: Pool = {
  name: 'Character event', topRarity: '5★', softPity: 74, hardPity: 90, resetsOnTop: true,
  featuredOdds: '50/50', kinds: ['character'], hasBanners: true,
};
const weapon: Pool = { ...character, hardPity: 80, featuredOdds: 'always' };
const standard: Pool = { ...character, featuredOdds: 'none' };
const tickets: Pool = { ...character, softPity: null, hardPity: 200, resetsOnTop: false, featuredOdds: 'none' };

const at = (count: number, guaranteed = false) => ({ count, guaranteed });
const hit = (position: number, featured: boolean | null) => ({ position, featured });

describe('pity', () => {
  it('adds the batch when nothing lands', () => {
    expect(previewPulls(character, at(72), 10, []).after).toEqual(at(82));
    expect(previewPulls(character, at(72), 1, []).after).toEqual(at(73));
  });

  it('counts from the pull after the 5★', () => {
    const preview = previewPulls(character, at(72), 10, [hit(4, false)]);
    expect(preview.hits[0]?.atPity).toBe(76);
    expect(preview.counts).toEqual([73, 74, 75, 76, 1, 2, 3, 4, 5, 6]);
    expect(preview.after).toEqual(at(6, true));
  });

  it('resets to 0 when the last pull lands', () => {
    expect(previewPulls(character, at(10), 1, [hit(1, true)]).after.count).toBe(0);
  });

  it('refuses to pass hard pity without a 5★', () => {
    expect(previewPulls(character, at(85), 10, []).problem).toEqual({ kind: 'mustHit', position: 5 });
    expect(previewPulls(character, at(79), 10, []).problem).toBeNull();
    expect(previewPulls(character, at(80), 10, []).problem).toEqual({ kind: 'mustHit', position: 10 });
    expect(previewPulls(character, at(85), 10, [hit(5, true)]).problem).toBeNull();
  });

  it('handles two 5★ in one batch', () => {
    const preview = previewPulls(character, at(70), 10, [hit(2, false), hit(9, true)]);
    expect(preview.hits.map((h) => [h.atPity, h.outcome])).toEqual([[72, 'lost'], [7, 'guaranteed']]);
    expect(preview.after).toEqual(at(1, false));
  });
});

describe('50/50', () => {
  it.each([
    [false, true, 'won', false],
    [false, false, 'lost', true],
    [true, true, 'guaranteed', false],
  ] as const)('guaranteed %s, featured %s: %s', (guaranteed, featured, outcome, next) => {
    const preview = previewPulls(character, at(20, guaranteed), 1, [hit(1, featured)]);
    expect(preview.hits[0]?.outcome).toBe(outcome);
    expect(preview.after.guaranteed).toBe(next);
  });

  it('keeps the guarantee while nothing lands', () => {
    expect(previewPulls(character, at(20, true), 10, []).after).toEqual(at(30, true));
  });

  it('refuses a standard item when the featured one is guaranteed', () => {
    expect(previewPulls(character, at(20, true), 1, [hit(1, false)]).problem?.kind).toBe('mustBeFeatured');
    expect(previewPulls(weapon, at(20), 1, [hit(1, false)]).problem?.kind).toBe('mustBeFeatured');
  });

  it('waits for a choice', () => {
    const preview = previewPulls(character, at(20), 1, [hit(1, null)]);
    expect(preview.problem?.kind).toBe('chooseItem');
    expect(preview.hits[0]?.outcome).toBeNull();
  });

  it('never applies to pools without one', () => {
    for (const pool of [weapon, standard]) {
      const preview = previewPulls(pool, at(5), 1, [hit(1, true)]);
      expect(preview.hits[0]?.outcome).toBe('none');
      expect(preview.after.guaranteed).toBe(false);
    }
  });
});

describe('NIKKE tickets', () => {
  it('keeps counting through SSRs and past 200', () => {
    expect(previewPulls(tickets, at(195), 10, [hit(3, true)])).toMatchObject({ after: at(205), problem: null });
  });
});

describe('duplicates', () => {
  it('counts copies and ignores unlisted items', () => {
    expect([...countCopies(['a', 'b', 'a', null])]).toEqual([['a', 2], ['b', 1]]);
    expect([0, 1, 3].map(duplicates)).toEqual([0, 0, 2]);
  });

  it('undoes copies without losing later changes', () => {
    expect(copiesAfterUndo(1, 1, null, false)).toBeNull();
    expect(copiesAfterUndo(1, 1, null, true)).toBe(0);
    expect(copiesAfterUndo(3, 1, 2, false)).toBe(2);
    expect(copiesAfterUndo(5, 1, 2, false)).toBe(4);
  });
});
