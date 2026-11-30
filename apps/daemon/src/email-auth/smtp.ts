// Minimal SMTP client used by the email verification-code sign-in.
//
// Only what sending a one-off transactional mail needs: implicit TLS (SMTPS,
// port 465) or STARTTLS, AUTH PLAIN / LOGIN, one recipient, and a
// multipart/alternative UTF-8 body. Kept dependency-free on purpose so the
// daemon does not grow a mail library for a single code path.

import net from 'node:net';
import tls from 'node:tls';
import { randomUUID } from 'node:crypto';

export interface SmtpConfig {
  host: string;
  port: number;
  username: string;
  password: string;
  fromAddress: string;
  fromName?: string;
  /** Implicit TLS (SMTPS). Defaults to `port === 465`; other ports use STARTTLS. */
  secure?: boolean;
  timeoutMs?: number;
}

export interface SmtpMessage {
  to: string;
  subject: string;
  text: string;
  html: string;
}

export class SmtpError extends Error {
  readonly replyCode: number | undefined;
  constructor(message: string, replyCode?: number) {
    super(message);
    this.name = 'SmtpError';
    this.replyCode = replyCode;
  }
}

interface SmtpReply {
  code: number;
  /** Reply lines with the `NNN-` / `NNN ` prefix removed. */
  lines: string[];
}

const DEFAULT_TIMEOUT_MS = 20_000;

class SmtpConnection {
  private socket: net.Socket;
  private buffer = '';
  private replyLines: string[] = [];
  private replies: SmtpReply[] = [];
  private waiter: { resolve: (reply: SmtpReply) => void; reject: (error: Error) => void } | null = null;
  private failure: Error | null = null;

  constructor(socket: net.Socket, private readonly timeoutMs: number) {
    this.socket = socket;
    this.attach(socket);
  }

  private attach(socket: net.Socket) {
    socket.setEncoding('utf8');
    socket.setTimeout(this.timeoutMs, () => {
      socket.destroy(new SmtpError('SMTP connection timed out'));
    });
    socket.on('data', this.onData);
    socket.on('error', this.onError);
    socket.on('close', this.onClose);
  }

  private detach(socket: net.Socket) {
    socket.setTimeout(0);
    socket.off('data', this.onData);
    socket.off('error', this.onError);
    socket.off('close', this.onClose);
  }

  private onData = (chunk: string | Buffer) => {
    this.buffer += typeof chunk === 'string' ? chunk : chunk.toString('utf8');
    let newline = this.buffer.indexOf('\n');
    while (newline >= 0) {
      const line = this.buffer.slice(0, newline).replace(/\r$/, '');
      this.buffer = this.buffer.slice(newline + 1);
      this.onLine(line);
      newline = this.buffer.indexOf('\n');
    }
  };

  private onLine(line: string) {
    const match = /^(\d{3})([ -]?)(.*)$/.exec(line);
    if (!match) return;
    this.replyLines.push(match[3] ?? '');
    if (match[2] === '-') return;
    const reply: SmtpReply = { code: Number(match[1]), lines: this.replyLines };
    this.replyLines = [];
    if (this.waiter) {
      const { resolve } = this.waiter;
      this.waiter = null;
      resolve(reply);
    } else {
      this.replies.push(reply);
    }
  }

  private onError = (error: Error) => {
    this.fail(error instanceof SmtpError ? error : new SmtpError(`SMTP connection error: ${error.message}`));
  };

  private onClose = () => {
    this.fail(new SmtpError('SMTP connection closed unexpectedly'));
  };

  private fail(error: Error) {
    if (!this.failure) this.failure = error;
    if (this.waiter) {
      const { reject } = this.waiter;
      this.waiter = null;
      reject(this.failure);
    }
  }

  read(): Promise<SmtpReply> {
    const queued = this.replies.shift();
    if (queued) return Promise.resolve(queued);
    if (this.failure) return Promise.reject(this.failure);
    return new Promise((resolve, reject) => {
      this.waiter = { resolve, reject };
    });
  }

  async expect(step: string, codes: number[]): Promise<SmtpReply> {
    const reply = await this.read();
    if (!codes.includes(reply.code)) {
      throw new SmtpError(`SMTP ${step} rejected: ${reply.code} ${reply.lines.join(' ').trim()}`, reply.code);
    }
    return reply;
  }

  async command(step: string, line: string, codes: number[]): Promise<SmtpReply> {
    if (this.failure) throw this.failure;
    this.socket.write(`${line}\r\n`);
    return this.expect(step, codes);
  }

  write(data: string) {
    this.socket.write(data);
  }

  async upgradeToTls(host: string): Promise<void> {
    const plain = this.socket;
    this.detach(plain);
    const secured = await new Promise<tls.TLSSocket>((resolve, reject) => {
      const socket = tls.connect({ socket: plain, servername: host }, () => resolve(socket));
      socket.once('error', reject);
    });
    this.socket = secured;
    this.buffer = '';
    this.replyLines = [];
    this.replies = [];
    this.attach(secured);
  }

  close() {
    this.detach(this.socket);
    this.socket.on('error', () => {});
    this.socket.end();
    this.socket.destroy();
  }
}

function encodeHeaderWord(value: string): string {
  // Printable ASCII without characters that need quoting stays readable.
  if (/^[A-Za-z0-9 !#$%&'*+\-/=?^_`{|}~.]*$/.test(value)) return value;
  return `=?UTF-8?B?${Buffer.from(value, 'utf8').toString('base64')}?=`;
}

function base64Lines(value: string): string {
  const encoded = Buffer.from(value, 'utf8').toString('base64');
  return encoded.replace(/.{1,76}/g, '$&\r\n');
}

function assertHeaderSafe(label: string, value: string) {
  if (/[\r\n]/.test(value)) throw new SmtpError(`SMTP ${label} contains a line break`);
}

export function buildSmtpMessage(config: SmtpConfig, message: SmtpMessage, now: Date = new Date()): string {
  assertHeaderSafe('recipient', message.to);
  assertHeaderSafe('sender', config.fromAddress);
  const boundary = `od-${randomUUID()}`;
  const domain = config.fromAddress.split('@')[1] || 'localhost';
  const from = config.fromName
    ? `${encodeHeaderWord(config.fromName.replace(/[\r\n]/g, ' '))} <${config.fromAddress}>`
    : `<${config.fromAddress}>`;
  const headers = [
    `From: ${from}`,
    `To: <${message.to}>`,
    `Subject: ${encodeHeaderWord(message.subject.replace(/[\r\n]/g, ' '))}`,
    `Date: ${now.toUTCString().replace('GMT', '+0000')}`,
    `Message-ID: <${randomUUID()}@${domain}>`,
    'MIME-Version: 1.0',
    `Content-Type: multipart/alternative; boundary="${boundary}"`,
  ];
  return [
    headers.join('\r\n'),
    '',
    `--${boundary}`,
    'Content-Type: text/plain; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(message.text),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    'Content-Transfer-Encoding: base64',
    '',
    base64Lines(message.html),
    `--${boundary}--`,
    '',
  ].join('\r\n');
}

function dotStuff(data: string): string {
  return data.replace(/\r\n\./g, '\r\n..');
}

function connect(config: SmtpConfig, secure: boolean): net.Socket {
  return secure
    ? tls.connect({ host: config.host, port: config.port, servername: config.host })
    : net.connect({ host: config.host, port: config.port });
}

export async function sendSmtpMail(config: SmtpConfig, message: SmtpMessage): Promise<void> {
  const secure = config.secure ?? config.port === 465;
  const connection = new SmtpConnection(connect(config, secure), config.timeoutMs ?? DEFAULT_TIMEOUT_MS);
  try {
    await connection.expect('greeting', [220]);
    const clientName = 'open-design.local';
    let ehlo = await connection.command('EHLO', `EHLO ${clientName}`, [250]);
    if (!secure) {
      if (!ehlo.lines.some((line) => /^STARTTLS\b/i.test(line))) {
        throw new SmtpError('SMTP server does not offer STARTTLS; refusing to send credentials in clear text');
      }
      await connection.command('STARTTLS', 'STARTTLS', [220]);
      await connection.upgradeToTls(config.host);
      ehlo = await connection.command('EHLO', `EHLO ${clientName}`, [250]);
    }

    const authLine = ehlo.lines.find((line) => /^AUTH[ =]/i.test(line)) ?? '';
    const mechanisms = authLine.slice(5).toUpperCase().split(/\s+/);
    if (mechanisms.includes('PLAIN') || !mechanisms.includes('LOGIN')) {
      const token = Buffer.from(`\u0000${config.username}\u0000${config.password}`, 'utf8').toString('base64');
      await connection.command('AUTH', `AUTH PLAIN ${token}`, [235]);
    } else {
      await connection.command('AUTH', 'AUTH LOGIN', [334]);
      await connection.command('AUTH', Buffer.from(config.username, 'utf8').toString('base64'), [334]);
      await connection.command('AUTH', Buffer.from(config.password, 'utf8').toString('base64'), [235]);
    }

    await connection.command('MAIL FROM', `MAIL FROM:<${config.fromAddress}>`, [250]);
    await connection.command('RCPT TO', `RCPT TO:<${message.to}>`, [250, 251]);
    await connection.command('DATA', 'DATA', [354]);
    const body = dotStuff(`\r\n${buildSmtpMessage(config, message)}`).slice(2);
    connection.write(body.endsWith('\r\n') ? body : `${body}\r\n`);
    await connection.command('DATA', '.', [250]);
    await connection.command('QUIT', 'QUIT', [221]).catch(() => undefined);
  } finally {
    connection.close();
  }
}
