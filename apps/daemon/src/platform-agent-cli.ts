// `od platform …` — CLI mirror of Settings → 平台能力 (the AIMIX platform
// partner-Agent integration). Every subcommand goes through the same
// /api/platform/* endpoints the web UI uses.

import { readFile } from 'node:fs/promises';
import type {
  PlatformAgentConfigView,
  PlatformAgentOverviewResponse,
  PlatformAgentSelfTestResponse,
  PlatformAgentTaskSummary,
  UpdatePlatformAgentConfigRequest,
  UpdatePlatformAgentConfigResponse,
} from '@open-design/contracts';

import { resolveDaemonUrl } from './daemon-url.js';

export const PLATFORM_USAGE = `Usage:
  od platform status [--json]       Integration overview: access address, endpoints, health, recent runs.
  od platform endpoints [--json]    The URLs and values to register on the AIMIX platform.
  od platform config [--json]       Show the integration settings (the secret is never printed).
  od platform config set [options]  Change settings (see below).
  od platform tasks [--json]        Recent platform runs.
  od platform test [--json]         连通调测: call the Agent endpoints the way the platform does.

Options for "config set":
  --enabled <true|false>            Turn the integration on or off.
  --agent-id <id>                   伙伴侧 AgentId / OID reported to the platform.
  --agent-name <name>               Display name.
  --agent-version <version>         Agent version (e.g. 1.0.0).
  --description <text>              Capability description.
  --provider <name>                 提供方.
  --public-url <url>                Origin the platform reaches this daemon at ("" to clear).
  --auth <none|bearer|apiKey>       Inbound credential mode.
  --api-key-header <name>           Header carrying the API key (apiKey mode).
  --secret <token>                  Set the inbound credential.
  --secret-file <path|->            Read the inbound credential from a file or stdin.
  --clear-secret                    Remove the inbound credential.
  --regenerate-secret               Mint a new credential; printed once.
  --max-concurrency <n>             Concurrent platform runs (1-32).
  --timeout <seconds>               Default per-run timeout.
  --report-interval <seconds>       Heartbeat interval for the monitoring contract.
  --executor <agentId|default>      OpenDesign agent that executes platform runs.

Common options:
  --daemon-url <url>                Override daemon URL.
  --json                            Machine-readable output.`;

const STRING_FLAGS = new Set([
  'daemon-url', 'enabled', 'agent-id', 'agent-name', 'agent-version', 'description', 'provider',
  'public-url', 'auth', 'api-key-header', 'secret', 'secret-file', 'max-concurrency', 'timeout',
  'report-interval', 'executor',
]);
const BOOLEAN_FLAGS = new Set(['json', 'help', 'h', 'clear-secret', 'regenerate-secret']);

interface ParsedArgs {
  positionals: string[];
  flags: Record<string, string | boolean>;
}

export function parsePlatformArgs(args: readonly string[]): ParsedArgs {
  const positionals: string[] = [];
  const flags: Record<string, string | boolean> = {};
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i] ?? '';
    if (!arg.startsWith('-')) {
      positionals.push(arg);
      continue;
    }
    const stripped = arg.replace(/^-+/u, '');
    const eq = stripped.indexOf('=');
    const name = eq >= 0 ? stripped.slice(0, eq) : stripped;
    if (BOOLEAN_FLAGS.has(name)) {
      flags[name] = eq >= 0 ? stripped.slice(eq + 1) !== 'false' : true;
      continue;
    }
    if (!STRING_FLAGS.has(name)) throw new Error(`unknown option --${name}`);
    if (eq >= 0) {
      flags[name] = stripped.slice(eq + 1);
      continue;
    }
    const value = args[i + 1];
    if (value === undefined) throw new Error(`--${name} needs a value`);
    flags[name] = value;
    i += 1;
  }
  return { positionals, flags };
}

function stringFlag(flags: ParsedArgs['flags'], name: string): string | undefined {
  const value = flags[name];
  return typeof value === 'string' ? value : undefined;
}

function intFlag(flags: ParsedArgs['flags'], name: string): number | undefined {
  const value = stringFlag(flags, name);
  if (value === undefined) return undefined;
  const n = Number(value);
  if (!Number.isFinite(n)) throw new Error(`--${name} must be a number`);
  return n;
}

async function readSecretFile(source: string): Promise<string> {
  if (source === '-') {
    const chunks: Buffer[] = [];
    for await (const chunk of process.stdin) chunks.push(Buffer.from(chunk as Buffer));
    return Buffer.concat(chunks).toString('utf8').trim();
  }
  return (await readFile(source, 'utf8')).trim();
}

/** Build the PUT body for `od platform config set`. */
export async function buildPlatformConfigPatch(flags: ParsedArgs['flags']): Promise<UpdatePlatformAgentConfigRequest> {
  const patch: UpdatePlatformAgentConfigRequest = {};
  const enabled = stringFlag(flags, 'enabled');
  if (enabled !== undefined) {
    if (enabled !== 'true' && enabled !== 'false') throw new Error('--enabled must be true or false');
    patch.enabled = enabled === 'true';
  }
  const text: Array<[string, 'agentId' | 'agentName' | 'version' | 'description' | 'provider' | 'publicBaseUrl' | 'apiKeyHeader']> = [
    ['agent-id', 'agentId'],
    ['agent-name', 'agentName'],
    ['agent-version', 'version'],
    ['description', 'description'],
    ['provider', 'provider'],
    ['public-url', 'publicBaseUrl'],
    ['api-key-header', 'apiKeyHeader'],
  ];
  for (const [flag, key] of text) {
    const value = stringFlag(flags, flag);
    if (value !== undefined) patch[key] = value;
  }
  const auth = stringFlag(flags, 'auth');
  if (auth !== undefined) {
    if (auth !== 'none' && auth !== 'bearer' && auth !== 'apiKey') throw new Error('--auth must be none, bearer or apiKey');
    patch.authMode = auth;
  }
  const maxConcurrency = intFlag(flags, 'max-concurrency');
  if (maxConcurrency !== undefined) patch.maxConcurrency = maxConcurrency;
  const timeout = intFlag(flags, 'timeout');
  if (timeout !== undefined) patch.timeoutSeconds = timeout;
  const reportInterval = intFlag(flags, 'report-interval');
  if (reportInterval !== undefined) patch.reportIntervalSec = reportInterval;
  const executor = stringFlag(flags, 'executor');
  if (executor !== undefined) patch.executorAgentId = executor === 'default' || executor === '' ? null : executor;

  const secret = stringFlag(flags, 'secret');
  const secretFile = stringFlag(flags, 'secret-file');
  const setters = [secret !== undefined, secretFile !== undefined, flags['clear-secret'] === true, flags['regenerate-secret'] === true]
    .filter(Boolean).length;
  if (setters > 1) throw new Error('use only one of --secret, --secret-file, --clear-secret, --regenerate-secret');
  if (secret !== undefined) patch.secret = secret;
  if (secretFile !== undefined) patch.secret = await readSecretFile(secretFile);
  if (flags['clear-secret'] === true) patch.secret = null;
  if (flags['regenerate-secret'] === true) patch.regenerateSecret = true;
  return patch;
}

class CliHttpError extends Error {
  readonly status: number;
  readonly body: unknown;

  constructor(status: number, body: unknown) {
    super(`HTTP ${status}`);
    this.status = status;
    this.body = body;
  }
}

async function requestJson<T>(base: string, pathname: string, init?: RequestInit): Promise<T> {
  let resp: Response;
  try {
    resp = await fetch(`${base}${pathname}`, init);
  } catch (error) {
    throw new Error(`Cannot reach daemon at ${base}: ${error instanceof Error ? error.message : String(error)}`);
  }
  const body = await resp.json().catch(() => null);
  if (!resp.ok) throw new CliHttpError(resp.status, body);
  return body as T;
}

function print(json: boolean, value: unknown, human: () => string): void {
  process.stdout.write(json ? `${JSON.stringify(value, null, 2)}\n` : `${human()}\n`);
}

function configLines(config: PlatformAgentConfigView): string[] {
  return [
    `Enabled:          ${config.enabled ? 'yes' : 'no'}`,
    `Agent ID:         ${config.agentId}`,
    `Name / version:   ${config.agentName} ${config.version}`,
    `Provider:         ${config.provider || '-'}`,
    `Public URL:       ${config.publicBaseUrl || '(derived from the request)'}`,
    `Auth:             ${config.authMode}${config.authMode === 'apiKey' ? ` (header ${config.apiKeyHeader})` : ''}`,
    `Credential:       ${config.hasSecret ? `set (…${config.secretHint ?? ''})` : 'not set'}`,
    `Concurrency:      ${config.maxConcurrency}`,
    `Timeout:          ${config.timeoutSeconds}s`,
    `Report interval:  ${config.reportIntervalSec}s`,
    `Executor:         ${config.executorAgentId ?? 'app default'}`,
  ];
}

function taskLine(task: PlatformAgentTaskSummary): string {
  const when = new Date(task.createdAt).toISOString();
  const outcome = task.error ? ` ${task.error.code}` : task.attachmentCount ? ` ${task.attachmentCount} file(s)` : '';
  return `${when}  ${task.status.padEnd(9)} ${String(task.progress).padStart(3)}%  ${task.runId}${outcome}  ${task.prompt}`;
}

function endpointLines(overview: PlatformAgentOverviewResponse): string[] {
  const r = overview.registration;
  return [
    `访问地址 (access address): ${overview.accessAddress}`,
    ...(overview.accessAddressSource === 'request'
      ? ['  (no public URL configured; this address was derived from the request — set --public-url for the platform)']
      : []),
    `调用接口 ${r.invokeUri} · 流式接口 ${r.streamUri} · 健康检查 ${r.healthCheckUrl}`,
    `伙伴侧 AgentId: ${r.partnerAgentId} · 接口版本 ${r.interfaceVersion} · 访问方法 ${r.accessMethod}`,
    `认证方式: ${r.authMethod}${r.apiKeyHeader ? ` (header ${r.apiKeyHeader})` : ''}`,
    `监控契约: ${r.monitoring.reportMethod} ${r.monitoring.reportEndpoint} every ${r.monitoring.reportIntervalSec}s · cancellable=${r.monitoring.cancellable} pausable=${r.monitoring.pausable}`,
    '',
    ...overview.endpoints.map((endpoint) =>
      `${endpoint.method.padEnd(5)}${endpoint.url}  [${endpoint.requirement}${endpoint.authenticated ? ', auth' : ''}]`),
  ];
}

export async function runPlatform(args: string[]): Promise<void> {
  let parsed: ParsedArgs;
  try {
    parsed = parsePlatformArgs(args);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    console.error(PLATFORM_USAGE);
    process.exit(2);
  }
  const { positionals, flags } = parsed;
  const [sub = 'status', action] = positionals;
  if (flags.help === true || flags.h === true || sub === 'help') {
    console.log(PLATFORM_USAGE);
    return;
  }
  const json = flags.json === true;
  const base = (await resolveDaemonUrl({ flagUrl: stringFlag(flags, 'daemon-url') ?? null })).replace(/\/+$/u, '');

  try {
    switch (sub) {
      case 'status': {
        const overview = await requestJson<PlatformAgentOverviewResponse>(base, '/api/platform/overview');
        print(json, overview, () => [
          `OpenDesign platform integration: ${overview.config.enabled ? 'enabled' : 'disabled'} · health ${overview.health.status}${overview.health.detail ? ` (${overview.health.detail})` : ''}`,
          `Executor: ${overview.executor.agentName ?? 'none'}${overview.executor.available ? '' : ' (unavailable)'}`,
          `Runs: ${overview.stats.activeTasks} active · ${overview.stats.succeeded} succeeded · ${overview.stats.failed} failed · ${overview.stats.canceled} cancelled`,
          '',
          ...endpointLines(overview),
          ...(overview.recentTasks.length ? ['', 'Recent runs:', ...overview.recentTasks.slice(0, 10).map(taskLine)] : []),
        ].join('\n'));
        return;
      }
      case 'endpoints': {
        const overview = await requestJson<PlatformAgentOverviewResponse>(base, '/api/platform/overview');
        print(json, { accessAddress: overview.accessAddress, endpoints: overview.endpoints, registration: overview.registration }, () =>
          endpointLines(overview).join('\n'));
        return;
      }
      case 'config': {
        if (action === 'set') {
          const patch = await buildPlatformConfigPatch(flags);
          if (Object.keys(patch).length === 0) {
            console.error('Nothing to change. See `od platform --help`.');
            process.exit(2);
          }
          const saved = await requestJson<UpdatePlatformAgentConfigResponse>(base, '/api/platform/config', {
            method: 'PUT',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(patch),
          });
          print(json, saved, () => [
            ...configLines(saved.config),
            ...(saved.issuedSecret
              ? ['', `New inbound credential (shown once): ${saved.issuedSecret}`]
              : []),
          ].join('\n'));
          return;
        }
        if (action !== undefined) throw new Error(`unknown subcommand: od platform config ${action}`);
        const { config } = await requestJson<{ config: PlatformAgentConfigView }>(base, '/api/platform/config');
        print(json, { config }, () => configLines(config).join('\n'));
        return;
      }
      case 'tasks': {
        const data = await requestJson<{ tasks: PlatformAgentTaskSummary[] }>(base, '/api/platform/tasks');
        print(json, data, () => (data.tasks.length ? data.tasks.map(taskLine).join('\n') : 'No platform runs yet.'));
        return;
      }
      case 'test': {
        const result = await requestJson<PlatformAgentSelfTestResponse>(base, '/api/platform/self-test', { method: 'POST' });
        print(json, result, () => result.checks
          .map((check) => `${check.ok ? 'PASS' : 'FAIL'}  ${check.id.padEnd(13)} ${check.httpStatus ?? '-'}  ${check.latencyMs ?? '-'}ms  ${check.detail}`)
          .join('\n'));
        if (!result.ok) process.exitCode = 1;
        return;
      }
      default:
        console.error(`unknown subcommand: od platform ${sub}`);
        console.error(PLATFORM_USAGE);
        process.exit(2);
    }
  } catch (error) {
    if (error instanceof CliHttpError) {
      if (json) process.stderr.write(`${JSON.stringify(error.body ?? { error: { message: error.message } })}\n`);
      else {
        const body = error.body as { error?: { message?: string } } | null;
        console.error(`od platform ${sub} failed: ${body?.error?.message ?? error.message}`);
      }
      process.exit(1);
    }
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}
