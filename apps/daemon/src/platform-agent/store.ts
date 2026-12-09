// Persistent state of the platform integration, kept under the daemon data
// root (see AGENTS.md, "Daemon data directory contract"):
//
//   <data root>/platform-agent/config.json   integration settings (incl. secret)
//   <data root>/platform-agent/threads.json  platform threadId -> OD project
//
// The config is read synchronously once at startup so request guards that run
// before any route (the API-token bypass) can consult it without awaiting.

import { mkdirSync, readFileSync } from 'node:fs';
import { mkdir, rename, writeFile } from 'node:fs/promises';
import path from 'node:path';
import {
  DEFAULT_PLATFORM_AGENT_CONFIG,
  normalizePlatformAgentConfig,
  type PlatformAgentConfig,
} from '@open-design/contracts';

export interface PlatformThreadBinding {
  projectId: string;
  conversationId: string;
  updatedAt: number;
}

const MAX_THREAD_BINDINGS = 1000;

export function platformAgentDataDir(dataRoot: string): string {
  return path.join(dataRoot, 'platform-agent');
}

function readJsonSync(file: string): unknown {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

async function writeJsonAtomic(file: string, value: unknown, mode?: number): Promise<void> {
  await mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(tmp, `${JSON.stringify(value, null, 2)}\n`, mode === undefined ? 'utf8' : { encoding: 'utf8', mode });
  await rename(tmp, file);
}

export class PlatformAgentStore {
  private readonly dir: string;
  private config: PlatformAgentConfig;
  private readonly threads = new Map<string, PlatformThreadBinding>();
  private writeChain: Promise<void> = Promise.resolve();

  constructor(dataRoot: string) {
    this.dir = platformAgentDataDir(dataRoot);
    this.config = normalizePlatformAgentConfig(readJsonSync(this.configFile()), DEFAULT_PLATFORM_AGENT_CONFIG);
    const threads = readJsonSync(this.threadsFile());
    if (threads && typeof threads === 'object' && !Array.isArray(threads)) {
      for (const [threadId, raw] of Object.entries(threads as Record<string, unknown>)) {
        if (!raw || typeof raw !== 'object') continue;
        const entry = raw as Record<string, unknown>;
        if (typeof entry.projectId !== 'string' || typeof entry.conversationId !== 'string') continue;
        this.threads.set(threadId, {
          projectId: entry.projectId,
          conversationId: entry.conversationId,
          updatedAt: typeof entry.updatedAt === 'number' ? entry.updatedAt : 0,
        });
      }
    }
  }

  private configFile(): string {
    return path.join(this.dir, 'config.json');
  }

  private threadsFile(): string {
    return path.join(this.dir, 'threads.json');
  }

  /** Serialize writes so a slow write never lands after a newer one. */
  private enqueue(write: () => Promise<void>): Promise<void> {
    const next = this.writeChain.then(write, write);
    this.writeChain = next.catch(() => undefined);
    return next;
  }

  getConfig(): PlatformAgentConfig {
    return this.config;
  }

  async saveConfig(next: PlatformAgentConfig): Promise<PlatformAgentConfig> {
    const normalized = normalizePlatformAgentConfig(next, this.config);
    this.config = normalized;
    // 0600: the file holds the inbound credential.
    await this.enqueue(() => writeJsonAtomic(this.configFile(), normalized, 0o600));
    return normalized;
  }

  getThread(threadId: string): PlatformThreadBinding | null {
    return this.threads.get(threadId) ?? null;
  }

  async bindThread(threadId: string, binding: PlatformThreadBinding): Promise<void> {
    this.threads.delete(threadId);
    this.threads.set(threadId, binding);
    while (this.threads.size > MAX_THREAD_BINDINGS) {
      const oldest = this.threads.keys().next().value;
      if (oldest === undefined) break;
      this.threads.delete(oldest);
    }
    const snapshot = Object.fromEntries(this.threads);
    await this.enqueue(() => writeJsonAtomic(this.threadsFile(), snapshot));
  }

  async forgetThread(threadId: string): Promise<void> {
    if (!this.threads.delete(threadId)) return;
    const snapshot = Object.fromEntries(this.threads);
    await this.enqueue(() => writeJsonAtomic(this.threadsFile(), snapshot));
  }
}

/** Ensure the directory exists before the first write (used by tests). */
export function ensurePlatformAgentDataDir(dataRoot: string): void {
  mkdirSync(platformAgentDataDir(dataRoot), { recursive: true });
}
