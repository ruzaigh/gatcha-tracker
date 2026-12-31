import { readFileSync } from 'node:fs';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import {
  collection, collectionGroup, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc,
  Timestamp, updateDoc, where, writeBatch, type Firestore,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { GAMES } from '../scripts/gameData';
import { MAX_HITS } from '../src/domain/pullRules';

const CODE = 'a-long-random-invite-code';
let env: RulesTestEnvironment;
let ana: Firestore, ben: Firestore, outsider: Firestore, guest: Firestore, admin: Firestore;

const as = (uid: string, claims = {}) => env.authenticatedContext(uid, claims).firestore() as unknown as Firestore;

const now = () => serverTimestamp();
const pity = (change = {}) =>
  ({ gameId: 'hsr', poolKey: 'character', count: 10, guaranteed: false, lastPullId: 'p1', updatedAt: now(), ...change });
const hit = (change = {}) => ({ position: 4, itemId: 'hsr_welt', name: 'Welt', atPity: 76, outcome: 'lost', ...change });
const pull = (change = {}) => ({
  gameId: 'hsr', poolKey: 'character', bannerId: null, size: 10, hits: [hit()],
  before: { count: 72, guaranteed: false, lastPullId: null, copies: { hsr_welt: null } },
  after: { count: 6, guaranteed: true }, pulledAt: now(), ...change,
});
const item = (change = {}) => ({ gameId: 'hsr', name: 'Welt', copies: 1, updatedAt: now(), ...change });
const banner = (change = {}) => ({
  gameId: 'hsr', poolKey: 'character', name: 'A banner',
  featured: [{ itemId: 'hsr_acheron', name: 'Acheron', kind: 'character' }],
  startsAt: Timestamp.fromMillis(1), endsAt: Timestamp.fromMillis(2), ...change,
});

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: 'demo-rules-tests',
    firestore: { host: '127.0.0.1', port: 8080, rules: readFileSync('firestore.rules', 'utf8') },
  });
  ana = as('ana');
  ben = as('ben');
  outsider = as('outsider');
  admin = as('boss', { admin: true });
  guest = env.unauthenticatedContext().firestore() as unknown as Firestore;
});
afterAll(() => env.cleanup());

beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore() as unknown as Firestore;
    const batch = writeBatch(db);
    batch.set(doc(db, 'config/invite'), { code: CODE });
    batch.set(doc(db, 'games/hsr'), GAMES.find((g) => g.id === 'hsr')!);
    batch.set(doc(db, 'games/nikke'), GAMES.find((g) => g.id === 'nikke')!);
    batch.set(doc(db, 'games/hsr/items/hsr_welt'), { name: 'Welt', kind: 'character', rarity: '5★', inStandardPool: true });
    batch.set(doc(db, 'games/hsr/banners/b1'), banner());
    for (const uid of ['ana', 'ben', 'boss']) {
      batch.set(doc(db, 'members', uid), { inviteCode: CODE, joinedAt: Timestamp.now() });
      batch.set(doc(db, 'users', uid), { displayName: uid });
    }
    batch.set(doc(db, 'users/ben/pity/hsr_character'), { ...pity(), updatedAt: Timestamp.now() });
    batch.set(doc(db, 'users/ben/pulls/p1'), { ...pull(), pulledAt: Timestamp.now() });
    batch.set(doc(db, 'users/ben/collection/hsr_welt'), { ...item(), updatedAt: Timestamp.now() });
    batch.set(doc(db, 'users/ben/stamina/hsr'), { value: 1, reserve: 0, updatedAt: Timestamp.now() });
    batch.set(doc(db, 'users/ben/cleared/e1'), { clearedAt: Timestamp.now() });
    for (const name of ['syncedEvents', 'syncedCharacters']) {
      batch.set(doc(db, name, 'yes'), { name: 'Yes', approved: true, locked: false });
      batch.set(doc(db, name, 'no'), { name: 'No', approved: false, locked: false });
    }
    await batch.commit();
  });
});

describe('joining', () => {
  const join = (db: Firestore, uid: string, member: object, profile: object = { displayName: 'New' }) => {
    const batch = writeBatch(db);
    batch.set(doc(db, 'members', uid), member);
    batch.set(doc(db, 'users', uid), profile);
    return batch.commit();
  };

  it('works with the right code', async () => {
    await assertSucceeds(join(outsider, 'outsider', { inviteCode: CODE, joinedAt: now() }));
    await assertSucceeds(getDoc(doc(outsider, 'games/hsr')));
  });

  it.each([
    ['a wrong code', { inviteCode: 'b-long-random-invite-code', joinedAt: now() }],
    ['a code of the wrong type', { inviteCode: true, joinedAt: now() }],
    ['no code', { joinedAt: now() }],
    ['a made-up join time', { inviteCode: CODE, joinedAt: Timestamp.fromMillis(1) }],
    ['an extra admin field', { inviteCode: CODE, joinedAt: now(), admin: true }],
  ])('refuses %s', async (_, member) => {
    await assertFails(join(outsider, 'outsider', member));
  });

  it("refuses someone else's membership, and guests", async () => {
    await assertFails(setDoc(doc(outsider, 'members/other'), { inviteCode: CODE, joinedAt: now() }));
    await assertFails(setDoc(doc(guest, 'members/other'), { inviteCode: CODE, joinedAt: now() }));
  });

  it('refuses everyone if the stored code is blank or missing', async () => {
    await env.withSecurityRulesDisabled((c) => c.firestore().doc('config/invite').set({ code: '' }));
    await assertFails(setDoc(doc(outsider, 'members/outsider'), { inviteCode: '', joinedAt: now() }));
    await env.withSecurityRulesDisabled((c) => c.firestore().doc('config/invite').delete());
    await assertFails(setDoc(doc(outsider, 'members/outsider'), { inviteCode: CODE, joinedAt: now() }));
  });

  it('never lets a client read or change the code', async () => {
    for (const db of [ana, outsider, guest, admin]) {
      await assertFails(getDoc(doc(db, 'config/invite')));
      await assertFails(setDoc(doc(db, 'config/invite'), { code: CODE }));
    }
  });

  it("shows a player only their own membership, and doesn't let them change it", async () => {
    await assertSucceeds(getDoc(doc(outsider, 'members/outsider')));
    await assertFails(getDoc(doc(ana, 'members/ben')));
    await assertFails(getDocs(collection(ana, 'members')));
    await assertFails(updateDoc(doc(ana, 'members/ana'), { joinedAt: now() }));
    await assertFails(deleteDoc(doc(ana, 'members/ana')));
  });
});

describe("another player's data", () => {
  const paths = [
    ['users/ben', { displayName: 'Hacked' }],
    ['users/ben/pity/hsr_character', pity()],
    ['users/ben/pulls/p1', pull()],
    ['users/ben/collection/hsr_welt', item()],
    ['users/ben/stamina/hsr', { value: 1, reserve: 0, updatedAt: now() }],
    ['users/ben/cleared/e1', { clearedAt: now() }],
  ] as const;

  it.each(paths)("%s can't be read, changed or deleted", async (path, data) => {
    for (const db of [ana, outsider, guest, admin]) {
      await assertFails(getDoc(doc(db, path)));
      await assertFails(setDoc(doc(db, path), data));
      await assertFails(deleteDoc(doc(db, path)));
    }
    await assertSucceeds(getDoc(doc(ben, path)));
  });

  it("can't be listed", async () => {
    for (const name of ['pity', 'pulls', 'collection', 'stamina', 'cleared']) {
      await assertFails(getDocs(collection(ana, 'users/ben', name)));
      await assertFails(getDocs(collectionGroup(ana, name)));
      await assertSucceeds(getDocs(collection(ben, 'users/ben', name)));
    }
    await assertFails(getDocs(collection(ana, 'users')));
  });
});

describe('non-members', () => {
  it('see nothing, not even their own data', async () => {
    for (const db of [outsider, guest]) {
      for (const path of ['games/hsr', 'games/hsr/items/hsr_welt', 'games/hsr/banners/b1', 'syncedEvents/yes',
        'syncedCharacters/yes', 'users/outsider', 'users/outsider/pity/hsr_character']) {
        await assertFails(getDoc(doc(db, path)));
      }
      await assertFails(getDocs(collectionGroup(db, 'banners')));
    }
    await assertFails(setDoc(doc(outsider, 'users/outsider'), { displayName: 'Me' }));
    await assertFails(setDoc(doc(outsider, 'users/outsider/pity/hsr_character'), pity()));
  });

  it('lose access when their membership is removed', async () => {
    await env.withSecurityRulesDisabled((c) => c.firestore().doc('members/ben').delete());
    await assertFails(getDoc(doc(ben, 'users/ben/pity/hsr_character')));
  });
});

describe('admin', () => {
  it("can't be claimed by a player", async () => {
    await assertFails(setDoc(doc(ana, 'users/ana'), { displayName: 'Ana', admin: true }));
    await assertFails(setDoc(doc(ana, 'games/hsr/banners/mine'), banner()));
    // The claim has to be exactly true.
    await assertFails(setDoc(doc(as('ana', { admin: 'true' }), 'games/hsr/banners/mine'), banner()));
  });

  it('can add banners and items, but not change pity numbers', async () => {
    await assertSucceeds(setDoc(doc(admin, 'games/hsr/banners/new'), banner()));
    await assertSucceeds(setDoc(doc(admin, 'games/hsr/items/new'),
      { name: 'New', kind: 'character', rarity: '5★', inStandardPool: false }));
    await assertFails(updateDoc(doc(admin, 'games/hsr'), { name: 'Changed' }));
  });

  it.each([
    ['ends before it starts', { startsAt: Timestamp.fromMillis(3) }],
    ['has a text date', { endsAt: '2026-12-31' }],
    ['belongs to another game', { gameId: 'zzz' }],
    ['has a broken featured item', { featured: [{ itemId: 'x', name: 'X', kind: 'boat' }] }],
    ['has an extra field', { url: 'https://example.com' }],
  ])('is refused a banner that %s', async (_, change) => {
    await assertFails(setDoc(doc(admin, 'games/hsr/banners/bad'), banner(change)));
  });
});

describe('synced rows', () => {
  it.each(['syncedEvents', 'syncedCharacters'])('%s: players only see approved ones', async (name) => {
    await assertSucceeds(getDoc(doc(ana, name, 'yes')));
    await assertFails(getDoc(doc(ana, name, 'no')));
    await assertFails(getDocs(collection(ana, name)));
    const found = await assertSucceeds(getDocs(query(collection(ana, name), where('approved', '==', true))));
    expect(found.size).toBe(1);
  });

  it.each(['syncedEvents', 'syncedCharacters'])('%s: only admins review, and only the two switches', async (name) => {
    await assertFails(updateDoc(doc(ana, name, 'yes'), { approved: false }));
    await assertSucceeds(updateDoc(doc(admin, name, 'no'), { approved: true, locked: true }));
    await assertFails(updateDoc(doc(admin, name, 'no'), { name: 'Renamed' }));
    await assertFails(updateDoc(doc(admin, name, 'no'), { approved: 'yes' }));
    await assertFails(setDoc(doc(admin, name, 'new'), { name: 'New', approved: true, locked: false }));
  });
});

describe('bad values', () => {
  const refuses = (path: string, make: (change?: object) => object, cases: [string, object][]) => {
    it(`${path} accepts a good one`, () => assertSucceeds(setDoc(doc(ana, path), make())));
    it.each(cases)(`${path} refuses %s`, (_, change) => assertFails(setDoc(doc(ana, path), make(change))));
  };

  refuses('users/ana', (change = {}) => ({ displayName: 'Ana', ...change }), [
    ['an empty name', { displayName: '' }],
    ['a long name', { displayName: 'x'.repeat(41) }],
    ['a number', { displayName: 7 }],
  ]);

  refuses('users/ana/pity/hsr_character', pity, [
    ['a negative count', { count: -1 }],
    ['a count at hard pity', { count: 90 }],
    ['a decimal', { count: 1.5 }],
    ['text', { count: '10' }],
    ['a pool that does not match its id', { poolKey: 'weapon' }],
    ['a made-up time', { updatedAt: Timestamp.fromMillis(1) }],
    ['an extra field', { cheat: true }],
  ]);

  it('checks pity against the right pool', async () => {
    const save = (key: string, change: object) => setDoc(doc(ana, 'users/ana/pity', key), pity(change));
    await assertFails(save('hsr_standard', { poolKey: 'standard', guaranteed: true }));
    await assertFails(save('hsr_nope', { poolKey: 'nope' }));
    await assertFails(save('nope_character', { gameId: 'nope' }));
    // NIKKE tickets don't stop at 200.
    await assertSucceeds(save('nikke_character', { gameId: 'nikke', count: 205 }));
  });

  refuses('users/ana/pulls/p1', pull, [
    ['a batch of 5', { size: 5 }],
    ['more hits than pulls', { size: 1, hits: [hit(), hit()] }],
    ['7 hits', { hits: Array.from({ length: MAX_HITS + 1 }, () => hit()) }],
    ['a bad last hit', { hits: [...Array.from({ length: MAX_HITS - 1 }, () => hit()), hit({ position: 11 })] }],
    ['a made-up outcome', { hits: [hit({ outcome: 'cheated' })] }],
    ['a hit with an extra field', { hits: [hit({ html: '<b>' })] }],
    ['a hit with a missing field', { hits: [{ position: 4, itemId: null, name: 'Welt', atPity: 76 }] }],
    ['hits that are not a list', { hits: { 0: hit() } }],
    ['a missing before', { before: {} }],
    ['a made-up time', { pulledAt: Timestamp.fromMillis(1) }],
    ['an extra field', { note: 'hi' }],
  ]);

  it('accepts the most hits a batch can hold', () =>
    assertSucceeds(setDoc(doc(ana, 'users/ana/pulls/p1'), pull({ hits: Array.from({ length: MAX_HITS }, () => hit()) }))));

  it("doesn't let a saved pull be edited", () =>
    assertFails(updateDoc(doc(ben, 'users/ben/pulls/p1'), { size: 1 })));

  refuses('users/ana/collection/hsr_welt', item, [
    ['negative copies', { copies: -1 }],
    ['level 0', { level: 0 }],
    ['long notes', { notes: 'x'.repeat(501) }],
    ['notes that are not text', { notes: { a: 1 } }],
  ]);

  refuses('users/ana/stamina/hsr', (change = {}) => ({ value: 100, reserve: 0, updatedAt: now(), ...change }), [
    ['a negative value', { value: -1 }],
    ['text', { reserve: 'lots' }],
  ]);

  refuses('users/ana/cleared/e1', (change = {}) => ({ clearedAt: now(), ...change }), [
    ['a made-up time', { clearedAt: Timestamp.fromMillis(1) }],
  ]);

  it('denies anything the rules do not mention', async () => {
    for (const path of ['other/x', 'users/ana/secrets/x', 'games/hsr/other/x']) {
      await assertFails(setDoc(doc(admin, path), { a: 1 }));
      await assertFails(getDoc(doc(ana, path)));
    }
  });
});
