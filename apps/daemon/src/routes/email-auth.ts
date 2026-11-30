// HTTP surface of the email verification-code sign-in (see
// ../email-auth/service.ts). The browser talks to these through the web
// sidecar's same-origin /api proxy, so the session cookie is first-party.

import type { Express, Request, Response } from 'express';
import {
  EMAIL_AUTH_SESSION_COOKIE,
  EMAIL_AUTH_SESSION_TTL_MS,
  type EmailAuthService,
  type EmailAuthUser,
} from '../email-auth/service.js';

export function readCookie(req: Request, name: string): string | null {
  const header = req.headers.cookie;
  if (!header) return null;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 0) continue;
    if (part.slice(0, separator).trim() !== name) continue;
    const value = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(value);
    } catch {
      return value;
    }
  }
  return null;
}

function firstHeaderValue(value: string | string[] | undefined): string {
  const raw = Array.isArray(value) ? value[0] : value;
  return (raw ?? '').split(',')[0]?.trim() ?? '';
}

function isSecureRequest(req: Request): boolean {
  if (req.secure) return true;
  return firstHeaderValue(req.headers['x-forwarded-proto']).toLowerCase() === 'https';
}

export function clientIpForRequest(req: Request): string {
  return (
    firstHeaderValue(req.headers['x-real-ip'])
    || firstHeaderValue(req.headers['x-forwarded-for'])
    || req.socket?.remoteAddress
    || 'unknown'
  );
}

function sessionCookie(req: Request, value: string, maxAgeSeconds: number): string {
  return [
    `${EMAIL_AUTH_SESSION_COOKIE}=${encodeURIComponent(value)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    `Max-Age=${maxAgeSeconds}`,
    ...(isSecureRequest(req) ? ['Secure'] : []),
  ].join('; ');
}

export interface EmailAuthRouteOptions {
  /** Runs after a successful sign-in / sign-up (e.g. to create the user's directory). */
  onSignedIn?: (user: EmailAuthUser, info: { isNewUser: boolean }) => void | Promise<void>;
  /** Extra fields for the signed-in user in session / verify responses. */
  describeUser?: (user: EmailAuthUser) => Record<string, unknown>;
}

function publicUser(user: EmailAuthUser, options: EmailAuthRouteOptions = {}) {
  let extra: Record<string, unknown> = {};
  try {
    extra = options.describeUser?.(user) ?? {};
  } catch {
    extra = {};
  }
  return { ...extra, id: user.id, email: user.email, createdAt: user.createdAt };
}

function noStore(res: Response) {
  res.setHeader('Cache-Control', 'no-store');
}

export function registerEmailAuthRoutes(
  app: Express,
  service: EmailAuthService,
  options: EmailAuthRouteOptions = {},
): void {
  app.get('/api/auth/email/config', (_req, res) => {
    noStore(res);
    res.json({ enabled: service.isConfigured() });
  });

  app.post('/api/auth/email/send-code', async (req, res) => {
    noStore(res);
    const result = await service.requestCode(req.body?.email, { clientIp: clientIpForRequest(req) });
    if (result.ok) {
      res.json(result);
      return;
    }
    const status = result.error === 'invalid_email'
      ? 400
      : result.error === 'rate_limited'
        ? 429
        : result.error === 'not_configured'
          ? 503
          : 502;
    if (result.retryAfterSeconds) res.setHeader('Retry-After', String(result.retryAfterSeconds));
    res.status(status).json(result);
  });

  app.post('/api/auth/email/verify', async (req, res) => {
    noStore(res);
    const result = service.verifyCode(req.body?.email, req.body?.code);
    if (!result.ok) {
      res.status(400).json(result);
      return;
    }
    // Replace any session this browser already had.
    service.revokeSession(readCookie(req, EMAIL_AUTH_SESSION_COOKIE));
    res.setHeader(
      'Set-Cookie',
      sessionCookie(req, result.sessionToken, Math.floor(EMAIL_AUTH_SESSION_TTL_MS / 1000)),
    );
    try {
      await options.onSignedIn?.(result.user, { isNewUser: result.isNewUser });
    } catch (error) {
      console.warn('[email-auth] post sign-in hook failed', {
        error: error instanceof Error ? error.message : String(error),
      });
    }
    res.json({ ok: true, user: publicUser(result.user, options), isNewUser: result.isNewUser });
  });

  app.get('/api/auth/session', (req, res) => {
    noStore(res);
    const token = readCookie(req, EMAIL_AUTH_SESSION_COOKIE);
    const user = service.getSessionUser(token);
    if (!user && token) res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
    res.json({ user: user ? publicUser(user, options) : null, emailLoginEnabled: service.isConfigured() });
  });

  app.post('/api/auth/logout', (req, res) => {
    noStore(res);
    service.revokeSession(readCookie(req, EMAIL_AUTH_SESSION_COOKIE));
    res.setHeader('Set-Cookie', sessionCookie(req, '', 0));
    res.json({ ok: true });
  });
}
