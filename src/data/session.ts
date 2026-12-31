import {
  createUserWithEmailAndPassword, GoogleAuthProvider, onAuthStateChanged, sendPasswordResetEmail,
  signInWithEmailAndPassword, signInWithPopup, signOut as firebaseSignOut,
} from 'firebase/auth';
import { doc, onSnapshot, serverTimestamp, writeBatch } from 'firebase/firestore';
import { DataError, guarded, requireConnection, toDataError } from './errors';
import { auth, db } from './firebase';

export type Session =
  | { status: 'loading' }
  | { status: 'signedOut' }
  | { status: 'offline' }
  | { status: 'needsInvite'; uid: string; suggestedName: string }
  | { status: 'member'; uid: string };

/** Follows the signed-in user and their membership. Costs one document read. */
export function watchSession(onChange: (session: Session) => void): () => void {
  let stopMember = () => {};
  const stopAuth = onAuthStateChanged(auth, (user) => {
    stopMember();
    if (!user) {
      onChange({ status: 'signedOut' });
      return;
    }
    onChange({ status: 'loading' });
    stopMember = onSnapshot(
      doc(db, 'members', user.uid),
      { includeMetadataChanges: true },
      (member) => {
        // Joining shows up locally before the server has checked the code. Wait for the server.
        if (member.metadata.hasPendingWrites) return;
        if (member.exists()) onChange({ status: 'member', uid: user.uid });
        else if (member.metadata.fromCache) onChange({ status: 'offline' });
        else onChange({ status: 'needsInvite', uid: user.uid, suggestedName: user.displayName ?? '' });
      },
      (error) => {
        toDataError(error);
        onChange({ status: 'offline' });
      },
    );
  });
  return () => {
    stopMember();
    stopAuth();
  };
}

export const signIn = (email: string, password: string) =>
  guarded(async () => void (await signInWithEmailAndPassword(auth, email, password)));

export const register = (email: string, password: string) =>
  guarded(async () => void (await createUserWithEmailAndPassword(auth, email, password)));

export const signInWithGoogle = () =>
  guarded(async () => void (await signInWithPopup(auth, new GoogleAuthProvider())));

export const sendPasswordReset = (email: string) => guarded(() => sendPasswordResetEmail(auth, email));

export const signOut = () => guarded(() => firebaseSignOut(auth));

/** Creates the member and their profile together. The security rules check the code. */
export async function join(uid: string, displayName: string, inviteCode: string): Promise<void> {
  try {
    await guarded(async () => {
      requireConnection();
      const batch = writeBatch(db);
      batch.set(doc(db, 'members', uid), { inviteCode, joinedAt: serverTimestamp() });
      batch.set(doc(db, 'users', uid), { displayName });
      await batch.commit();
    });
  } catch (error) {
    if (error instanceof DataError && error.code === 'denied') {
      throw new DataError('invalid', "That invite code isn't right. Check it and try again.");
    }
    throw error;
  }
}
