/** What pity and pull results say in words. */
import { hasGuarantee, type Preview } from './pullRules';
import type { PityState, Pool } from './types';

/** "a 5★", "an S-Rank", "an SSR" */
const withArticle = (rarity: string) => `${rarity.startsWith('S') ? 'an' : 'a'} ${rarity}`;

export const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export function describePity(pool: Pool, { count, guaranteed }: PityState): string {
  if (!pool.resetsOnTop) return `${count} of ${pool.hardPity} tickets`;
  if (!hasGuarantee(pool)) return `Pity ${count}`;
  return `Pity ${count}, ${guaranteed ? 'guaranteed' : pool.featuredOdds}`;
}

export function describePrompt(pool: Pool, size: number): string {
  const rarity = withArticle(pool.topRarity);
  return size === 1 ? `Tap it if it was ${rarity}` : `Tap the pull that was ${rarity}`;
}

export function describeResult(pool: Pool, preview: Preview): { title: string; note: string } {
  const { after, hits, problem } = preview;
  const top = pool.topRarity;
  if (problem?.kind === 'mustHit') {
    return {
      title: `Pull ${problem.position} has to be ${withArticle(top)}`,
      note: `It reaches hard pity (${pool.hardPity}). Mark which pull it was.`,
    };
  }
  return {
    title: pool.resetsOnTop ? `Pity will be ${after.count}` : `You'll have ${after.count} tickets`,
    note: !problem ? describeNext()
      : hasGuarantee(pool) ? `Choose who you got to work out the next ${top}.` : 'Choose who you got, then save.',
  };

  function describeNext(): string {
    if (!pool.resetsOnTop) {
      const left = pool.hardPity - after.count;
      return left > 0
        ? `${plural(left, 'more ticket')} for the featured ${top}. ${withArticle(top).replace(/^a/, 'A')} doesn't reset them.`
        : `Enough to exchange for the featured ${top}.`;
    }
    if (pool.featuredOdds === 'always') return `Every ${top} here is the featured one.`;
    if (!hasGuarantee(pool)) return 'This pool has no featured item.';

    const odds = after.guaranteed ? 'guaranteed featured' : `a ${pool.featuredOdds}`;
    switch (hits.at(-1)?.outcome) {
      case 'won': return `You won the ${pool.featuredOdds}. The next ${top} is ${odds} again.`;
      case 'lost': return `You lost the ${pool.featuredOdds}. The next ${top} is ${odds}.`;
      case 'guaranteed': return `That was your guaranteed ${top}. The next one is ${odds}.`;
      default: return `No ${top} in this batch. The next one is still ${odds}.`;
    }
  }
}

/** Short answer to "what's the next one?" for a list. */
export function describeOdds(pool: Pool, { guaranteed }: PityState): string {
  if (!pool.resetsOnTop) return 'Exchange tickets';
  if (pool.featuredOdds === 'always') return 'Always featured';
  if (!hasGuarantee(pool)) return 'No featured item';
  return guaranteed ? 'Guaranteed' : pool.featuredOdds;
}

export function describeRemaining(pool: Pool, { count }: PityState): string {
  const left = Math.max(0, pool.hardPity - count);
  if (!pool.resetsOnTop) return left ? `${plural(left, 'ticket')} to go` : 'Ready to exchange';
  return `Hard pity in ${left}`;
}

/** The big line above the pull sheet. */
export function describeHeadline(pool: Pool, pity: PityState): { title: string; note: string } {
  const { count } = pity;
  const left = pool.hardPity - count;
  const top = pool.topRarity;
  if (!pool.resetsOnTop) {
    return {
      title: left > 0 ? `${plural(left, 'ticket')} until an exchange` : `You can exchange for an ${top}`,
      note: `${pool.name}. ${count} of ${pool.hardPity} tickets. ${top}s don't reset them.`,
    };
  }
  const toSoft = (pool.softPity ?? pool.hardPity) - count;
  const next = pool.featuredOdds === 'always' ? 'always the featured one'
    : !hasGuarantee(pool) ? 'from the standard list'
      : pity.guaranteed ? 'guaranteed featured' : `a ${pool.featuredOdds}`;
  return {
    title: left === 1 ? `Your next pull is ${withArticle(top)}`
      : toSoft > 0 ? `${plural(toSoft, 'pull')} until soft pity`
        : `${left} pulls until hard pity`,
    note: `${pool.name}. ${count} of ${pool.hardPity}, next ${top} is ${next}.${toSoft > 0 ? '' : ' Soft pity is on.'}`,
  };
}
