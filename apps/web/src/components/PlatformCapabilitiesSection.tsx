// Settings → 平台能力: OpenDesign as a partner Agent on the AIMIX platform.
//
// Shows what to register on the platform (access address, endpoint paths,
// auth and monitoring contract), the endpoints the daemon serves for it, the
// integration settings, a connectivity self-test, and recent platform runs.
// Everything goes through /api/platform/*; `od platform` is the CLI mirror.

import { useCallback, useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { Button, Input, Select, Textarea } from '@open-design/components';
import {
  PLATFORM_AGENT_STAGES,
  type AgentInfo,
  type AimixHealthStatus,
  type PlatformAgentAuthMode,
  type PlatformAgentConfigView,
  type PlatformAgentEndpointId,
  type PlatformAgentEndpointRequirement,
  type PlatformAgentHealthReason,
  type PlatformAgentOverviewResponse,
  type PlatformAgentSelfTestCheck,
  type PlatformAgentSelfTestResponse,
  type PlatformAgentTaskStatus,
  type UpdatePlatformAgentConfigRequest,
} from '@open-design/contracts';
import { useT } from '../i18n';
import {
  fetchPlatformOverview,
  runPlatformSelfTest,
  updatePlatformConfig,
} from '../providers/platform-agent';
import styles from './PlatformCapabilitiesSection.module.css';

type T = ReturnType<typeof useT>;
type Key = Parameters<T>[0];

const REFRESH_MS = 10_000;

const HEALTH_KEY: Record<AimixHealthStatus, Key> = {
  healthy: 'platform.health.healthy',
  degraded: 'platform.health.degraded',
  unhealthy: 'platform.health.unhealthy',
};

const HEALTH_REASON_KEY: Record<PlatformAgentHealthReason, Key> = {
  disabled: 'platform.healthReason.disabled',
  no_credential: 'platform.healthReason.noCredential',
  no_executor: 'platform.healthReason.noExecutor',
  at_capacity: 'platform.healthReason.atCapacity',
};

const ENDPOINT_KEY: Record<PlatformAgentEndpointId, Key> = {
  invoke: 'platform.endpoint.invoke',
  stream: 'platform.endpoint.stream',
  streamSync: 'platform.endpoint.streamSync',
  health: 'platform.endpoint.health',
  capabilities: 'platform.endpoint.capabilities',
  cancel: 'platform.endpoint.cancel',
  progress: 'platform.endpoint.progress',
};

const REQUIREMENT_KEY: Record<PlatformAgentEndpointRequirement, Key> = {
  required: 'platform.requirement.required',
  recommended: 'platform.requirement.recommended',
  optional: 'platform.requirement.optional',
};

const STATUS_KEY: Record<PlatformAgentTaskStatus, Key> = {
  accepted: 'platform.status.accepted',
  running: 'platform.status.running',
  succeeded: 'platform.status.succeeded',
  failed: 'platform.status.failed',
  canceled: 'platform.status.canceled',
};

const CHECK_KEY: Record<PlatformAgentSelfTestCheck['id'], Key> = {
  health: 'platform.check.health',
  capabilities: 'platform.check.capabilities',
  auth: 'platform.check.auth',
};

const AUTH_KEY: Record<PlatformAgentAuthMode, Key> = {
  none: 'platform.auth.none',
  bearer: 'platform.auth.bearer',
  apiKey: 'platform.auth.apiKey',
};

interface Draft {
  agentId: string;
  agentName: string;
  version: string;
  provider: string;
  description: string;
  publicBaseUrl: string;
  authMode: PlatformAgentAuthMode;
  apiKeyHeader: string;
  maxConcurrency: string;
  timeoutSeconds: string;
  reportIntervalSec: string;
  /** '' = follow the app's default agent. */
  executorAgentId: string;
}

function draftFrom(config: PlatformAgentConfigView): Draft {
  return {
    agentId: config.agentId,
    agentName: config.agentName,
    version: config.version,
    provider: config.provider,
    description: config.description,
    publicBaseUrl: config.publicBaseUrl,
    authMode: config.authMode,
    apiKeyHeader: config.apiKeyHeader,
    maxConcurrency: String(config.maxConcurrency),
    timeoutSeconds: String(config.timeoutSeconds),
    reportIntervalSec: String(config.reportIntervalSec),
    executorAgentId: config.executorAgentId ?? '',
  };
}

function patchFrom(draft: Draft): UpdatePlatformAgentConfigRequest {
  return {
    agentId: draft.agentId,
    agentName: draft.agentName,
    version: draft.version,
    provider: draft.provider,
    description: draft.description,
    publicBaseUrl: draft.publicBaseUrl,
    authMode: draft.authMode,
    apiKeyHeader: draft.apiKeyHeader,
    maxConcurrency: Number(draft.maxConcurrency),
    timeoutSeconds: Number(draft.timeoutSeconds),
    reportIntervalSec: Number(draft.reportIntervalSec),
    executorAgentId: draft.executorAgentId || null,
  };
}

function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Localized one-line result for a self-test check; diagnostics stay verbatim. */
function checkSummary(t: T, check: PlatformAgentSelfTestCheck): string {
  if (check.id === 'health' && check.healthStatus) {
    const reason = check.healthReason ? ` — ${t(HEALTH_REASON_KEY[check.healthReason])}` : '';
    return `${t(HEALTH_KEY[check.healthStatus])}${reason}`;
  }
  if (check.id === 'auth' && check.credentialRequired === false && check.httpStatus !== null) {
    return t('platform.check.authNone');
  }
  if (check.id === 'auth' && check.credentialRequired === true
    && check.anonymousStatus != null && check.authorizedStatus != null) {
    return t('platform.check.authDetail', {
      anonymous: check.anonymousStatus,
      authorized: check.authorizedStatus,
    });
  }
  return check.detail;
}

function formatTime(ms: number): string {
  try {
    return new Date(ms).toLocaleString();
  } catch {
    return String(ms);
  }
}

export interface PlatformCapabilitiesSectionProps {
  /** Detected agent CLIs, for the executor picker. */
  agents?: readonly AgentInfo[];
}

export function PlatformCapabilitiesSection({ agents = [] }: PlatformCapabilitiesSectionProps) {
  const t = useT();
  const [overview, setOverview] = useState<PlatformAgentOverviewResponse | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [toggling, setToggling] = useState(false);
  const [issuedSecret, setIssuedSecret] = useState<string | null>(null);
  const [selfTest, setSelfTest] = useState<PlatformAgentSelfTestResponse | null>(null);
  const [selfTestError, setSelfTestError] = useState<string | null>(null);
  const [testing, setTesting] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const origin = typeof window === 'undefined' ? undefined : window.location.origin;

  const load = useCallback(async () => {
    try {
      const data = await fetchPlatformOverview(origin);
      setOverview(data);
      setLoadError(null);
      return data;
    } catch (error) {
      setLoadError(errorMessage(error));
      return null;
    }
  }, [origin]);

  useEffect(() => {
    let cancelled = false;
    void load().then((data) => {
      if (!cancelled && data) setDraft(draftFrom(data.config));
    });
    const timer = setInterval(() => {
      void load();
    }, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [load]);

  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  const copy = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Non-secure contexts refuse the clipboard; the value stays selectable.
    }
  };

  const update = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => (current ? { ...current, [key]: value } : current));
    setDirty(true);
    setSaved(false);
  };

  const applySaved = (response: { config: PlatformAgentConfigView; issuedSecret?: string }) => {
    if (response.issuedSecret) setIssuedSecret(response.issuedSecret);
    setOverview((current) => (current ? { ...current, config: response.config } : current));
    void load();
  };

  const toggleEnabled = async () => {
    if (!overview || toggling) return;
    setToggling(true);
    setSaveError(null);
    try {
      applySaved(await updatePlatformConfig({ enabled: !overview.config.enabled }));
    } catch (error) {
      setSaveError(errorMessage(error));
    } finally {
      setToggling(false);
    }
  };

  const regenerateSecret = async () => {
    setSaveError(null);
    try {
      applySaved(await updatePlatformConfig({ regenerateSecret: true }));
    } catch (error) {
      setSaveError(errorMessage(error));
    }
  };

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!draft || saving) return;
    setSaving(true);
    setSaveError(null);
    try {
      const response = await updatePlatformConfig(patchFrom(draft));
      setDraft(draftFrom(response.config));
      setDirty(false);
      setSaved(true);
      applySaved(response);
    } catch (error) {
      setSaveError(errorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  const runSelfTest = async () => {
    setTesting(true);
    setSelfTestError(null);
    try {
      setSelfTest(await runPlatformSelfTest());
    } catch (error) {
      setSelfTestError(errorMessage(error));
    } finally {
      setTesting(false);
    }
  };

  const copyButton = (key: string, value: string) => (
    <Button
      size="sm"
      variant="ghost"
      className={styles.copyButton}
      onClick={() => void copy(key, value)}
      aria-label={`${t('platform.copy')} ${value}`}
    >
      {copiedKey === key ? t('platform.copied') : t('platform.copy')}
    </Button>
  );

  if (!overview || !draft) {
    return (
      <section className="settings-section" data-testid="platform-capabilities">
        <p className={styles.pageDesc}>{t('platform.pageDesc')}</p>
        {loadError ? (
          <div className={styles.errorCard} role="alert">
            <span>{t('platform.loadFailed', { error: loadError })}</span>
            <Button size="sm" onClick={() => void load().then((data) => data && setDraft(draftFrom(data.config)))}>
              {t('platform.retry')}
            </Button>
          </div>
        ) : (
          <p className={styles.muted}>{t('common.loading')}</p>
        )}
      </section>
    );
  }

  const { config, health, executor, stats, registration } = overview;
  const healthClass = health.status === 'healthy'
    ? styles.pillOk
    : health.status === 'degraded' ? styles.pillWarn : styles.pillBad;
  const authValue = registration.authMethod === 'none'
    ? t('platform.auth.none')
    : registration.authMethod === 'apiKey'
      ? `${t('platform.auth.apiKey')} · ${registration.apiKeyHeader ?? ''}`
      : t('platform.auth.bearer');
  const registrationRows: Array<{ key: string; label: string; value: string; copyable?: boolean }> = [
    { key: 'accessAddress', label: t('platform.field.accessAddress'), value: overview.accessAddress, copyable: true },
    { key: 'deployMode', label: t('platform.field.deployMode'), value: t('platform.deployModeSelfHosted') },
    { key: 'invokeUri', label: t('platform.field.invokeUri'), value: registration.invokeUri, copyable: true },
    { key: 'streamUri', label: t('platform.field.streamUri'), value: registration.streamUri, copyable: true },
    { key: 'healthUri', label: t('platform.field.healthUri'), value: registration.healthCheckUrl, copyable: true },
    { key: 'partnerAgentId', label: t('platform.field.partnerAgentId'), value: registration.partnerAgentId, copyable: true },
    { key: 'interfaceVersion', label: t('platform.field.interfaceVersion'), value: registration.interfaceVersion },
    { key: 'accessMethod', label: t('platform.field.accessMethod'), value: registration.accessMethod },
    { key: 'authMethod', label: t('platform.field.authMethod'), value: authValue },
    {
      key: 'monitoring',
      label: t('platform.field.monitoring'),
      value: t('platform.monitoringValue', {
        method: registration.monitoring.reportMethod,
        endpoint: registration.monitoring.reportEndpoint,
        interval: registration.monitoring.reportIntervalSec,
      }),
    },
    {
      key: 'stages',
      label: t('platform.field.stages'),
      value: PLATFORM_AGENT_STAGES.map((stage) => `${stage.code} ${stage.name}`).join(' → '),
    },
  ];
  const executorOptions = [...agents].sort((a, b) => Number(b.available) - Number(a.available));

  return (
    <section className="settings-section" data-testid="platform-capabilities">
      <p className={styles.pageDesc}>{t('platform.pageDesc')}</p>

      <div className={styles.statusCard}>
        <div className={styles.statusText}>
          <div className={styles.statusTitle}>
            <strong>{t('platform.enableLabel')}</strong>
            <span className={`${styles.pill} ${healthClass}`} data-testid="platform-health">
              {t(HEALTH_KEY[health.status])}
            </span>
          </div>
          <span className={styles.hint}>
            {health.reason ? t(HEALTH_REASON_KEY[health.reason]) : t('platform.enableHint')}
          </span>
          <span className={styles.hint}>
            {executor.agentName
              ? t('platform.executor', { name: executor.agentName })
              : t('platform.executorNone')}
            {' · '}
            {t('platform.stats', {
              active: stats.activeTasks,
              succeeded: stats.succeeded,
              failed: stats.failed,
            })}
          </span>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={config.enabled}
          aria-label={t('platform.enableLabel')}
          aria-disabled={toggling || undefined}
          className={`${styles.switch}${config.enabled ? ` ${styles.switchOn}` : ''}`}
          onClick={() => void toggleEnabled()}
          data-testid="platform-enable"
        >
          <span className={styles.switchKnob} />
        </button>
      </div>

      {issuedSecret ? (
        <div className={styles.secretBanner} role="status">
          <span>{t('platform.issuedSecret')}</span>
          <code className={styles.secretValue} data-testid="platform-issued-secret">{issuedSecret}</code>
          {copyButton('issuedSecret', issuedSecret)}
        </div>
      ) : null}

      <div className={styles.card}>
        <div className={styles.cardHead}>
          <h3 className={styles.cardTitle}>{t('platform.registrationTitle')}</h3>
          <p className={styles.hint}>{t('platform.registrationHint')}</p>
        </div>
        {overview.accessAddressSource === 'request' ? (
          <p className={styles.warn}>{t('platform.addressFromRequest')}</p>
        ) : null}
        <dl className={styles.kv}>
          {registrationRows.map((row) => (
            <div className={styles.kvRow} key={row.key}>
              <dt className={styles.kvLabel}>{row.label}</dt>
              <dd className={styles.kvValue}>
                <code className={styles.code}>{row.value}</code>
                {row.copyable ? copyButton(`reg:${row.key}`, row.value) : null}
              </dd>
            </div>
          ))}
        </dl>
      </div>

      <div className={styles.card}>
        <div className={styles.cardHead}>
          <h3 className={styles.cardTitle}>{t('platform.endpointsTitle')}</h3>
        </div>
        <ul className={styles.endpoints} data-testid="platform-endpoints">
          {overview.endpoints.map((endpoint) => (
            <li className={styles.endpointRow} key={`${endpoint.method} ${endpoint.path}`}>
              <span className={`${styles.method} ${endpoint.method === 'GET' ? styles.methodGet : styles.methodPost}`}>
                {endpoint.method}
              </span>
              <div className={styles.endpointMain}>
                <code className={styles.code}>{endpoint.url}</code>
                <span className={styles.hint}>{t(ENDPOINT_KEY[endpoint.id])}</span>
              </div>
              <div className={styles.endpointTags}>
                <span className={`${styles.tag}${endpoint.requirement === 'required' ? ` ${styles.tagStrong}` : ''}`}>
                  {t(REQUIREMENT_KEY[endpoint.requirement])}
                </span>
                {endpoint.authenticated ? <span className={styles.tag}>{t('platform.authRequired')}</span> : null}
              </div>
              {copyButton(`ep:${endpoint.method}:${endpoint.path}`, endpoint.url)}
            </li>
          ))}
        </ul>
      </div>

      <form className={styles.card} onSubmit={(event) => void save(event)} data-testid="platform-config-form">
        <div className={styles.cardHead}>
          <h3 className={styles.cardTitle}>{t('platform.configTitle')}</h3>
        </div>
        <div className={styles.grid}>
          <label className={styles.field}>
            <span className={styles.label}>{t('platform.field.agentId')}</span>
            <Input value={draft.agentId} onChange={(e) => update('agentId', e.target.value)} />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>{t('platform.field.agentName')}</span>
            <Input value={draft.agentName} onChange={(e) => update('agentName', e.target.value)} />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>{t('platform.field.version')}</span>
            <Input value={draft.version} onChange={(e) => update('version', e.target.value)} />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>{t('platform.field.provider')}</span>
            <Input value={draft.provider} onChange={(e) => update('provider', e.target.value)} />
          </label>
          <label className={`${styles.field} ${styles.fieldWide}`}>
            <span className={styles.label}>{t('platform.field.description')}</span>
            <Textarea rows={2} value={draft.description} onChange={(e) => update('description', e.target.value)} />
          </label>
          <label className={`${styles.field} ${styles.fieldWide}`}>
            <span className={styles.label}>{t('platform.field.publicBaseUrl')}</span>
            <Input
              value={draft.publicBaseUrl}
              placeholder="https://od.example.com"
              onChange={(e) => update('publicBaseUrl', e.target.value)}
              data-testid="platform-public-url"
            />
            <span className={styles.hint}>{t('platform.publicBaseUrlHint')}</span>
          </label>
          <label className={styles.field}>
            <span className={styles.label}>{t('platform.field.authMethod')}</span>
            <Select
              value={draft.authMode}
              onChange={(e) => update('authMode', e.target.value as PlatformAgentAuthMode)}
            >
              {(Object.keys(AUTH_KEY) as PlatformAgentAuthMode[]).map((mode) => (
                <option key={mode} value={mode}>{t(AUTH_KEY[mode])}</option>
              ))}
            </Select>
          </label>
          {draft.authMode === 'apiKey' ? (
            <label className={styles.field}>
              <span className={styles.label}>{t('platform.field.apiKeyHeader')}</span>
              <Input value={draft.apiKeyHeader} onChange={(e) => update('apiKeyHeader', e.target.value)} />
            </label>
          ) : null}
          {draft.authMode !== 'none' ? (
            <div className={`${styles.field} ${styles.fieldWide}`}>
              <span className={styles.label}>{t('platform.field.credential')}</span>
              <div className={styles.inlineRow}>
                <span className={styles.hint}>
                  {config.hasSecret
                    ? t('platform.credentialSet', { hint: config.secretHint ?? '' })
                    : t('platform.credentialMissing')}
                </span>
                <Button size="sm" onClick={() => void regenerateSecret()} data-testid="platform-regenerate">
                  {t('platform.regenerate')}
                </Button>
              </div>
            </div>
          ) : null}
          <label className={styles.field}>
            <span className={styles.label}>{t('platform.field.maxConcurrency')}</span>
            <Input
              type="number"
              min={1}
              max={32}
              value={draft.maxConcurrency}
              onChange={(e) => update('maxConcurrency', e.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>{t('platform.field.timeoutSeconds')}</span>
            <Input
              type="number"
              min={30}
              value={draft.timeoutSeconds}
              onChange={(e) => update('timeoutSeconds', e.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>{t('platform.field.reportIntervalSec')}</span>
            <Input
              type="number"
              min={1}
              value={draft.reportIntervalSec}
              onChange={(e) => update('reportIntervalSec', e.target.value)}
            />
          </label>
          <label className={styles.field}>
            <span className={styles.label}>{t('platform.field.executor')}</span>
            <Select value={draft.executorAgentId} onChange={(e) => update('executorAgentId', e.target.value)}>
              <option value="">{t('platform.executorDefault')}</option>
              {executorOptions.map((agent) => (
                <option key={agent.id} value={agent.id} disabled={!agent.available && agent.id !== draft.executorAgentId}>
                  {agent.name}
                </option>
              ))}
              {draft.executorAgentId && !executorOptions.some((agent) => agent.id === draft.executorAgentId) ? (
                <option value={draft.executorAgentId}>{draft.executorAgentId}</option>
              ) : null}
            </Select>
          </label>
        </div>
        <div className={styles.actions}>
          <Button type="submit" variant="primary" disabled={!dirty || saving} data-testid="platform-save">
            {saving ? t('platform.saving') : t('common.save')}
          </Button>
          {saved && !dirty ? <span className={styles.okText}>{t('platform.saved')}</span> : null}
          {saveError ? <span className={styles.errorText} role="alert">{saveError}</span> : null}
        </div>
      </form>

      <div className={styles.card}>
        <div className={styles.cardHeadRow}>
          <div className={styles.cardHead}>
            <h3 className={styles.cardTitle}>{t('platform.selfTestTitle')}</h3>
            <p className={styles.hint}>{t('platform.selfTestHint')}</p>
          </div>
          <Button size="sm" onClick={() => void runSelfTest()} disabled={testing} data-testid="platform-self-test">
            {testing ? t('platform.selfTestRunning') : t('platform.selfTestRun')}
          </Button>
        </div>
        {selfTestError ? <p className={styles.errorText} role="alert">{selfTestError}</p> : null}
        {selfTest ? (
          <ul className={styles.checks} data-testid="platform-self-test-results">
            {selfTest.checks.map((check) => (
              <li className={styles.checkRow} key={check.id}>
                <span className={`${styles.dot} ${check.ok ? styles.dotOk : styles.dotBad}`} aria-hidden />
                <strong className={styles.checkName}>{t(CHECK_KEY[check.id])}</strong>
                <span className={styles.hint}>
                  {`${check.httpStatus ?? '-'} · ${check.latencyMs ?? '-'}ms · ${checkSummary(t, check)}`}
                </span>
              </li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className={styles.card}>
        <div className={styles.cardHead}>
          <h3 className={styles.cardTitle}>{t('platform.tasksTitle')}</h3>
        </div>
        {overview.recentTasks.length === 0 ? (
          <p className={styles.muted}>{t('platform.tasksEmpty')}</p>
        ) : (
          <ul className={styles.tasks} data-testid="platform-tasks">
            {overview.recentTasks.map((task) => (
              <li className={styles.taskRow} key={task.runId}>
                <span className={`${styles.pill} ${
                  task.status === 'succeeded' ? styles.pillOk
                    : task.status === 'failed' ? styles.pillBad
                      : task.status === 'canceled' ? styles.pillMuted : styles.pillWarn
                }`}>
                  {t(STATUS_KEY[task.status])}
                </span>
                <div className={styles.taskMain}>
                  <span className={styles.taskPrompt}>{task.prompt}</span>
                  <span className={styles.hint}>
                    {[
                      task.runId,
                      formatTime(task.createdAt),
                      `${task.progress}%`,
                      task.attachmentCount > 0 ? t('platform.files', { count: task.attachmentCount }) : null,
                      task.error ? `${task.error.code}: ${task.error.message}` : null,
                    ].filter(Boolean).join(' · ')}
                  </span>
                </div>
                {task.projectId ? (
                  <a
                    className={styles.link}
                    href={`/projects/${encodeURIComponent(task.projectId)}`}
                    target="_blank"
                    rel="noreferrer"
                  >
                    {t('platform.openProject')}
                  </a>
                ) : null}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
