// @vitest-environment jsdom
//
// With a mailbox configured on the daemon, the vela device-auth sign-in is
// replaced by an email verification-code dialog. Every sign-in surface still
// drives the provider contract (`startVelaLogin` → poll `fetchVelaLoginStatus`
// → `cancelVelaLogin` / `velaLogout`), so these tests pin that contract onto
// the email flow, and pin the vela fallback when email sign-in is off.

import { act, cleanup, fireEvent, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import {
  closeEmailLoginDialog,
  emailSessionAsLoginStatus,
  getEmailLoginDialogState,
  isEmailLoginMode,
  resetEmailLoginModeForTests,
} from '../../src/auth/email-auth';
import { amrLoginPollOutcome } from '../../src/components/amrLoginPolling';
import {
  cancelVelaLogin,
  fetchVelaLoginStatus,
  startVelaLogin,
  velaLogout,
} from '../../src/providers/daemon';

interface FakeServer {
  emailLoginEnabled: boolean;
  user: { id: string; email: string } | null;
  calls: Array<{ url: string; body: unknown }>;
}

function installFetch(server: FakeServer) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    server.calls.push({ url, body });
    const json = (status: number, payload: unknown) =>
      new Response(JSON.stringify(payload), { status, headers: { 'content-type': 'application/json' } });
    if (url === '/api/auth/session') {
      return json(200, { user: server.user, emailLoginEnabled: server.emailLoginEnabled });
    }
    if (url === '/api/auth/email/send-code') {
      return json(200, { ok: true, email: body.email, cooldownSeconds: 60, expiresInSeconds: 600 });
    }
    if (url === '/api/auth/email/verify') {
      if (body.code !== '246810') return json(400, { ok: false, error: 'invalid_code' });
      server.user = { id: 'user-1', email: String(body.email).toLowerCase() };
      return json(200, { ok: true, user: server.user, isNewUser: true });
    }
    if (url === '/api/auth/logout') {
      server.user = null;
      return json(200, { ok: true });
    }
    if (url.startsWith('/api/integrations/vela/status')) {
      return json(200, { loggedIn: false, loginInFlight: false, profile: 'prod', user: null, configPath: '' });
    }
    if (url === '/api/integrations/vela/login') return json(200, { pid: 1 });
    return json(404, { error: 'not found' });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}

describe('email verification-code sign-in', () => {
  let server: FakeServer;

  beforeEach(() => {
    resetEmailLoginModeForTests();
    server = { emailLoginEnabled: true, user: null, calls: [] };
    installFetch(server);
    document.documentElement.lang = 'zh-CN';
  });

  afterEach(() => {
    closeEmailLoginDialog('cancelled');
    cleanup();
    vi.unstubAllGlobals();
  });

  it('projects the email session into the polled login status', () => {
    const closed = { open: false, attemptId: null, lastOutcome: null, closedAt: null };
    expect(emailSessionAsLoginStatus(null, closed)).toMatchObject({ loggedIn: false, loginInFlight: false, user: null });
    expect(emailSessionAsLoginStatus({ id: 'u', email: 'a@b.co' }, closed)).toMatchObject({
      loggedIn: true,
      sessionState: 'authenticated',
      user: { id: 'u', email: 'a@b.co', name: 'a' },
    });
    const cancelled = { open: false, attemptId: null, lastOutcome: 'cancelled' as const, closedAt: 1_000 };
    expect(emailSessionAsLoginStatus(null, cancelled, 2_000).loginError).toBe('login_cancelled');
    expect(emailSessionAsLoginStatus(null, cancelled, 60_000).loginError).toBeUndefined();
  });

  it('opens the dialog on start, signs in with a code, and signs out', async () => {
    const started = await startVelaLogin();
    expect(started.ok).toBe(true);
    expect(isEmailLoginMode()).toBe(true);
    expect(getEmailLoginDialogState().open).toBe(true);
    expect((await fetchVelaLoginStatus())?.loginInFlight).toBe(true);

    const email = await screen.findByTestId('email-login-email');
    fireEvent.change(email, { target: { value: 'User@Example.com' } });
    await act(async () => {
      fireEvent.click(screen.getByTestId('email-login-send'));
    });
    await screen.findByText(/验证码已发送至/);
    expect(server.calls.some((call) => call.url === '/api/auth/email/send-code')).toBe(true);

    fireEvent.change(screen.getByTestId('email-login-code'), { target: { value: '111111' } });
    await act(async () => {
      fireEvent.click(screen.getByTestId('email-login-submit'));
    });
    await screen.findByText('验证码不正确，请重新输入。');
    expect(getEmailLoginDialogState().open).toBe(true);

    fireEvent.change(screen.getByTestId('email-login-code'), { target: { value: '246810' } });
    await act(async () => {
      fireEvent.click(screen.getByTestId('email-login-submit'));
    });
    await waitFor(() => expect(getEmailLoginDialogState().open).toBe(false));
    expect(screen.queryByTestId('email-login-dialog')).toBeNull();

    const signedIn = await fetchVelaLoginStatus();
    expect(amrLoginPollOutcome(signedIn, Date.now())).toBe('signed-in');
    expect(signedIn?.user?.email).toBe('user@example.com');

    expect(await velaLogout({ expectedAppUserId: 'user-1', expectedCredentialRevision: 'x' })).toMatchObject({ ok: true });
    expect((await fetchVelaLoginStatus())?.loggedIn).toBe(false);
    expect(server.calls.some((call) => call.url.startsWith('/api/integrations/vela/'))).toBe(false);
  });

  it('reports a dismissed dialog as a cancelled login', async () => {
    await startVelaLogin();
    await screen.findByTestId('email-login-dialog');
    expect(await cancelVelaLogin()).toEqual({ ok: true, canceled: true });
    await waitFor(() => expect(screen.queryByTestId('email-login-dialog')).toBeNull());
    expect(amrLoginPollOutcome(await fetchVelaLoginStatus(), Date.now())).toBe('cancelled');

    await startVelaLogin();
    await screen.findByTestId('email-login-dialog');
    fireEvent.keyDown(window, { key: 'Escape' });
    await waitFor(() => expect(getEmailLoginDialogState().open).toBe(false));
    expect((await fetchVelaLoginStatus())?.loginError).toBe('login_cancelled');
  });

  it('keeps the vela flow when the daemon has no mailbox configured', async () => {
    server.emailLoginEnabled = false;
    expect((await fetchVelaLoginStatus())?.profile).toBe('prod');
    expect(isEmailLoginMode()).toBe(false);
    const started = await startVelaLogin();
    expect(started.ok).toBe(true);
    expect(getEmailLoginDialogState().open).toBe(false);
    expect(server.calls.some((call) => call.url === '/api/integrations/vela/login')).toBe(true);
  });
});
