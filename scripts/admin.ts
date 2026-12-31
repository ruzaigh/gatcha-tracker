/**
 * Setup for your real project. Needs GOOGLE_APPLICATION_CREDENTIALS (see .env.example).
 *
 *   npm run admin -- upload-games          Write the pity numbers from gameData.ts
 *   npm run admin -- new-invite            Make a new invite code and print it
 *   npm run admin -- grant-admin <email>   Make someone an admin
 *   npm run admin -- revoke-admin <email>
 */
import { randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { GAMES } from './gameData';

const [command, email] = process.argv.slice(2);

const commands: Record<string, () => Promise<string>> = {
  'upload-games': async () => {
    const batch = getFirestore().batch();
    for (const { id, ...game } of GAMES) batch.set(getFirestore().doc(`games/${id}`), game);
    await batch.commit();
    return `Uploaded ${GAMES.length} games.`;
  },
  'new-invite': async () => {
    const code = randomBytes(24).toString('base64url');
    await getFirestore().doc('config/invite').set({ code });
    return `New invite code: ${code}\nThe old one no longer works. Existing members aren't affected.`;
  },
  'grant-admin': () => setAdmin(true),
  'revoke-admin': () => setAdmin(false),
};

async function setAdmin(admin: boolean): Promise<string> {
  if (!email) throw new Error('Add an email address, for example: npm run admin -- grant-admin you@example.com');
  const user = await getAuth().getUserByEmail(email);
  await getAuth().setCustomUserClaims(user.uid, { ...user.customClaims, admin });
  return `${email} is ${admin ? 'now' : 'no longer'} an admin. They need to sign out and in again.`;
}

const run = commands[command ?? ''];
if (!run) {
  console.error(`Use one of: ${Object.keys(commands).join(', ')}`);
  process.exit(1);
}

const ENV_FILE = '.env.admin.local';
if (existsSync(ENV_FILE)) process.loadEnvFile(ENV_FILE);

const emulated = Boolean(process.env.FIRESTORE_EMULATOR_HOST);
initializeApp(emulated ? { projectId: 'demo-gacha-tracker' } : { credential: applicationDefault() });

try {
  console.log(await run());
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
