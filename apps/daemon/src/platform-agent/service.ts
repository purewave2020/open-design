// The AIMIX partner-Agent runtime inside the daemon.
//
// A platform run (`POST /invoke`) is accepted immediately (AgentResult
// ACCEPTED) and executed in the background as an ordinary OpenDesign run in a
// project bound to the platform thread. Its progress is published three ways,
// matching the platform's monitoring contract:
//   - AG-UI events, replayable per run, served by `GET /stream`;
//   - an L1/L2 progress report, served by `GET /progress` (polling);
//   - the same report POSTed to `forwardedProps.callbackUrl` (callback), when
//     the scheduler supplies one.

import { randomBytes, randomUUID } from 'node:crypto';
import path from 'node:path';
import {
  PLATFORM_AGENT_ENDPOINTS,
  PLATFORM_AGENT_INPUT_SCHEMA,
  PLATFORM_AGENT_INTERFACE_VERSION,
  PLATFORM_AGENT_OUTPUT_SCHEMA,
  PLATFORM_AGENT_STAGES,
  normalizePlatformAgentConfig,
  normalizePlatformPublicBaseUrl,
  platformAgentAccessAddress,
  platformAgentConfigView,
  platformAgentEndpointUrl,
  platformAgentStageName,
  type AimixAgentError,
  type AimixAgentResult,
  type AimixAgentResultBody,
  type AimixAguiEvent,
  type AimixCancelResponse,
  type AimixCapabilitiesResponse,
  type AimixHealthResponse,
  type AimixHealthStatus,
  type PlatformAgentHealthReason,
  type AimixOutputAttachment,
  type AimixProgressReport,
  type AimixRenderHint,
  type PlatformAgentConfig,
  type PlatformAgentConfigView,
  type PlatformAgentExecutorInfo,
  type PlatformAgentOverviewResponse,
  type PlatformAgentSelfTestCheck,
  type PlatformAgentSelfTestResponse,
  type PlatformAgentStageCode,
  type PlatformAgentStats,
  type PlatformAgentTaskStatus,
  type PlatformAgentTaskSummary,
  type UpdatePlatformAgentConfigRequest,
  type UpdatePlatformAgentConfigResponse,
} from '@open-design/contracts';

import { OdClientError, type OdClient } from './od-client.js';
import {
  checkInboundAuth,
  parseRunRequest,
  type InboundAuthResult,
  type InboundCredentialSource,
  type ParsedRunRequest,
} from './request.js';
import type { PlatformAgentStore, PlatformThreadBinding } from './store.js';
import { OdEventTranslator, parseOdEnd, type OdEndInfo } from './translator.js';

/** Appended to every platform run: nobody is in the OpenDesign UI to answer. */
export const PLATFORM_RUN_SYSTEM_PROMPT = [
  'This request comes from the AIMIX platform through the OpenDesign partner-agent integration. The run is unattended.',
  'Do not ask follow-up questions, do not emit <question-form>, and do not wait for user input. Pick reasonable defaults and finish the deliverable in this turn.',
  'Finish with a short summary, in the language the user wrote in, of what you produced.',
].join('\n');

const TASK_RETENTION = 100;
const EVENT_BUFFER_LIMIT = 20_000;
const EVENT_RELEASE_AFTER_MS = 60 * 60 * 1000;
const EXECUTOR_CACHE_MS = 30_000;
const CALLBACK_RETRY_DELAYS_MS = [1000, 2000, 4000];
const CALLBACK_TIMEOUT_MS = 10_000;
const SELF_TEST_RUN_ID = '__od_self_test__';

export interface SequencedEvent {
  seq: number;
  event: AimixAguiEvent;
}

export type PlatformEventListener = (entry: SequencedEvent) => void;

export interface PlatformAgentServiceDeps {
  store: PlatformAgentStore;
  odClient: OdClient;
  /** The OpenDesign agent CLI that will execute runs, and whether it is usable. */
  resolveExecutor(preferredAgentId: string | null): Promise<PlatformAgentExecutorInfo>;
  version(): string;
  now?: () => number;
  fetchImpl?: typeof fetch;
  logger?: Pick<Console, 'warn'>;
  sleep?: (ms: number) => Promise<void>;
}

export interface InvokeOutcome {
  httpStatus: number;
  result: AimixAgentResult;
}

export interface PlatformSubscription {
  replay: SequencedEvent[];
  terminal: boolean;
  unsubscribe(): void;
}

export class PlatformAgentConfigError extends Error {
  readonly code = 'VALIDATION_FAILED';
}

interface PlatformTask {
  parsed: ParsedRunRequest;
  origin: string;
  status: PlatformAgentTaskStatus;
  stage: PlatformAgentStageCode;
  progress: number;
  lastSnapshotProgress: number;
  createdAt: number;
  updatedAt: number;
  endedAt: number | null;
  seq: number;
  events: SequencedEvent[];
  listeners: Set<PlatformEventListener>;
  projectId: string | null;
  odRunIds: string[];
  currentOdRunId: string | null;
  attachments: AimixOutputAttachment[];
  error: AimixAgentError | null;
  stopReason: 'cancel' | 'timeout' | null;
  abort: AbortController;
  timeoutTimer: ReturnType<typeof setTimeout> | null;
  heartbeatTimer: ReturnType<typeof setInterval> | null;
  callbackInFlight: boolean;
  translator: OdEventTranslator;
}

function isTerminal(status: PlatformAgentTaskStatus): boolean {
  return status === 'succeeded' || status === 'failed' || status === 'canceled';
}

function excerpt(text: string, limit: number): string {
  const flat = text.replace(/\s+/gu, ' ').trim();
  return flat.length > limit ? `${flat.slice(0, limit)}…` : flat;
}

const MIME_BY_EXTENSION: Record<string, { type: string; hint?: AimixRenderHint; rank: number }> = {
  html: { type: 'text/html', hint: 'browser_native', rank: 0 },
  htm: { type: 'text/html', hint: 'browser_native', rank: 0 },
  pdf: { type: 'application/pdf', hint: 'browser_native', rank: 1 },
  pptx: { type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', hint: 'web_conversion', rank: 1 },
  docx: { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', hint: 'web_conversion', rank: 1 },
  xlsx: { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', hint: 'web_conversion', rank: 1 },
  png: { type: 'image/png', hint: 'browser_native', rank: 2 },
  jpg: { type: 'image/jpeg', hint: 'browser_native', rank: 2 },
  jpeg: { type: 'image/jpeg', hint: 'browser_native', rank: 2 },
  gif: { type: 'image/gif', hint: 'browser_native', rank: 2 },
  webp: { type: 'image/webp', hint: 'browser_native', rank: 2 },
  svg: { type: 'image/svg+xml', hint: 'browser_native', rank: 2 },
  md: { type: 'text/markdown', hint: 'browser_native', rank: 3 },
  json: { type: 'application/json', hint: 'browser_native', rank: 3 },
  csv: { type: 'text/csv', hint: 'browser_native', rank: 3 },
  txt: { type: 'text/plain', hint: 'browser_native', rank: 3 },
  css: { type: 'text/css', rank: 4 },
  js: { type: 'text/javascript', rank: 4 },
  mjs: { type: 'text/javascript', rank: 4 },
  mp4: { type: 'video/mp4', hint: 'browser_native', rank: 2 },
};

function fileTypeFor(filePath: string): { type: string; hint?: AimixRenderHint; rank: number } {
  const ext = path.posix.extname(filePath).slice(1).toLowerCase();
  return MIME_BY_EXTENSION[ext] ?? { type: 'application/octet-stream', rank: 5 };
}

function encodeProjectPath(filePath: string): string {
  return filePath.split('/').map((segment) => encodeURIComponent(segment)).join('/');
}

function isPublishablePath(filePath: string): boolean {
  if (!filePath || filePath.startsWith('/') || filePath.includes('\\')) return false;
  return filePath.split('/').every((segment) => segment.length > 0 && segment !== '..' && !segment.startsWith('.'));
}

export function toAgentError(error: unknown): AimixAgentError {
  if (error instanceof OdClientError) return { code: error.code, message: error.message };
  const message = error instanceof Error ? error.message : String(error);
  return { code: 'INTERNAL_ERROR', message };
}

export class PlatformAgentService {
  private readonly deps: PlatformAgentServiceDeps;
  private readonly now: () => number;
  private readonly fetchImpl: typeof fetch;
  private readonly sleep: (ms: number) => Promise<void>;
  private readonly tasks = new Map<string, PlatformTask>();
  private executorCache: { key: string; at: number; value: PlatformAgentExecutorInfo } | null = null;
  private janitor: ReturnType<typeof setInterval> | null = null;

  constructor(deps: PlatformAgentServiceDeps) {
    this.deps = deps;
    this.now = deps.now ?? Date.now;
    this.fetchImpl = deps.fetchImpl ?? fetch;
    this.sleep = deps.sleep ?? ((ms) => new Promise<void>((resolve) => setTimeout(resolve, ms)));
    this.janitor = setInterval(() => this.releaseExpired(), 5 * 60 * 1000);
    this.janitor.unref?.();
  }

  // -------------------------------------------------------------------------
  // Configuration
  // -------------------------------------------------------------------------

  config(): PlatformAgentConfig {
    return this.deps.store.getConfig();
  }

  /** The configuration without its secret, for clients. */
  configView(): PlatformAgentConfigView {
    return platformAgentConfigView(this.config());
  }

  async updateConfig(patch: UpdatePlatformAgentConfigRequest): Promise<UpdatePlatformAgentConfigResponse> {
    const current = this.config();
    if (patch.publicBaseUrl !== undefined && normalizePlatformPublicBaseUrl(patch.publicBaseUrl) === null) {
      throw new PlatformAgentConfigError('publicBaseUrl must be an http(s) origin without query or credentials');
    }
    if (patch.apiKeyHeader !== undefined && !/^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,64}$/u.test(String(patch.apiKeyHeader).trim())) {
      throw new PlatformAgentConfigError('apiKeyHeader must be a valid HTTP header name');
    }
    const { secret: secretPatch, regenerateSecret, ...rest } = patch;
    const next = normalizePlatformAgentConfig(rest, current);
    let secret = current.secret;
    if (secretPatch === null) secret = '';
    else if (typeof secretPatch === 'string') secret = secretPatch.trim();
    let issuedSecret: string | undefined;
    if (regenerateSecret === true || (next.authMode !== 'none' && !secret)) {
      issuedSecret = `od_${randomBytes(24).toString('base64url')}`;
      secret = issuedSecret;
    }
    const saved = await this.deps.store.saveConfig({ ...next, secret });
    if (saved.executorAgentId !== current.executorAgentId) this.executorCache = null;
    return {
      config: platformAgentConfigView(saved),
      ...(issuedSecret ? { issuedSecret } : {}),
    };
  }

  /** Check the platform's credential on an authenticated Agent endpoint. */
  authenticate(source: InboundCredentialSource): InboundAuthResult {
    return checkInboundAuth(this.config(), source);
  }

  /**
   * Whether a request under `/api` may skip the daemon's own OD_API_TOKEN
   * guard. Only the platform endpoints qualify, and only while the
   * integration is enabled: health / capabilities expose nothing private, and
   * the rest enforce the integration's own credential instead.
   */
  bypassesDaemonApiToken(mountRelativePath: string): boolean {
    const config = this.config();
    if (!config.enabled) return false;
    if (!mountRelativePath.startsWith('/platform/agent/')) return false;
    if (mountRelativePath === '/platform/agent/health' || mountRelativePath === '/platform/agent/capabilities') {
      return true;
    }
    return config.authMode !== 'none' && config.secret.length > 0;
  }

  // -------------------------------------------------------------------------
  // Agent endpoints
  // -------------------------------------------------------------------------

  private agentResult(
    task: Pick<PlatformTask, 'parsed' | 'createdAt'> | null,
    status: AimixAgentResult['status'],
    result: AimixAgentResultBody | null,
    error: AimixAgentError | null,
    ids?: { threadId: string | null; runId: string | null },
  ): AimixAgentResult {
    return {
      status,
      agentId: this.config().agentId,
      threadId: task?.parsed.threadId ?? ids?.threadId ?? null,
      runId: task?.parsed.runId ?? ids?.runId ?? null,
      ...(task ? { durationMs: Math.max(0, this.now() - task.createdAt) } : {}),
      result,
      error,
    };
  }

  private failure(
    httpStatus: number,
    code: string,
    message: string,
    body: unknown,
  ): InvokeOutcome {
    const record = body && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    return {
      httpStatus,
      result: this.agentResult(null, 'FAILURE', null, { code, message }, {
        threadId: typeof record.threadId === 'string' ? record.threadId : null,
        runId: typeof record.runId === 'string' ? record.runId : null,
      }),
    };
  }

  activeTaskCount(): number {
    let count = 0;
    for (const task of this.tasks.values()) if (!isTerminal(task.status)) count += 1;
    return count;
  }

  /** `POST /invoke`: validate, accept, and start executing in the background. */
  async invoke(body: unknown, requestOrigin: string): Promise<InvokeOutcome> {
    const config = this.config();
    if (!config.enabled) {
      return this.failure(503, 'PLATFORM_AGENT_DISABLED', 'the OpenDesign platform integration is disabled', body);
    }
    const parsed = parseRunRequest(body);
    if (!parsed.ok) return this.failure(400, parsed.code, parsed.message, body);
    const request = parsed.value;
    if (this.tasks.has(request.runId)) {
      return this.failure(409, 'DUPLICATE_RUN_ID', `run ${request.runId} was already submitted`, body);
    }
    for (const task of this.tasks.values()) {
      if (!isTerminal(task.status) && task.parsed.threadId === request.threadId) {
        return this.failure(409, 'THREAD_BUSY', `thread ${request.threadId} already has a run in progress`, body);
      }
    }
    if (this.activeTaskCount() >= config.maxConcurrency) {
      return this.failure(429, 'CONCURRENCY_LIMIT', `at most ${config.maxConcurrency} platform runs may execute at once`, body);
    }
    const executor = await this.executor();
    if (!executor.available) {
      return this.failure(503, 'AGENT_UNAVAILABLE', 'no OpenDesign agent is available to execute the run', body);
    }

    const now = this.now();
    const task: PlatformTask = {
      parsed: request,
      origin: config.publicBaseUrl || requestOrigin,
      status: 'accepted',
      stage: 'accepted',
      progress: 0,
      lastSnapshotProgress: 0,
      createdAt: now,
      updatedAt: now,
      endedAt: null,
      seq: 0,
      events: [],
      listeners: new Set(),
      projectId: null,
      odRunIds: [],
      currentOdRunId: null,
      attachments: [],
      error: null,
      stopReason: null,
      abort: new AbortController(),
      timeoutTimer: null,
      heartbeatTimer: null,
      callbackInFlight: false,
      translator: new OdEventTranslator({
        threadId: request.threadId,
        runId: request.runId,
        now: this.now,
      }),
    };
    this.tasks.set(request.runId, task);
    this.evictOverflow();

    this.emit(task, task.translator.event('RUN_STARTED', {}));
    this.emit(task, task.translator.event('STEP_STARTED', this.stepFields(task, 'accepted')));
    this.setProgress(task, 2, true);
    this.report(task, 'stage_changed');

    const timeoutSeconds = request.timeoutSeconds ?? config.timeoutSeconds;
    task.timeoutTimer = setTimeout(() => {
      void this.requestStop(task, 'timeout');
    }, Math.max(1, timeoutSeconds) * 1000);
    task.timeoutTimer.unref?.();
    task.heartbeatTimer = setInterval(() => this.report(task), config.reportIntervalSec * 1000);
    task.heartbeatTimer.unref?.();

    void this.execute(task, executor.agentId);

    return {
      httpStatus: 200,
      result: this.agentResult(task, 'ACCEPTED', { summary: '任务已受理' }, null),
    };
  }

  /** Subscribe to a run's AG-UI events, replaying everything after `afterSeq`. */
  subscribe(
    runId: string,
    threadId: string | null,
    afterSeq: number,
    listener: PlatformEventListener,
  ): PlatformSubscription | null {
    const task = this.tasks.get(runId);
    if (!task) return null;
    if (threadId && task.parsed.threadId !== threadId) return null;
    const replay = task.events.filter((entry) => entry.seq > afterSeq);
    const terminal = isTerminal(task.status);
    if (!terminal) task.listeners.add(listener);
    return {
      replay,
      terminal,
      unsubscribe: () => {
        task.listeners.delete(listener);
      },
    };
  }

  /** `POST /cancel`. */
  async cancel(runId: string): Promise<AimixCancelResponse> {
    const task = this.tasks.get(runId);
    if (!task) return { runId, status: 'NOT_FOUND', message: 'unknown run' };
    if (isTerminal(task.status)) return { runId, status: 'NOT_RUNNING', message: `run already ${task.status}` };
    await this.requestStop(task, 'cancel');
    return { runId, status: 'CANCELLED' };
  }

  /** `GET /progress`. */
  progress(runId: string, threadId: string | null): AimixProgressReport | null {
    const task = this.tasks.get(runId);
    if (!task) return null;
    if (threadId && task.parsed.threadId !== threadId) return null;
    return this.progressReport(task);
  }

  async health(): Promise<AimixHealthResponse> {
    const config = this.config();
    const version = this.deps.version();
    const load = Math.min(1, this.activeTaskCount() / Math.max(1, config.maxConcurrency));
    if (!config.enabled) {
      return { status: 'unhealthy', version, load, reason: 'disabled', detail: 'the platform integration is disabled' };
    }
    if (config.authMode !== 'none' && !config.secret) {
      return { status: 'unhealthy', version, load, reason: 'no_credential', detail: 'no inbound credential is configured' };
    }
    const executor = await this.executor();
    if (!executor.available) {
      return { status: 'degraded', version, load, reason: 'no_executor', detail: 'no OpenDesign agent is available' };
    }
    if (load >= 1) {
      return { status: 'degraded', version, load, reason: 'at_capacity', detail: 'all execution slots are busy' };
    }
    return { status: 'healthy', version, load };
  }

  capabilities(): AimixCapabilitiesResponse {
    const config = this.config();
    return {
      agentId: config.agentId,
      capabilities: {
        type: 'professional',
        name: config.agentName,
        description: config.description,
        version: config.version,
        provider: config.provider,
        domain: 'design',
        tags: ['设计', '网页原型', '演示文稿', 'HTML'],
        interfaceVersion: PLATFORM_AGENT_INTERFACE_VERSION,
        access_method: 'REST',
        lifecycle: 'async_accepted',
        streaming: true,
        cancellable: true,
        pausable: false,
        max_concurrency: config.maxConcurrency,
        monitoring: {
          report_method: 'polling',
          report_endpoint: '/progress',
          report_interval_sec: config.reportIntervalSec,
          progress_stages: PLATFORM_AGENT_STAGES,
          callback_supported: true,
        },
        output_formats: ['text/html', 'application/pdf', 'image/png', 'image/svg+xml', 'text/markdown'],
        output_render_hints: [
          { render_category: 'browser_native', formats: ['html', 'pdf', 'png', 'jpg', 'svg', 'json', 'csv', 'md'] },
          { render_category: 'web_conversion', formats: ['pptx', 'docx', 'xlsx'] },
        ],
        input_schema: PLATFORM_AGENT_INPUT_SCHEMA,
        output_schema: PLATFORM_AGENT_OUTPUT_SCHEMA,
      },
      skills: [
        {
          skillId: 'design-generation',
          name: '设计生成',
          description: '根据自然语言需求生成网页原型、落地页、演示文稿等设计稿，并以可预览文件交付。',
        },
      ],
    };
  }

  // -------------------------------------------------------------------------
  // Management surface (Settings → 平台能力, `od platform`)
  // -------------------------------------------------------------------------

  listTasks(limit = TASK_RETENTION): PlatformAgentTaskSummary[] {
    return [...this.tasks.values()]
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, limit)
      .map((task) => this.summary(task));
  }

  stats(): PlatformAgentStats {
    const stats: PlatformAgentStats = { activeTasks: 0, totalTasks: this.tasks.size, succeeded: 0, failed: 0, canceled: 0 };
    for (const task of this.tasks.values()) {
      if (task.status === 'succeeded') stats.succeeded += 1;
      else if (task.status === 'failed') stats.failed += 1;
      else if (task.status === 'canceled') stats.canceled += 1;
      else stats.activeTasks += 1;
    }
    return stats;
  }

  async overview(requestOrigin: string): Promise<PlatformAgentOverviewResponse> {
    const config = this.config();
    const origin = config.publicBaseUrl || requestOrigin;
    const accessAddress = platformAgentAccessAddress(origin);
    const [health, executor] = await Promise.all([this.health(), this.executor()]);
    return {
      config: platformAgentConfigView(config),
      accessAddress,
      accessAddressSource: config.publicBaseUrl ? 'configured' : 'request',
      endpoints: PLATFORM_AGENT_ENDPOINTS.map((spec) => ({
        ...spec,
        url: platformAgentEndpointUrl(accessAddress, spec.path),
      })),
      registration: {
        deployMode: 'selfHosted',
        accessAddress,
        invokeUri: '/invoke',
        streamUri: '/stream',
        healthCheckUrl: '/health',
        partnerAgentId: config.agentId,
        interfaceVersion: PLATFORM_AGENT_INTERFACE_VERSION,
        checkIntervalSec: 30,
        accessMethod: 'REST',
        authMethod: config.authMode === 'none' ? 'none' : config.authMode === 'apiKey' ? 'apiKey' : 'platformToken',
        apiKeyHeader: config.authMode === 'apiKey' ? config.apiKeyHeader : null,
        defaultInputTypes: ['application/json'],
        defaultOutputTypes: ['application/json', 'text/event-stream'],
        timeoutMs: config.timeoutSeconds * 1000,
        maxConcurrency: config.maxConcurrency,
        monitoring: {
          reportMethod: 'polling',
          reportEndpoint: '/progress',
          reportIntervalSec: config.reportIntervalSec,
          progressStages: [...PLATFORM_AGENT_STAGES],
          cancellable: true,
          pausable: false,
        },
        inputSchema: PLATFORM_AGENT_INPUT_SCHEMA,
        outputSchema: PLATFORM_AGENT_OUTPUT_SCHEMA,
      },
      health,
      executor,
      stats: this.stats(),
      recentTasks: this.listTasks(20),
    };
  }

  /**
   * 连通调测: call this daemon's own Agent endpoints over HTTP, with and
   * without the configured credential, the way the platform's Step 3 would.
   */
  async selfTest(): Promise<PlatformAgentSelfTestResponse> {
    const config = this.config();
    const checks: PlatformAgentSelfTestCheck[] = [];
    const timed = async (pathname: string, headers: Record<string, string> = {}) => {
      const started = this.now();
      try {
        const resp = await this.deps.odClient.request(pathname, { headers });
        const body = await resp.json().catch(() => null) as Record<string, unknown> | null;
        return { status: resp.status, body, latencyMs: this.now() - started, error: null as string | null };
      } catch (error) {
        return { status: null, body: null, latencyMs: this.now() - started, error: toAgentError(error).message };
      }
    };

    const health = await timed('/api/platform/agent/health');
    const rawStatus = health.body?.status;
    const healthStatus: AimixHealthStatus | null =
      rawStatus === 'healthy' || rawStatus === 'degraded' || rawStatus === 'unhealthy' ? rawStatus : null;
    const rawReason = health.body?.reason;
    const healthReason: PlatformAgentHealthReason | null =
      rawReason === 'disabled' || rawReason === 'no_credential' || rawReason === 'no_executor' || rawReason === 'at_capacity'
        ? rawReason
        : null;
    checks.push({
      id: 'health',
      ok: health.status === 200 && healthStatus !== 'unhealthy',
      httpStatus: health.status,
      latencyMs: health.latencyMs,
      detail: health.error ?? (healthStatus
        ? `${healthStatus}${typeof health.body?.detail === 'string' ? ` — ${health.body.detail}` : ''}`
        : `HTTP ${health.status}`),
      ...(healthStatus ? { healthStatus } : {}),
      ...(healthReason ? { healthReason } : {}),
    });

    const capabilities = await timed('/api/platform/agent/capabilities');
    const reportedAgentId = typeof capabilities.body?.agentId === 'string' ? capabilities.body.agentId : null;
    checks.push({
      id: 'capabilities',
      ok: capabilities.status === 200 && reportedAgentId === config.agentId,
      httpStatus: capabilities.status,
      latencyMs: capabilities.latencyMs,
      detail: capabilities.error ?? (reportedAgentId ? `agentId=${reportedAgentId}` : `HTTP ${capabilities.status}`),
    });

    const probe = `/api/platform/agent/progress?runId=${SELF_TEST_RUN_ID}`;
    if (config.authMode === 'none') {
      const open = await timed(probe);
      checks.push({
        id: 'auth',
        ok: open.status === 404,
        httpStatus: open.status,
        latencyMs: open.latencyMs,
        detail: open.error ?? 'no credential required',
        credentialRequired: false,
        anonymousStatus: open.status,
      });
    } else {
      const credential: Record<string, string> = config.authMode === 'bearer'
        ? { authorization: `Bearer ${config.secret}` }
        : { [config.apiKeyHeader.toLowerCase()]: config.secret, authorization: '' };
      const anonymous = await timed(probe, config.authMode === 'bearer' ? { authorization: '' } : {});
      const authorized = await timed(probe, credential);
      checks.push({
        id: 'auth',
        ok: anonymous.status === 401 && authorized.status === 404,
        httpStatus: authorized.status,
        latencyMs: authorized.latencyMs,
        detail: anonymous.error ?? authorized.error
          ?? `without credential: HTTP ${anonymous.status}; with credential: HTTP ${authorized.status}`,
        credentialRequired: true,
        anonymousStatus: anonymous.status,
        authorizedStatus: authorized.status,
      });
    }
    return { ok: checks.every((check) => check.ok), checks };
  }

  shutdown(): void {
    if (this.janitor) clearInterval(this.janitor);
    this.janitor = null;
    for (const task of this.tasks.values()) {
      if (!isTerminal(task.status)) task.abort.abort();
      this.clearTimers(task);
    }
  }

  // -------------------------------------------------------------------------
  // Execution
  // -------------------------------------------------------------------------

  private async executor(): Promise<PlatformAgentExecutorInfo> {
    const preferred = this.config().executorAgentId;
    const key = preferred ?? '';
    const cached = this.executorCache;
    if (cached && cached.key === key && this.now() - cached.at < EXECUTOR_CACHE_MS) return cached.value;
    let value: PlatformAgentExecutorInfo;
    try {
      value = await this.deps.resolveExecutor(preferred);
    } catch (error) {
      this.deps.logger?.warn('[platform-agent] executor detection failed', error);
      value = { agentId: null, agentName: null, available: false };
    }
    this.executorCache = { key, at: this.now(), value };
    return value;
  }

  private stopRequested(task: PlatformTask): boolean {
    return task.stopReason !== null;
  }

  private async requestStop(task: PlatformTask, reason: 'cancel' | 'timeout'): Promise<void> {
    if (isTerminal(task.status) || task.stopReason) return;
    task.stopReason = reason;
    task.abort.abort();
    const odRunId = task.currentOdRunId;
    if (odRunId) {
      await this.deps.odClient.cancelRun(odRunId).catch((error) => {
        this.deps.logger?.warn('[platform-agent] could not cancel OpenDesign run', odRunId, error);
      });
    }
  }

  private async ensureProject(task: PlatformTask, allowReuse: boolean): Promise<PlatformThreadBinding & { reused: boolean }> {
    const existing = allowReuse ? this.deps.store.getThread(task.parsed.threadId) : null;
    if (existing) return { ...existing, reused: true };
    const created = await this.deps.odClient.createProject({
      name: `平台任务 · ${excerpt(task.parsed.userText, 24)}`,
    });
    const binding: PlatformThreadBinding = { ...created, updatedAt: this.now() };
    await this.deps.store.bindThread(task.parsed.threadId, binding);
    return { ...binding, reused: false };
  }

  private async startOdRun(task: PlatformTask, executorAgentId: string | null): Promise<string> {
    let binding = await this.ensureProject(task, true);
    for (let attempt = 0; attempt < 2; attempt += 1) {
      task.projectId = binding.projectId;
      try {
        const { runId } = await this.deps.odClient.startRun({
          projectId: binding.projectId,
          conversationId: binding.conversationId,
          message: task.parsed.prompt,
          systemPrompt: PLATFORM_RUN_SYSTEM_PROMPT,
          agentId: executorAgentId,
          clientRequestId: `platform-${randomUUID()}`,
        });
        if (binding.reused) {
          await this.deps.store.bindThread(task.parsed.threadId, { ...binding, updatedAt: this.now() });
        }
        return runId;
      } catch (error) {
        // The bound project was deleted in OpenDesign: start the thread over in
        // a fresh project instead of failing every later turn.
        if (binding.reused && error instanceof OdClientError && error.status === 404 && attempt === 0) {
          await this.deps.store.forgetThread(task.parsed.threadId);
          binding = await this.ensureProject(task, false);
          continue;
        }
        throw error;
      }
    }
    throw new OdClientError(500, 'RUN_START_FAILED', 'could not start the OpenDesign run');
  }

  private async execute(task: PlatformTask, executorAgentId: string | null): Promise<void> {
    try {
      task.status = 'running';
      this.setStage(task, 'preparing', 8);
      let odRunId: string | null = await this.startOdRun(task, executorAgentId);
      if (this.stopRequested(task)) {
        await this.deps.odClient.cancelRun(odRunId).catch(() => undefined);
        this.finishStopped(task);
        return;
      }
      this.setStage(task, 'generating', 12);
      while (odRunId) {
        const currentRunId: string = odRunId;
        task.odRunIds.push(currentRunId);
        task.currentOdRunId = currentRunId;
        const holder: { end: OdEndInfo | null } = { end: null };
        await this.deps.odClient.followRun(currentRunId, (event, data) => {
          if (event === 'end') {
            holder.end = parseOdEnd(data, currentRunId);
            return;
          }
          try {
            for (const entry of task.translator.push(event, data)) this.emit(task, entry);
            this.bumpProgress(task);
          } catch (error) {
            this.deps.logger?.warn('[platform-agent] event translation failed', error);
          }
        }, task.abort.signal);
        if (this.stopRequested(task)) {
          this.finishStopped(task);
          return;
        }
        const end = holder.end;
        if (!end) throw new OdClientError(502, 'RUN_STREAM_LOST', 'the OpenDesign run ended without a terminal event');
        task.translator.addProducedPaths(end.artifactPaths);
        if (end.status === 'canceled') {
          task.stopReason = 'cancel';
          this.finishStopped(task);
          return;
        }
        if (end.status === 'failed') {
          this.finishFailed(task, task.translator.lastFailure ?? {
            code: 'AGENT_EXECUTION_FAILED',
            message: 'the OpenDesign run failed',
          });
          return;
        }
        odRunId = end.continuationRunId;
      }
      this.finishSucceeded(task);
    } catch (error) {
      if (this.stopRequested(task)) this.finishStopped(task);
      else this.finishFailed(task, toAgentError(error));
    }
  }

  private buildAttachments(task: PlatformTask): AimixOutputAttachment[] {
    if (!task.projectId) return [];
    const projectId = task.projectId;
    const paths = task.translator.deliverablePaths().filter(isPublishablePath);
    const focus = paths[0];
    const ranked = paths
      .map((filePath, index) => ({ filePath, index, info: fileTypeFor(filePath) }))
      .sort((a, b) => {
        if (a.filePath === focus) return -1;
        if (b.filePath === focus) return 1;
        return a.info.rank - b.info.rank || a.index - b.index;
      })
      .slice(0, 20);
    return ranked.map(({ filePath, info }) => ({
      id: `${projectId}:${filePath}`,
      name: path.posix.basename(filePath),
      url: `${task.origin}/api/projects/${encodeURIComponent(projectId)}/raw/${encodeProjectPath(filePath)}`,
      type: info.type,
      ...(info.hint ? { render_hint: info.hint } : {}),
      path: filePath,
    }));
  }

  private finishSucceeded(task: PlatformTask): void {
    if (isTerminal(task.status)) return;
    this.setStage(task, 'collecting', 92);
    const attachments = this.buildAttachments(task);
    task.attachments = attachments;
    const projectUrl = task.projectId
      ? `${task.origin}/projects/${encodeURIComponent(task.projectId)}`
      : null;
    if (!task.translator.replyText) {
      const fallback = attachments.length > 0
        ? `已完成设计，共生成 ${attachments.length} 个文件。`
        : '已完成。';
      for (const entry of task.translator.appendText(fallback)) this.emit(task, entry);
    }
    if (projectUrl) {
      for (const entry of task.translator.appendText(`\n\n[在 OpenDesign 中打开项目](${projectUrl})`)) {
        this.emit(task, entry);
      }
    }
    for (const entry of task.translator.closeOpenMessages()) this.emit(task, entry);
    if (attachments.length > 0) {
      this.emit(task, task.translator.event('CUSTOM', { name: 'output-file', value: { attachments } }));
    }
    const summary = attachments.length > 0
      ? `生成 ${attachments.length} 个文件：${attachments.slice(0, 5).map((file) => file.name).join('、')}`
      : excerpt(task.translator.replyText, 200);
    const body: AimixAgentResultBody = {
      reply: task.translator.replyText,
      summary,
      attachments,
      odRunIds: [...task.odRunIds],
      ...(task.projectId ? { projectId: task.projectId } : {}),
      ...(projectUrl ? { projectUrl } : {}),
    };
    this.endTask(task, 'succeeded');
    this.emit(task, task.translator.event('STEP_FINISHED', this.stepFields(task, 'collecting')));
    this.setProgress(task, 100, true);
    this.emit(task, task.translator.event('RUN_FINISHED', {
      result: this.agentResult(task, 'SUCCESS', body, null),
    }));
    this.report(task, 'completed');
  }

  private finishFailed(task: PlatformTask, error: AimixAgentError): void {
    if (isTerminal(task.status)) return;
    task.error = error;
    for (const entry of task.translator.closeOpenMessages()) this.emit(task, entry);
    this.endTask(task, 'failed');
    this.emit(task, task.translator.event('STEP_FINISHED', this.stepFields(task, task.stage)));
    this.emit(task, task.translator.event('RUN_ERROR', {
      code: error.code,
      message: error.message,
      result: this.agentResult(task, 'FAILURE', null, error),
    }));
    this.report(task, 'failed');
  }

  private finishStopped(task: PlatformTask): void {
    if (task.stopReason === 'timeout') {
      this.finishFailed(task, { code: 'TIMEOUT', message: 'the run exceeded its time limit and was stopped' });
      return;
    }
    if (isTerminal(task.status)) return;
    const error: AimixAgentError = { code: 'CANCELLED', message: 'the run was cancelled' };
    task.error = error;
    for (const entry of task.translator.closeOpenMessages()) this.emit(task, entry);
    this.endTask(task, 'canceled');
    this.emit(task, task.translator.event('STEP_FINISHED', this.stepFields(task, task.stage)));
    this.emit(task, task.translator.event('RUN_ERROR', {
      code: error.code,
      message: error.message,
      result: this.agentResult(task, 'FAILURE', null, error),
    }));
    this.report(task, 'cancelled');
  }

  private endTask(task: PlatformTask, status: PlatformAgentTaskStatus): void {
    task.status = status;
    if (status === 'succeeded') task.stage = 'completed';
    task.endedAt = this.now();
    task.updatedAt = task.endedAt;
    this.clearTimers(task);
  }

  private clearTimers(task: PlatformTask): void {
    if (task.timeoutTimer) clearTimeout(task.timeoutTimer);
    if (task.heartbeatTimer) clearInterval(task.heartbeatTimer);
    task.timeoutTimer = null;
    task.heartbeatTimer = null;
  }

  // -------------------------------------------------------------------------
  // Events, stages, progress
  // -------------------------------------------------------------------------

  private emit(task: PlatformTask, event: AimixAguiEvent): void {
    task.seq += 1;
    const entry: SequencedEvent = { seq: task.seq, event };
    task.updatedAt = this.now();
    if (task.events.length < EVENT_BUFFER_LIMIT) {
      task.events.push(entry);
    } else {
      // Past the cap, fold streamed text into the previous chunk so a very
      // long run stays bounded; lifecycle events are always kept.
      const last = task.events[task.events.length - 1];
      const foldable = (event.type === 'TEXT_MESSAGE_CONTENT' || event.type === 'REASONING_MESSAGE_CONTENT')
        && last?.event.type === event.type
        && last.event.messageId === event.messageId;
      if (foldable && last) {
        last.event = { ...last.event, delta: `${String(last.event.delta ?? '')}${String(event.delta ?? '')}` };
        last.seq = entry.seq;
      } else {
        task.events.push(entry);
      }
    }
    for (const listener of [...task.listeners]) {
      try {
        listener(entry);
      } catch (error) {
        this.deps.logger?.warn('[platform-agent] stream listener failed', error);
      }
    }
    if (event.type === 'RUN_FINISHED' || event.type === 'RUN_ERROR') task.listeners.clear();
  }

  private stepFields(task: PlatformTask, stage: PlatformAgentStageCode): Record<string, unknown> {
    return {
      stepName: stage,
      stepId: `${task.parsed.runId}:${stage}`,
      title: platformAgentStageName(stage),
      phase: 'execution',
    };
  }

  private setStage(task: PlatformTask, stage: PlatformAgentStageCode, progress: number): void {
    if (task.stage !== stage) {
      this.emit(task, task.translator.event('STEP_FINISHED', this.stepFields(task, task.stage)));
      task.stage = stage;
      this.emit(task, task.translator.event('STEP_STARTED', this.stepFields(task, stage)));
      this.report(task, 'stage_changed');
    }
    this.setProgress(task, progress, true);
  }

  private setProgress(task: PlatformTask, progress: number, force = false): void {
    const value = Math.max(task.progress, Math.min(100, Math.round(progress)));
    task.progress = value;
    if (!force && value - task.lastSnapshotProgress < 5) return;
    task.lastSnapshotProgress = value;
    this.emit(task, task.translator.event('ACTIVITY_SNAPSHOT', {
      messageId: `${task.parsed.runId}:progress`,
      activityType: 'step-progress',
      replace: true,
      content: {
        stepId: `${task.parsed.runId}:${task.stage}`,
        stage: task.stage,
        title: platformAgentStageName(task.stage),
        progress: value,
      },
    }));
  }

  /** Generating moves 12% -> 85% asymptotically with the agent's activity. */
  private bumpProgress(task: PlatformTask): void {
    if (task.stage !== 'generating') return;
    const activity = task.translator.activityCount;
    this.setProgress(task, 12 + 73 * (1 - Math.exp(-activity / 40)));
  }

  private progressReport(
    task: PlatformTask,
    eventType?: NonNullable<AimixProgressReport['progress_event']>['event_type'],
  ): AimixProgressReport {
    return {
      threadId: task.parsed.threadId,
      runId: task.parsed.runId,
      agentId: this.config().agentId,
      timestamp: this.now(),
      heartbeat: {
        alive: !isTerminal(task.status) || task.status === 'succeeded',
        stage: task.stage,
        progress: task.progress,
      },
      ...(eventType
        ? {
            progress_event: {
              event_type: eventType,
              stage: task.stage,
              stage_description: platformAgentStageName(task.stage),
            },
          }
        : {}),
      status: task.status,
    };
  }

  /** POST a progress report to the scheduler's callback, when it gave one. */
  private report(
    task: PlatformTask,
    eventType?: NonNullable<AimixProgressReport['progress_event']>['event_type'],
  ): void {
    const callbackUrl = task.parsed.callbackUrl;
    if (!callbackUrl) return;
    // A heartbeat may be skipped while the previous one is still retrying;
    // stage changes and terminal reports never are.
    if (!eventType && task.callbackInFlight) return;
    const payload = this.progressReport(task, eventType);
    task.callbackInFlight = true;
    void (async () => {
      try {
        for (let attempt = 0; attempt <= CALLBACK_RETRY_DELAYS_MS.length; attempt += 1) {
          try {
            const resp = await this.fetchImpl(callbackUrl, {
              method: 'POST',
              headers: { ...task.parsed.contextHeaders, 'content-type': 'application/json' },
              body: JSON.stringify(payload),
              signal: AbortSignal.timeout(CALLBACK_TIMEOUT_MS),
            });
            if (resp.ok) return;
          } catch {
            // retried below
          }
          const delay = CALLBACK_RETRY_DELAYS_MS[attempt];
          if (delay === undefined) break;
          await this.sleep(delay);
        }
        this.deps.logger?.warn('[platform-agent] progress callback failed', task.parsed.runId);
      } finally {
        task.callbackInFlight = false;
      }
    })();
  }

  private summary(task: PlatformTask): PlatformAgentTaskSummary {
    return {
      runId: task.parsed.runId,
      threadId: task.parsed.threadId,
      status: task.status,
      stage: task.stage,
      progress: task.progress,
      prompt: excerpt(task.parsed.userText, 120),
      projectId: task.projectId,
      odRunIds: [...task.odRunIds],
      attachmentCount: task.attachments.length,
      createdAt: task.createdAt,
      updatedAt: task.updatedAt,
      endedAt: task.endedAt,
      durationMs: task.endedAt === null ? null : task.endedAt - task.createdAt,
      error: task.error,
    };
  }

  private evictOverflow(): void {
    if (this.tasks.size <= TASK_RETENTION) return;
    const ended = [...this.tasks.values()]
      .filter((task) => isTerminal(task.status))
      .sort((a, b) => (a.endedAt ?? 0) - (b.endedAt ?? 0));
    for (const task of ended) {
      if (this.tasks.size <= TASK_RETENTION) break;
      this.tasks.delete(task.parsed.runId);
    }
  }

  /** Drop the event buffers of runs that ended long ago, keeping their outcome. */
  private releaseExpired(): void {
    const cutoff = this.now() - EVENT_RELEASE_AFTER_MS;
    for (const task of this.tasks.values()) {
      if (task.endedAt === null || task.endedAt > cutoff) continue;
      if (task.events.length <= 4) continue;
      task.events = task.events.filter((entry) =>
        entry.event.type === 'RUN_STARTED'
        || entry.event.type === 'RUN_FINISHED'
        || entry.event.type === 'RUN_ERROR'
        || (entry.event.type === 'CUSTOM' && entry.event.name === 'output-file'));
    }
  }
}
