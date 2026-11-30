import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import express from 'express';
import http from 'node:http';
import net from 'node:net';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import {
  EMAIL_AUTH_MAX_VERIFY_ATTEMPTS,
  EMAIL_AUTH_RESEND_COOLDOWN_MS,
  EMAIL_AUTH_CODE_TTL_MS,
  createEmailAuthService,
  normalizeEmail,
  parseEnvFile,
  resolveEmailAuthSmtpConfig,
  type EmailAuthService,
} from '../src/email-auth/service.js';
import { buildSmtpMessage, sendSmtpMail, type SmtpConfig, type SmtpMessage } from '../src/email-auth/smtp.js';
import { registerEmailAuthRoutes } from '../src/routes/email-auth.js';

const SMTP: SmtpConfig = {
  host: 'smtp.example.test',
  port: 465,
  username: 'sender@example.test',
  password: 'secret',
  fromAddress: 'sender@example.test',
  fromName: 'OpenDesign',
};

function setup(options: { configured?: boolean; failSend?: boolean } = {}) {
  const db = new Database(':memory:');
  const sent: SmtpMessage[] = [];
  let clock = 1_800_000_000_000;
  let nextCode = 123456;
  const service = createEmailAuthService({
    db,
    resolveSmtpConfig: () => (options.configured === false ? null : SMTP),
    sendMail: async (_config, message) => {
      if (options.failSend) throw new Error('boom');
      sent.push(message);
    },
    now: () => clock,
    generateCode: () => String(nextCode++),
    log: { warn: () => {} },
  });
  return {
    db,
    service,
    sent,
    advance(ms: number) {
      clock += ms;
    },
  };
}

describe('email auth service', () => {
  it('normalizes and validates addresses', () => {
    expect(normalizeEmail('  Foo.Bar@Example.COM ')).toBe('foo.bar@example.com');
    expect(normalizeEmail('no-at-sign')).toBeNull();
    expect(normalizeEmail('a@b')).toBeNull();
    expect(normalizeEmail('evil@example.com\r\nBcc: x@y.z')).toBeNull();
    expect(normalizeEmail(42)).toBeNull();
  });

  it('registers a new address on first verification and signs it in afterwards', async () => {
    const { service, sent, advance } = setup();
    const first = await service.requestCode('New@Example.com');
    expect(first).toMatchObject({ ok: true, email: 'new@example.com' });
    expect(sent).toHaveLength(1);
    expect(sent[0]!.to).toBe('new@example.com');
    expect(sent[0]!.text).toContain('123456');

    const signedUp = service.verifyCode('new@example.com', '123456');
    expect(signedUp.ok).toBe(true);
    if (!signedUp.ok) return;
    expect(signedUp.isNewUser).toBe(true);
    expect(service.getSessionUser(signedUp.sessionToken)?.email).toBe('new@example.com');

    // A used code cannot be replayed.
    expect(service.verifyCode('new@example.com', '123456')).toEqual({ ok: false, error: 'invalid_code' });

    advance(EMAIL_AUTH_RESEND_COOLDOWN_MS);
    await service.requestCode('new@example.com');
    const signedIn = service.verifyCode('new@example.com', '123457');
    expect(signedIn.ok && signedIn.isNewUser).toBe(false);
    expect(signedIn.ok && signedIn.user.id).toBe(signedUp.user.id);
  });

  it('enforces the resend cooldown', async () => {
    const { service, sent, advance } = setup();
    await service.requestCode('a@example.com');
    const again = await service.requestCode('a@example.com');
    expect(again).toMatchObject({ ok: false, error: 'rate_limited' });
    expect(sent).toHaveLength(1);
    advance(EMAIL_AUTH_RESEND_COOLDOWN_MS);
    expect(await service.requestCode('a@example.com')).toMatchObject({ ok: true });
    // Only the latest code is valid.
    expect(service.verifyCode('a@example.com', '123456')).toEqual({ ok: false, error: 'invalid_code' });
    expect(service.verifyCode('a@example.com', '123457').ok).toBe(true);
  });

  it('expires codes and locks them after too many wrong attempts', async () => {
    const { service, advance } = setup();
    await service.requestCode('a@example.com');
    advance(EMAIL_AUTH_CODE_TTL_MS + 1);
    expect(service.verifyCode('a@example.com', '123456')).toEqual({ ok: false, error: 'code_expired' });

    await service.requestCode('a@example.com');
    for (let attempt = 1; attempt < EMAIL_AUTH_MAX_VERIFY_ATTEMPTS; attempt += 1) {
      expect(service.verifyCode('a@example.com', '000000')).toEqual({ ok: false, error: 'invalid_code' });
    }
    expect(service.verifyCode('a@example.com', '000000')).toEqual({ ok: false, error: 'too_many_attempts' });
    expect(service.verifyCode('a@example.com', '123457')).toEqual({ ok: false, error: 'invalid_code' });
  });

  it('reports a missing mailbox configuration and failed sends', async () => {
    expect(await setup({ configured: false }).service.requestCode('a@example.com')).toEqual({
      ok: false,
      error: 'not_configured',
    });
    const failing = setup({ failSend: true });
    expect(await failing.service.requestCode('a@example.com')).toEqual({ ok: false, error: 'send_failed' });
    // A failed send does not leave a usable code behind.
    expect(failing.service.verifyCode('a@example.com', '123456')).toEqual({ ok: false, error: 'invalid_code' });
  });

  it('revokes and expires sessions', async () => {
    const { service, advance } = setup();
    await service.requestCode('a@example.com');
    const result = service.verifyCode('a@example.com', '123456');
    if (!result.ok) throw new Error('expected sign-in');
    service.revokeSession(result.sessionToken);
    expect(service.getSessionUser(result.sessionToken)).toBeNull();

    advance(EMAIL_AUTH_RESEND_COOLDOWN_MS);
    await service.requestCode('a@example.com');
    const second = service.verifyCode('a@example.com', '123457');
    if (!second.ok) throw new Error('expected sign-in');
    advance(second.sessionExpiresAt);
    expect(service.getSessionUser(second.sessionToken)).toBeNull();
  });
});

describe('email auth config', () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(path.join(os.tmpdir(), 'od-email-auth-'));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it('reads the data-dir env file and lets the process env override it', () => {
    expect(resolveEmailAuthSmtpConfig({}, dir)).toBeNull();
    writeFileSync(
      path.join(dir, 'email-auth.env'),
      '# mailbox\nEMAIL_SMTP_SERVER=smtp.163.com\nEMAIL_SMTP_PORT=465\nEMAIL_LOGIN="me@163.com"\nEMAIL_SENDER_PASSWORD=abc\n',
    );
    expect(resolveEmailAuthSmtpConfig({}, dir)).toMatchObject({
      host: 'smtp.163.com',
      port: 465,
      username: 'me@163.com',
      password: 'abc',
      fromAddress: 'me@163.com',
    });
    expect(resolveEmailAuthSmtpConfig({ EMAIL_SMTP_PORT: '587' }, dir)?.port).toBe(587);
    expect(parseEnvFile("A='x=y'\nbad line\n=nokey")).toEqual({ A: 'x=y' });
  });
});

describe('email auth routes', () => {
  let server: http.Server;
  let baseUrl: string;
  let harness: ReturnType<typeof setup>;

  beforeEach(async () => {
    harness = setup();
    const app = express();
    app.use(express.json());
    registerEmailAuthRoutes(app, harness.service as EmailAuthService);
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
    const address = server.address() as net.AddressInfo;
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  const post = (pathname: string, body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${baseUrl}${pathname}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body: JSON.stringify(body),
    });

  it('signs in with a code, exposes the session and signs out', async () => {
    const send = await post('/api/auth/email/send-code', { email: 'User@Example.com' });
    expect(send.status).toBe(200);
    expect(harness.sent).toHaveLength(1);

    expect((await post('/api/auth/email/send-code', { email: 'user@example.com' })).status).toBe(429);
    expect((await post('/api/auth/email/send-code', { email: 'nope' })).status).toBe(400);
    expect((await post('/api/auth/email/verify', { email: 'user@example.com', code: '999999' })).status).toBe(400);

    const verify = await post(
      '/api/auth/email/verify',
      { email: 'user@example.com', code: '123456' },
      { 'x-forwarded-proto': 'https' },
    );
    expect(verify.status).toBe(200);
    expect(await verify.json()).toMatchObject({ ok: true, isNewUser: true, user: { email: 'user@example.com' } });
    const setCookie = verify.headers.get('set-cookie') ?? '';
    expect(setCookie).toMatch(/^od_session=[^;]+; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
    const cookie = setCookie.split(';')[0]!;

    const session = await fetch(`${baseUrl}/api/auth/session`, { headers: { cookie } });
    expect(await session.json()).toMatchObject({ user: { email: 'user@example.com' }, emailLoginEnabled: true });

    const anonymous = await fetch(`${baseUrl}/api/auth/session`);
    expect(await anonymous.json()).toMatchObject({ user: null });

    const logout = await post('/api/auth/logout', {}, { cookie });
    expect(logout.headers.get('set-cookie')).toContain('Max-Age=0');
    const after = await fetch(`${baseUrl}/api/auth/session`, { headers: { cookie } });
    expect(await after.json()).toMatchObject({ user: null });
  });
});

describe('smtp client', () => {
  it('builds a UTF-8 multipart message with encoded headers', () => {
    const raw = buildSmtpMessage(
      { ...SMTP, fromName: '开放设计' },
      { to: 'a@example.com', subject: '验证码 123456', text: '你好', html: '<p>你好</p>' },
    );
    expect(raw).toContain('From: =?UTF-8?B?');
    expect(raw).toContain('Subject: =?UTF-8?B?');
    expect(raw).toContain('To: <a@example.com>');
    expect(raw).toContain(Buffer.from('你好', 'utf8').toString('base64'));
    expect(() =>
      buildSmtpMessage(SMTP, { to: 'a@example.com\r\nBcc: b@example.com', subject: 's', text: 't', html: 'h' }),
    ).toThrow();
  });

  it('refuses to send credentials to a server that offers no TLS', async () => {
    const commands: string[] = [];
    const fake = net.createServer((socket) => {
      socket.write('220 fake ESMTP\r\n');
      socket.on('data', (chunk) => {
        for (const line of chunk.toString('utf8').split('\r\n').filter(Boolean)) {
          commands.push(line);
          if (line.startsWith('EHLO')) socket.write('250-fake\r\n250 AUTH LOGIN PLAIN\r\n');
          else if (line === 'QUIT') socket.end('221 bye\r\n');
        }
      });
      socket.on('error', () => {});
    });
    await new Promise<void>((resolve) => fake.listen(0, '127.0.0.1', resolve));
    const port = (fake.address() as net.AddressInfo).port;
    await expect(
      sendSmtpMail(
        { ...SMTP, host: '127.0.0.1', port, secure: false, timeoutMs: 2000 },
        { to: 'a@example.com', subject: 's', text: 't', html: 'h' },
      ),
    ).rejects.toThrow(/STARTTLS/);
    expect(commands.some((line) => line.startsWith('AUTH'))).toBe(false);
    await new Promise<void>((resolve) => fake.close(() => resolve()));
  });
});
