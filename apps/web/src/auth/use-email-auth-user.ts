import { useEffect, useState } from 'react';
import { AMR_LOGIN_STATUS_EVENT } from '../components/amrLoginPolling';
import { readEmailAuthSession, type EmailAuthUser } from './email-auth';

/**
 * The user signed in with the email code, or null (signed out, or the daemon
 * has no email sign-in). Re-read whenever a sign-in surface reports a status
 * change.
 */
export function useEmailAuthUser(enabled = true): EmailAuthUser | null {
  const [user, setUser] = useState<EmailAuthUser | null>(null);
  useEffect(() => {
    if (!enabled || typeof window === 'undefined') {
      setUser(null);
      return;
    }
    let cancelled = false;
    const load = () => {
      void readEmailAuthSession()
        .then((session) => {
          if (cancelled || !session.ok) return;
          setUser(session.emailLoginEnabled ? session.user : null);
        })
        .catch(() => undefined);
    };
    load();
    window.addEventListener(AMR_LOGIN_STATUS_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(AMR_LOGIN_STATUS_EVENT, load);
    };
  }, [enabled]);
  return user;
}
