import type { Firestore } from 'firebase-admin/firestore';
import { SourceError } from './checks';
import { download } from './download';
import { save } from './save';
import { SOURCES } from './sources';

/** Syncs every source. One failing never stops the others. Returns how many failed. */
export async function sync(db: Firestore | null, get: typeof fetch = fetch): Promise<number> {
  let failed = 0;
  for (const { name, url, read } of SOURCES) {
    try {
      const rows = read(await download(url, get));
      if (!rows.length) throw new SourceError('reply was empty');
      if (db) {
        const { written, unchanged, locked } = await save(db, name, rows);
        console.log(`${name}: ${written} written, ${unchanged} unchanged, ${locked} locked`);
      } else {
        console.log(`${name}: would check ${rows.length} rows`);
        for (const row of rows) console.log(`  ${JSON.stringify(row)}`);
      }
    } catch (error) {
      failed++;
      console.error(`${name}: skipped, your existing rows are unchanged (${error instanceof Error ? error.message : error})`);
    }
  }
  return failed;
}
