/** Fills the local emulators with sample data. Runs as part of `npm run dev`. */
import { initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';
import { pityKey } from '../src/domain/types';
import { GAMES } from './gameData';
import { SAMPLE_BANNERS, SAMPLE_INVITE, SAMPLE_ITEMS, SAMPLE_PASSWORD, SAMPLE_PITY } from './sampleData';

// The Admin SDK would happily write to a real project, so insist on the emulators.
if (!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST) {
  throw new Error('The emulators are not running. Use `npm run dev`, which starts them first.');
}

const app = initializeApp({ projectId: 'demo-gacha-tracker' });
const auth = getAuth(app);
const db = getFirestore(app);
const daysFromNow = (days: number) => Timestamp.fromMillis(Date.now() + days * 86_400_000);

const batch = db.batch();
batch.set(db.doc('config/invite'), { code: SAMPLE_INVITE });
for (const { id, ...game } of GAMES) batch.set(db.doc(`games/${id}`), game);
for (const { id, gameId, ...item } of SAMPLE_ITEMS) batch.set(db.doc(`games/${gameId}/items/${id}`), item);
for (const { id, endsInDays, ...banner } of SAMPLE_BANNERS) {
  batch.set(db.doc(`games/${banner.gameId}/banners/${id}`), {
    ...banner, startsAt: daysFromNow(endsInDays - 21), endsAt: daysFromNow(endsInDays),
  });
}

for (const [name, claims] of [['Player', {}], ['Admin', { admin: true }]] as const) {
  const email = `${name.toLowerCase()}@example.com`;
  const { uid } = await auth.createUser({ email, password: SAMPLE_PASSWORD, displayName: name });
  await auth.setCustomUserClaims(uid, claims);
  batch.set(db.doc(`members/${uid}`), { inviteCode: SAMPLE_INVITE, joinedAt: Timestamp.now() });
  batch.set(db.doc(`users/${uid}`), { displayName: name });
  for (const pity of SAMPLE_PITY) {
    batch.set(db.doc(`users/${uid}/pity/${pityKey(pity.gameId, pity.poolKey)}`), {
      ...pity, lastPullId: null, updatedAt: Timestamp.now(),
    });
  }
}
await batch.commit();

console.log(`
Sample data is ready.
  Player       player@example.com / ${SAMPLE_PASSWORD}
  Admin        admin@example.com / ${SAMPLE_PASSWORD}
  Invite code  ${SAMPLE_INVITE}
`);
