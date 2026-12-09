// @vitest-environment jsdom

import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  PLATFORM_AGENT_ENDPOINTS,
  type PlatformAgentConfigView,
  type PlatformAgentOverviewResponse,
} from '@open-design/contracts';

import { PlatformCapabilitiesSection } from '../../src/components/PlatformCapabilitiesSection';
import { I18nProvider } from '../../src/i18n';
import type { Locale } from '../../src/i18n/types';

const ACCESS = 'https://od.example.com/api/platform/agent';

function config(overrides: Partial<PlatformAgentConfigView> = {}): PlatformAgentConfigView {
  return {
    enabled: false,
    agentId: 'open-design-agent',
    agentName: 'OpenDesign 设计智能体',
    version: '1.0.0',
    description: 'desc',
    provider: 'OpenDesign',
    publicBaseUrl: 'https://od.example.com',
    authMode: 'bearer',
    apiKeyHeader: 'X-API-Key',
    maxConcurrency: 2,
    timeoutSeconds: 1800,
    reportIntervalSec: 10,
    executorAgentId: null,
    hasSecret: false,
    secretHint: null,
    ...overrides,
  };
}

function overview(cfg: PlatformAgentConfigView): PlatformAgentOverviewResponse {
  return {
    config: cfg,
    accessAddress: ACCESS,
    accessAddressSource: 'configured',
    endpoints: PLATFORM_AGENT_ENDPOINTS.map((spec) => ({ ...spec, url: `${ACCESS}${spec.path}` })),
    registration: {
      deployMode: 'selfHosted',
      accessAddress: ACCESS,
      invokeUri: '/invoke',
      streamUri: '/stream',
      healthCheckUrl: '/health',
      partnerAgentId: cfg.agentId,
      interfaceVersion: '1.0',
      checkIntervalSec: 30,
      accessMethod: 'REST',
      authMethod: 'platformToken',
      apiKeyHeader: null,
      defaultInputTypes: ['application/json'],
      defaultOutputTypes: ['application/json'],
      timeoutMs: 1_800_000,
      maxConcurrency: 2,
      monitoring: {
        reportMethod: 'polling',
        reportEndpoint: '/progress',
        reportIntervalSec: 10,
        progressStages: [],
        cancellable: true,
        pausable: false,
      },
      inputSchema: {},
      outputSchema: {},
    },
    health: cfg.enabled
      ? { status: 'healthy', version: '1.0.0', load: 0 }
      : { status: 'unhealthy', version: '1.0.0', load: 0, reason: 'disabled', detail: 'the platform integration is disabled' },
    executor: { agentId: 'claude', agentName: 'Claude Code', available: true },
    stats: { activeTasks: 0, totalTasks: 1, succeeded: 1, failed: 0, canceled: 0 },
    recentTasks: [{
      runId: 'run-1',
      threadId: 'thread-1',
      status: 'succeeded',
      stage: 'completed',
      progress: 100,
      prompt: '做一个咖啡店落地页',
      projectId: 'proj-1',
      odRunIds: ['od-1'],
      attachmentCount: 2,
      createdAt: 1_700_000_000_000,
      updatedAt: 1_700_000_100_000,
      endedAt: 1_700_000_100_000,
      durationMs: 100_000,
      error: null,
    }],
  };
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function renderSection(locale: Locale = 'en') {
  return render(
    <I18nProvider initial={locale}>
      <PlatformCapabilitiesSection agents={[]} />
    </I18nProvider>,
  );
}

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('PlatformCapabilitiesSection', () => {
  it('shows the registration values, endpoints and recent tasks', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(overview(config()))));
    renderSection();

    expect(await screen.findByText('Platform registration')).toBeTruthy();
    expect(screen.getAllByText(ACCESS).length).toBeGreaterThan(0);
    const endpoints = screen.getByTestId('platform-endpoints');
    expect(within(endpoints).getAllByRole('listitem')).toHaveLength(PLATFORM_AGENT_ENDPOINTS.length);
    expect(within(endpoints).getByText(`${ACCESS}/invoke`)).toBeTruthy();
    expect(screen.getByTestId('platform-health').textContent).toBe('Unavailable');
    expect(screen.getByText('The integration is turned off.')).toBeTruthy();
    expect(screen.getByText('做一个咖啡店落地页')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'Open project' }).getAttribute('href')).toBe('/projects/proj-1');
  });

  it('enables the integration and shows the minted credential once', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/platform/config' && init?.method === 'PUT') {
        expect(JSON.parse(String(init.body))).toEqual({ enabled: true });
        return json({ config: config({ enabled: true, hasSecret: true, secretHint: 'abcd' }), issuedSecret: 'od_new_secret' });
      }
      return json(overview(config()));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderSection();

    fireEvent.click(await screen.findByTestId('platform-enable'));
    expect((await screen.findByTestId('platform-issued-secret')).textContent).toBe('od_new_secret');
  });

  it('saves edited settings and reports validation errors', async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => {
      if (url === '/api/platform/config' && init?.method === 'PUT') {
        return json({ error: { code: 'VALIDATION_FAILED', message: 'publicBaseUrl must be an http(s) origin' } }, 400);
      }
      return json(overview(config()));
    });
    vi.stubGlobal('fetch', fetchMock);
    renderSection();

    const input = await screen.findByTestId('platform-public-url');
    fireEvent.change(input, { target: { value: 'ftp://nope' } });
    fireEvent.click(screen.getByTestId('platform-save'));
    expect((await screen.findByRole('alert')).textContent).toContain('publicBaseUrl must be an http(s) origin');
    const put = fetchMock.mock.calls.find(([url, init]) => url === '/api/platform/config' && init?.method === 'PUT');
    expect(JSON.parse(String(put?.[1]?.body))).toMatchObject({ publicBaseUrl: 'ftp://nope', maxConcurrency: 2 });
  });

  it('runs the connectivity self-test', async () => {
    vi.stubGlobal('fetch', vi.fn(async (url: string) => {
      if (url === '/api/platform/self-test') {
        return json({
          ok: false,
          checks: [
            { id: 'health', ok: true, httpStatus: 200, latencyMs: 3, detail: 'healthy', healthStatus: 'healthy' },
            { id: 'capabilities', ok: true, httpStatus: 200, latencyMs: 2, detail: 'agentId=open-design-agent' },
            {
              id: 'auth',
              ok: false,
              httpStatus: 404,
              latencyMs: 2,
              detail: 'without credential: HTTP 404; with credential: HTTP 404',
              credentialRequired: true,
              anonymousStatus: 404,
              authorizedStatus: 404,
            },
          ],
        });
      }
      return json(overview(config({ enabled: true })));
    }));
    renderSection();

    fireEvent.click(await screen.findByTestId('platform-self-test'));
    const results = await screen.findByTestId('platform-self-test-results');
    expect(within(results).getAllByRole('listitem')).toHaveLength(3);
    expect(within(results).getByText(/200 · 3ms · Healthy/u)).toBeTruthy();
    expect(within(results).getByText(/Without credential: HTTP 404 · with credential: HTTP 404/u)).toBeTruthy();
  });

  it('renders in Chinese', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => json(overview(config({ enabled: true })))));
    renderSection('zh-CN');
    expect(await screen.findByText('平台注册信息')).toBeTruthy();
    expect(screen.getByText('伙伴自部署')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('platform-health').textContent).toBe('运行正常'));
  });
});
