/** The sync's saving rules, against the Firestore emulator. */
import { initializeApp } from 'firebase-admin/app';
import { getFirestore, type DocumentData } from 'firebase-admin/firestore';
import { afterAll, beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { goodReplies, NOW, serve } from '../scripts/sync/sampleReplies';
import { sync } from '../scripts/sync/sync';

// Its own project, so clearing it can't disturb the other tests.
const db = getFirestore(initializeApp({ projectId: 'demo-sync-tests' }, 'sync-tests'));
const run = (replies = goodReplies()) => sync(db, serve(replies));
const all = async (name: string) =>
  new Map((await db.collection(name).get()).docs.map((d) => [d.id, d.data()] as [string, DocumentData]));
const DEADLY = 'zzz_challenge_1-1797537600';

beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now: NOW });
  for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {});
});
afterAll(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
beforeEach(async () => {
  for (const collection of await db.listCollections()) await db.recursiveDelete(collection);
});

it('saves rows that wait for approval, in the two synced collections only', async () => {
  expect(await run()).toBe(0);
  const events = await all('syncedEvents');
  expect(events.size).toBe(9);
  for (const row of [...events.values(), ...(await all('syncedCharacters')).values()]) {
    expect(row).toMatchObject({ approved: false, locked: false });
  }
  expect(events.get(DEADLY)).toMatchObject({ gameId: 'zzz', kind: 'challenge', name: 'Deadly Assault', source: 'ennead-zzz' });
  expect((await db.listCollections()).map((c) => c.id).sort()).toEqual(['syncedCharacters', 'syncedEvents']);
});

it("doesn't write or unapprove rows that haven't changed", async () => {
  await run();
  await db.doc(`syncedEvents/${DEADLY}`).update({ approved: true });
  const before = (await db.collection('syncedEvents').get()).docs.map((d) => d.updateTime.toMillis());
  await run();
  const after = await db.collection('syncedEvents').get();
  expect(after.docs.map((d) => d.updateTime.toMillis())).toEqual(before);
  expect((await all('syncedEvents')).get(DEADLY)?.approved).toBe(true);
});

it.each([
  ['name', { name: 'Deadly Assault, renamed' }],
  ['end', { end_time: 1798747200 }],
])('sends a row back for approval when its %s changes, and only that row', async (_, change) => {
  await run();
  for (const id of (await all('syncedEvents')).keys()) await db.doc(`syncedEvents/${id}`).update({ approved: true });
  const changed = goodReplies();
  Object.assign(changed['ennead-zzz'].challenges[0]!, change);
  await run(changed);
  const waiting = [...await all('syncedEvents')].filter(([, row]) => !row.approved);
  expect(waiting.map(([id]) => id)).toEqual([DEADLY]);
});

it('never touches a locked row', async () => {
  await run();
  await db.doc(`syncedEvents/${DEADLY}`).update({ name: 'Deadly, fixed', approved: true, locked: true });
  await run();
  expect((await all('syncedEvents')).get(DEADLY)).toMatchObject({ name: 'Deadly, fixed', approved: true, locked: true });
});

it('keeps the rows it has when a source goes bad', async () => {
  await run();
  const broken = goodReplies();
  Object.assign(broken['ennead-zzz'], { challenges: 'gone' });
  expect(await run(broken)).toBe(1);
  expect((await all('syncedEvents')).size).toBe(9);
});

it('carries on with the other sources when one fails to save', async () => {
  vi.spyOn(db, 'runTransaction').mockRejectedValueOnce(new Error('no quota'));
  expect(await run()).toBe(1);
  // Star Rail comes first, so only its 3 rows are missing.
  expect((await all('syncedEvents')).size).toBe(6);
});
