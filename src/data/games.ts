import {
  collection, collectionGroup, getDocs, query, Timestamp, where,
  type DocumentData, type QueryDocumentSnapshot,
} from 'firebase/firestore';
import type { Banner, Game, Item } from '../domain/types';
import { guarded } from './errors';
import { db } from './firebase';

/** Game data rarely changes, so each query runs once per visit. A failed one can be retried. */
const cache = new Map<string, Promise<unknown>>();
function once<T>(key: string, load: () => Promise<T>): Promise<T> {
  const cached = cache.get(key) as Promise<T> | undefined;
  if (cached) return cached;
  const loading = guarded(load);
  cache.set(key, loading);
  loading.catch(() => cache.delete(key));
  return loading;
}

const withId = <T extends { id: string }>(snapshot: QueryDocumentSnapshot<DocumentData>) =>
  ({ ...snapshot.data(), id: snapshot.id }) as T;

export const getGames = () =>
  once('games', async () => {
    const { docs } = await getDocs(collection(db, 'games'));
    return docs.map((d) => withId<Game>(d)).sort((a, b) => a.order - b.order);
  });

/** Banners running now, for every game, soonest to end first. */
export const getCurrentBanners = () =>
  once('banners', async () => {
    const now = new Date();
    const { docs } = await getDocs(
      query(collectionGroup(db, 'banners'), where('endsAt', '>', Timestamp.fromDate(now))),
    );
    return docs
      .map((d): Banner => {
        const data = d.data();
        return {
          ...withId<Banner>(d),
          startsAt: (data.startsAt as Timestamp).toDate(),
          endsAt: (data.endsAt as Timestamp).toDate(),
        };
      })
      .filter((banner) => banner.startsAt <= now)
      .sort((a, b) => a.endsAt.getTime() - b.endsAt.getTime());
  });

/** What you can get when you miss the featured item. Skips limited items to save reads. */
export const getStandardItems = (gameId: string) =>
  once(`items/${gameId}`, async () => {
    const { docs } = await getDocs(
      query(collection(db, 'games', gameId, 'items'), where('inStandardPool', '==', true)),
    );
    return docs.map((d) => withId<Item>(d)).sort((a, b) => a.name.localeCompare(b.name));
  });
