import { afterEach, describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import express from 'express';
import type http from 'node:http';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { EmailAuthUser } from '../src/email-auth/service.js';
import {
  USER_WORKSPACE_IMPORTED_FROM,
  createUserWorkspaces,
  isBrowserFacingRequest,
  projectIdForRequest,
  resolveUserWorkspacesRoot,
  userDirName,
  type ProjectLike,
} from '../src/email-auth/user-workspaces.js';

const USERS: Record<string, EmailAuthUser> = {
  'token-a': { id: 'user-a', email: 'alice@example.test', createdAt: 1, lastLoginAt: 1 },
  'token-b': { id: 'user-b', email: 'bob@example.test', createdAt: 1, lastLoginAt: 1 },
};

const BROWSER = { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'empty' };

const cleanups: Array<() => void | Promise<void>> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

function tempDir(prefix: string): string {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  cleanups.push(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

async function setup() {
  const db = new Database(':memory:');
  const dataDir = tempDir('od-user-ws-data-');
  const workspacesRoot = path.join(dataDir, 'ws');
  const projects = new Map<string, ProjectLike>();
  const workspaces = createUserWorkspaces({
    db,
    emailAuth: { getSessionUser: (token) => (token ? USERS[token] ?? null : null) },
    dataDir,
    env: { OD_USER_WORKSPACES_DIR: workspacesRoot },
    getProject: (id) => projects.get(id) ?? null,
    log: { warn: () => {} },
  });

  const app = express();
  app.use(express.json());
  app.use(workspaces.middleware());
  app.post('/api/projects', async (req, res) => {
    const id = String(req.body.id);
    const dir = await workspaces.allocateProjectDirForRequest(req, id);
    // Stand-in for insertProject: ownership comes from the request context,
    // which must survive the await above.
    await new Promise((resolve) => setTimeout(resolve, 5));
    projects.set(id, { id, metadata: dir ? { baseDir: dir, importedFrom: USER_WORKSPACE_IMPORTED_FROM } : null });
    workspaces.onProjectInserted(id, 10);
    res.json({ id, dir });
  });
  app.get('/api/projects', (req, res) => {
    res.json({ projects: workspaces.filterVisibleProjects(workspaces.identify(req), [...projects.values()]) });
  });
  app.get('/api/projects/:id', (req, res) => res.json({ id: req.params.id }));
  app.get('/api/projects/:id/raw/*splat', (_req, res) => res.type('text/plain').send('asset'));
  app.delete('/api/projects/:id', (req, res) => {
    projects.delete(req.params.id);
    res.json({ ok: true });
  });
  app.post('/api/runs', (_req, res) => res.json({ ok: true }));

  const server = await new Promise<http.Server>((resolve) => {
    const started = app.listen(0, '127.0.0.1', () => resolve(started));
  });
  cleanups.push(() => new Promise<void>((resolve) => server.close(() => resolve())));
  cleanups.push(() => db.close());
  const address = server.address() as { port: number };
  const baseUrl = `http://127.0.0.1:${address.port}`;

  const as = (token: string | null, extra: Record<string, string> = {}) => ({
    ...BROWSER,
    ...(token ? { cookie: `od_session=${token}` } : {}),
    ...extra,
  });
  const createProject = async (id: string, headers: Record<string, string>) => {
    const resp = await fetch(`${baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: JSON.stringify({ id }),
    });
    expect(resp.status).toBe(200);
    return (await resp.json()) as { id: string; dir: string | null };
  };
  const listIds = async (headers: Record<string, string>) => {
    const resp = await fetch(`${baseUrl}/api/projects`, { headers });
    const json = (await resp.json()) as { projects: ProjectLike[] };
    return json.projects.map((project) => project.id).sort();
  };
  return { db, workspaces, workspacesRoot, projects, baseUrl, as, createProject, listIds };
}

describe('user workspace helpers', () => {
  it('names user directories after the address, tagging unusual ones with the user id', () => {
    expect(userDirName({ id: 'u-1', email: 'Alice@Example.test' })).toBe('alice@example.test');
    expect(userDirName({ id: 'abcdef1234', email: 'we|rd*name@example.test' })).toBe('we_rd_name@example.test-abcdef12');
  });

  it('resolves the root from the environment, the env file, or the data dir', () => {
    const dataDir = tempDir('od-user-ws-root-');
    expect(resolveUserWorkspacesRoot({}, dataDir)).toBe(path.join(dataDir, 'user-workspaces'));
    writeFileSync(path.join(dataDir, 'email-auth.env'), 'OD_USER_WORKSPACES_DIR=from-file\n');
    expect(resolveUserWorkspacesRoot({}, dataDir)).toBe(path.join(dataDir, 'from-file'));
    const absolute = path.join(dataDir, 'absolute');
    expect(resolveUserWorkspacesRoot({ OD_USER_WORKSPACES_DIR: absolute }, dataDir)).toBe(absolute);
  });

  it('tells browser / proxied requests from local tools', () => {
    expect(isBrowserFacingRequest({ headers: { 'sec-fetch-mode': 'cors', 'user-agent': 'node' } })).toBe(false);
    expect(isBrowserFacingRequest({ headers: { 'sec-fetch-site': 'same-origin' } })).toBe(true);
    expect(isBrowserFacingRequest({ headers: { 'x-forwarded-for': '203.0.113.7' } })).toBe(true);
    expect(isBrowserFacingRequest({ headers: { cookie: 'a=b' } })).toBe(true);
  });

  it('finds the project a request addresses', () => {
    const req = (method: string, p: string, body?: unknown, query?: unknown) =>
      ({ method, path: p, body, query: query ?? {} }) as Parameters<typeof projectIdForRequest>[0];
    expect(projectIdForRequest(req('GET', '/api/projects/p1'))).toBe('p1');
    expect(projectIdForRequest(req('POST', '/api/projects/p1/conversations'))).toBe('p1');
    expect(projectIdForRequest(req('GET', '/api/projects/p1/raw/index.html'))).toBeNull();
    expect(projectIdForRequest(req('PUT', '/api/projects/p1/raw/index.html'))).toBe('p1');
    expect(projectIdForRequest(req('POST', '/api/runs', { projectId: 'p2' }))).toBe('p2');
    expect(projectIdForRequest(req('GET', '/api/runs', undefined, { projectId: 'p3' }))).toBe('p3');
    expect(projectIdForRequest(req('GET', '/api/projects'))).toBeNull();
  });
});

describe('user workspaces middleware', () => {
  it('creates a signed-in user\'s project inside their own directory and makes them its owner', async () => {
    const ctx = await setup();
    const created = await ctx.createProject('p-alice', ctx.as('token-a'));
    expect(created.dir).toBeTruthy();
    expect(path.relative(ctx.workspacesRoot, created.dir!).split(/[\\/]/)).toEqual(['alice@example.test', 'p-alice']);
    expect(existsSync(created.dir!)).toBe(true);
    expect(ctx.workspaces.ownerOf('p-alice')).toBe('user-a');

    // Anonymous creates keep the managed location and stay unowned.
    const anonymous = await ctx.createProject('p-anon', ctx.as(null));
    expect(anonymous.dir).toBeNull();
    expect(ctx.workspaces.ownerOf('p-anon')).toBeNull();
  });

  it('lists each user\'s own projects and the unowned ones for everyone else', async () => {
    const ctx = await setup();
    await ctx.createProject('p-alice', ctx.as('token-a'));
    await ctx.createProject('p-bob', ctx.as('token-b'));
    await ctx.createProject('p-anon', ctx.as(null));
    expect(await ctx.listIds(ctx.as('token-a'))).toEqual(['p-alice']);
    expect(await ctx.listIds(ctx.as('token-b'))).toEqual(['p-bob']);
    expect(await ctx.listIds(ctx.as(null))).toEqual(['p-anon']);
  });

  it('refuses an owned project to other users and anonymous browsers, not to its owner or local tools', async () => {
    const ctx = await setup();
    await ctx.createProject('p-alice', ctx.as('token-a'));
    const get = (headers: Record<string, string>) =>
      fetch(`${ctx.baseUrl}/api/projects/p-alice`, { headers }).then((resp) => resp.status);
    expect(await get(ctx.as('token-a'))).toBe(200);
    expect(await get(ctx.as('token-b'))).toBe(404);
    expect(await get(ctx.as(null))).toBe(404);
    expect(await get({})).toBe(200);
    // Run creation for someone else's project is refused too.
    const run = await fetch(`${ctx.baseUrl}/api/runs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...ctx.as('token-b') },
      body: JSON.stringify({ projectId: 'p-alice' }),
    });
    expect(run.status).toBe(404);
    // Cookie-less preview asset reads stay reachable for sandboxed iframes.
    const asset = await fetch(`${ctx.baseUrl}/api/projects/p-alice/raw/index.html`, { headers: ctx.as(null) });
    expect(asset.status).toBe(200);
  });

  it('removes the project directory and ownership when the owner deletes it', async () => {
    const ctx = await setup();
    const created = await ctx.createProject('p-alice', ctx.as('token-a'));
    const denied = await fetch(`${ctx.baseUrl}/api/projects/p-alice`, { method: 'DELETE', headers: ctx.as('token-b') });
    expect(denied.status).toBe(404);
    expect(existsSync(created.dir!)).toBe(true);
    const deleted = await fetch(`${ctx.baseUrl}/api/projects/p-alice`, { method: 'DELETE', headers: ctx.as('token-a') });
    expect(deleted.status).toBe(200);
    await expect.poll(() => existsSync(created.dir!)).toBe(false);
    expect(ctx.workspaces.ownerOf('p-alice')).toBeNull();
  });

  it('never adopts an existing directory', async () => {
    const ctx = await setup();
    await ctx.createProject('p-alice', ctx.as('token-a'));
    const resp = await fetch(`${ctx.baseUrl}/api/projects`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...ctx.as('token-a') },
      body: JSON.stringify({ id: 'p-alice' }),
    });
    expect(resp.status).toBe(500);
  });
});
