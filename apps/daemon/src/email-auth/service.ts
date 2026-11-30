// Email verification-code sign-in / sign-up.
//
// One flow covers both: the user asks for a 6-digit code, and a correct code
// signs them in, creating the account the first time an address verifies.
// Accounts, pending codes and sessions live in the daemon's SQLite database;
// the browser holds only an opaque HttpOnly session cookie whose SHA-256 is
// what the database stores.
//
// SMTP settings are read from `<data dir>/email-auth.env` (or the daemon's own
// environment) on every send, so the mailbox can be changed without a restart
// and the credentials never have to be exported into the environment that
// agent CLIs inherit.

import type Database from 'better-sqlite3';
import { createHash, randomBytes, randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { sendSmtpMail, type SmtpConfig, type SmtpMessage } from './smtp.js';

export const EMAIL_AUTH_CONFIG_FILE = 'email-auth.env';
export const EMAIL_AUTH_SESSION_COOKIE = 'od_session';
export const EMAIL_AUTH_CODE_LENGTH = 6;
export const EMAIL_AUTH_CODE_TTL_MS = 10 * 60 * 1000;
export const EMAIL_AUTH_RESEND_COOLDOWN_MS = 60 * 1000;
export const EMAIL_AUTH_MAX_VERIFY_ATTEMPTS = 5;
export const EMAIL_AUTH_SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
/** Codes one client IP may request per hour. */
export const EMAIL_AUTH_IP_HOURLY_LIMIT = 10;
/** Codes one address may receive per day. */
export const EMAIL_AUTH_EMAIL_DAILY_LIMIT = 10;

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export interface EmailAuthUser {
  id: string;
  email: string;
  createdAt: number;
  lastLoginAt: number | null;
}

export type RequestCodeResult =
  | { ok: true; email: string; cooldownSeconds: number; expiresInSeconds: number }
  | {
      ok: false;
      error: 'invalid_email' | 'not_configured' | 'rate_limited' | 'send_failed';
      retryAfterSeconds?: number;
    };

export type VerifyCodeResult =
  | {
      ok: true;
      user: EmailAuthUser;
      isNewUser: boolean;
      sessionToken: string;
      sessionExpiresAt: number;
    }
  | { ok: false; error: 'invalid_email' | 'invalid_code' | 'code_expired' | 'too_many_attempts' };

export interface EmailAuthService {
  isConfigured(): boolean;
  requestCode(email: unknown, context?: { clientIp?: string | null }): Promise<RequestCodeResult>;
  verifyCode(email: unknown, code: unknown): VerifyCodeResult;
  getSessionUser(token: string | null | undefined): EmailAuthUser | null;
  revokeSession(token: string | null | undefined): void;
}

export interface CreateEmailAuthServiceOptions {
  db: Database.Database;
  resolveSmtpConfig: () => SmtpConfig | null;
  sendMail?: (config: SmtpConfig, message: SmtpMessage) => Promise<void>;
  now?: () => number;
  generateCode?: () => string;
  log?: Pick<Console, 'warn'>;
}

const EMAIL_RE =
  /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)+$/;

export function normalizeEmail(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const email = raw.trim().toLowerCase();
  if (email.length < 3 || email.length > 254) return null;
  return EMAIL_RE.test(email) ? email : null;
}

export function parseEnvFile(text: string): Record<string, string> {
  const values: Record<string, string> = {};
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const separator = line.indexOf('=');
    if (separator <= 0) continue;
    const key = line.slice(0, separator).trim();
    let value = line.slice(separator + 1).trim();
    if (
      value.length >= 2
      && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))
    ) {
      value = value.slice(1, -1);
    }
    values[key] = value;
  }
  return values;
}

/**
 * Resolve SMTP settings from `<dataDir>/email-auth.env`, letting the daemon's
 * own environment override individual keys. Returns null until a server, a
 * login and a password are all present.
 */
export function resolveEmailAuthSmtpConfig(
  env: NodeJS.ProcessEnv,
  dataDir: string,
): SmtpConfig | null {
  let fileValues: Record<string, string> = {};
  try {
    fileValues = parseEnvFile(fs.readFileSync(path.join(dataDir, EMAIL_AUTH_CONFIG_FILE), 'utf8'));
  } catch {
    fileValues = {};
  }
  const pick = (key: string): string => (env[key] ?? '').trim() || (fileValues[key] ?? '').trim();
  const host = pick('EMAIL_SMTP_SERVER');
  const username = pick('EMAIL_LOGIN');
  const password = pick('EMAIL_SENDER_PASSWORD');
  const port = Number(pick('EMAIL_SMTP_PORT') || '465');
  if (!host || !username || !password) return null;
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
  const secureFlag = pick('EMAIL_SMTP_SECURE').toLowerCase();
  return {
    host,
    port,
    username,
    password,
    fromAddress: pick('EMAIL_SENDER_ADDRESS') || username,
    fromName: pick('EMAIL_SENDER_NAME') || 'OpenDesign',
    ...(secureFlag ? { secure: secureFlag === '1' || secureFlag === 'true' } : {}),
  };
}

export function ensureEmailAuthSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS email_auth_users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      created_at INTEGER NOT NULL,
      last_login_at INTEGER
    );
    CREATE TABLE IF NOT EXISTS email_auth_codes (
      email TEXT PRIMARY KEY,
      code_hash TEXT NOT NULL,
      sent_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS email_auth_sessions (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_email_auth_sessions_user ON email_auth_sessions(user_id);
  `);
}

function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function codeHash(email: string, code: string): string {
  return sha256(`email-auth-code:${email}:${code}`);
}

function sameHash(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

function defaultGenerateCode(): string {
  return String(randomInt(0, 10 ** EMAIL_AUTH_CODE_LENGTH)).padStart(EMAIL_AUTH_CODE_LENGTH, '0');
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

export function buildVerificationEmail(email: string, code: string): SmtpMessage {
  const minutes = Math.round(EMAIL_AUTH_CODE_TTL_MS / 60000);
  const subject = `OpenDesign 验证码：${code}`;
  const text = [
    '你好，',
    '',
    `你正在登录 / 注册 OpenDesign，验证码为：${code}`,
    `验证码 ${minutes} 分钟内有效，请勿泄露给他人。`,
    '如果这不是你本人的操作，请忽略这封邮件。',
    '',
    `Your OpenDesign verification code is ${code}. It expires in ${minutes} minutes.`,
  ].join('\n');
  const html = `<!doctype html>
<html><body style="margin:0;padding:24px;background:#f6f5f2;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI','PingFang SC','Microsoft YaHei',sans-serif;color:#1f1f1f">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border:1px solid #e6e4df;border-radius:12px;padding:28px">
    <div style="font-size:18px;font-weight:600;margin-bottom:16px">OpenDesign</div>
    <p style="margin:0 0 12px;font-size:14px;line-height:1.6">你正在登录 / 注册 OpenDesign（${escapeHtml(email)}），验证码为：</p>
    <div style="font-size:32px;font-weight:700;letter-spacing:8px;margin:8px 0 16px">${code}</div>
    <p style="margin:0 0 6px;font-size:13px;color:#6b6b6b;line-height:1.6">验证码 ${minutes} 分钟内有效，请勿泄露给他人。如果这不是你本人的操作，请忽略这封邮件。</p>
    <p style="margin:12px 0 0;font-size:12px;color:#9a9a9a;line-height:1.6">Your OpenDesign verification code is ${code}. It expires in ${minutes} minutes.</p>
  </div>
</body></html>`;
  return { to: email, subject, text, html };
}

interface UserRow {
  id: string;
  email: string;
  created_at: number;
  last_login_at: number | null;
}

function toUser(row: UserRow): EmailAuthUser {
  return {
    id: row.id,
    email: row.email,
    createdAt: row.created_at,
    lastLoginAt: row.last_login_at,
  };
}

export function createEmailAuthService(options: CreateEmailAuthServiceOptions): EmailAuthService {
  const { db, resolveSmtpConfig } = options;
  const sendMail = options.sendMail ?? sendSmtpMail;
  const now = options.now ?? Date.now;
  const generateCode = options.generateCode ?? defaultGenerateCode;
  const log = options.log ?? console;
  ensureEmailAuthSchema(db);

  // Abuse limits that do not need to survive a restart.
  const sendsByIp = new Map<string, number[]>();
  const sendsByEmail = new Map<string, number[]>();

  const recentWithin = (store: Map<string, number[]>, key: string, windowMs: number, at: number) => {
    const kept = (store.get(key) ?? []).filter((time) => at - time < windowMs);
    if (kept.length > 0) store.set(key, kept);
    else store.delete(key);
    return kept;
  };

  const selectCode = db.prepare<[string], { code_hash: string; sent_at: number; expires_at: number; attempts: number }>(
    'SELECT code_hash, sent_at, expires_at, attempts FROM email_auth_codes WHERE email = ?',
  );
  const upsertCode = db.prepare(
    `INSERT INTO email_auth_codes (email, code_hash, sent_at, expires_at, attempts)
     VALUES (@email, @codeHash, @sentAt, @expiresAt, 0)
     ON CONFLICT(email) DO UPDATE SET code_hash = excluded.code_hash, sent_at = excluded.sent_at,
       expires_at = excluded.expires_at, attempts = 0`,
  );
  const deleteCode = db.prepare('DELETE FROM email_auth_codes WHERE email = ?');
  const bumpAttempts = db.prepare('UPDATE email_auth_codes SET attempts = attempts + 1 WHERE email = ?');
  const selectUserByEmail = db.prepare<[string], UserRow>(
    'SELECT id, email, created_at, last_login_at FROM email_auth_users WHERE email = ?',
  );
  const insertUser = db.prepare(
    'INSERT INTO email_auth_users (id, email, created_at, last_login_at) VALUES (?, ?, ?, ?)',
  );
  const touchUser = db.prepare('UPDATE email_auth_users SET last_login_at = ? WHERE id = ?');
  const insertSession = db.prepare(
    'INSERT INTO email_auth_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)',
  );
  const selectSessionUser = db.prepare<[string], UserRow & { expires_at: number }>(
    `SELECT u.id, u.email, u.created_at, u.last_login_at, s.expires_at
       FROM email_auth_sessions s JOIN email_auth_users u ON u.id = s.user_id
      WHERE s.token_hash = ?`,
  );
  const deleteSession = db.prepare('DELETE FROM email_auth_sessions WHERE token_hash = ?');
  const pruneExpired = db.prepare('DELETE FROM email_auth_codes WHERE expires_at < ?');
  const pruneSessions = db.prepare('DELETE FROM email_auth_sessions WHERE expires_at < ?');

  const signIn = db.transaction((email: string, at: number) => {
    const existing = selectUserByEmail.get(email);
    let user: EmailAuthUser;
    let isNewUser = false;
    if (existing) {
      touchUser.run(at, existing.id);
      user = toUser({ ...existing, last_login_at: at });
    } else {
      const id = randomUUID();
      insertUser.run(id, email, at, at);
      user = { id, email, createdAt: at, lastLoginAt: at };
      isNewUser = true;
    }
    const sessionToken = randomBytes(32).toString('base64url');
    const sessionExpiresAt = at + EMAIL_AUTH_SESSION_TTL_MS;
    insertSession.run(sha256(sessionToken), user.id, at, sessionExpiresAt);
    return { user, isNewUser, sessionToken, sessionExpiresAt };
  });

  return {
    isConfigured() {
      return resolveSmtpConfig() !== null;
    },

    async requestCode(rawEmail, context = {}) {
      const email = normalizeEmail(rawEmail);
      if (!email) return { ok: false, error: 'invalid_email' };
      const config = resolveSmtpConfig();
      if (!config) return { ok: false, error: 'not_configured' };

      const at = now();
      pruneExpired.run(at);
      pruneSessions.run(at);

      const pending = selectCode.get(email);
      if (pending && at - pending.sent_at < EMAIL_AUTH_RESEND_COOLDOWN_MS) {
        return {
          ok: false,
          error: 'rate_limited',
          retryAfterSeconds: Math.ceil((EMAIL_AUTH_RESEND_COOLDOWN_MS - (at - pending.sent_at)) / 1000),
        };
      }
      const ip = context.clientIp?.trim() || 'unknown';
      const ipSends = recentWithin(sendsByIp, ip, HOUR_MS, at);
      const emailSends = recentWithin(sendsByEmail, email, DAY_MS, at);
      if (ipSends.length >= EMAIL_AUTH_IP_HOURLY_LIMIT) {
        return { ok: false, error: 'rate_limited', retryAfterSeconds: Math.ceil((HOUR_MS - (at - ipSends[0]!)) / 1000) };
      }
      if (emailSends.length >= EMAIL_AUTH_EMAIL_DAILY_LIMIT) {
        return { ok: false, error: 'rate_limited', retryAfterSeconds: Math.ceil((DAY_MS - (at - emailSends[0]!)) / 1000) };
      }

      const code = generateCode();
      upsertCode.run({ email, codeHash: codeHash(email, code), sentAt: at, expiresAt: at + EMAIL_AUTH_CODE_TTL_MS });
      sendsByIp.set(ip, [...ipSends, at]);
      sendsByEmail.set(email, [...emailSends, at]);
      try {
        await sendMail(config, buildVerificationEmail(email, code));
      } catch (error) {
        // Let the user retry right away; the failed attempt still counts
        // toward the per-IP / per-address limits.
        deleteCode.run(email);
        log.warn('[email-auth] sending verification code failed', {
          error: error instanceof Error ? error.message : String(error),
        });
        return { ok: false, error: 'send_failed' };
      }
      return {
        ok: true,
        email,
        cooldownSeconds: Math.round(EMAIL_AUTH_RESEND_COOLDOWN_MS / 1000),
        expiresInSeconds: Math.round(EMAIL_AUTH_CODE_TTL_MS / 1000),
      };
    },

    verifyCode(rawEmail, rawCode) {
      const email = normalizeEmail(rawEmail);
      if (!email) return { ok: false, error: 'invalid_email' };
      const code = typeof rawCode === 'string' ? rawCode.replace(/\s+/g, '') : '';
      const pending = selectCode.get(email);
      if (!pending) return { ok: false, error: 'invalid_code' };
      const at = now();
      if (pending.expires_at <= at) {
        deleteCode.run(email);
        return { ok: false, error: 'code_expired' };
      }
      if (pending.attempts >= EMAIL_AUTH_MAX_VERIFY_ATTEMPTS) {
        deleteCode.run(email);
        return { ok: false, error: 'too_many_attempts' };
      }
      const valid = new RegExp(`^\\d{${EMAIL_AUTH_CODE_LENGTH}}$`).test(code)
        && sameHash(codeHash(email, code), pending.code_hash);
      if (!valid) {
        if (pending.attempts + 1 >= EMAIL_AUTH_MAX_VERIFY_ATTEMPTS) {
          deleteCode.run(email);
          return { ok: false, error: 'too_many_attempts' };
        }
        bumpAttempts.run(email);
        return { ok: false, error: 'invalid_code' };
      }
      deleteCode.run(email);
      return { ok: true, ...signIn(email, at) };
    },

    getSessionUser(token) {
      if (!token) return null;
      const tokenHash = sha256(token);
      const row = selectSessionUser.get(tokenHash);
      if (!row) return null;
      if (row.expires_at <= now()) {
        deleteSession.run(tokenHash);
        return null;
      }
      return toUser(row);
    },

    revokeSession(token) {
      if (!token) return;
      deleteSession.run(sha256(token));
    },
  };
}
