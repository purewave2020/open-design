// Browser side of the email verification-code sign-in / sign-up.
//
// This replaces the vela (AMR cloud) device-auth sign-in whenever the
// daemon has an outgoing mailbox configured (`<data dir>/email-auth.env`);
// without one, the original vela flow stays in charge. Every existing
// sign-in surface still drives the provider-level `startVelaLogin` /
// `fetchVelaLoginStatus` / `cancelVelaLogin` / `velaLogout` contract; those
// now open the email dialog below and project the daemon's email session
// (`GET /api/auth/session`) into the same status shape, so each surface's
// pending / cancel / signed-in handling keeps working unchanged.

import type { VelaLoginStatus, VelaLoginStatusRead } from '../providers/daemon';
import { randomUUID } from '../utils/uuid';

export interface EmailAuthUser {
  id: string;
  email: string;
  createdAt?: number;
  /** The user's own directory on the server; each new project gets a subdirectory. */
  workspaceDir?: string;
}

export interface EmailAuthSessionRead {
  ok: boolean;
  httpStatus: number;
  user: EmailAuthUser | null;
  emailLoginEnabled: boolean;
}

export type RequestEmailCodeResult =
  | { ok: true; cooldownSeconds: number; expiresInSeconds: number }
  | {
      ok: false;
      error: 'invalid_email' | 'rate_limited' | 'not_configured' | 'send_failed' | 'network';
      retryAfterSeconds?: number;
    };

export type VerifyEmailCodeResult =
  | { ok: true; user: EmailAuthUser; isNewUser: boolean }
  | { ok: false; error: 'invalid_email' | 'invalid_code' | 'code_expired' | 'too_many_attempts' | 'network' };

const SIMPLE_EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function looksLikeEmail(value: string): boolean {
  const email = value.trim();
  return email.length <= 254 && SIMPLE_EMAIL_RE.test(email);
}

async function postJson(url: string, body: unknown): Promise<{ status: number; body: Record<string, unknown> | null }> {
  const resp = await fetch(url, {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = (await resp.json().catch(() => null)) as Record<string, unknown> | null;
  return { status: resp.status, body: json };
}

const SESSION_RETRY_DELAY_MS = 300;

export async function readEmailAuthSession(): Promise<EmailAuthSessionRead> {
  let resp = await fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' });
  // A stray proxy error must not read as "signed out" (or fail a sign-in
  // click outright): retry once. 404 is a daemon without email sign-in.
  if (!resp.ok && resp.status !== 404) {
    await new Promise((resolve) => setTimeout(resolve, SESSION_RETRY_DELAY_MS));
    resp = await fetch('/api/auth/session', { cache: 'no-store', credentials: 'same-origin' });
  }
  const body = (await resp.json().catch(() => null)) as {
    user?: EmailAuthUser | null;
    emailLoginEnabled?: boolean;
  } | null;
  return {
    ok: resp.ok,
    httpStatus: resp.status,
    user: resp.ok ? body?.user ?? null : null,
    emailLoginEnabled: body?.emailLoginEnabled === true,
  };
}

export async function requestEmailLoginCode(email: string): Promise<RequestEmailCodeResult> {
  try {
    const { status, body } = await postJson('/api/auth/email/send-code', { email: email.trim() });
    if (status === 200 && body?.ok === true) {
      return {
        ok: true,
        cooldownSeconds: Number(body.cooldownSeconds) || 60,
        expiresInSeconds: Number(body.expiresInSeconds) || 600,
      };
    }
    const error = body?.error;
    const retryAfterSeconds = Number(body?.retryAfterSeconds) || undefined;
    if (error === 'invalid_email' || error === 'rate_limited' || error === 'not_configured' || error === 'send_failed') {
      return { ok: false, error, ...(retryAfterSeconds ? { retryAfterSeconds } : {}) };
    }
    return { ok: false, error: 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

export async function verifyEmailLoginCode(email: string, code: string): Promise<VerifyEmailCodeResult> {
  try {
    const { status, body } = await postJson('/api/auth/email/verify', { email: email.trim(), code: code.trim() });
    const user = body?.user as EmailAuthUser | undefined;
    if (status === 200 && body?.ok === true && user) {
      return { ok: true, user, isNewUser: body.isNewUser === true };
    }
    const error = body?.error;
    if (error === 'invalid_email' || error === 'invalid_code' || error === 'code_expired' || error === 'too_many_attempts') {
      return { ok: false, error };
    }
    return { ok: false, error: 'network' };
  } catch {
    return { ok: false, error: 'network' };
  }
}

// Signing in or out changes which projects this browser may see (each
// signed-in user only sees their own), and project lists, open projects and
// conversations are cached all over the app. Reloading is the one way to
// re-scope all of it at once.
let emailIdentityReload: () => void = () => {
  window.location.reload();
};

export function setEmailIdentityReloadForTests(reload: () => void): void {
  emailIdentityReload = reload;
}

/** Reload the page shortly after the signed-in email identity changed. */
export function reloadAfterEmailIdentityChange(delayMs = 150): void {
  if (typeof window === 'undefined') return;
  window.setTimeout(() => {
    try {
      emailIdentityReload();
    } catch {
      /* nothing else to do */
    }
  }, delayMs);
}

export async function logoutEmailAuth(): Promise<boolean> {
  try {
    const { status } = await postJson('/api/auth/logout', {});
    return status === 200;
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------
// Dialog state shared by every sign-in surface.

export type EmailLoginOutcome = 'signed-in' | 'cancelled';

export interface EmailLoginDialogState {
  open: boolean;
  attemptId: string | null;
  lastOutcome: EmailLoginOutcome | null;
  closedAt: number | null;
}

/** How long a closed-without-signing-in dialog still reads as "cancelled". */
const CANCELLED_OUTCOME_VISIBLE_MS = 15_000;
const UUID_V4_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let dialogState: EmailLoginDialogState = { open: false, attemptId: null, lastOutcome: null, closedAt: null };
const listeners = new Set<() => void>();

function setDialogState(next: EmailLoginDialogState) {
  dialogState = next;
  for (const listener of listeners) listener();
}

export function getEmailLoginDialogState(): EmailLoginDialogState {
  return dialogState;
}

export function subscribeEmailLoginDialog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

let dialogMount: Promise<void> | null = null;

function ensureEmailLoginDialogMounted() {
  if (typeof document === 'undefined' || dialogMount) return;
  dialogMount = import('../components/EmailLoginDialog')
    .then(({ mountEmailLoginDialog }) => mountEmailLoginDialog())
    .catch((error) => {
      dialogMount = null;
      console.error('[email-login] dialog failed to load', error);
      closeEmailLoginDialog('cancelled');
    });
}

/** Open the sign-in dialog (or keep the open one) and return its attempt id. */
export function openEmailLoginDialog(preferredAttemptId?: string | null): string {
  const attemptId = dialogState.open && dialogState.attemptId
    ? dialogState.attemptId
    : preferredAttemptId && UUID_V4_RE.test(preferredAttemptId)
      ? preferredAttemptId
      : randomUUID();
  setDialogState({ open: true, attemptId, lastOutcome: null, closedAt: null });
  ensureEmailLoginDialogMounted();
  return attemptId;
}

/** Close the dialog. Returns false when it was not open. */
export function closeEmailLoginDialog(outcome: EmailLoginOutcome, now: number = Date.now()): boolean {
  if (!dialogState.open) return false;
  setDialogState({ open: false, attemptId: dialogState.attemptId, lastOutcome: outcome, closedAt: now });
  return true;
}

/** Project an email session into the status shape the sign-in surfaces poll. */
export function emailSessionAsLoginStatus(
  user: EmailAuthUser | null,
  dialog: EmailLoginDialogState = dialogState,
  now: number = Date.now(),
): VelaLoginStatus {
  const recentlyCancelled = user === null
    && !dialog.open
    && dialog.lastOutcome === 'cancelled'
    && dialog.closedAt !== null
    && now - dialog.closedAt < CANCELLED_OUTCOME_VISIBLE_MS;
  return {
    loggedIn: user !== null,
    sessionState: user ? 'authenticated' : 'signed_out',
    credentialRevision: user ? `email-${user.id}` : 'signed-out',
    loginInFlight: user === null && dialog.open,
    ...(recentlyCancelled ? { loginError: 'login_cancelled' } : {}),
    profile: 'email',
    user: user ? { id: user.id, email: user.email, name: user.email.split('@')[0] ?? user.email } : null,
    configPath: '',
    ...(dialog.attemptId ? { authAttemptId: dialog.attemptId } : {}),
  };
}

// ---------------------------------------------------------------------------
// Which sign-in backend is active. Learned from the first successful
// `/api/auth/session` read and kept for the page's lifetime.

let emailLoginEnabled: boolean | null = null;

/** True once the daemon has reported that email sign-in is configured. */
export function isEmailLoginMode(): boolean {
  return emailLoginEnabled === true;
}

export function resetEmailLoginModeForTests(): void {
  emailLoginEnabled = null;
}

/**
 * The login status read for email mode, or null when email sign-in is not
 * configured (or the daemon predates it) and the vela status should be read.
 */
export async function readEmailLoginStatus(): Promise<VelaLoginStatusRead | null> {
  if (emailLoginEnabled === false) return null;
  let session: EmailAuthSessionRead;
  try {
    session = await readEmailAuthSession();
  } catch {
    return emailLoginEnabled === true ? { ok: false, httpStatus: 0, body: null } : null;
  }
  if (session.ok) emailLoginEnabled = session.emailLoginEnabled;
  if (session.ok && session.emailLoginEnabled) {
    return { ok: true, httpStatus: session.httpStatus, body: emailSessionAsLoginStatus(session.user) };
  }
  if (!session.ok && emailLoginEnabled === true) {
    return { ok: false, httpStatus: session.httpStatus, body: null };
  }
  return null;
}

/** Resolve the backend (reading the session once if still unknown). */
export async function isEmailLoginActive(): Promise<boolean> {
  if (emailLoginEnabled === null) await readEmailLoginStatus();
  return emailLoginEnabled === true;
}
