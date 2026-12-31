import {
  collection, doc, getDocs, limit, orderBy, query, runTransaction, serverTimestamp,
  type DocumentData, type Timestamp, type Transaction,
} from 'firebase/firestore';
import { copiesAfterUndo, countCopies, previewPulls, type BatchSize } from '../domain/pullRules';
import { EMPTY_PITY, pityKey, type Outcome, type Pity, type PityState, type Pool } from '../domain/types';
import { DataError, guarded, requireConnection } from './errors';
import { db } from './firebase';

export interface PullHit {
  position: number;
  /** null for an item that isn't in our list yet. */
  itemId: string | null;
  name: string;
  featured: boolean;
}

export interface PullEntry {
  /** Made before saving, so a retry after a lost reply can't save the same pull twice. */
  pullId: string;
  gameId: string;
  poolKey: string;
  bannerId: string | null;
  size: BatchSize;
  hits: PullHit[];
  /** The pity the player saw in the preview. */
  before: Pity;
}

export interface SavedHit {
  position: number;
  itemId: string | null;
  name: string;
  atPity: number;
  outcome: Outcome;
}

export interface SavedPull {
  id: string;
  gameId: string;
  poolKey: string;
  size: BatchSize;
  hits: SavedHit[];
  pulledAt: Date;
}

const pullsOf = (uid: string) => collection(db, 'users', uid, 'pulls');
const pityRef = (uid: string, gameId: string, poolKey: string) =>
  doc(db, 'users', uid, 'pity', pityKey(gameId, poolKey));
const itemRef = (uid: string, itemId: string) => doc(db, 'users', uid, 'collection', itemId);

const toPity = (data: DocumentData | undefined): Pity =>
  data ? { count: data.count, guaranteed: data.guaranteed, lastPullId: data.lastPullId } : EMPTY_PITY;

const samePity = (a: Pity, b: Pity) =>
  a.count === b.count && a.guaranteed === b.guaranteed && a.lastPullId === b.lastPullId;

const transact = <T>(work: (tx: Transaction) => Promise<T>) =>
  guarded(async () => {
    requireConnection();
    return runTransaction(db, work);
  });

export const newPullId = () => doc(collection(db, 'pulls')).id;

/** Pity for every pool the player has pulled on, by pityKey. At most one small document per pool. */
export const getPity = (uid: string) =>
  guarded(async () => {
    const { docs } = await getDocs(collection(db, 'users', uid, 'pity'));
    return new Map(docs.map((d) => [d.id, toPity(d.data())]));
  });

/** The newest pull in any pool, or null. One read. */
export const getLastPull = (uid: string) =>
  guarded(async (): Promise<SavedPull | null> => {
    const { docs } = await getDocs(query(pullsOf(uid), orderBy('pulledAt', 'desc'), limit(1)));
    const data = docs[0]?.data();
    return data
      ? {
        id: docs[0]!.id, gameId: data.gameId, poolKey: data.poolKey, size: data.size, hits: data.hits,
        pulledAt: (data.pulledAt as Timestamp).toDate(),
      }
      : null;
  });

/**
 * Sets pity by hand. Clearing lastPullId stops an older pull from being undone,
 * which would put back the pity from before the correction.
 */
export async function correctPity(uid: string, gameId: string, poolKey: string, { count, guaranteed }: PityState): Promise<Pity> {
  const pity: Pity = { count, guaranteed, lastPullId: null };
  await transact(async (tx) => {
    tx.set(pityRef(uid, gameId, poolKey), { gameId, poolKey, ...pity, updatedAt: serverTimestamp() }, { merge: true });
  });
  return pity;
}

/** Saves the pull, pity and collection together. Returns the new pity. */
export function savePull(uid: string, entry: PullEntry): Promise<Pity> {
  const { pullId, gameId, poolKey, bannerId, size, hits } = entry;
  const pity = pityRef(uid, gameId, poolKey);
  const gained = countCopies(hits.map((hit) => hit.itemId));
  const names = new Map(hits.map((hit) => [hit.itemId, hit.name]));

  return transact(async (tx) => {
    // A transaction has to do all its reads before its first write.
    const itemIds = [...gained.keys()];
    const gameRef = doc(db, 'games', gameId);
    const [game, pityDoc, banner, items, listed] = await Promise.all([
      tx.get(gameRef),
      tx.get(pity),
      bannerId ? tx.get(doc(gameRef, 'banners', bannerId)) : null,
      Promise.all(itemIds.map((id) => tx.get(itemRef(uid, id)))),
      Promise.all(itemIds.map((id) => tx.get(doc(gameRef, 'items', id)))),
    ]);
    const before = toPity(pityDoc.data());
    if (before.lastPullId === pullId) return before; // An earlier try did save.
    if (!samePity(before, entry.before)) {
      throw new DataError('stale', 'Your pity changed somewhere else. Check the new preview, then save.');
    }

    const pool = game.data()?.pools[poolKey] as Pool | undefined;
    if (!pool) throw new DataError('invalid', "That pool doesn't exist any more.");
    if (banner && banner.data()?.poolKey !== poolKey) {
      throw new DataError('invalid', "That banner isn't in this pool any more.");
    }
    if (listed.some((item) => !item.exists())) {
      throw new DataError('invalid', "That item isn't in this game's list any more. Choose Not listed instead.");
    }
    const preview = previewPulls(pool, before, size, hits);
    if (preview.problem) throw new DataError('invalid', "These pulls don't add up. Check them and try again.");

    const after: Pity = { ...preview.after, lastPullId: pullId };
    const hitAt = new Map(hits.map((hit) => [hit.position, hit]));

    tx.set(doc(pullsOf(uid), pullId), {
      gameId, poolKey, bannerId, size,
      hits: preview.hits.map((result): SavedHit => ({
        position: result.position,
        itemId: hitAt.get(result.position)!.itemId,
        name: hitAt.get(result.position)!.name,
        atPity: result.atPity,
        outcome: result.outcome!,
      })),
      before: {
        ...before,
        copies: Object.fromEntries(items.map((item) => [item.id, item.data()?.copies ?? null])),
      },
      after: preview.after,
      pulledAt: serverTimestamp(),
    });
    tx.set(pity, { gameId, poolKey, ...after, updatedAt: serverTimestamp() }, { merge: true });
    for (const item of items) {
      // merge keeps the player's notes.
      tx.set(item.ref, {
        gameId,
        name: names.get(item.id),
        copies: (item.data()?.copies ?? 0) + gained.get(item.id)!,
        level: item.data()?.level ?? 1,
        updatedAt: serverTimestamp(),
      }, { merge: true });
    }
    return after;
  });
}

/** Undoes a pull if it's the latest in its pool. Returns the pity from before it. */
export function undoPull(uid: string, pullId: string): Promise<Pity> {
  return transact(async (tx) => {
    const pullRef = doc(pullsOf(uid), pullId);
    const pull = (await tx.get(pullRef)).data();
    if (!pull) throw new DataError('notLatest', 'That pull has already been undone.');

    const pity = pityRef(uid, pull.gameId, pull.poolKey);
    const gained = countCopies((pull.hits as SavedHit[]).map((hit) => hit.itemId));
    const [pityDoc, ...items] = await Promise.all([
      tx.get(pity),
      ...[...gained.keys()].map((id) => tx.get(itemRef(uid, id))),
    ]);
    if (pityDoc.data()?.lastPullId !== pullId) {
      throw new DataError('notLatest', 'You can only undo the latest pull in each pool.');
    }

    const before = toPity(pull.before);
    tx.set(pity, { ...before, updatedAt: serverTimestamp() }, { merge: true });
    for (const item of items) {
      const data = item.data();
      if (!data) continue; // The player already removed it.
      const copies = copiesAfterUndo(
        data.copies, gained.get(item.id)!, pull.before.copies[item.id] ?? null,
        data.level > 1 || Boolean(data.notes),
      );
      if (copies === null) tx.delete(item.ref);
      else tx.update(item.ref, { copies, updatedAt: serverTimestamp() });
    }
    tx.delete(pullRef);
    return before;
  });
}
