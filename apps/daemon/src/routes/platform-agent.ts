// AIMIX platform integration routes.
//
//   /api/platform/agent/*   the partner-Agent contract the platform calls
//                           (invoke / stream / health / capabilities / cancel /
//                           progress), guarded by the integration's own
//                           credential.
//   /api/platform/*         OpenDesign's management API for Settings → 平台能力
//                           and `od platform` (overview / config / tasks /
//                           self-test).

import type { Express, Request, Response } from 'express';
import {
  PLATFORM_AGENT_BASE_PATH,
  normalizePlatformPublicBaseUrl,
  type AimixAgentResult,
  type UpdatePlatformAgentConfigRequest,
} from '@open-design/contracts';

import type { InboundCredentialSource } from '../platform-agent/request.js';
import {
  PlatformAgentConfigError,
  type PlatformAgentService,
  type SequencedEvent,
} from '../platform-agent/service.js';

interface SseHandle {
  send(event: string, data: unknown, id?: string | number | null): boolean;
  end(): void;
  cleanup?(): void;
}

export interface RegisterPlatformAgentRoutesDeps {
  service: PlatformAgentService;
  http: {
    createSseResponse(res: Response, options?: { keepAliveIntervalMs?: number }): SseHandle;
  };
}

const SSE_KEEPALIVE_MS = 15_000;

function requestOrigin(req: Request): string {
  return `${req.protocol}://${req.get('host') ?? '127.0.0.1'}`;
}

function queryString(req: Request, name: string): string | null {
  const value = req.query[name];
  return typeof value === 'string' && value.length > 0 ? value : null;
}

function credentialSource(req: Request): InboundCredentialSource {
  return {
    header: (name) => req.get(name) ?? undefined,
    query: (name) => req.query[name],
  };
}

function apiError(res: Response, status: number, code: string, message: string): void {
  res.status(status).json({ error: { code, message } });
}

export function registerPlatformAgentRoutes(app: Express, deps: RegisterPlatformAgentRoutesDeps): void {
  const { service } = deps;
  const { createSseResponse } = deps.http;

  const agentFailure = (
    res: Response,
    status: number,
    code: string,
    message: string,
    ids: { threadId?: string | null; runId?: string | null } = {},
  ): void => {
    const body: AimixAgentResult = {
      status: 'FAILURE',
      agentId: service.config().agentId,
      threadId: ids.threadId ?? null,
      runId: ids.runId ?? null,
      result: null,
      error: { code, message },
    };
    res.status(status).json(body);
  };

  /** Enabled + authenticated, or an error response has been sent. */
  const guard = (req: Request, res: Response): boolean => {
    if (!service.config().enabled) {
      agentFailure(res, 503, 'PLATFORM_AGENT_DISABLED', 'the OpenDesign platform integration is disabled');
      return false;
    }
    const auth = service.authenticate(credentialSource(req));
    if (auth.ok) return true;
    if (service.config().authMode === 'bearer') {
      res.setHeader('WWW-Authenticate', 'Bearer realm="open-design-platform"');
    }
    const message = auth.reason === 'unconfigured'
      ? 'the integration has no inbound credential configured'
      : auth.reason === 'missing'
        ? 'a platform credential is required'
        : 'the platform credential is not valid';
    agentFailure(res, 401, 'UNAUTHORIZED', message);
    return false;
  };

  const streamRun = (
    req: Request,
    res: Response,
    runId: string,
    threadId: string | null,
    afterSeq: number,
  ): void => {
    let sse: SseHandle | null = null;
    let closed = false;
    const write = (entry: SequencedEvent) => {
      if (closed || !sse) return;
      sse.send(entry.event.type, entry.event, entry.seq);
      if (entry.event.type === 'RUN_FINISHED' || entry.event.type === 'RUN_ERROR') {
        closed = true;
        sse.end();
      }
    };
    const subscription = service.subscribe(runId, threadId, afterSeq, write);
    if (!subscription) {
      agentFailure(res, 404, 'RUN_NOT_FOUND', `no platform run ${runId}`, { threadId, runId });
      return;
    }
    sse = createSseResponse(res, { keepAliveIntervalMs: SSE_KEEPALIVE_MS });
    for (const entry of subscription.replay) write(entry);
    if (subscription.terminal && !closed) {
      closed = true;
      sse.end();
    }
    res.on('close', () => {
      closed = true;
      subscription.unsubscribe();
      sse?.cleanup?.();
    });
  };

  // ---------------------------------------------------------------------
  // Platform-facing Agent contract
  // ---------------------------------------------------------------------

  app.get(`${PLATFORM_AGENT_BASE_PATH}/health`, async (_req, res) => {
    const health = await service.health();
    res.status(health.status === 'unhealthy' ? 503 : 200).json(health);
  });

  app.get(`${PLATFORM_AGENT_BASE_PATH}/capabilities`, (_req, res) => {
    if (!service.config().enabled) {
      agentFailure(res, 503, 'PLATFORM_AGENT_DISABLED', 'the OpenDesign platform integration is disabled');
      return;
    }
    res.json(service.capabilities());
  });

  app.post(`${PLATFORM_AGENT_BASE_PATH}/invoke`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      const outcome = await service.invoke(req.body, requestOrigin(req));
      res.status(outcome.httpStatus).json(outcome.result);
    } catch (error) {
      agentFailure(res, 500, 'INTERNAL_ERROR', error instanceof Error ? error.message : String(error));
    }
  });

  app.get(`${PLATFORM_AGENT_BASE_PATH}/stream`, (req, res) => {
    if (!guard(req, res)) return;
    const threadId = queryString(req, 'threadId');
    const runId = queryString(req, 'runId');
    if (!threadId || !runId) {
      agentFailure(res, 400, 'INVALID_REQUEST', 'threadId and runId are required', { threadId, runId });
      return;
    }
    const after = Number(req.get('last-event-id') ?? queryString(req, 'after') ?? 0);
    streamRun(req, res, runId, threadId, Number.isFinite(after) && after > 0 ? after : 0);
  });

  app.post(`${PLATFORM_AGENT_BASE_PATH}/stream`, async (req, res) => {
    if (!guard(req, res)) return;
    try {
      const outcome = await service.invoke(req.body, requestOrigin(req));
      if (outcome.result.status !== 'ACCEPTED' || !outcome.result.runId) {
        res.status(outcome.httpStatus).json(outcome.result);
        return;
      }
      streamRun(req, res, outcome.result.runId, outcome.result.threadId, 0);
    } catch (error) {
      agentFailure(res, 500, 'INTERNAL_ERROR', error instanceof Error ? error.message : String(error));
    }
  });

  app.post(`${PLATFORM_AGENT_BASE_PATH}/cancel`, async (req, res) => {
    if (!guard(req, res)) return;
    const body = req.body && typeof req.body === 'object' ? (req.body as Record<string, unknown>) : {};
    const runId = typeof body.runId === 'string' && body.runId ? body.runId : null;
    if (!runId) {
      agentFailure(res, 400, 'INVALID_REQUEST', 'runId is required');
      return;
    }
    const outcome = await service.cancel(runId);
    res.status(outcome.status === 'NOT_FOUND' ? 404 : 200).json(outcome);
  });

  app.get(`${PLATFORM_AGENT_BASE_PATH}/progress`, (req, res) => {
    if (!guard(req, res)) return;
    const runId = queryString(req, 'runId');
    if (!runId) {
      agentFailure(res, 400, 'INVALID_REQUEST', 'runId is required');
      return;
    }
    const report = service.progress(runId, queryString(req, 'threadId'));
    if (!report) {
      agentFailure(res, 404, 'RUN_NOT_FOUND', `no platform run ${runId}`, { runId });
      return;
    }
    res.json(report);
  });

  // ---------------------------------------------------------------------
  // OpenDesign management API
  // ---------------------------------------------------------------------

  app.get('/api/platform/overview', async (req, res) => {
    try {
      // The browser passes its own origin so the access address shown before a
      // public URL is configured matches the address bar, not the dev proxy.
      const hinted = normalizePlatformPublicBaseUrl(queryString(req, 'origin') ?? '');
      res.json(await service.overview(hinted || requestOrigin(req)));
    } catch (error) {
      apiError(res, 500, 'INTERNAL_ERROR', error instanceof Error ? error.message : String(error));
    }
  });

  app.get('/api/platform/config', (_req, res) => {
    res.json({ config: service.configView() });
  });

  app.put('/api/platform/config', async (req, res) => {
    const body = req.body && typeof req.body === 'object' && !Array.isArray(req.body)
      ? (req.body as UpdatePlatformAgentConfigRequest)
      : null;
    if (!body) {
      apiError(res, 400, 'BAD_REQUEST', 'request body must be a JSON object');
      return;
    }
    try {
      res.json(await service.updateConfig(body));
    } catch (error) {
      if (error instanceof PlatformAgentConfigError) {
        apiError(res, 400, error.code, error.message);
        return;
      }
      apiError(res, 500, 'INTERNAL_ERROR', error instanceof Error ? error.message : String(error));
    }
  });

  app.get('/api/platform/tasks', (_req, res) => {
    res.json({ tasks: service.listTasks() });
  });

  app.post('/api/platform/self-test', async (_req, res) => {
    try {
      res.json(await service.selfTest());
    } catch (error) {
      apiError(res, 500, 'INTERNAL_ERROR', error instanceof Error ? error.message : String(error));
    }
  });
}
