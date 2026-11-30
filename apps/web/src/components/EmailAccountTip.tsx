import { useEffect, useState } from 'react';
import {
  logoutEmailAuth,
  readEmailAuthSession,
  reloadAfterEmailIdentityChange,
  type EmailAuthUser,
} from '../auth/email-auth';
import { notifyWorkspaceContextRefresh } from '../collab/useWorkspaceContext';
import { AMR_LOGIN_STATUS_EVENT, notifyAmrLoginStatusChanged } from './amrLoginPolling';
import { resetCloudSignInTipDismissal } from './CloudSignInTip';
import { Icon } from './Icon';
import styles from './EmailAccountTip.module.css';

function isChinese(): boolean {
  return typeof document !== 'undefined' && document.documentElement.lang.toLowerCase().startsWith('zh');
}

/**
 * The rail footer's signed-in row for an email account: who is signed in and
 * a sign-out button. Takes the place of the cloud workspace account row,
 * which only exists for vela (AMR cloud) sign-ins.
 */
export function EmailAccountTip() {
  const [user, setUser] = useState<EmailAuthUser | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const zh = isChinese();

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      void readEmailAuthSession()
        .then((session) => {
          if (!cancelled && session.ok) setUser(session.user);
        })
        .catch(() => undefined);
    };
    load();
    window.addEventListener(AMR_LOGIN_STATUS_EVENT, load);
    return () => {
      cancelled = true;
      window.removeEventListener(AMR_LOGIN_STATUS_EVENT, load);
    };
  }, []);

  async function signOut() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const ok = await logoutEmailAuth();
    setBusy(false);
    if (!ok) {
      setFailed(true);
      return;
    }
    resetCloudSignInTipDismissal();
    notifyAmrLoginStatusChanged();
    notifyWorkspaceContextRefresh();
    // The signed-out browser must not keep showing this user's projects.
    reloadAfterEmailIdentityChange();
  }

  const email = user?.email ?? '';
  const initial = (email.trim()[0] ?? '?').toUpperCase();
  const signOutLabel = zh ? '退出登录' : 'Sign out';

  return (
    <div className={styles.account} data-testid="entry-rail-email-account">
      <span className={styles.avatar} aria-hidden>{initial}</span>
      <span className={styles.identity}>
        <span className={styles.email} title={email}>{email || (zh ? '已登录' : 'Signed in')}</span>
        {failed ? (
          <span className={styles.error} role="alert">{zh ? '退出失败，请重试' : 'Sign-out failed'}</span>
        ) : null}
      </span>
      <button
        type="button"
        className={styles.signOut}
        onClick={() => void signOut()}
        disabled={busy}
        title={signOutLabel}
        aria-label={signOutLabel}
        data-testid="entry-rail-email-sign-out"
      >
        <Icon name={busy ? 'spinner' : 'log-out'} size={15} />
      </button>
    </div>
  );
}
