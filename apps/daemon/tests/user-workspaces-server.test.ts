import type http from 'node:http';
import Database from 'better-sqlite3';
import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { startServer } from '../src/server.js';

// Email sign-in, end to end through the real daemon: a signed-in user's new
// project gets its own directory under the user workspaces root, the agent's
// project root is that directory, and nobody else can list or open it.
describe('per-user projects with email sign-in', () => {
  let server: http.Server;
  let baseUrl: string;
  let workspacesRoot: string;
  const previousRoot = process.env.OD_USER_WORKSPACES_DIR;
  const tokens = { alice: `tok-a-${randomUUID()}`, bob: `tok-b-${randomUUID()}` };
  const emails = { alice: `alice-${randomUUID().slice(0, 8)}@example.test`, bob: `bob-${randomUUID().slice(0, 8)}@example.test` };

  const browser = (who: 'alice' | 'bob' | null): Record<string, string> => ({
    'sec-fetch-site': 'same-origin',
    'sec-fetch-dest': 'empty',
    ...(who ? { cookie: `od_session=${tokens[who]}` } : {}),
  });

  beforeAll(async () => {
    workspacesRoot = mkdtempSync(path.join(os.tmpdir(), 'od-user-ws-server-'));
    process.env.OD_USER_WORKSPACES_DIR = workspacesRoot;
    const started = (await startServer({ port: 0, returnServer: true })) as { url: string; server: http.Server };
    baseUrl = started.url;
    server = started.server;
    // Sign both users in the way a verified code does: a user row plus a
    // session whose SHA-256 the database stores.
    const db = new Database(path.join(process.env.OD_DATA_DIR!, 'app.sqlite'));
    const now = Date.now();
    for (const who of ['alice', 'bob'] as const) {
      const userId = `user-${who}-${randomUUID()}`;
      db.prepare('INSERT INTO email_auth_users (id, email, created_at, last_login_at) VALUES (?, ?, ?, ?)')
        .run(userId, emails[who], now, now);
      db.prepare('INSERT INTO email_auth_sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
        .run(createHash('sha256').update(tokens[who], 'utf8').digest('hex'), userId, now, now + 3_600_000);
    }
    db.close();
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    if (previousRoot === undefined) delete process.env.OD_USER_WORKSPACES_DIR;
    else process.env.OD_USER_WORKSPACES_DIR = previousRoot;
    rmSync(workspacesRoot, { recursive: true, force: true });
  });

  async function create(headers: Record<string, string>) {
    const id = `user-ws-${randomUUID()}`;
    const resp = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ id, name: 'per-user project' }),
    });
    expect(resp.status).toBe(200);
    const json = (await resp.json()) as { project: { id: string; metadata?: Record<string, unknown> | null } };
    return json.project;
  }

  async function listIds(headers: Record<string, string>) {
    const resp = await fetch(`${baseUrl}/api/projects`, { headers });
    expect(resp.status).toBe(200);
    const json = (await resp.json()) as { projects: Array<{ id: string }> };
    return json.projects.map((project) => project.id);
  }

  it('reports the signed-in user\'s workspace directory', async () => {
    const resp = await fetch(`${baseUrl}/api/auth/session`, { headers: browser('alice') });
    const json = (await resp.json()) as { user: { email: string; workspaceDir?: string } | null };
    expect(json.user?.email).toBe(emails.alice);
    expect(json.user?.workspaceDir).toBe(path.join(workspacesRoot, emails.alice));
  });

  it('creates the project in <root>/<user>/<project id> and keeps it private', async () => {
    const project = await create(browser('alice'));
    const expectedDir = path.join(workspacesRoot, emails.alice, project.id);
    expect(project.metadata?.importedFrom).toBe('user-workspace');
    expect(path.resolve(String(project.metadata?.baseDir))).toBe(expectedDir);
    expect(existsSync(expectedDir)).toBe(true);

    expect(await listIds(browser('alice'))).toContain(project.id);
    expect(await listIds(browser('bob'))).not.toContain(project.id);
    expect(await listIds(browser(null))).not.toContain(project.id);

    const status = async (url: string, headers: Record<string, string>) =>
      (await fetch(`${baseUrl}${url}`, { headers })).status;
    expect(await status(`/api/projects/${project.id}`, browser('alice'))).toBe(200);
    expect(await status(`/api/projects/${project.id}/conversations`, browser('alice'))).toBe(200);
    expect(await status(`/api/projects/${project.id}`, browser('bob'))).toBe(404);
    expect(await status(`/api/projects/${project.id}/conversations`, browser(null))).toBe(404);
    // An agent running in the project calls back without the browser cookie.
    expect(await status(`/api/projects/${project.id}`, {})).toBe(200);
  });

  it('writes files into the user directory and keeps the root across renames', async () => {
    const project = await create(browser('alice'));
    const expectedDir = path.join(workspacesRoot, emails.alice, project.id);
    const form = new FormData();
    form.append('files', new Blob(['hello'], { type: 'text/plain' }), 'note.txt');
    const upload = await fetch(`${baseUrl}/api/projects/${project.id}/upload`, {
      method: 'POST',
      headers: browser('alice'),
      body: form,
    });
    expect(upload.status).toBe(200);
    expect(existsSync(path.join(expectedDir, 'note.txt'))).toBe(true);

    const patch = await fetch(`${baseUrl}/api/projects/${project.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', ...browser('alice') },
      body: JSON.stringify({ name: 'renamed', metadata: { kind: 'prototype' } }),
    });
    expect(patch.status).toBe(200);
    const patched = (await patch.json()) as { project: { name: string; metadata?: Record<string, unknown> } };
    expect(patched.project.name).toBe('renamed');
    expect(patched.project.metadata?.importedFrom).toBe('user-workspace');
    expect(path.resolve(String(patched.project.metadata?.baseDir))).toBe(expectedDir);
  });

  it('leaves anonymous projects in the shared managed location', async () => {
    const project = await create(browser(null));
    expect(project.metadata?.baseDir).toBeUndefined();
    expect(await listIds(browser(null))).toContain(project.id);
    expect(await listIds(browser('alice'))).not.toContain(project.id);
    await fetch(`${baseUrl}/api/projects/${project.id}`, { method: 'DELETE', headers: browser(null) });
  });

  it('only lets the owner delete, and deleting removes the directory', async () => {
    const project = await create(browser('alice'));
    const dir = path.join(workspacesRoot, emails.alice, project.id);
    const denied = await fetch(`${baseUrl}/api/projects/${project.id}`, { method: 'DELETE', headers: browser('bob') });
    expect(denied.status).toBe(404);
    expect(existsSync(dir)).toBe(true);
    const deleted = await fetch(`${baseUrl}/api/projects/${project.id}`, { method: 'DELETE', headers: browser('alice') });
    expect(deleted.status).toBe(200);
    await expect.poll(() => existsSync(dir)).toBe(false);
    expect((await fetch(`${baseUrl}/api/projects/${project.id}`)).status).toBe(404);
  });
});
