// OpenDesign run SSE (`/api/runs/:id/events`) -> AIMIX AG-UI events.
//
// One translator serves one platform run, which may span several physical
// OpenDesign runs (an OD Next task continues in a fresh run). The assistant
// text therefore streams into ONE AG-UI text message for the whole platform
// run, so the platform chat shows a single bubble; tool calls hang off it.
//
// Pure: no I/O, clock and id factories are injected.

import { randomUUID } from 'node:crypto';
import type { AimixAguiEvent, AimixAguiEventType } from '@open-design/contracts';

export interface OdRunFailure {
  code: string;
  message: string;
}

export interface OdEndInfo {
  status: 'succeeded' | 'failed' | 'canceled';
  /** Project-relative files this physical run created or modified. */
  artifactPaths: string[];
  /** The next physical run of the same logical task, when the task continues. */
  continuationRunId: string | null;
}

export interface TranslatorOptions {
  threadId: string;
  runId: string;
  now?: () => number;
  newId?: () => string;
}

const TOOL_ARG_STRING_LIMIT = 300;
const TOOL_ARG_KEY_LIMIT = 12;
const TOOL_RESULT_LIMIT = 2000;

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function truncate(value: string, limit: number): string {
  return value.length > limit ? `${value.slice(0, limit)}…` : value;
}

/**
 * A compact view of a tool call's arguments. File writes carry whole files in
 * their arguments; the platform timeline only needs to know which file.
 */
export function summarizeToolInput(input: unknown): unknown {
  if (typeof input === 'string') return truncate(input, TOOL_ARG_STRING_LIMIT);
  if (!isRecord(input)) return input === undefined ? null : typeof input === 'number' || typeof input === 'boolean' ? input : null;
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(input).slice(0, TOOL_ARG_KEY_LIMIT)) {
    if (typeof value === 'string') out[key] = truncate(value, TOOL_ARG_STRING_LIMIT);
    else if (typeof value === 'number' || typeof value === 'boolean' || value === null) out[key] = value;
    else out[key] = Array.isArray(value) ? `[${value.length} items]` : '{…}';
  }
  return out;
}

function stringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.filter((entry): entry is string => typeof entry === 'string' && entry.length > 0);
}

/** Read the terminal `end` frame of one physical OpenDesign run. */
export function parseOdEnd(data: unknown, currentOdRunId: string): OdEndInfo {
  const record = isRecord(data) ? data : {};
  let status: OdEndInfo['status'];
  if (record.status === 'succeeded' || record.status === 'failed' || record.status === 'canceled') {
    status = record.status;
  } else {
    status = record.code === 0 ? 'succeeded' : 'failed';
  }
  let continuationRunId: string | null = null;
  const task = isRecord(record.strategyTask) ? record.strategyTask : null;
  if (task && task.terminal !== true) {
    const candidate = task.activeRunId !== currentOdRunId ? task.activeRunId : task.nextRunId;
    if (typeof candidate === 'string' && candidate.length > 0 && candidate !== currentOdRunId) {
      continuationRunId = candidate;
    }
  }
  return { status, artifactPaths: stringArray(record.artifactPaths), continuationRunId };
}

export class OdEventTranslator {
  private readonly threadId: string;
  private readonly runId: string;
  private readonly now: () => number;
  private readonly newId: () => string;
  private textMessageId: string | null = null;
  private reasoningMessageId: string | null = null;
  private reply = '';
  private separatorPending = false;
  private readonly producedPaths: string[] = [];
  private focusOpen: string | null = null;
  private focusShow: string[] | null = null;
  private failure: OdRunFailure | null = null;
  private activity = 0;
  private executor: { agentId: string | null; model: string | null } = { agentId: null, model: null };

  constructor(options: TranslatorOptions) {
    this.threadId = options.threadId;
    this.runId = options.runId;
    this.now = options.now ?? Date.now;
    this.newId = options.newId ?? randomUUID;
  }

  /** Accumulated assistant text: the chat bubble body. */
  get replyText(): string {
    return this.reply.trim();
  }

  /** Meaningful agent activity so far (text, tools, files); drives progress. */
  get activityCount(): number {
    return this.activity;
  }

  /** The last error the OpenDesign run reported. */
  get lastFailure(): OdRunFailure | null {
    return this.failure;
  }

  get executorInfo(): { agentId: string | null; model: string | null } {
    return this.executor;
  }

  /**
   * Files to hand back, most relevant first: the file the agent asked to open,
   * then the files it flagged for display (or, when it flagged none, every file
   * the run produced).
   */
  deliverablePaths(): string[] {
    const ordered: string[] = [];
    const add = (entry: string | null | undefined) => {
      if (entry && !ordered.includes(entry)) ordered.push(entry);
    };
    add(this.focusOpen);
    if (this.focusShow && this.focusShow.length > 0) this.focusShow.forEach(add);
    else this.producedPaths.forEach(add);
    return ordered;
  }

  /** Record files a physical run reported in its terminal frame. */
  addProducedPaths(paths: readonly string[]): void {
    for (const entry of paths) {
      if (!this.producedPaths.includes(entry)) this.producedPaths.push(entry);
    }
  }

  event(type: AimixAguiEventType, fields: Record<string, unknown> = {}): AimixAguiEvent {
    return {
      ...fields,
      type,
      timestamp: this.now(),
      threadId: this.threadId,
      runId: this.runId,
    };
  }

  /** Convert one OpenDesign SSE frame into AG-UI events. */
  push(event: string, data: unknown): AimixAguiEvent[] {
    switch (event) {
      case 'agent':
        return isRecord(data) ? this.agentPayload(data) : [];
      case 'start': {
        if (isRecord(data)) {
          this.executor = {
            agentId: typeof data.agentId === 'string' ? data.agentId : this.executor.agentId,
            model: typeof data.model === 'string' ? data.model : this.executor.model,
          };
        }
        return [];
      }
      case 'error': {
        if (isRecord(data)) {
          const nested = isRecord(data.error) ? data.error : null;
          const message = typeof data.message === 'string' && data.message
            ? data.message
            : typeof nested?.message === 'string' ? nested.message : 'OpenDesign run failed';
          const code = typeof nested?.code === 'string' ? nested.code : 'AGENT_EXECUTION_FAILED';
          this.failure = { code, message };
        }
        return [];
      }
      default:
        return [];
    }
  }

  /** Append host-authored text (a closing link, a fallback reply) to the bubble. */
  appendText(text: string): AimixAguiEvent[] {
    if (!text) return [];
    const out = this.endReasoning();
    const messageId = this.ensureTextMessage(out);
    this.reply += text;
    out.push(this.event('TEXT_MESSAGE_CONTENT', { messageId, delta: text }));
    return out;
  }

  /** Close any open text or reasoning message (call before the run's terminal event). */
  closeOpenMessages(): AimixAguiEvent[] {
    const out = this.endReasoning();
    if (this.textMessageId) {
      out.push(this.event('TEXT_MESSAGE_END', { messageId: this.textMessageId }));
      this.textMessageId = null;
    }
    return out;
  }

  private endReasoning(): AimixAguiEvent[] {
    if (!this.reasoningMessageId) return [];
    const out = [this.event('REASONING_MESSAGE_END', { messageId: this.reasoningMessageId })];
    this.reasoningMessageId = null;
    return out;
  }

  private ensureTextMessage(out: AimixAguiEvent[]): string {
    if (!this.textMessageId) {
      this.textMessageId = `${this.runId}:assistant`;
      out.push(this.event('TEXT_MESSAGE_START', { messageId: this.textMessageId, role: 'assistant' }));
    }
    return this.textMessageId;
  }

  private agentPayload(payload: Record<string, unknown>): AimixAguiEvent[] {
    const out: AimixAguiEvent[] = [];
    switch (payload.type) {
      case 'text_delta': {
        const delta = typeof payload.delta === 'string' ? payload.delta : '';
        if (!delta) return out;
        out.push(...this.endReasoning());
        const messageId = this.ensureTextMessage(out);
        let chunk = delta;
        if (this.separatorPending) {
          this.separatorPending = false;
          if (this.reply && !/\n\s*$/u.test(this.reply)) chunk = `\n\n${delta.replace(/^\s+/u, '')}`;
        }
        this.reply += chunk;
        this.activity += 1;
        out.push(this.event('TEXT_MESSAGE_CONTENT', { messageId, delta: chunk }));
        return out;
      }
      case 'thinking_start':
        return out;
      case 'thinking_delta': {
        const delta = typeof payload.delta === 'string' ? payload.delta : '';
        if (!delta) return out;
        if (!this.reasoningMessageId) {
          this.reasoningMessageId = `${this.runId}:reasoning:${this.newId()}`;
          out.push(this.event('REASONING_MESSAGE_START', { messageId: this.reasoningMessageId, role: 'assistant' }));
        }
        out.push(this.event('REASONING_MESSAGE_CONTENT', { messageId: this.reasoningMessageId, delta }));
        return out;
      }
      case 'tool_use': {
        const toolCallId = typeof payload.id === 'string' && payload.id ? payload.id : this.newId();
        const toolCallName = typeof payload.name === 'string' && payload.name ? payload.name : 'tool';
        out.push(...this.endReasoning());
        const parentMessageId = this.ensureTextMessage(out);
        if (this.reply) this.separatorPending = true;
        this.activity += 2;
        out.push(this.event('TOOL_CALL_START', { toolCallId, toolCallName, parentMessageId }));
        out.push(this.event('TOOL_CALL_ARGS', {
          toolCallId,
          delta: JSON.stringify(summarizeToolInput(payload.input)),
        }));
        out.push(this.event('TOOL_CALL_END', { toolCallId }));
        return out;
      }
      case 'tool_result': {
        const toolCallId = typeof payload.toolUseId === 'string' ? payload.toolUseId : '';
        if (!toolCallId) return out;
        const content = typeof payload.content === 'string' ? payload.content : '';
        this.activity += 1;
        out.push(this.event('TOOL_CALL_RESULT', {
          messageId: `${toolCallId}:result`,
          toolCallId,
          role: 'tool',
          content: truncate(content, TOOL_RESULT_LIMIT),
          ...(payload.isError === true ? { isError: true } : {}),
        }));
        return out;
      }
      case 'artifact': {
        const name = typeof payload.name === 'string' ? payload.name : '';
        const filePath = typeof payload.path === 'string' && payload.path ? payload.path : null;
        if (filePath && !this.producedPaths.includes(filePath)) this.producedPaths.push(filePath);
        this.activity += 3;
        out.push(this.event('CUSTOM', {
          name: 'artifact_created',
          value: { name: name || filePath || 'artifact', ...(filePath ? { path: filePath } : {}) },
        }));
        return out;
      }
      case 'live_artifact': {
        if (payload.action !== 'created') return out;
        this.activity += 3;
        out.push(this.event('CUSTOM', {
          name: 'artifact_created',
          value: {
            name: typeof payload.title === 'string' ? payload.title : 'live artifact',
            artifactId: payload.artifactId,
            kind: 'live',
          },
        }));
        return out;
      }
      case 'artifact_focus': {
        if (typeof payload.open === 'string' && payload.open) this.focusOpen = payload.open;
        const show = stringArray(payload.show);
        if (show.length > 0) this.focusShow = show;
        return out;
      }
      default:
        return out;
    }
  }
}
