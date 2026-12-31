/** Runs the app's own data layer against the emulators, with the real security rules on. */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { doc, getDoc, serverTimestamp, setDoc } from 'firebase/firestore';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { GAMES } from '../scripts/gameData';
import { SAMPLE_INVITE } from '../scripts/sampleData';
import { auth, db } from '../src/data/firebase';
import { getPity, newPullId, savePull, undoPull, type PullEntry } from '../src/data/pulls';
import { join, register, signIn } from '../src/data/session';
import { EMPTY_PITY, type Pity } from '../src/domain/types';

const admin = getFirestore(initializeApp({ projectId: 'demo-gacha-tracker' }));
let uid: string;

const newPlayer = async () => {
  await register(`${crypto.randomUUID()}@example.com`, 'password123');
  return auth.currentUser!.uid;
};
const welt = { itemId: 'hsr_welt', name: 'Welt', featured: false };
const acheron = { itemId: 'hsr_acheron', name: 'Acheron', featured: true };
const entry = (change: Partial<PullEntry> = {}): PullEntry => ({
  pullId: newPullId(), gameId: 'hsr', poolKey: 'character', bannerId: null, size: 10, hits: [], before: EMPTY_PITY, ...change,
});
const read = async (path: string) => (await getDoc(doc(db, 'users', uid, path))).data();
const pityNow = async () => (await getPity(uid)).get('hsr_character');

beforeAll(async () => {
  await admin.doc('config/invite').set({ code: SAMPLE_INVITE });
  await admin.doc('games/hsr').set(GAMES.find((g) => g.id === 'hsr')!);
});
beforeEach(async () => {
  uid = await newPlayer();
  await join(uid, 'Tester', SAMPLE_INVITE);
});
afterEach(() => vi.unstubAllGlobals());

describe('signing in', () => {
  it('turns a wrong invite code or password into a clear message', async () => {
    const other = await newPlayer();
    await expect(join(other, 'Other', 'not-the-right-invite-code')).rejects.toThrow("invite code isn't right");
    await expect(signIn('nobody@example.com', 'password123')).rejects.toThrow("don't match an account");
  });
});

describe('savePull', () => {
  it('saves the pull, pity and collection together', async () => {
    const pull = entry({ hits: [{ position: 4, ...welt }] });
    const after = await savePull(uid, pull);

    expect(after).toEqual({ count: 6, guaranteed: true, lastPullId: pull.pullId });
    expect(await pityNow()).toEqual(after);
    expect(await read('collection/hsr_welt')).toMatchObject({ copies: 1, name: 'Welt' });
    expect(await read(`pulls/${pull.pullId}`)).toMatchObject({
      size: 10,
      hits: [{ position: 4, itemId: 'hsr_welt', atPity: 4, outcome: 'lost' }],
      before: { count: 0, guaranteed: false, lastPullId: null, copies: { hsr_welt: null } },
      after: { count: 6, guaranteed: true },
    });
  });

  it('saves nothing if any part is refused', async () => {
    // The name is too long for the rules, which refuses the whole transaction.
    const pull = entry({ hits: [{ position: 4, ...welt, name: 'x'.repeat(81) }] });
    await expect(savePull(uid, pull)).rejects.toMatchObject({ code: 'denied' });
    expect(await pityNow()).toBeUndefined();
    expect(await read('collection/hsr_welt')).toBeUndefined();
    expect(await read(`pulls/${pull.pullId}`)).toBeUndefined();
  });

  it("keeps the player's level and notes when a duplicate lands", async () => {
    await setDoc(doc(db, 'users', uid, 'collection/hsr_welt'),
      { gameId: 'hsr', name: 'Welt', copies: 2, level: 80, notes: 'Main', updatedAt: serverTimestamp() });
    const pull = entry({ hits: [{ position: 1, ...welt }] });
    await savePull(uid, pull);
    expect(await read('collection/hsr_welt')).toMatchObject({ copies: 3, level: 80, notes: 'Main' });
    await undoPull(uid, pull.pullId);
    expect(await read('collection/hsr_welt')).toMatchObject({ copies: 2, level: 80, notes: 'Main' });
  });

  it('counts two copies of one item in one batch', async () => {
    const pull = entry({ poolKey: 'standard', hits: [{ position: 1, ...welt }, { position: 8, ...welt }] });
    await savePull(uid, pull);
    expect(await read('collection/hsr_welt')).toMatchObject({ copies: 2 });
  });

  it('saves once when the same pull is sent again after a lost reply', async () => {
    const pull = entry({ hits: [{ position: 4, ...welt }] });
    const first = await savePull(uid, pull);
    expect(await savePull(uid, pull)).toEqual(first);
    expect(await read('collection/hsr_welt')).toMatchObject({ copies: 1 });
  });

  it('refuses when the pity changed since the preview', async () => {
    await savePull(uid, entry());
    await expect(savePull(uid, entry())).rejects.toMatchObject({ code: 'stale' });
    expect((await pityNow())?.count).toBe(10);
  });

  it('refuses pulls that break the rules', async () => {
    let before: Pity = EMPTY_PITY;
    for (let i = 0; i < 8; i++) before = await savePull(uid, entry({ before }));
    expect(before.count).toBe(80);
    await expect(savePull(uid, entry({ before }))).rejects.toMatchObject({ code: 'invalid' });
  });

  it('says so when the player is offline', async () => {
    vi.stubGlobal('navigator', { onLine: false });
    await expect(savePull(uid, entry())).rejects.toMatchObject({ code: 'offline' });
  });
});

describe('undoPull', () => {
  it('puts back pity, guarantee and collection, one pull at a time', async () => {
    const lost = entry({ hits: [{ position: 10, ...welt }] });
    const afterLost = await savePull(uid, lost);
    const won = entry({ before: afterLost, hits: [{ position: 2, ...acheron }] });
    await savePull(uid, won);
    expect(await pityNow()).toMatchObject({ count: 8, guaranteed: false });

    await expect(undoPull(uid, lost.pullId)).rejects.toMatchObject({ code: 'notLatest' });

    expect(await undoPull(uid, won.pullId)).toEqual(afterLost);
    expect(await read('collection/hsr_acheron')).toBeUndefined();
    expect(await read(`pulls/${won.pullId}`)).toBeUndefined();

    expect(await undoPull(uid, lost.pullId)).toEqual(EMPTY_PITY);
    expect(await read('collection/hsr_welt')).toBeUndefined();
  });

  it("can't be done twice", async () => {
    const pull = entry();
    await savePull(uid, pull);
    await undoPull(uid, pull.pullId);
    await expect(undoPull(uid, pull.pullId)).rejects.toMatchObject({ code: 'notLatest' });
  });
});
