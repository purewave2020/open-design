import { describe, expect, it } from 'vitest';

import { checkInboundAuth, parseRunRequest } from '../../src/platform-agent/request.js';

describe('parseRunRequest', () => {
  it('takes the user words from forwardedProps.params.message first', () => {
    const parsed = parseRunRequest({
      threadId: 't-1',
      runId: 'r-1',
      messages: [{ id: 'm1', role: 'user', content: 'from messages' }],
      forwardedProps: { params: { message: '做一个咖啡店落地页' }, timeoutPerTask: 120 },
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.userText).toBe('做一个咖啡店落地页');
    expect(parsed.value.prompt).toBe('做一个咖啡店落地页');
    expect(parsed.value.timeoutSeconds).toBe(120);
  });

  it('falls back to the newest user message, including content-part arrays', () => {
    const parsed = parseRunRequest({
      threadId: 't-1',
      runId: 'r-2',
      messages: [
        { role: 'user', content: 'older' },
        { role: 'assistant', content: 'reply' },
        { role: 'user', content: [{ type: 'text', text: 'newest' }, { type: 'image', url: 'x' }] },
      ],
    });
    expect(parsed.ok && parsed.value.userText).toBe('newest');
  });

  it('appends a HITL answer and reference attachments to the prompt', () => {
    const parsed = parseRunRequest({
      threadId: 't-1',
      runId: 'r-3',
      forwardedProps: {
        params: { message: '改成深色', answer: '保留 logo' },
        attachments: [
          { name: 'brief.pdf', url: 'https://files.example/brief.pdf' },
          { name: 'local', url: 'C:\\temp\\x.png' },
        ],
        callbackUrl: 'https://platform.example/report',
        contextHeaders: { 'X-Tenant': 'acme', Host: 'evil', 'Bad Header': 'x' },
        interactionId: 'i-9',
      },
    });
    expect(parsed.ok).toBe(true);
    if (!parsed.ok) return;
    expect(parsed.value.prompt).toBe(
      '改成深色\n\n补充回答：保留 logo\n\n参考附件：\n- brief.pdf: https://files.example/brief.pdf',
    );
    expect(parsed.value.callbackUrl).toBe('https://platform.example/report');
    expect(parsed.value.contextHeaders).toEqual({ 'X-Tenant': 'acme' });
    expect(parsed.value.interactionId).toBe('i-9');
  });

  it.each([
    [{}, 'INVALID_REQUEST'],
    [{ threadId: 't' }, 'INVALID_REQUEST'],
    [{ threadId: 't', runId: 'bad id with spaces' }, 'INVALID_REQUEST'],
    [{ threadId: 't', runId: 'r', forwardedProps: { timeoutPerTask: 0, params: { message: 'x' } } }, 'INVALID_REQUEST'],
    [{ threadId: 't', runId: 'r', messages: [] }, 'MESSAGE_REQUIRED'],
  ])('rejects %j with %s', (body, code) => {
    const parsed = parseRunRequest(body);
    expect(parsed.ok).toBe(false);
    if (parsed.ok) return;
    expect(parsed.code).toBe(code);
  });
});

describe('checkInboundAuth', () => {
  const source = (headers: Record<string, string>, query: Record<string, string> = {}) => ({
    header: (name: string) => headers[name.toLowerCase()],
    query: (name: string) => query[name],
  });

  it('accepts anything in none mode', () => {
    expect(checkInboundAuth({ authMode: 'none', apiKeyHeader: 'X-API-Key', secret: '' }, source({}))).toEqual({ ok: true });
  });

  it('fails closed when a credential mode has no secret', () => {
    expect(checkInboundAuth({ authMode: 'bearer', apiKeyHeader: 'X-API-Key', secret: '' }, source({ authorization: 'Bearer x' })))
      .toEqual({ ok: false, reason: 'unconfigured' });
  });

  it('checks bearer tokens', () => {
    const config = { authMode: 'bearer' as const, apiKeyHeader: 'X-API-Key', secret: 'od_secret' };
    expect(checkInboundAuth(config, source({}))).toEqual({ ok: false, reason: 'missing' });
    expect(checkInboundAuth(config, source({ authorization: 'Bearer nope' }))).toEqual({ ok: false, reason: 'invalid' });
    expect(checkInboundAuth(config, source({ authorization: 'Bearer od_secret' }))).toEqual({ ok: true });
  });

  it('checks API keys in the header or the query', () => {
    const config = { authMode: 'apiKey' as const, apiKeyHeader: 'X-API-Key', secret: 'k123' };
    expect(checkInboundAuth(config, source({ 'x-api-key': 'k123' }))).toEqual({ ok: true });
    expect(checkInboundAuth(config, source({}, { 'X-API-Key': 'k123' }))).toEqual({ ok: true });
    expect(checkInboundAuth(config, source({ 'x-api-key': 'wrong' }))).toEqual({ ok: false, reason: 'invalid' });
  });
});
