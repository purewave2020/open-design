import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type KeyboardEvent } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import {
  closeEmailLoginDialog,
  reloadAfterEmailIdentityChange,
  getEmailLoginDialogState,
  looksLikeEmail,
  requestEmailLoginCode,
  subscribeEmailLoginDialog,
  verifyEmailLoginCode,
  type RequestEmailCodeResult,
  type VerifyEmailCodeResult,
} from '../auth/email-auth';
import { notifyAmrLoginStatusChanged } from './amrLoginPolling';
import { Icon } from './Icon';
import styles from './EmailLoginDialog.module.css';

const LAST_EMAIL_KEY = 'od.emailLogin.lastEmail';

type SendError = Extract<RequestEmailCodeResult, { ok: false }>['error'];
type VerifyError = Extract<VerifyEmailCodeResult, { ok: false }>['error'];

interface Copy {
  title: string;
  subtitle: string;
  emailLabel: string;
  codeLabel: string;
  codePlaceholder: string;
  sendCode: string;
  sending: string;
  resendIn: (seconds: number) => string;
  submit: string;
  submitting: string;
  close: string;
  sentTo: (email: string, minutes: number) => string;
  sendErrors: Record<SendError, string>;
  rateLimited: (seconds: number) => string;
  verifyErrors: Record<VerifyError, string>;
  needCode: string;
}

function formatWait(seconds: number, zh: boolean): string {
  if (seconds < 90) return zh ? `${seconds} 秒` : `${seconds}s`;
  const minutes = Math.ceil(seconds / 60);
  if (minutes < 90) return zh ? `${minutes} 分钟` : `${minutes} min`;
  const hours = Math.ceil(minutes / 60);
  return zh ? `${hours} 小时` : `${hours} h`;
}

const ZH: Copy = {
  title: '登录 / 注册',
  subtitle: '使用邮箱验证码登录，未注册的邮箱验证后将自动创建账号。',
  emailLabel: '邮箱',
  codeLabel: '验证码',
  codePlaceholder: '6 位数字验证码',
  sendCode: '获取验证码',
  sending: '发送中…',
  resendIn: (seconds) => `${seconds} 秒后重发`,
  submit: '登录 / 注册',
  submitting: '验证中…',
  close: '关闭',
  sentTo: (email, minutes) => `验证码已发送至 ${email}，${minutes} 分钟内有效。没收到请检查垃圾邮件。`,
  sendErrors: {
    invalid_email: '请输入有效的邮箱地址。',
    rate_limited: '发送太频繁，请稍后再试。',
    not_configured: '邮件服务尚未配置，请联系管理员。',
    send_failed: '验证码发送失败，请稍后重试。',
    network: '网络异常，请稍后重试。',
  },
  rateLimited: (seconds) => `发送太频繁，请 ${formatWait(seconds, true)}后再试。`,
  verifyErrors: {
    invalid_email: '请输入有效的邮箱地址。',
    invalid_code: '验证码不正确，请重新输入。',
    code_expired: '验证码已过期，请重新获取。',
    too_many_attempts: '错误次数过多，请重新获取验证码。',
    network: '网络异常，请稍后重试。',
  },
  needCode: '请先获取验证码。',
};

const EN: Copy = {
  title: 'Sign in / Sign up',
  subtitle: 'Sign in with a code sent to your email. New addresses get an account automatically.',
  emailLabel: 'Email',
  codeLabel: 'Verification code',
  codePlaceholder: '6-digit code',
  sendCode: 'Send code',
  sending: 'Sending…',
  resendIn: (seconds) => `Resend in ${seconds}s`,
  submit: 'Continue',
  submitting: 'Verifying…',
  close: 'Close',
  sentTo: (email, minutes) => `Code sent to ${email}. It expires in ${minutes} minutes — check spam if it doesn't arrive.`,
  sendErrors: {
    invalid_email: 'Enter a valid email address.',
    rate_limited: 'Too many requests. Try again later.',
    not_configured: 'Email delivery is not configured. Contact the administrator.',
    send_failed: "Couldn't send the code. Try again in a moment.",
    network: 'Network error. Try again.',
  },
  rateLimited: (seconds) => `Too many requests. Try again in ${formatWait(seconds, false)}.`,
  verifyErrors: {
    invalid_email: 'Enter a valid email address.',
    invalid_code: 'That code is incorrect.',
    code_expired: 'That code has expired. Request a new one.',
    too_many_attempts: 'Too many attempts. Request a new code.',
    network: 'Network error. Try again.',
  },
  needCode: 'Request a code first.',
};

function currentCopy(): Copy {
  const lang = typeof document === 'undefined' ? '' : document.documentElement.lang.toLowerCase();
  return lang.startsWith('zh') ? ZH : EN;
}

function readLastEmail(): string {
  try {
    return window.localStorage.getItem(LAST_EMAIL_KEY) ?? '';
  } catch {
    return '';
  }
}

function rememberEmail(email: string) {
  try {
    window.localStorage.setItem(LAST_EMAIL_KEY, email);
  } catch {
    // best-effort convenience only
  }
}

// Resend cooldown survives closing and reopening the dialog.
let cooldown: { email: string; until: number } | null = null;

function cooldownSecondsFor(email: string, now: number = Date.now()): number {
  if (!cooldown || cooldown.email !== email.trim().toLowerCase()) return 0;
  return Math.max(0, Math.ceil((cooldown.until - now) / 1000));
}

export function EmailLoginDialog() {
  const copy = currentCopy();
  const [email, setEmail] = useState(readLastEmail);
  const [code, setCode] = useState('');
  const [codeSentTo, setCodeSentTo] = useState<string | null>(null);
  const [busy, setBusy] = useState<'sending' | 'verifying' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [, setTick] = useState(0);
  const emailRef = useRef<HTMLInputElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const titleId = 'email-login-dialog-title';

  const waitSeconds = cooldownSecondsFor(email);
  useEffect(() => {
    if (waitSeconds <= 0) return;
    const timer = window.setTimeout(() => setTick((value) => value + 1), 1000);
    return () => window.clearTimeout(timer);
  }, [waitSeconds]);

  useEffect(() => {
    const target = looksLikeEmail(email) ? codeRef.current : emailRef.current;
    target?.focus();
    // Focus once on open only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') closeEmailLoginDialog('cancelled');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  async function sendCode() {
    if (busy) return;
    const target = email.trim();
    if (!looksLikeEmail(target)) {
      setError(copy.sendErrors.invalid_email);
      emailRef.current?.focus();
      return;
    }
    if (cooldownSecondsFor(target) > 0) return;
    setBusy('sending');
    setError(null);
    setInfo(null);
    const result = await requestEmailLoginCode(target);
    setBusy(null);
    if (result.ok) {
      cooldown = { email: target.toLowerCase(), until: Date.now() + result.cooldownSeconds * 1000 };
      setCodeSentTo(target.toLowerCase());
      setInfo(copy.sentTo(target, Math.round(result.expiresInSeconds / 60)));
      rememberEmail(target);
      codeRef.current?.focus();
      return;
    }
    if (result.error === 'rate_limited' && result.retryAfterSeconds) {
      if (result.retryAfterSeconds <= 60) {
        cooldown = { email: target.toLowerCase(), until: Date.now() + result.retryAfterSeconds * 1000 };
      }
      setError(copy.rateLimited(result.retryAfterSeconds));
    } else {
      setError(copy.sendErrors[result.error]);
    }
  }

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if (busy) return;
    const target = email.trim();
    if (!looksLikeEmail(target)) {
      setError(copy.verifyErrors.invalid_email);
      emailRef.current?.focus();
      return;
    }
    const digits = code.replace(/\s+/g, '');
    if (!/^\d{6}$/.test(digits)) {
      setError(codeSentTo ? copy.verifyErrors.invalid_code : copy.needCode);
      codeRef.current?.focus();
      return;
    }
    setBusy('verifying');
    setError(null);
    const result = await verifyEmailLoginCode(target, digits);
    setBusy(null);
    if (!result.ok) {
      setError(copy.verifyErrors[result.error]);
      if (result.error === 'code_expired' || result.error === 'too_many_attempts') {
        cooldown = null;
        setCode('');
      }
      codeRef.current?.select();
      return;
    }
    rememberEmail(result.user.email);
    cooldown = null;
    closeEmailLoginDialog('signed-in');
    notifyAmrLoginStatusChanged();
    // The signed-in user sees only their own projects from here on.
    reloadAfterEmailIdentityChange();
  }

  function onEmailKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    if (codeSentTo === email.trim().toLowerCase() && cooldownSecondsFor(email) > 0) codeRef.current?.focus();
    else void sendCode();
  }

  const sendLabel = busy === 'sending'
    ? copy.sending
    : waitSeconds > 0
      ? copy.resendIn(waitSeconds)
      : copy.sendCode;

  return (
    <div
      className={styles.backdrop}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeEmailLoginDialog('cancelled');
      }}
    >
      <form
        className={styles.dialog}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="email-login-dialog"
        onSubmit={(event) => void submit(event)}
        noValidate
      >
        <button
          type="button"
          className={styles.close}
          aria-label={copy.close}
          onClick={() => closeEmailLoginDialog('cancelled')}
        >
          <Icon name="close" size={16} />
        </button>
        <div className={styles.header}>
          <span className={styles.badge} aria-hidden>
            <Icon name="mail" size={18} />
          </span>
          <h2 id={titleId} className={styles.title}>{copy.title}</h2>
          <p className={styles.subtitle}>{copy.subtitle}</p>
        </div>

        <label className={styles.field}>
          <span className={styles.label}>{copy.emailLabel}</span>
          <input
            ref={emailRef}
            className={styles.input}
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="name@example.com"
            value={email}
            maxLength={254}
            disabled={busy === 'verifying'}
            onChange={(event) => {
              setEmail(event.target.value);
              setError(null);
            }}
            onKeyDown={onEmailKeyDown}
            data-testid="email-login-email"
          />
        </label>

        <label className={styles.field}>
          <span className={styles.label}>{copy.codeLabel}</span>
          <span className={styles.codeRow}>
            <input
              ref={codeRef}
              className={`${styles.input} ${styles.codeInput}`}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              placeholder={copy.codePlaceholder}
              value={code}
              maxLength={6}
              disabled={busy === 'verifying'}
              onChange={(event) => {
                setCode(event.target.value.replace(/\D+/g, '').slice(0, 6));
                setError(null);
              }}
              data-testid="email-login-code"
            />
            <button
              type="button"
              className={styles.sendButton}
              disabled={busy !== null || waitSeconds > 0}
              onClick={() => void sendCode()}
              data-testid="email-login-send"
            >
              {busy === 'sending' ? <Icon name="spinner" size={14} /> : null}
              <span>{sendLabel}</span>
            </button>
          </span>
        </label>

        <div className={styles.messages} aria-live="polite">
          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          {!error && info ? <p className={styles.info}>{info}</p> : null}
        </div>

        <button
          type="submit"
          className={styles.submit}
          disabled={busy !== null}
          data-testid="email-login-submit"
        >
          {busy === 'verifying' ? <Icon name="spinner" size={14} /> : null}
          <span>{busy === 'verifying' ? copy.submitting : copy.submit}</span>
        </button>
      </form>
    </div>
  );
}

function EmailLoginDialogHost() {
  const state = useSyncExternalStore(subscribeEmailLoginDialog, getEmailLoginDialogState, getEmailLoginDialogState);
  if (!state.open) return null;
  return <EmailLoginDialog key={state.attemptId ?? 'email-login'} />;
}

let root: Root | null = null;

/** Mount the dialog host once, in its own root at the end of <body>. */
export function mountEmailLoginDialog(): void {
  if (root || typeof document === 'undefined') return;
  const host = document.createElement('div');
  host.setAttribute('data-email-login-dialog-host', '');
  document.body.appendChild(host);
  root = createRoot(host);
  root.render(<EmailLoginDialogHost />);
}
