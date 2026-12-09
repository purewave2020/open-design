// End-to-end over HTTP for the AIMIX partner-Agent contract, with the
// OpenDesign side replaced by a scripted client.

import { mkdtempSync, rmSync } from 'node:fs';
import type http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import express, { type Response } from 'express';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import type { OdClient, OdRunEventListener } from '../../src/platform-agent/od-client.js';
import { OdClientError } from '../../src/platform-agent/od-client.js';
import { PlatformAgentService } from '../../src/platform-agent/service.js';
import { PlatformAgentStore } from '../../src/platform-agent/store.js';
import { registerPlatformAgentRoutes } from '../../src/routes/platform-agent.js';

type Frame = [string, unknown];

interface FakeOd extends OdClient {
  calls: { createProject: string[]; startRun: Array<Record<string, unknown>>; cancelRun: string[] };
}

function createSseResponse(res: Response) {
  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.flushHeaders?.();
  return {
    send(event: string, data: unknown, id: string | number | null = null) {
      if (res.writableEnded) return false;
      res.write(`${id !== null ? `id: ${id}\n` : ''}event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      return true;
    },
    end() {
      if (!res.writableEnded) res.end();
    },
  };
}

function fakeOd(script: (odRunId: string) => Frame[] | 'block', baseUrl: () => string): FakeOd {
  const calls: FakeOd['calls'] = { createProject: [], startRun: [], cancelRun: [] };
  return {
    calls,
    async createProject(input) {
      calls.createProject.push(input.name);
      return { projectId: `proj-${calls.createProject.length}`, conversationId: `conv-${calls.createProject.length}` };
    },
    async startRun(input) {
      calls.startRun.push({ ...input });
      return { runId: `od-run-${calls.startRun.length}` };
    },
    async followRun(odRunId: string, onEvent: OdRunEventListener, signal: AbortSignal) {
      const frames = script(odRunId);
      if (frames === 'block') {
        await new Promise<void>((resolve) => signal.addEventListener('abort', () => resolve(), { once: true }));
        return;
      }
      for (const [event, data] of frames) {
        if (signal.aborted) return;
        await new Promise((resolve) => setTimeout(resolve, 2));
        onEvent(event, data, null);
      }
    },
    async cancelRun(odRunId) {
      calls.cancelRun.push(odRunId);
    },
    async getRunStatus() {
      return null;
    },
    request(pathname, init) {
      return fetch(`${baseUrl()}${pathname}`, init);
    },
  };
}

const SUCCESS_FRAMES: Frame[] = [
  ['start', { runId: 'od-run-1', agentId: 'claude', model: 'sonnet' }],
  ['agent', { type: 'text_delta', delta: '正在生成落地页。' }],
  ['agent', { type: 'tool_use', id: 'tu-1', name: 'Write', input: { file_path: 'index.html', content: '<html></html>' } }],
  ['agent', { type: 'tool_result', toolUseId: 'tu-1', content: 'written' }],
  ['agent', { type: 'text_delta', delta: '已完成。' }],
  ['agent', { type: 'artifact_focus', open: 'index.html' }],
  ['end', { status: 'succeeded', code: 0, artifactPaths: ['index.html', 'assets/app.css', '.od/state.json'] }],
];

let server: http.Server;
let baseUrl = '';
let dataDir = '';
let od: FakeOd;
let service: PlatformAgentService;
let script: (odRunId: string) => Frame[] | 'block';
let executorAvailable = true;

async function readSse(resp: globalThis.Response): Promise<Array<{ event: string; data: Record<string, unknown> }>> {
  const text = await resp.text();
  return text
    .split('\n\n')
    .map((block) => block.trim())
    .filter((block) => block && !block.startsWith(':'))
    .map((block) => {
      const event = /^event: (.+)$/mu.exec(block)?.[1] ?? 'message';
      const data = JSON.parse(/^data: (.+)$/mu.exec(block)?.[1] ?? 'null') as Record<string, unknown>;
      return { event, data };
    });
}

async function configure(patch: Record<string, unknown>) {
  const resp = await fetch(`${baseUrl}/api/platform/config`, {
    method: 'PUT',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return { status: resp.status, body: await resp.json() as Record<string, unknown> };
}

function invoke(body: unknown, headers: Record<string, string> = {}) {
  return fetch(`${baseUrl}/api/platform/agent/invoke`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify(body),
  });
}

beforeEach(async () => {
  dataDir = mkdtempSync(path.join(os.tmpdir(), 'od-platform-agent-'));
  script = () => SUCCESS_FRAMES;
  executorAvailable = true;
  od = fakeOd((id) => script(id), () => baseUrl);
  service = new PlatformAgentService({
    store: new PlatformAgentStore(dataDir),
    odClient: od,
    resolveExecutor: async () => (executorAvailable
      ? { agentId: 'claude', agentName: 'Claude Code', available: true }
      : { agentId: null, agentName: null, available: false }),
    version: () => '9.9.9',
    sleep: async () => undefined,
  });
  const app = express();
  app.use(express.json());
  registerPlatformAgentRoutes(app, { service, http: { createSseResponse } });
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => resolve());
  });
  const address = server.address();
  baseUrl = `http://127.0.0.1:${typeof address === 'object' && address ? address.port : 0}`;
});

afterEach(async () => {
  service.shutdown();
  await new Promise<void>((resolve) => server.close(() => resolve()));
  rmSync(dataDir, { recursive: true, force: true });
});

describe('platform agent: disabled integration', () => {
  it('reports unhealthy and refuses runs', async () => {
    const health = await fetch(`${baseUrl}/api/platform/agent/health`);
    expect(health.status).toBe(503);
    expect(await health.json()).toMatchObject({ status: 'unhealthy', version: '9.9.9', reason: 'disabled' });
    const resp = await invoke({ threadId: 't', runId: 'r', forwardedProps: { params: { message: 'x' } } });
    expect(resp.status).toBe(503);
    expect(await resp.json()).toMatchObject({ status: 'FAILURE', error: { code: 'PLATFORM_AGENT_DISABLED' } });
  });
});

describe('platform agent: configuration', () => {
  it('mints a bearer secret once and never returns it again', async () => {
    const saved = await configure({ enabled: true });
    expect(saved.status).toBe(200);
    const issued = saved.body.issuedSecret;
    expect(typeof issued).toBe('string');
    expect(String(issued)).toMatch(/^od_/u);
    expect(saved.body.config).toMatchObject({ enabled: true, authMode: 'bearer', hasSecret: true });
    expect(JSON.stringify(saved.body.config)).not.toContain(String(issued));

    const again = await configure({ agentName: '设计助手' });
    expect(again.body.issuedSecret).toBeUndefined();
    const read = await fetch(`${baseUrl}/api/platform/config`);
    expect(await read.json()).toMatchObject({ config: { agentName: '设计助手', hasSecret: true } });
  });

  it('rejects an invalid public base URL', async () => {
    const saved = await configure({ publicBaseUrl: 'ftp://example.com' });
    expect(saved.status).toBe(400);
  });

  it('describes the endpoints to register, rooted at the public URL', async () => {
    await configure({ enabled: true, publicBaseUrl: 'https://od.example.com/' });
    const resp = await fetch(`${baseUrl}/api/platform/overview?origin=${encodeURIComponent('http://localhost:3000')}`);
    const overview = await resp.json() as Record<string, any>;
    expect(overview.accessAddress).toBe('https://od.example.com/api/platform/agent');
    expect(overview.accessAddressSource).toBe('configured');
    const invokeEndpoint = overview.endpoints.find((e: { id: string }) => e.id === 'invoke');
    expect(invokeEndpoint).toMatchObject({ method: 'POST', url: 'https://od.example.com/api/platform/agent/invoke' });
    expect(overview.registration).toMatchObject({
      deployMode: 'selfHosted',
      invokeUri: '/invoke',
      streamUri: '/stream',
      healthCheckUrl: '/health',
      authMethod: 'platformToken',
    });
    expect(overview.health.status).toBe('healthy');
  });
});

describe('platform agent: runs', () => {
  let token = '';
  beforeEach(async () => {
    const saved = await configure({ enabled: true });
    token = String(saved.body.issuedSecret);
  });

  it('requires the configured credential', async () => {
    const body = { threadId: 't-1', runId: 'r-1', forwardedProps: { params: { message: 'x' } } };
    expect((await invoke(body)).status).toBe(401);
    expect((await invoke(body, { authorization: 'Bearer wrong' })).status).toBe(401);
  });

  it('accepts a run, streams AG-UI events, and finishes with the deliverables', async () => {
    const auth = { authorization: `Bearer ${token}` };
    const accepted = await invoke({
      threadId: 'thread-1',
      runId: 'run-1',
      messages: [{ role: 'user', content: '做一个咖啡店落地页' }],
    }, auth);
    expect(accepted.status).toBe(200);
    expect(await accepted.json()).toMatchObject({
      status: 'ACCEPTED',
      threadId: 'thread-1',
      runId: 'run-1',
      error: null,
    });

    const stream = await fetch(`${baseUrl}/api/platform/agent/stream?threadId=thread-1&runId=run-1`, { headers: auth });
    expect(stream.headers.get('content-type')).toContain('text/event-stream');
    const events = await readSse(stream);
    const types = events.map((e) => e.event);
    expect(types[0]).toBe('RUN_STARTED');
    expect(types).toContain('TEXT_MESSAGE_START');
    expect(types).toContain('TOOL_CALL_START');
    expect(types).toContain('TOOL_CALL_RESULT');
    expect(types.at(-1)).toBe('RUN_FINISHED');

    const outputFile = events.find((e) => e.event === 'CUSTOM' && e.data.name === 'output-file');
    const attachments = (outputFile?.data.value as { attachments: Array<Record<string, unknown>> }).attachments;
    expect(attachments.map((a) => a.path)).toEqual(['index.html', 'assets/app.css']);
    expect(attachments[0]).toMatchObject({
      name: 'index.html',
      type: 'text/html',
      render_hint: 'browser_native',
      url: `${baseUrl}/api/projects/proj-1/raw/index.html`,
    });

    const finished = events.at(-1)?.data.result as Record<string, any>;
    expect(finished).toMatchObject({ status: 'SUCCESS', agentId: 'open-design-agent', threadId: 'thread-1', runId: 'run-1' });
    expect(finished.result.reply).toContain('正在生成落地页。');
    expect(finished.result.reply).toContain('已完成。');
    expect(finished.result.reply).toContain(`${baseUrl}/projects/proj-1`);
    expect(finished.result.projectId).toBe('proj-1');

    expect(od.calls.startRun[0]).toMatchObject({
      projectId: 'proj-1',
      conversationId: 'conv-1',
      message: '做一个咖啡店落地页',
      agentId: 'claude',
    });
    expect(String(od.calls.startRun[0]?.systemPrompt)).toContain('unattended');

    const progress = await fetch(`${baseUrl}/api/platform/agent/progress?runId=run-1`, { headers: auth });
    expect(await progress.json()).toMatchObject({
      runId: 'run-1',
      status: 'succeeded',
      heartbeat: { stage: 'completed', progress: 100 },
    });

    // A late subscriber replays the whole run and gets the terminal event.
    const replay = await readSse(await fetch(
      `${baseUrl}/api/platform/agent/stream?threadId=thread-1&runId=run-1`,
      { headers: auth },
    ));
    expect(replay.map((e) => e.event).at(-1)).toBe('RUN_FINISHED');

    const tasks = await (await fetch(`${baseUrl}/api/platform/tasks`)).json() as { tasks: Array<Record<string, unknown>> };
    expect(tasks.tasks[0]).toMatchObject({ runId: 'run-1', status: 'succeeded', attachmentCount: 2, projectId: 'proj-1' });
  });

  it('continues a thread in the same OpenDesign project', async () => {
    const auth = { authorization: `Bearer ${token}` };
    await invoke({ threadId: 'thread-2', runId: 'run-a', forwardedProps: { params: { message: 'first' } } }, auth);
    await readSse(await fetch(`${baseUrl}/api/platform/agent/stream?threadId=thread-2&runId=run-a`, { headers: auth }));
    await invoke({ threadId: 'thread-2', runId: 'run-b', forwardedProps: { params: { message: 'second' } } }, auth);
    await readSse(await fetch(`${baseUrl}/api/platform/agent/stream?threadId=thread-2&runId=run-b`, { headers: auth }));
    expect(od.calls.createProject).toHaveLength(1);
    expect(od.calls.startRun.map((call) => call.projectId)).toEqual(['proj-1', 'proj-1']);
  });

  it('starts a fresh project when the bound one is gone', async () => {
    const auth = { authorization: `Bearer ${token}` };
    await invoke({ threadId: 'thread-3', runId: 'run-x', forwardedProps: { params: { message: 'first' } } }, auth);
    await readSse(await fetch(`${baseUrl}/api/platform/agent/stream?threadId=thread-3&runId=run-x`, { headers: auth }));
    const originalStart = od.startRun.bind(od);
    let failed = false;
    od.startRun = async (input) => {
      if (!failed && input.projectId === 'proj-1') {
        failed = true;
        throw new OdClientError(404, 'PROJECT_NOT_FOUND', 'gone');
      }
      return originalStart(input);
    };
    await invoke({ threadId: 'thread-3', runId: 'run-y', forwardedProps: { params: { message: 'again' } } }, auth);
    const events = await readSse(await fetch(`${baseUrl}/api/platform/agent/stream?threadId=thread-3&runId=run-y`, { headers: auth }));
    expect(events.at(-1)?.event).toBe('RUN_FINISHED');
    expect(od.calls.createProject).toHaveLength(2);
  });

  it('rejects a duplicate run id and a busy thread', async () => {
    script = () => 'block';
    const auth = { authorization: `Bearer ${token}` };
    const body = { threadId: 'thread-4', runId: 'run-dup', forwardedProps: { params: { message: 'x' } } };
    expect((await invoke(body, auth)).status).toBe(200);
    const duplicate = await invoke(body, auth);
    expect(duplicate.status).toBe(409);
    expect(await duplicate.json()).toMatchObject({ error: { code: 'DUPLICATE_RUN_ID' } });
    const busy = await invoke({ ...body, runId: 'run-other' }, auth);
    expect(busy.status).toBe(409);
    expect(await busy.json()).toMatchObject({ error: { code: 'THREAD_BUSY' } });
  });

  it('cancels a running run and ends its stream with RUN_ERROR', async () => {
    script = () => 'block';
    const auth = { authorization: `Bearer ${token}` };
    await invoke({ threadId: 'thread-5', runId: 'run-c', forwardedProps: { params: { message: 'x' } } }, auth);
    const streamPromise = fetch(`${baseUrl}/api/platform/agent/stream?threadId=thread-5&runId=run-c`, { headers: auth })
      .then(readSse);
    await new Promise((resolve) => setTimeout(resolve, 50));
    const cancel = await fetch(`${baseUrl}/api/platform/agent/cancel`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...auth },
      body: JSON.stringify({ runId: 'run-c' }),
    });
    expect(await cancel.json()).toEqual({ runId: 'run-c', status: 'CANCELLED' });
    const events = await streamPromise;
    expect(events.at(-1)).toMatchObject({ event: 'RUN_ERROR', data: { code: 'CANCELLED' } });
    expect(od.calls.cancelRun).toEqual(['od-run-1']);
  });

  it('reports a failed OpenDesign run as RUN_ERROR with its cause', async () => {
    script = () => [
      ['error', { message: 'model quota exhausted', error: { code: 'AMR_INSUFFICIENT_BALANCE', message: 'x' } }],
      ['end', { status: 'failed', code: 1 }],
    ];
    const auth = { authorization: `Bearer ${token}` };
    await invoke({ threadId: 'thread-6', runId: 'run-f', forwardedProps: { params: { message: 'x' } } }, auth);
    const events = await readSse(await fetch(`${baseUrl}/api/platform/agent/stream?threadId=thread-6&runId=run-f`, { headers: auth }));
    expect(events.at(-1)).toMatchObject({
      event: 'RUN_ERROR',
      data: { code: 'AMR_INSUFFICIENT_BALANCE', message: 'model quota exhausted', result: { status: 'FAILURE' } },
    });
  });

  it('refuses work when no OpenDesign agent is available', async () => {
    executorAvailable = false;
    await configure({ executorAgentId: 'codex' }); // busts the executor cache
    const resp = await invoke({ threadId: 't-7', runId: 'r-7', forwardedProps: { params: { message: 'x' } } }, {
      authorization: `Bearer ${token}`,
    });
    expect(resp.status).toBe(503);
    expect(await resp.json()).toMatchObject({ error: { code: 'AGENT_UNAVAILABLE' } });
  });

  it('serves capabilities and a self-test over its own endpoints', async () => {
    const caps = await (await fetch(`${baseUrl}/api/platform/agent/capabilities`)).json() as Record<string, any>;
    expect(caps.agentId).toBe('open-design-agent');
    expect(caps.capabilities.monitoring.report_method).toBe('polling');
    const selfTest = await (await fetch(`${baseUrl}/api/platform/self-test`, { method: 'POST' })).json() as Record<string, any>;
    expect(selfTest.checks.map((c: { id: string; ok: boolean }) => [c.id, c.ok])).toEqual([
      ['health', true],
      ['capabilities', true],
      ['auth', true],
    ]);
    expect(selfTest.ok).toBe(true);
    expect(selfTest.checks[0]).toMatchObject({ healthStatus: 'healthy' });
    expect(selfTest.checks[2]).toMatchObject({ credentialRequired: true, anonymousStatus: 401, authorizedStatus: 404 });
  });
});
