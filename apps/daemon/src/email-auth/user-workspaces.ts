// Per-user projects for the email verification-code sign-in.
//
// Once someone signs in, every project created while their session is on the
// request belongs to them: only they can list or open it. A project created
// through POST /api/projects also gets its own directory,
//
//   <user workspaces root>/<user>/<project id>
//
// recorded as the project's root (metadata.baseDir), so the agent runs in that
// directory and Design Files reads it. The root defaults to
// `<data dir>/user-workspaces` and can be moved with OD_USER_WORKSPACES_DIR
// (daemon environment or `<data dir>/email-auth.env`).
//
// Projects created without a session stay unowned and behave as before.
//
// Who is asking is decided per request:
// - a valid `od_session` cookie                      → that user;
// - otherwise a browser / reverse-proxied request     → anonymous;
// - otherwise (agent CLIs and local tooling calling
//   the loopback daemon directly)                     → internal.
// Owned projects are refused to everyone but their owner, except internal
// callers: an agent working in a user's project calls back into the daemon
// without the browser's cookie.

import type Database from 'better-sqlite3';
import type { NextFunction, Request, Response } from 'express';
import { AsyncLocalStorage } from 'node:async_hooks';
import fs from 'node:fs';
import path from 'node:path';
import { readCookie } from '../routes/email-auth.js';
import {
  EMAIL_AUTH_CONFIG_FILE,
  EMAIL_AUTH_SESSION_COOKIE,
  parseEnvFile,
  type EmailAuthService,
  type EmailAuthUser,
} from './service.js';

export const USER_WORKSPACES_DIR_ENV = 'OD_USER_WORKSPACES_DIR';
export const USER_WORKSPACES_DEFAULT_DIR_NAME = 'user-workspaces';
/** `metadata.importedFrom` of a project whose root was allocated here. */
export const USER_WORKSPACE_IMPORTED_FROM = 'user-workspace';

export type RequestIdentity =
  | { kind: 'user'; user: EmailAuthUser }
  | { kind: 'anonymous' }
  | { kind: 'internal' };

export interface ProjectLike {
  id: string;
  metadata?: { baseDir?: unknown; importedFrom?: unknown } | null;
}

export interface UserWorkspaces {
  /** Who is making this request (see the header comment). */
  identify(req: Request): RequestIdentity;
  /** The signed-in user the current request runs for, if any. */
  currentUser(): EmailAuthUser | null;
  ownerOf(projectId: string): string | null;
  recordOwner(projectId: string, userId: string, at?: number): void;
  forgetProject(projectId: string): void;
  canAccessProject(identity: RequestIdentity, projectId: string): boolean;
  /** Signed-in users see their own projects; everyone else the unowned ones. */
  filterVisibleProjects<T extends ProjectLike>(identity: RequestIdentity, projects: T[]): T[];
  /** Absolute root under which every user's directory is created. */
  root(): string;
  /** The user's own directory (not created). */
  userDir(user: Pick<EmailAuthUser, 'id' | 'email'>): string;
  ensureUserDir(user: Pick<EmailAuthUser, 'id' | 'email'>): Promise<string>;
  /**
   * Create `<user dir>/<projectId>` for a project the signed-in user is
   * creating, or null when the request has no signed-in user.
   */
  allocateProjectDirForRequest(req: Request, projectId: string): Promise<string | null>;
  /** True for a directory this module allocated (strictly inside the root). */
  isUserWorkspaceProjectDir(dir: string): boolean;
  /** Express middleware: identity, project access guard, delete clean-up. */
  middleware(): (req: Request, res: Response, next: NextFunction) => void;
  /** Hook for `insertProject`: the current request's user owns the new row. */
  onProjectInserted(projectId: string, createdAt: number): void;
}

export interface CreateUserWorkspacesOptions {
  db: Database.Database;
  emailAuth: Pick<EmailAuthService, 'getSessionUser'>;
  dataDir: string;
  env?: NodeJS.ProcessEnv;
  /** Project row lookup, for the delete clean-up. */
  getProject?: (projectId: string) => ProjectLike | null | undefined;
  now?: () => number;
  log?: Pick<Console, 'warn'>;
}

export function ensureUserWorkspacesSchema(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS email_auth_project_owners (
      project_id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS idx_email_auth_project_owners_user ON email_auth_project_owners(user_id);
  `);
}

/**
 * Resolve the user workspaces root: OD_USER_WORKSPACES_DIR from the daemon's
 * environment, then from `<dataDir>/email-auth.env`, else
 * `<dataDir>/user-workspaces`. A relative value is taken relative to dataDir.
 */
export function resolveUserWorkspacesRoot(env: NodeJS.ProcessEnv, dataDir: string): string {
  let configured = (env[USER_WORKSPACES_DIR_ENV] ?? '').trim();
  if (!configured) {
    try {
      const values = parseEnvFile(fs.readFileSync(path.join(dataDir, EMAIL_AUTH_CONFIG_FILE), 'utf8'));
      configured = (values[USER_WORKSPACES_DIR_ENV] ?? '').trim();
    } catch {
      configured = '';
    }
  }
  if (!configured) return path.resolve(dataDir, USER_WORKSPACES_DEFAULT_DIR_NAME);
  return path.resolve(dataDir, configured);
}

/**
 * Directory name for a user: the address itself when it is made of plain
 * filename characters, otherwise a sanitized form tagged with the user id so
 * two addresses never share a directory.
 */
export function userDirName(user: Pick<EmailAuthUser, 'id' | 'email'>): string {
  const email = user.email.trim().toLowerCase();
  const safe = email.replace(/[^a-z0-9@._+-]/g, '_');
  const idTag = user.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 8) || 'user';
  if (safe === email && safe.length > 0 && safe.length <= 120 && !/^\.+$/.test(safe)) return safe;
  return `${safe.slice(0, 80) || 'user'}-${idTag}`;
}

/** A browser page (or anything behind the reverse proxy) rather than a local tool. */
export function isBrowserFacingRequest(req: Pick<Request, 'headers'>): boolean {
  const headers = req.headers;
  // Node's fetch sends sec-fetch-mode, so only the browser-only fetch
  // metadata headers count here.
  return Boolean(
    headers.cookie
    || headers.origin
    || headers['sec-fetch-site']
    || headers['sec-fetch-dest']
    || headers['x-forwarded-for']
    || headers['x-real-ip'],
  );
}

const PROJECT_PATH_RE = /^\/api\/projects\/([^/]+)(?:\/(.*))?$/;
// Read-only file serving that sandboxed preview iframes fetch without cookies.
const PREVIEW_ASSET_SUBPATH_RE = /^(?:raw|preview|powered)(?:\/|$)/;

function decodeSegment(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

/** The project a request addresses, when it addresses one. */
export function projectIdForRequest(req: Pick<Request, 'method' | 'path' | 'body' | 'query'>): string | null {
  const match = PROJECT_PATH_RE.exec(req.path);
  if (match?.[1]) {
    const subpath = match[2] ?? '';
    if ((req.method === 'GET' || req.method === 'HEAD') && PREVIEW_ASSET_SUBPATH_RE.test(subpath)) return null;
    return decodeSegment(match[1]);
  }
  if (req.method === 'POST' && (req.path === '/api/runs' || req.path === '/api/chat')) {
    const projectId = (req.body as { projectId?: unknown } | undefined)?.projectId;
    return typeof projectId === 'string' && projectId ? projectId : null;
  }
  if (req.method === 'GET' && req.path === '/api/runs') {
    const projectId = (req.query as { projectId?: unknown } | undefined)?.projectId;
    return typeof projectId === 'string' && projectId ? projectId : null;
  }
  return null;
}

function isStrictlyInside(parent: string, child: string): boolean {
  const relative = path.relative(parent, child);
  return relative !== '' && !relative.startsWith('..') && !path.isAbsolute(relative);
}

export function createUserWorkspaces(options: CreateUserWorkspacesOptions): UserWorkspaces {
  const { db, emailAuth, dataDir } = options;
  const env = options.env ?? process.env;
  const now = options.now ?? Date.now;
  const log = options.log ?? console;
  ensureUserWorkspacesSchema(db);

  const requestUser = new AsyncLocalStorage<{ user: EmailAuthUser }>();

  const selectOwner = db.prepare<[string], { user_id: string }>(
    'SELECT user_id FROM email_auth_project_owners WHERE project_id = ?',
  );
  const insertOwner = db.prepare(
    'INSERT OR IGNORE INTO email_auth_project_owners (project_id, user_id, created_at) VALUES (?, ?, ?)',
  );
  const deleteOwner = db.prepare('DELETE FROM email_auth_project_owners WHERE project_id = ?');
  const selectAllOwners = db.prepare<[], { project_id: string; user_id: string }>(
    'SELECT project_id, user_id FROM email_auth_project_owners',
  );

  const root = () => resolveUserWorkspacesRoot(env, dataDir);

  const service: UserWorkspaces = {
    identify(req) {
      const user = emailAuth.getSessionUser(readCookie(req, EMAIL_AUTH_SESSION_COOKIE));
      if (user) return { kind: 'user', user };
      return isBrowserFacingRequest(req) ? { kind: 'anonymous' } : { kind: 'internal' };
    },

    currentUser() {
      return requestUser.getStore()?.user ?? null;
    },

    ownerOf(projectId) {
      return selectOwner.get(projectId)?.user_id ?? null;
    },

    recordOwner(projectId, userId, at = now()) {
      insertOwner.run(projectId, userId, at);
    },

    forgetProject(projectId) {
      deleteOwner.run(projectId);
    },

    canAccessProject(identity, projectId) {
      if (identity.kind === 'internal') return true;
      const owner = service.ownerOf(projectId);
      if (!owner) return true;
      return identity.kind === 'user' && identity.user.id === owner;
    },

    filterVisibleProjects(identity, projects) {
      const owners = new Map(selectAllOwners.all().map((row) => [row.project_id, row.user_id]));
      if (identity.kind === 'user') {
        return projects.filter((project) => owners.get(project.id) === identity.user.id);
      }
      return projects.filter((project) => !owners.has(project.id));
    },

    root,

    userDir(user) {
      return path.join(root(), userDirName(user));
    },

    async ensureUserDir(user) {
      const dir = service.userDir(user);
      await fs.promises.mkdir(dir, { recursive: true });
      return dir;
    },

    async allocateProjectDirForRequest(req, projectId) {
      const identity = service.identify(req);
      if (identity.kind !== 'user') return null;
      if (!/^[A-Za-z0-9._-]+$/.test(projectId) || /^\.+$/.test(projectId)) {
        throw new Error('invalid project id');
      }
      const userDir = await fs.promises.realpath(await service.ensureUserDir(identity.user));
      const target = path.join(userDir, projectId);
      // Not recursive: an existing directory is never adopted.
      await fs.promises.mkdir(target);
      const canonical = await fs.promises.realpath(target);
      if (!isStrictlyInside(userDir, canonical)) {
        await fs.promises.rm(target, { recursive: true, force: true }).catch(() => {});
        throw new Error('project directory escapes the user workspace');
      }
      return canonical;
    },

    isUserWorkspaceProjectDir(dir) {
      if (typeof dir !== 'string' || !dir) return false;
      let base = root();
      try {
        base = fs.realpathSync.native(base);
      } catch {
        /* root not created yet */
      }
      const relative = path.relative(base, path.resolve(dir));
      // <root>/<user>/<project>: at least two segments below the root.
      return isStrictlyInside(base, path.resolve(dir)) && relative.split(/[\\/]/).filter(Boolean).length >= 2;
    },

    middleware() {
      return (req, res, next) => {
        let identity: RequestIdentity;
        try {
          identity = service.identify(req);
        } catch (error) {
          next(error);
          return;
        }
        res.locals.odRequestIdentity = identity;

        const projectId = projectIdForRequest(req);
        if (projectId && !service.canAccessProject(identity, projectId)) {
          res.status(404).json({ error: { code: 'PROJECT_NOT_FOUND', message: 'not found' } });
          return;
        }

        // Deleting a project removes the directory allocated for it here
        // (the generic delete only removes the managed .od/projects copy).
        const deleteMatch = req.method === 'DELETE' ? PROJECT_PATH_RE.exec(req.path) : null;
        if (deleteMatch?.[1] && !deleteMatch[2]) {
          const deletedId = decodeSegment(deleteMatch[1]);
          const project = options.getProject?.(deletedId) ?? null;
          const baseDir = project?.metadata?.importedFrom === USER_WORKSPACE_IMPORTED_FROM
            && typeof project.metadata.baseDir === 'string'
            ? project.metadata.baseDir
            : null;
          res.on('finish', () => {
            if (res.statusCode < 200 || res.statusCode >= 300) return;
            service.forgetProject(deletedId);
            if (baseDir && service.isUserWorkspaceProjectDir(baseDir)) {
              fs.promises.rm(baseDir, { recursive: true, force: true }).catch((error) => {
                log.warn('[user-workspaces] removing project directory failed', {
                  projectId: deletedId,
                  error: error instanceof Error ? error.message : String(error),
                });
              });
            }
          });
        }

        if (identity.kind === 'user') {
          requestUser.run({ user: identity.user }, () => next());
          return;
        }
        next();
      };
    },

    onProjectInserted(projectId, createdAt) {
      const user = requestUser.getStore()?.user;
      if (!user) return;
      insertOwner.run(projectId, user.id, Number.isFinite(createdAt) ? createdAt : now());
    },
  };
  return service;
}
