import { describe, expect, it } from 'vitest';

import { createLoopbackOdClient, OdClientError, parseSseFrames } from '../../src/platform-agent/od-client.js';

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });
}

function sse(text: string) {
  return new Response(new ReadableStream({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(text));
      controller.close();
    },
  }), { status: 200, headers: { 'content-type': 'text/event-stream' } });
}

describe('parseSseFrames', () => {
  it('splits complete frames, keeps the tail, and skips comments', () => {
    const { frames, rest } = parseSseFrames(': keepalive\n\nid: 3\nevent: agent\ndata: {"a":1}\n\nevent: end\ndata: {"st');
    expect(frames).toEqual([{ event: 'agent', data: '{"a":1}', id: 3 }]);
    expect(rest).toBe('event: end\ndata: {"st');
  });
});

describe('createLoopbackOdClient', () => {
  it('mints the project id and asks for an automated (no discovery brief) project', async () => {
    const calls: Array<{ url: string; init?: RequestInit }> = [];
    const client = createLoopbackOdClient({
      baseUrl: () => 'http://127.0.0.1:1/',
      authorization: () => 'Bearer daemon-token',
      fetchImpl: (async (url: string, init?: RequestInit) => {
        calls.push({ url, ...(init ? { init } : {}) });
        return json({ project: { id: 'p-1' }, conversationId: 'c-1' });
      }) as typeof fetch,
    });
    expect(await client.createProject({ name: 'x' })).toEqual({ projectId: 'p-1', conversationId: 'c-1' });
    expect(calls[0]?.url).toBe('http://127.0.0.1:1/api/projects');
    const body = JSON.parse(String(calls[0]?.init?.body));
    expect(body.id).toMatch(/^[0-9a-f-]{36}$/u);
    expect(body).toMatchObject({ name: 'x', skipDiscoveryBrief: true });
    expect((calls[0]?.init?.headers as Record<string, string>).authorization).toBe('Bearer daemon-token');
  });

  it('surfaces daemon errors with their code', async () => {
    const client = createLoopbackOdClient({
      baseUrl: () => 'http://d',
      fetchImpl: (async () => json({ error: { code: 'PROJECT_NOT_FOUND', message: 'gone' } }, 404)) as typeof fetch,
    });
    await expect(client.startRun({
      projectId: 'p', conversationId: 'c', message: 'm', systemPrompt: 's', agentId: null, clientRequestId: 'r',
    })).rejects.toMatchObject({ status: 404, code: 'PROJECT_NOT_FOUND' } satisfies Partial<OdClientError>);
  });

  it('follows a run to its end frame and resumes after a dropped stream', async () => {
    const seen: string[] = [];
    let streamCalls = 0;
    const lastEventIds: Array<string | null> = [];
    const client = createLoopbackOdClient({
      baseUrl: () => 'http://d',
      sleep: async () => undefined,
      fetchImpl: (async (url: string, init?: RequestInit) => {
        if (url.endsWith('/events')) {
          streamCalls += 1;
          lastEventIds.push((init?.headers as Record<string, string>)['last-event-id'] ?? null);
          return streamCalls === 1
            ? sse('id: 1\nevent: start\ndata: {}\n\n')
            : sse('id: 2\nevent: agent\ndata: {"type":"text_delta","delta":"hi"}\n\nid: 3\nevent: end\ndata: {"status":"succeeded"}\n\n');
        }
        return json({ status: 'running' });
      }) as typeof fetch,
    });
    await client.followRun('run-1', (event) => seen.push(event), new AbortController().signal);
    expect(seen).toEqual(['start', 'agent', 'end']);
    expect(lastEventIds).toEqual([null, '1']);
  });

  it('synthesizes the end frame from the run status when the stream cannot reach it', async () => {
    const seen: Array<[string, unknown]> = [];
    const client = createLoopbackOdClient({
      baseUrl: () => 'http://d',
      sleep: async () => undefined,
      fetchImpl: (async (url: string) => (url.endsWith('/events')
        ? sse('id: 1\nevent: start\ndata: {}\n\n')
        : json({ status: 'failed', artifactPaths: [] }))) as typeof fetch,
    });
    await client.followRun('run-2', (event, data) => seen.push([event, data]), new AbortController().signal);
    expect(seen.at(-1)).toEqual(['end', { status: 'failed', artifactPaths: [] }]);
  });
});
