// The OpenDesign side of a platform run, driven through the daemon's own
// public HTTP API — the same `/api/projects` + `/api/runs` + run-events
// surface `od run start --follow` uses. Going through HTTP keeps the platform
// integration from reaching into run-creation internals and gives it the same
// validation, workspace and analytics behaviour as every other caller.

import { randomUUID } from 'node:crypto';

export interface OdCreateProjectInput {
  name: string;
}

export interface OdCreatedProject {
  projectId: string;
  conversationId: string;
}

export interface OdStartRunInput {
  projectId: string;
  conversationId: string;
  message: string;
  systemPrompt: string;
  agentId: string | null;
  clientRequestId: string;
}

export interface OdRunStatusSnapshot {
  status: string;
  /** True when the run reached succeeded / failed / canceled. */
  terminal: boolean;
  raw: Record<string, unknown>;
}

export type OdRunEventListener = (event: string, data: unknown, id: number | null) => void;

export interface OdClient {
  createProject(input: OdCreateProjectInput): Promise<OdCreatedProject>;
  startRun(input: OdStartRunInput): Promise<{ runId: string }>;
  /**
   * Follow a run's SSE until its terminal `end` frame (resolves) or the signal
   * aborts (resolves). Reconnects with `Last-Event-ID` when the connection
   * drops early; when it cannot, synthesizes `end` from the run status.
   */
  followRun(runId: string, onEvent: OdRunEventListener, signal: AbortSignal): Promise<void>;
  cancelRun(runId: string): Promise<void>;
  getRunStatus(runId: string): Promise<OdRunStatusSnapshot | null>;
  /** Raw request against the daemon (used by the Settings self-test). */
  request(path: string, init?: RequestInit): Promise<Response>;
}

export class OdClientError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = 'OdClientError';
    this.status = status;
    this.code = code;
  }
}

export interface LoopbackOdClientOptions {
  /** Daemon base URL, read per request (the port is known only after listen). */
  baseUrl: () => string;
  /** `Authorization` header for the daemon's own API-token guard, when one is set. */
  authorization?: () => string | null;
  fetchImpl?: typeof fetch;
  /** Reconnect attempts after a dropped event stream. */
  maxReconnects?: number;
  sleep?: (ms: number) => Promise<void>;
}

const TERMINAL_STATUSES = new Set(['succeeded', 'failed', 'canceled']);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

async function readJson(resp: Response): Promise<Record<string, unknown>> {
  const data = await resp.json().catch(() => ({}));
  return isRecord(data) ? data : {};
}

function errorFromBody(status: number, body: Record<string, unknown>, fallback: string): OdClientError {
  const error = isRecord(body.error) ? body.error : null;
  const code = typeof error?.code === 'string'
    ? error.code
    : typeof body.code === 'string' ? body.code : `HTTP_${status}`;
  const message = typeof error?.message === 'string'
    ? error.message
    : typeof body.error === 'string' ? body.error : fallback;
  return new OdClientError(status, code, message);
}

/** Split an SSE buffer into complete frames; returns the unconsumed tail. */
export function parseSseFrames(buffer: string): {
  frames: Array<{ event: string; data: string; id: number | null }>;
  rest: string;
} {
  const normalized = buffer.replace(/\r\n/gu, '\n');
  const blocks = normalized.split('\n\n');
  const rest = blocks.pop() ?? '';
  const frames: Array<{ event: string; data: string; id: number | null }> = [];
  for (const block of blocks) {
    let event = 'message';
    let id: number | null = null;
    const dataLines: string[] = [];
    for (const line of block.split('\n')) {
      if (line.startsWith(':')) continue;
      if (line.startsWith('event:')) event = line.slice(6).trim();
      else if (line.startsWith('data:')) dataLines.push(line.slice(5).replace(/^ /u, ''));
      else if (line.startsWith('id:')) {
        const parsed = Number(line.slice(3).trim());
        id = Number.isFinite(parsed) ? parsed : null;
      }
    }
    if (dataLines.length === 0) continue;
    frames.push({ event, data: dataLines.join('\n'), id });
  }
  return { frames, rest };
}

export function createLoopbackOdClient(options: LoopbackOdClientOptions): OdClient {
  const fetchImpl = options.fetchImpl ?? fetch;
  const maxReconnects = options.maxReconnects ?? 5;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms)));

  const headers = (extra: Record<string, string> = {}): Record<string, string> => {
    const out: Record<string, string> = { ...extra };
    const authorization = options.authorization?.();
    if (authorization) out.authorization = authorization;
    return out;
  };
  const url = (path: string) => `${options.baseUrl().replace(/\/+$/u, '')}${path}`;

  const postJson = async (path: string, body: unknown, fallback: string) => {
    const resp = await fetchImpl(url(path), {
      method: 'POST',
      headers: headers({ 'content-type': 'application/json' }),
      body: JSON.stringify(body),
    });
    const data = await readJson(resp);
    if (!resp.ok) throw errorFromBody(resp.status, data, fallback);
    return data;
  };

  const getRunStatus = async (runId: string): Promise<OdRunStatusSnapshot | null> => {
    const resp = await fetchImpl(url(`/api/runs/${encodeURIComponent(runId)}`), { headers: headers() });
    if (resp.status === 404) return null;
    const data = await readJson(resp);
    if (!resp.ok) throw errorFromBody(resp.status, data, 'run status failed');
    const status = typeof data.status === 'string' ? data.status : 'unknown';
    return { status, terminal: TERMINAL_STATUSES.has(status), raw: data };
  };

  return {
    async createProject(input) {
      // Project ids are client-minted, exactly as `od project create` does.
      const data = await postJson('/api/projects', {
        id: randomUUID(),
        name: input.name,
        skipDiscoveryBrief: true,
        metadata: { kind: 'prototype', nameSource: 'generated' },
      }, 'project create failed');
      const project = isRecord(data.project) ? data.project : {};
      const projectId = typeof project.id === 'string' ? project.id : '';
      const conversationId = typeof data.conversationId === 'string' ? data.conversationId : '';
      if (!projectId || !conversationId) {
        throw new OdClientError(502, 'PROJECT_CREATE_INCOMPLETE', 'project create returned no project or conversation id');
      }
      return { projectId, conversationId };
    },

    async startRun(input) {
      const data = await postJson('/api/runs', {
        projectId: input.projectId,
        conversationId: input.conversationId,
        message: input.message,
        systemPrompt: input.systemPrompt,
        clientRequestId: input.clientRequestId,
        ...(input.agentId ? { agentId: input.agentId } : {}),
      }, 'run start failed');
      const runId = typeof data.runId === 'string' ? data.runId : '';
      if (!runId) throw new OdClientError(502, 'RUN_START_INCOMPLETE', 'run start returned no run id');
      return { runId };
    },

    async followRun(runId, onEvent, signal) {
      let lastEventId: number | null = null;
      let attempts = 0;
      while (!signal.aborted) {
        let sawEnd = false;
        try {
          const resp = await fetchImpl(url(`/api/runs/${encodeURIComponent(runId)}/events`), {
            headers: headers({
              accept: 'text/event-stream',
              ...(lastEventId !== null ? { 'last-event-id': String(lastEventId) } : {}),
            }),
            signal,
          });
          if (!resp.ok || !resp.body) {
            const data = await readJson(resp);
            throw errorFromBody(resp.status, data, `run events failed (${resp.status})`);
          }
          const reader = resp.body.getReader();
          const decoder = new TextDecoder();
          let buffer = '';
          while (!sawEnd) {
            const { value, done } = await reader.read();
            if (done) break;
            buffer += decoder.decode(value, { stream: true });
            const parsed = parseSseFrames(buffer);
            buffer = parsed.rest;
            for (const frame of parsed.frames) {
              if (frame.id !== null) lastEventId = frame.id;
              let data: unknown = frame.data;
              try {
                data = JSON.parse(frame.data);
              } catch {
                // keep the raw string
              }
              onEvent(frame.event, data, frame.id);
              if (frame.event === 'end') {
                sawEnd = true;
                break;
              }
            }
          }
          if (sawEnd) {
            await reader.cancel().catch(() => undefined);
            return;
          }
        } catch (error) {
          if (signal.aborted) return;
          if (error instanceof OdClientError && error.status === 404) throw error;
        }
        // The stream closed without a terminal frame. Ask the run directly
        // before deciding whether to reconnect.
        const status = await getRunStatus(runId).catch(() => null);
        if (status?.terminal) {
          onEvent('end', { ...status.raw, status: status.status }, null);
          return;
        }
        attempts += 1;
        if (attempts > maxReconnects) {
          throw new OdClientError(502, 'RUN_STREAM_LOST', 'lost the OpenDesign run event stream');
        }
        await sleep(Math.min(8000, 500 * 2 ** (attempts - 1)));
      }
    },

    async cancelRun(runId) {
      const resp = await fetchImpl(url(`/api/runs/${encodeURIComponent(runId)}/cancel`), {
        method: 'POST',
        headers: headers({ 'content-type': 'application/json' }),
        body: '{}',
      });
      if (!resp.ok && resp.status !== 404) {
        const data = await readJson(resp);
        throw errorFromBody(resp.status, data, 'run cancel failed');
      }
    },

    getRunStatus,

    request(path, init = {}) {
      const extra: Record<string, string> = {};
      if (init.headers && typeof init.headers === 'object' && !Array.isArray(init.headers) && !(init.headers instanceof Headers)) {
        Object.assign(extra, init.headers as Record<string, string>);
      }
      return fetchImpl(url(path), { ...init, headers: { ...headers(), ...extra } });
    },
  };
}
