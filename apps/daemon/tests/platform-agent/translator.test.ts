import { describe, expect, it } from 'vitest';

import { OdEventTranslator, parseOdEnd, summarizeToolInput } from '../../src/platform-agent/translator.js';

function translator() {
  let n = 0;
  return new OdEventTranslator({ threadId: 't-1', runId: 'r-1', now: () => 1000, newId: () => `id-${++n}` });
}

describe('OdEventTranslator', () => {
  it('streams assistant text into one AG-UI text message', () => {
    const tr = translator();
    const first = tr.push('agent', { type: 'text_delta', delta: 'Hello' });
    expect(first.map((e) => e.type)).toEqual(['TEXT_MESSAGE_START', 'TEXT_MESSAGE_CONTENT']);
    expect(first[1]).toMatchObject({ messageId: 'r-1:assistant', delta: 'Hello', threadId: 't-1', runId: 'r-1' });
    const second = tr.push('agent', { type: 'text_delta', delta: ' world' });
    expect(second.map((e) => e.type)).toEqual(['TEXT_MESSAGE_CONTENT']);
    expect(tr.replyText).toBe('Hello world');
    expect(tr.closeOpenMessages().map((e) => e.type)).toEqual(['TEXT_MESSAGE_END']);
    expect(tr.closeOpenMessages()).toEqual([]);
  });

  it('closes reasoning before text and skips withheld (empty) thinking', () => {
    const tr = translator();
    expect(tr.push('agent', { type: 'thinking_delta', delta: '' })).toEqual([]);
    const thinking = tr.push('agent', { type: 'thinking_delta', delta: 'plan' });
    expect(thinking.map((e) => e.type)).toEqual(['REASONING_MESSAGE_START', 'REASONING_MESSAGE_CONTENT']);
    const text = tr.push('agent', { type: 'text_delta', delta: 'Done' });
    expect(text.map((e) => e.type)).toEqual(['REASONING_MESSAGE_END', 'TEXT_MESSAGE_START', 'TEXT_MESSAGE_CONTENT']);
  });

  it('maps tool calls with compact arguments and separates text around them', () => {
    const tr = translator();
    tr.push('agent', { type: 'text_delta', delta: 'Writing the page.' });
    const tool = tr.push('agent', {
      type: 'tool_use',
      id: 'tool-1',
      name: 'Write',
      input: { file_path: 'index.html', content: 'x'.repeat(5000) },
    });
    expect(tool.map((e) => e.type)).toEqual(['TOOL_CALL_START', 'TOOL_CALL_ARGS', 'TOOL_CALL_END']);
    expect(tool[0]).toMatchObject({ toolCallId: 'tool-1', toolCallName: 'Write', parentMessageId: 'r-1:assistant' });
    const args = JSON.parse(String(tool[1]?.delta));
    expect(args.file_path).toBe('index.html');
    expect(String(args.content).length).toBeLessThan(400);
    const result = tr.push('agent', { type: 'tool_result', toolUseId: 'tool-1', content: 'ok' });
    expect(result[0]).toMatchObject({ type: 'TOOL_CALL_RESULT', toolCallId: 'tool-1', content: 'ok', role: 'tool' });
    const after = tr.push('agent', { type: 'text_delta', delta: 'All set.' });
    expect(after[0]).toMatchObject({ type: 'TEXT_MESSAGE_CONTENT', delta: '\n\nAll set.' });
    expect(tr.replyText).toBe('Writing the page.\n\nAll set.');
  });

  it('collects deliverables: the focused file first, then the flagged ones', () => {
    const tr = translator();
    const created = tr.push('agent', { type: 'artifact', source: 'plain-stream', name: 'Landing', path: 'index.html' });
    expect(created[0]).toMatchObject({ type: 'CUSTOM', name: 'artifact_created', value: { name: 'Landing', path: 'index.html' } });
    tr.addProducedPaths(['styles.css', 'index.html']);
    expect(tr.deliverablePaths()).toEqual(['index.html', 'styles.css']);
    tr.push('agent', { type: 'artifact_focus', open: 'deck.html', show: ['deck.html', 'notes.md'] });
    expect(tr.deliverablePaths()).toEqual(['deck.html', 'notes.md']);
  });

  it('remembers the run error', () => {
    const tr = translator();
    tr.push('error', { message: 'boom', error: { code: 'AGENT_UNAVAILABLE', message: 'no agent' } });
    expect(tr.lastFailure).toEqual({ code: 'AGENT_UNAVAILABLE', message: 'boom' });
  });

  it('appends host text into the same message', () => {
    const tr = translator();
    const events = tr.appendText('done');
    expect(events.map((e) => e.type)).toEqual(['TEXT_MESSAGE_START', 'TEXT_MESSAGE_CONTENT']);
    expect(tr.replyText).toBe('done');
  });
});

describe('parseOdEnd', () => {
  it('reads status and artifact paths', () => {
    expect(parseOdEnd({ status: 'succeeded', artifactPaths: ['a.html', 3] }, 'od-1')).toEqual({
      status: 'succeeded',
      artifactPaths: ['a.html'],
      continuationRunId: null,
    });
    expect(parseOdEnd({ code: 1 }, 'od-1').status).toBe('failed');
  });

  it('follows a non-terminal strategy task into its next run', () => {
    expect(parseOdEnd({
      status: 'succeeded',
      strategyTask: { terminal: false, activeRunId: 'od-1', nextRunId: 'od-2' },
    }, 'od-1').continuationRunId).toBe('od-2');
    expect(parseOdEnd({
      status: 'succeeded',
      strategyTask: { terminal: true, nextRunId: 'od-2' },
    }, 'od-1').continuationRunId).toBeNull();
  });
});

describe('summarizeToolInput', () => {
  it('keeps scalars and summarizes nested values', () => {
    expect(summarizeToolInput({ command: 'ls', n: 2, list: [1, 2], obj: { a: 1 } })).toEqual({
      command: 'ls',
      n: 2,
      list: '[2 items]',
      obj: '{…}',
    });
    expect(summarizeToolInput(undefined)).toBeNull();
  });
});
