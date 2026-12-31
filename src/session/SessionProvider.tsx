import { createContext, use, useEffect, useState, type ReactNode } from 'react';
import { watchSession, type Session } from '../data/session';

const SessionContext = createContext<Session>({ status: 'loading' });

/** Like an Angular root service with a session signal: one subscription, readable anywhere below. */
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ status: 'loading' });
  // The returned unsubscribe function is the ngOnDestroy half.
  useEffect(() => watchSession(setSession), []);
  return <SessionContext value={session}>{children}</SessionContext>;
}

export const useSession = () => use(SessionContext);
