/**
 * AIMIX / ESP platform integration ("平台能力").
 *
 * OpenDesign registers itself on the AIMIX platform as a partner Agent
 * (伙伴自部署 / selfHosted). The platform scheduler then talks to the daemon
 * through the Agent HTTP contract described in `伙伴-Agent-开发文档/`:
 *
 *   POST {access}/invoke         AG-UI RunRequest  -> AgentResult (ACCEPTED)
 *   GET  {access}/stream         SSE of AG-UI events for one run
 *   POST {access}/stream         RunRequest -> the same SSE, in one response
 *   GET  {access}/health         HealthResponse
 *   GET  {access}/capabilities   CapabilitiesResponse
 *   POST {access}/cancel         CancelRequest
 *   GET  {access}/progress       ProgressReport (polling monitor contract)
 *
 * `{access}` is the "访问地址" the user registers: the daemon origin as the
 * platform reaches it plus `PLATFORM_AGENT_BASE_PATH`.
 *
 * The `Aimix*` types mirror the platform wire shapes (camelCase AG-UI fields,
 * snake_case where the platform documents snake_case). The `PlatformAgent*`
 * types are OpenDesign's own management surface (Settings → 平台能力 and
 * `od platform`).
 */

/** Path prefix every platform-facing Agent endpoint hangs under. */
export const PLATFORM_AGENT_BASE_PATH = '/api/platform/agent';

/** Path prefix of the OpenDesign-side management API for the integration. */
export const PLATFORM_ADMIN_BASE_PATH = '/api/platform';

/** Interface contract version reported to the platform (接口版本). */
export const PLATFORM_AGENT_INTERFACE_VERSION = '1.0';

// ---------------------------------------------------------------------------
// Platform wire protocol (AG-UI RunRequest / AgentResult and friends)
// ---------------------------------------------------------------------------

export interface AimixMessage {
  id?: string;
  role: string;
  /** Plain text, or an array of AG-UI content parts (`{ type: 'text', text }`). */
  content?: unknown;
  [key: string]: unknown;
}

export interface AimixInputAttachment {
  id?: string;
  name?: string;
  url?: string;
  type?: string;
  [key: string]: unknown;
}

/** ESP-specific fields the scheduler places under `forwardedProps`. */
export interface AimixForwardedProps {
  /** Business parameters; `params.message` carries the user's words. */
  params?: Record<string, unknown>;
  task?: unknown;
  /** Progress callback endpoint (report_method = callback). */
  callbackUrl?: string;
  /** Auth / tenant / routing headers to replay on calls back to the platform. */
  contextHeaders?: Record<string, unknown>;
  /** Per-task timeout in SECONDS (the SDK multiplies by 1000). */
  timeoutPerTask?: number;
  attachments?: AimixInputAttachment[];
  /** Present when the run resumes after a human-in-the-loop interaction. */
  interactionId?: string;
  [key: string]: unknown;
}

/** AG-UI RunRequest — the body of `POST /invoke` and `POST /stream`. */
export interface AimixRunRequest {
  threadId: string;
  runId: string;
  messages?: AimixMessage[];
  tools?: unknown[];
  context?: unknown[];
  state?: unknown;
  resume?: unknown;
  forwardedProps?: AimixForwardedProps;
}

export type AimixResultStatus = 'SUCCESS' | 'FAILURE' | 'PARTIAL' | 'ACCEPTED';

export type AimixRenderHint =
  | 'browser_native'
  | 'web_conversion'
  | 'lightweight_web'
  | 'cloud_app'
  | 'remote_cloud';

/** One deliverable file. `url` must be reachable by the platform user. */
export interface AimixOutputAttachment {
  id: string;
  name: string;
  url: string;
  type: string;
  render_hint?: AimixRenderHint;
  /** Project-relative path inside the OpenDesign project. */
  path?: string;
}

export interface AimixAgentError {
  code: string;
  message: string;
  detail?: unknown;
}

/** The visible deliverable: `reply` is the chat bubble, `attachments` the 输出文件. */
export interface AimixAgentResultBody {
  reply?: string;
  summary?: string;
  attachments?: AimixOutputAttachment[];
  /** OpenDesign project that holds the generated files. */
  projectId?: string;
  /** Link that opens the project in the OpenDesign web UI. */
  projectUrl?: string;
  /** The OpenDesign run(s) that executed this platform run. */
  odRunIds?: string[];
  [key: string]: unknown;
}

export interface AimixAgentResult {
  status: AimixResultStatus;
  agentId: string;
  threadId: string | null;
  runId: string | null;
  durationMs?: number;
  result: AimixAgentResultBody | null;
  error: AimixAgentError | null;
}

export type AimixHealthStatus = 'healthy' | 'degraded' | 'unhealthy';

/** Why the integration is not healthy; lets clients localize `detail`. */
export type PlatformAgentHealthReason = 'disabled' | 'no_credential' | 'no_executor' | 'at_capacity';

export interface AimixHealthResponse {
  status: AimixHealthStatus;
  version: string;
  /** Current load, 0..1 (active tasks / max concurrency). */
  load: number;
  /** Human-readable reason when not healthy. */
  detail?: string;
  /** Machine-readable reason when not healthy. */
  reason?: PlatformAgentHealthReason;
}

export interface AimixCapabilitySkill {
  skillId: string;
  name: string;
  description: string;
}

export interface AimixCapabilitiesResponse {
  agentId: string;
  capabilities: Record<string, unknown>;
  skills: AimixCapabilitySkill[];
}

export interface AimixCancelRequest {
  runId: string;
}

export interface AimixCancelResponse {
  runId: string;
  status: 'CANCELLED' | 'NOT_RUNNING' | 'NOT_FOUND';
  message?: string;
}

/** L1 heartbeat + L2 progress, as served by `GET /progress` and posted to `callbackUrl`. */
export interface AimixProgressReport {
  threadId: string;
  runId: string;
  agentId: string;
  timestamp: number;
  heartbeat: {
    alive: boolean;
    stage: PlatformAgentStageCode;
    /** Overall progress 0..100. */
    progress: number;
  };
  progress_event?: {
    event_type: 'stage_changed' | 'completed' | 'failed' | 'cancelled';
    stage: PlatformAgentStageCode;
    stage_description: string;
    eta_ms?: number;
  };
  status: PlatformAgentTaskStatus;
}

/** AG-UI event types this integration emits on `/stream`. */
export const AIMIX_AGUI_EVENT_TYPES = [
  'RUN_STARTED',
  'RUN_FINISHED',
  'RUN_ERROR',
  'STEP_STARTED',
  'STEP_FINISHED',
  'TEXT_MESSAGE_START',
  'TEXT_MESSAGE_CONTENT',
  'TEXT_MESSAGE_END',
  'REASONING_MESSAGE_START',
  'REASONING_MESSAGE_CONTENT',
  'REASONING_MESSAGE_END',
  'TOOL_CALL_START',
  'TOOL_CALL_ARGS',
  'TOOL_CALL_END',
  'TOOL_CALL_RESULT',
  'ACTIVITY_SNAPSHOT',
  'CUSTOM',
] as const;

export type AimixAguiEventType = (typeof AIMIX_AGUI_EVENT_TYPES)[number];

/** One AG-UI event. Extra fields depend on `type` (messageId, delta, …). */
export interface AimixAguiEvent {
  type: AimixAguiEventType;
  timestamp: number;
  threadId?: string;
  runId?: string;
  [key: string]: unknown;
}

// ---------------------------------------------------------------------------
// Execution stages (progress_stages in the monitoring contract)
// ---------------------------------------------------------------------------

export type PlatformAgentStageCode =
  | 'accepted'
  | 'preparing'
  | 'generating'
  | 'collecting'
  | 'completed';

export interface PlatformAgentStage {
  code: PlatformAgentStageCode;
  /** Name shown in the platform's step timeline (the platform UI is Chinese). */
  name: string;
}

export const PLATFORM_AGENT_STAGES: readonly PlatformAgentStage[] = [
  { code: 'accepted', name: '任务受理' },
  { code: 'preparing', name: '准备设计项目' },
  { code: 'generating', name: '生成设计' },
  { code: 'collecting', name: '整理交付物' },
  { code: 'completed', name: '完成' },
];

export function platformAgentStageName(code: PlatformAgentStageCode): string {
  return PLATFORM_AGENT_STAGES.find((stage) => stage.code === code)?.name ?? code;
}

// ---------------------------------------------------------------------------
// Endpoint catalogue
// ---------------------------------------------------------------------------

export type PlatformAgentEndpointId =
  | 'invoke'
  | 'stream'
  | 'streamSync'
  | 'health'
  | 'capabilities'
  | 'cancel'
  | 'progress';

export type PlatformAgentEndpointRequirement = 'required' | 'recommended' | 'optional';

export interface PlatformAgentEndpointSpec {
  id: PlatformAgentEndpointId;
  method: 'GET' | 'POST';
  /** Path relative to the access address. */
  path: string;
  requirement: PlatformAgentEndpointRequirement;
  /** Whether the endpoint enforces the configured inbound credential. */
  authenticated: boolean;
}

export const PLATFORM_AGENT_ENDPOINTS: readonly PlatformAgentEndpointSpec[] = [
  { id: 'invoke', method: 'POST', path: '/invoke', requirement: 'required', authenticated: true },
  { id: 'stream', method: 'GET', path: '/stream', requirement: 'recommended', authenticated: true },
  { id: 'health', method: 'GET', path: '/health', requirement: 'required', authenticated: false },
  { id: 'capabilities', method: 'GET', path: '/capabilities', requirement: 'required', authenticated: false },
  { id: 'cancel', method: 'POST', path: '/cancel', requirement: 'optional', authenticated: true },
  { id: 'progress', method: 'GET', path: '/progress', requirement: 'recommended', authenticated: true },
  { id: 'streamSync', method: 'POST', path: '/stream', requirement: 'optional', authenticated: true },
];

export interface PlatformAgentEndpointDescriptor extends PlatformAgentEndpointSpec {
  /** Absolute URL the platform calls. */
  url: string;
}

/** Join an access address and an endpoint path without doubling slashes. */
export function platformAgentEndpointUrl(accessAddress: string, endpointPath: string): string {
  const base = accessAddress.replace(/\/+$/u, '');
  const suffix = endpointPath.startsWith('/') ? endpointPath : `/${endpointPath}`;
  return `${base}${suffix}`;
}

/** The access address for a public origin (`https://od.example.com`). */
export function platformAgentAccessAddress(origin: string): string {
  return platformAgentEndpointUrl(origin, PLATFORM_AGENT_BASE_PATH);
}

// ---------------------------------------------------------------------------
// Configuration (Settings → 平台能力)
// ---------------------------------------------------------------------------

/**
 * Inbound credential the platform presents.
 *  - `none`:   no credential (无认证).
 *  - `bearer`: `Authorization: Bearer <token>` (平台内部 Token).
 *  - `apiKey`: `<headerName>: <token>`, header or query (API Key).
 */
export type PlatformAgentAuthMode = 'none' | 'bearer' | 'apiKey';

export const PLATFORM_AGENT_AUTH_MODES: readonly PlatformAgentAuthMode[] = ['none', 'bearer', 'apiKey'];

export const PLATFORM_AGENT_DEFAULT_API_KEY_HEADER = 'X-API-Key';

/** The stored configuration, as the daemon keeps it (secret included). */
export interface PlatformAgentConfig {
  enabled: boolean;
  /** 伙伴侧 AgentId / OID 身份码 reported by `/capabilities` and in results. */
  agentId: string;
  agentName: string;
  version: string;
  description: string;
  /** 提供方. */
  provider: string;
  /**
   * Origin the platform uses to reach this daemon, e.g. `https://od.example.com`.
   * Empty: derived from the incoming request (fine for local testing only).
   */
  publicBaseUrl: string;
  authMode: PlatformAgentAuthMode;
  apiKeyHeader: string;
  /** Inbound credential for `bearer` / `apiKey`. Never sent to the browser. */
  secret: string;
  /** Maximum concurrently executing platform runs. */
  maxConcurrency: number;
  /** Default per-run timeout (seconds) when the request carries no `timeoutPerTask`. */
  timeoutSeconds: number;
  /** Heartbeat interval for the monitoring contract (report_interval_sec). */
  reportIntervalSec: number;
  /** OpenDesign agent CLI that executes platform runs; null = the app default. */
  executorAgentId: string | null;
}

/** The configuration as returned to clients: the secret is replaced by a hint. */
export interface PlatformAgentConfigView extends Omit<PlatformAgentConfig, 'secret'> {
  hasSecret: boolean;
  /** Last four characters of the secret, for recognition only. */
  secretHint: string | null;
}

export interface PlatformAgentConfigResponse {
  config: PlatformAgentConfigView;
}

/**
 * `PUT /api/platform/config`. Omitted fields keep their value. `secret`: a
 * string sets it, `null` clears it. `regenerateSecret: true` mints a random
 * token and returns it once as `issuedSecret`.
 */
export interface UpdatePlatformAgentConfigRequest
  extends Partial<Omit<PlatformAgentConfig, 'secret'>> {
  secret?: string | null;
  regenerateSecret?: boolean;
}

export interface UpdatePlatformAgentConfigResponse extends PlatformAgentConfigResponse {
  issuedSecret?: string;
}

export const DEFAULT_PLATFORM_AGENT_CONFIG: PlatformAgentConfig = {
  enabled: false,
  agentId: 'open-design-agent',
  agentName: 'OpenDesign 设计智能体',
  version: '1.0.0',
  description: '根据需求生成网页原型、演示文稿等设计稿，返回可预览的 HTML 交付物。',
  provider: 'OpenDesign',
  publicBaseUrl: '',
  authMode: 'bearer',
  apiKeyHeader: PLATFORM_AGENT_DEFAULT_API_KEY_HEADER,
  secret: '',
  maxConcurrency: 2,
  timeoutSeconds: 1800,
  reportIntervalSec: 10,
  executorAgentId: null,
};

const HEADER_NAME_RE = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,64}$/u;

function clampInt(value: unknown, min: number, max: number, fallback: number): number {
  const n = typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function trimmedString(value: unknown, fallback: string, maxLength: number): string {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, maxLength);
}

/** Normalize a public origin: http(s) only, no trailing slash, no query/hash/credentials. */
export function normalizePlatformPublicBaseUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (trimmed === '') return '';
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return null;
  if (parsed.username || parsed.password || parsed.search || parsed.hash) return null;
  const pathname = parsed.pathname.replace(/\/+$/u, '');
  return `${parsed.protocol}//${parsed.host}${pathname}`;
}

/**
 * Coerce untrusted stored or submitted values into a valid config, keeping
 * `base` for anything absent or invalid. Pure: no I/O, no secrets generated.
 */
export function normalizePlatformAgentConfig(
  input: unknown,
  base: PlatformAgentConfig = DEFAULT_PLATFORM_AGENT_CONFIG,
): PlatformAgentConfig {
  const raw = input && typeof input === 'object' ? (input as Record<string, unknown>) : {};
  const publicBaseUrl = 'publicBaseUrl' in raw
    ? normalizePlatformPublicBaseUrl(raw.publicBaseUrl) ?? base.publicBaseUrl
    : base.publicBaseUrl;
  const authMode = PLATFORM_AGENT_AUTH_MODES.includes(raw.authMode as PlatformAgentAuthMode)
    ? (raw.authMode as PlatformAgentAuthMode)
    : base.authMode;
  const apiKeyHeader = typeof raw.apiKeyHeader === 'string' && HEADER_NAME_RE.test(raw.apiKeyHeader.trim())
    ? raw.apiKeyHeader.trim()
    : base.apiKeyHeader;
  const executorAgentId = 'executorAgentId' in raw
    ? (typeof raw.executorAgentId === 'string' && raw.executorAgentId.trim()
      ? raw.executorAgentId.trim().slice(0, 128)
      : null)
    : base.executorAgentId;
  const agentId = trimmedString(raw.agentId, base.agentId, 128);
  const agentName = trimmedString(raw.agentName, base.agentName, 128);
  const version = trimmedString(raw.version, base.version, 32);
  return {
    enabled: typeof raw.enabled === 'boolean' ? raw.enabled : base.enabled,
    agentId: agentId || base.agentId,
    agentName: agentName || base.agentName,
    version: version || base.version,
    description: trimmedString(raw.description, base.description, 500),
    provider: trimmedString(raw.provider, base.provider, 128),
    publicBaseUrl,
    authMode,
    apiKeyHeader,
    secret: typeof raw.secret === 'string' ? raw.secret.trim().slice(0, 512) : base.secret,
    maxConcurrency: clampInt(raw.maxConcurrency, 1, 32, base.maxConcurrency),
    timeoutSeconds: clampInt(raw.timeoutSeconds, 30, 24 * 3600, base.timeoutSeconds),
    reportIntervalSec: clampInt(raw.reportIntervalSec, 1, 3600, base.reportIntervalSec),
    executorAgentId,
  };
}

export function platformAgentConfigView(config: PlatformAgentConfig): PlatformAgentConfigView {
  const { secret, ...rest } = config;
  return {
    ...rest,
    hasSecret: secret.length > 0,
    secretHint: secret.length >= 8 ? secret.slice(-4) : secret.length > 0 ? '••' : null,
  };
}

// ---------------------------------------------------------------------------
// Tasks and overview (Settings → 平台能力, `od platform`)
// ---------------------------------------------------------------------------

export type PlatformAgentTaskStatus = 'accepted' | 'running' | 'succeeded' | 'failed' | 'canceled';

export interface PlatformAgentTaskSummary {
  runId: string;
  threadId: string;
  status: PlatformAgentTaskStatus;
  stage: PlatformAgentStageCode;
  progress: number;
  /** First characters of the user request. */
  prompt: string;
  projectId: string | null;
  odRunIds: string[];
  attachmentCount: number;
  createdAt: number;
  updatedAt: number;
  endedAt: number | null;
  durationMs: number | null;
  error: AimixAgentError | null;
}

export interface PlatformAgentTasksResponse {
  tasks: PlatformAgentTaskSummary[];
}

export interface PlatformAgentExecutorInfo {
  agentId: string | null;
  agentName: string | null;
  available: boolean;
}

/** Values to type into the platform's「新建 Agent」wizard, Step 2. */
export interface PlatformAgentRegistrationHints {
  deployMode: 'selfHosted';
  accessAddress: string;
  invokeUri: string;
  streamUri: string;
  healthCheckUrl: string;
  partnerAgentId: string;
  interfaceVersion: string;
  checkIntervalSec: number;
  accessMethod: 'REST';
  authMethod: 'none' | 'apiKey' | 'platformToken';
  apiKeyHeader: string | null;
  defaultInputTypes: string[];
  defaultOutputTypes: string[];
  timeoutMs: number;
  maxConcurrency: number;
  monitoring: {
    reportMethod: 'polling' | 'callback';
    reportEndpoint: string;
    reportIntervalSec: number;
    progressStages: PlatformAgentStage[];
    cancellable: boolean;
    pausable: boolean;
  };
  inputSchema: Record<string, unknown>;
  outputSchema: Record<string, unknown>;
}

export interface PlatformAgentStats {
  activeTasks: number;
  totalTasks: number;
  succeeded: number;
  failed: number;
  canceled: number;
}

export interface PlatformAgentOverviewResponse {
  config: PlatformAgentConfigView;
  accessAddress: string;
  /** `configured`: from `publicBaseUrl`; `request`: derived from this request's origin. */
  accessAddressSource: 'configured' | 'request';
  endpoints: PlatformAgentEndpointDescriptor[];
  registration: PlatformAgentRegistrationHints;
  health: AimixHealthResponse;
  executor: PlatformAgentExecutorInfo;
  stats: PlatformAgentStats;
  recentTasks: PlatformAgentTaskSummary[];
}

export interface PlatformAgentSelfTestCheck {
  id: 'health' | 'capabilities' | 'auth';
  ok: boolean;
  httpStatus: number | null;
  latencyMs: number | null;
  /** Diagnostic text (English; network errors verbatim). */
  detail: string;
  /** `health`: the status and reason the endpoint reported. */
  healthStatus?: AimixHealthStatus;
  healthReason?: PlatformAgentHealthReason;
  /** `auth`: HTTP status without and with the configured credential. */
  anonymousStatus?: number | null;
  authorizedStatus?: number | null;
  /** `auth`: true when the integration requires no credential. */
  credentialRequired?: boolean;
}

export interface PlatformAgentSelfTestResponse {
  ok: boolean;
  checks: PlatformAgentSelfTestCheck[];
}

/** JSON Schema for the business input (`forwardedProps.params`). */
export const PLATFORM_AGENT_INPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    message: { type: 'string', description: '设计需求描述（必填，也可通过 messages 中最后一条 user 消息传入）' },
    answer: { type: 'string', description: '人机交互续跑时用户的补充回答' },
  },
  required: ['message'],
};

/** JSON Schema for the business result (`AgentResult.result`). */
export const PLATFORM_AGENT_OUTPUT_SCHEMA: Record<string, unknown> = {
  type: 'object',
  properties: {
    reply: { type: 'string', description: '对话气泡正文' },
    summary: { type: 'string' },
    attachments: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          name: { type: 'string' },
          url: { type: 'string' },
          type: { type: 'string' },
          render_hint: { type: 'string' },
        },
        required: ['name', 'url'],
      },
    },
    projectId: { type: 'string' },
    projectUrl: { type: 'string' },
  },
  required: ['reply'],
};
