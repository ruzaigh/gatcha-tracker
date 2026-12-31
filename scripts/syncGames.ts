/**
 * Copies game events, banners and characters into syncedEvents and syncedCharacters.
 *
 *   npm run sync -- --dry-run    Show the rows. Needs no key and saves nothing.
 *   npm run sync                 Save them. GitHub Actions runs this once a day.
 *
 * The sources are fan-run and the Admin SDK skips the security rules, so every check
 * happens in scripts/sync. Nothing appears in the app until an admin approves it.
 */
import { cert, initializeApp, type ServiceAccount } from 'firebase-admin/app';
import { getFirestore, type Firestore } from 'firebase-admin/firestore';
import { sync } from './sync/sync';

function connect(): Firestore {
  if (process.env.FIRESTORE_EMULATOR_HOST) return getFirestore(initializeApp({ projectId: 'demo-gacha-tracker' }));
  const key = process.env.SYNC_SERVICE_ACCOUNT;
  if (!key) throw new Error('SYNC_SERVICE_ACCOUNT is not set. See "Daily sync" in the README.');
  try {
    return getFirestore(initializeApp({ credential: cert(JSON.parse(key) as ServiceAccount) }));
  } catch {
    // The real error can quote part of the key.
    throw new Error('SYNC_SERVICE_ACCOUNT is not a valid service account key.');
  }
}

const args = process.argv.slice(2);
if (args.some((arg) => arg !== '--dry-run')) {
  console.error('The only option is --dry-run.');
  process.exit(1);
}

try {
  const failed = await sync(args.includes('--dry-run') ? null : connect());
  process.exitCode = failed ? 1 : 0;
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
}
