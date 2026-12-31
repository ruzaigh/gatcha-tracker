import { FieldValue, Timestamp, type DocumentData, type Firestore } from 'firebase-admin/firestore';
import type { Row } from './sources';

export interface Saved { written: number; unchanged: number; locked: number }

/** The only two collections the sync writes to. */
function pathOf(row: Row): string {
  return 'kind' in row
    ? `syncedEvents/${row.gameId}_${row.kind}_${row.externalId}`
    : `syncedCharacters/${row.gameId}_${row.externalId}`;
}

function contentOf(row: Row, source: string): DocumentData {
  if (!('kind' in row)) return { ...row, source };
  return {
    ...row,
    startsAt: Timestamp.fromDate(row.startsAt),
    endsAt: row.endsAt && Timestamp.fromDate(row.endsAt),
    source,
  };
}

const same = (a: unknown, b: unknown) => (a instanceof Timestamp && b instanceof Timestamp ? a.isEqual(b) : a === b);

/**
 * Saves one source's rows, all or none. New and changed rows wait for approval, locked
 * rows are never touched, and unchanged rows aren't written. The transaction means an
 * admin locking a row at the same moment still wins.
 */
export function save(db: Firestore, source: string, rows: Row[]): Promise<Saved> {
  const contents = new Map(rows.map((row) => [pathOf(row), contentOf(row, source)]));
  return db.runTransaction(async (tx) => {
    const saved: Saved = { written: 0, unchanged: 0, locked: 0 };
    const current = await tx.getAll(...[...contents.keys()].map((path) => db.doc(path)));
    for (const row of current) {
      const content = contents.get(row.ref.path)!;
      const old = row.data();
      if (old?.locked) {
        saved.locked++;
      } else if (old && Object.entries(content).every(([key, value]) => same(old[key], value))) {
        saved.unchanged++;
      } else {
        const next = { ...content, approved: false, syncedAt: FieldValue.serverTimestamp() };
        if (old) tx.update(row.ref, next);
        else tx.create(row.ref, { ...next, locked: false });
        saved.written++;
      }
    }
    return saved;
  });
}
