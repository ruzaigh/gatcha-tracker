import { FirebaseError } from 'firebase/app';

export type ErrorCode =
  | 'offline' | 'stale' | 'notLatest' | 'invalid' | 'denied' | 'quota' | 'cancelled' | 'auth' | 'unknown';

/** The only error type screens see. `message` is safe to show to a player. */
export class DataError extends Error {
  constructor(readonly code: ErrorCode, message: string) {
    super(message);
  }
}

const OFFLINE = new DataError('offline', "You're offline. Connect to the internet and try again.");
const WRONG_LOGIN = new DataError('auth', "That email and password don't match an account.");

const KNOWN: Record<string, DataError> = {
  unavailable: OFFLINE,
  'deadline-exceeded': OFFLINE,
  'auth/network-request-failed': OFFLINE,
  'permission-denied': new DataError('denied', "You don't have access to do that."),
  'resource-exhausted': new DataError('quota', "The app has hit today's free limit. Try again tomorrow."),
  'auth/invalid-credential': WRONG_LOGIN,
  'auth/user-not-found': WRONG_LOGIN,
  'auth/wrong-password': WRONG_LOGIN,
  'auth/invalid-email': new DataError('auth', "That email address doesn't look right."),
  'auth/email-already-in-use': new DataError('auth', 'That email already has an account. Sign in instead.'),
  'auth/weak-password': new DataError('auth', 'Use a password with at least 6 characters.'),
  'auth/too-many-requests': new DataError('auth', 'Too many tries. Wait a few minutes, then try again.'),
  'auth/popup-blocked': new DataError('auth', 'Your browser blocked the Google window. Allow pop-ups and try again.'),
  'auth/popup-closed-by-user': new DataError('cancelled', 'Google sign-in was closed.'),
  'auth/cancelled-popup-request': new DataError('cancelled', 'Google sign-in was closed.'),
};

export function toDataError(error: unknown): DataError {
  if (error instanceof DataError) return error;
  const known = error instanceof FirebaseError ? KNOWN[error.code] : undefined;
  if (known) return known;
  console.error(error);
  return new DataError('unknown', 'Something went wrong. Try again.');
}

/** Runs a Firebase call and turns anything it throws into a DataError. */
export async function guarded<T>(call: () => Promise<T>): Promise<T> {
  try {
    return await call();
  } catch (error) {
    throw toDataError(error);
  }
}

/** Transactions need a connection. Without this check the SDK retries for several seconds first. */
export function requireConnection(): void {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw OFFLINE;
}
