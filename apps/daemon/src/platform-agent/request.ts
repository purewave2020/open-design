// Inbound request handling for the AIMIX platform Agent endpoints: RunRequest
// validation, the prompt OpenDesign receives, and the inbound credential check.
//
// Pure apart from `node:crypto`; no daemon state is read here.

import { createHash, timingSafeEqual } from 'node:crypto';
import type {
  AimixInputAttachment,
  AimixMessage,
  PlatformAgentConfig,
} from '@open-design/contracts';

export interface ParsedRunRequest {
  threadId: string;
  runId: string;
  /** What the user asked, as the platform sent it. */
  userText: string;
  /** The message OpenDesign runs: user text plus answers and reference files. */
  prompt: string;
  /** `forwardedProps.timeoutPerTask`, in seconds, when present. */
  timeoutSeconds: number | null;
  /** http(s) progress callback, when present. */
  callbackUrl: string | null;
  /** Headers to replay on callbacks to the platform. */
  contextHeaders: Record<string, string>;
  interactionId: string | null;
}

export type ParseRunRequestResult =
  | { ok: true; value: ParsedRunRequest }
  | { ok: false; code: string; message: string };

// Thread and run ids are opaque platform identifiers (UUIDs, snowflakes as
// strings, prefixed ids). Bound them and keep them printable so they are safe
// in logs, URLs and SSE frames.
const ID_RE = /^[A-Za-z0-9][A-Za-z0-9._:@-]{0,199}$/u;
const MAX_PROMPT_CHARS = 100_000;
const HEADER_NAME_RE = /^[A-Za-z0-9!#$%&'*+.^_`|~-]{1,64}$/u;
const FORBIDDEN_REPLAY_HEADERS = new Set([
  'host',
  'connection',
  'content-length',
  'content-type',
  'transfer-encoding',
  'keep-alive',
  'upgrade',
  'te',
  'trailer',
  'proxy-authorization',
  'proxy-connection',
]);

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

export function isValidPlatformId(value: unknown): value is string {
  return typeof value === 'string' && ID_RE.test(value);
}

/** Text of one AG-UI message: a string, or the text parts of a content array. */
export function messageText(message: AimixMessage | undefined): string {
  if (!message) return '';
  const { content } = message;
  if (typeof content === 'string') return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === 'string') return part;
        if (isRecord(part) && typeof part.text === 'string') return part.text;
        return '';
      })
      .filter((text) => text.length > 0)
      .join('\n');
  }
  if (isRecord(content) && typeof content.text === 'string') return content.text;
  return '';
}

function lastUserMessageText(messages: unknown): string {
  if (!Array.isArray(messages)) return '';
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (!isRecord(message) || message.role !== 'user') continue;
    const text = messageText(message as AimixMessage).trim();
    if (text) return text;
  }
  return '';
}

function attachmentLines(attachments: unknown): string[] {
  if (!Array.isArray(attachments)) return [];
  const lines: string[] = [];
  for (const entry of attachments.slice(0, 20)) {
    if (!isRecord(entry)) continue;
    const attachment = entry as AimixInputAttachment;
    const url = typeof attachment.url === 'string' ? attachment.url.trim() : '';
    if (!/^https?:\/\//iu.test(url)) continue;
    const name = typeof attachment.name === 'string' && attachment.name.trim()
      ? attachment.name.trim()
      : url;
    lines.push(`- ${name}: ${url}`);
  }
  return lines;
}

function sanitizeContextHeaders(value: unknown): Record<string, string> {
  if (!isRecord(value)) return {};
  const out: Record<string, string> = {};
  let count = 0;
  for (const [name, raw] of Object.entries(value)) {
    if (count >= 32) break;
    if (!HEADER_NAME_RE.test(name)) continue;
    if (FORBIDDEN_REPLAY_HEADERS.has(name.toLowerCase())) continue;
    if (typeof raw !== 'string' && typeof raw !== 'number') continue;
    const headerValue = String(raw);
    if (headerValue.length > 4096 || /[\r\n]/u.test(headerValue)) continue;
    out[name] = headerValue;
    count += 1;
  }
  return out;
}

function httpUrlOrNull(value: unknown): string | null {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const parsed = new URL(value.trim());
    return parsed.protocol === 'http:' || parsed.protocol === 'https:' ? parsed.toString() : null;
  } catch {
    return null;
  }
}

/**
 * Validate an AG-UI RunRequest and derive the prompt OpenDesign runs.
 *
 * The user's words come from `forwardedProps.params.message` and fall back to
 * the newest `user` message, matching the SDK's own extraction order.
 */
export function parseRunRequest(body: unknown): ParseRunRequestResult {
  if (!isRecord(body)) {
    return { ok: false, code: 'INVALID_REQUEST', message: 'request body must be a JSON object' };
  }
  if (!isValidPlatformId(body.threadId)) {
    return { ok: false, code: 'INVALID_REQUEST', message: 'threadId is required' };
  }
  if (!isValidPlatformId(body.runId)) {
    return { ok: false, code: 'INVALID_REQUEST', message: 'runId is required' };
  }
  const forwarded = isRecord(body.forwardedProps) ? body.forwardedProps : {};
  const params = isRecord(forwarded.params) ? forwarded.params : {};

  let timeoutSeconds: number | null = null;
  if (forwarded.timeoutPerTask !== undefined && forwarded.timeoutPerTask !== null) {
    const timeout = Number(forwarded.timeoutPerTask);
    if (!Number.isFinite(timeout) || timeout <= 0) {
      return { ok: false, code: 'INVALID_REQUEST', message: 'forwardedProps.timeoutPerTask must be a positive number of seconds' };
    }
    timeoutSeconds = Math.min(timeout, 24 * 3600);
  }

  const paramMessage = typeof params.message === 'string' ? params.message.trim() : '';
  const userText = paramMessage || lastUserMessageText(body.messages);
  if (!userText) {
    return {
      ok: false,
      code: 'MESSAGE_REQUIRED',
      message: 'forwardedProps.params.message or a user message is required',
    };
  }

  const sections = [userText];
  const answer = typeof params.answer === 'string' ? params.answer.trim() : '';
  if (answer) sections.push(`补充回答：${answer}`);
  const references = attachmentLines(forwarded.attachments);
  if (references.length > 0) sections.push(`参考附件：\n${references.join('\n')}`);
  const prompt = sections.join('\n\n').slice(0, MAX_PROMPT_CHARS);

  return {
    ok: true,
    value: {
      threadId: body.threadId,
      runId: body.runId,
      userText,
      prompt,
      timeoutSeconds,
      callbackUrl: httpUrlOrNull(forwarded.callbackUrl),
      contextHeaders: sanitizeContextHeaders(forwarded.contextHeaders),
      interactionId: typeof forwarded.interactionId === 'string' && forwarded.interactionId
        ? forwarded.interactionId.slice(0, 200)
        : null,
    },
  };
}

export type InboundAuthResult =
  | { ok: true }
  | { ok: false; reason: 'missing' | 'invalid' | 'unconfigured' };

function digest(value: string): Buffer {
  return createHash('sha256').update(value, 'utf8').digest();
}

function secretMatches(presented: string, expected: string): boolean {
  return timingSafeEqual(digest(presented), digest(expected));
}

export interface InboundCredentialSource {
  header(name: string): string | undefined;
  query(name: string): unknown;
}

/**
 * Check the credential the platform presented against the configured mode.
 * Fails closed: a credential mode without a configured secret rejects every
 * request instead of silently letting them through.
 */
export function checkInboundAuth(
  config: Pick<PlatformAgentConfig, 'authMode' | 'apiKeyHeader' | 'secret'>,
  source: InboundCredentialSource,
): InboundAuthResult {
  if (config.authMode === 'none') return { ok: true };
  if (!config.secret) return { ok: false, reason: 'unconfigured' };
  if (config.authMode === 'bearer') {
    const header = source.header('authorization') ?? '';
    const match = /^Bearer\s+(.+)$/iu.exec(header.trim());
    if (!match?.[1]) return { ok: false, reason: 'missing' };
    return secretMatches(match[1].trim(), config.secret) ? { ok: true } : { ok: false, reason: 'invalid' };
  }
  const headerValue = source.header(config.apiKeyHeader);
  const queryValue = source.query(config.apiKeyHeader);
  const presented = typeof headerValue === 'string' && headerValue
    ? headerValue
    : typeof queryValue === 'string'
      ? queryValue
      : '';
  if (!presented) return { ok: false, reason: 'missing' };
  return secretMatches(presented.trim(), config.secret) ? { ok: true } : { ok: false, reason: 'invalid' };
}
