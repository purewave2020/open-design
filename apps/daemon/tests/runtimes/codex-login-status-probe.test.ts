// `codex login status` output must be classified by its own contract, not by
// the generic auth-failure regex. codex-cli 0.17x reports an API-key login as
//   "API key configured - sk-…\nAuthentication is checked when you send a request."
// and the word "Authentication" made the generic classifier report every
// API-key install as missing auth.

import { beforeEach, describe, expect, it, vi } from 'vitest';

const execAgentFileMock = vi.fn();

vi.mock('../../src/runtimes/invocation.js', () => ({
  execAgentFile: (...args: unknown[]) =>
    (execAgentFileMock as unknown as (...args: unknown[]) => unknown)(...args),
}));

const { probeAgentAuthStatus, isCodexLoginStatusFailureText } = await import(
  '../../src/runtimes/auth.js'
);

const CODEX_DEF = {
  id: 'codex',
  name: 'Codex CLI',
  authProbe: { args: ['login', 'status'] },
};

describe('codex login status probe', () => {
  beforeEach(() => {
    execAgentFileMock.mockReset();
  });

  it.each([
    'API key configured - sk-85a5d***a4f1a\nAuthentication is checked when you send a request.',
    'Logged in using an API key - sk-85a5d***a4f1a',
    'Logged in using ChatGPT',
  ])('treats healthy output as ok: %s', async (stderr) => {
    execAgentFileMock.mockResolvedValue({ stdout: '', stderr });
    const result = await probeAgentAuthStatus(CODEX_DEF, '/fake/bin/codex', {});
    expect(result).toEqual({ status: 'ok' });
  });

  it('reports missing when codex exits non-zero with "Not logged in"', async () => {
    execAgentFileMock.mockRejectedValue(
      Object.assign(new Error('Command failed: codex login status\nNot logged in'), {
        stdout: '',
        stderr: 'Not logged in',
        code: 1,
      }),
    );
    const result = await probeAgentAuthStatus(CODEX_DEF, '/fake/bin/codex', {});
    expect(result?.status).toBe('missing');
  });

  it('does not match the word "Authentication" on its own', () => {
    expect(
      isCodexLoginStatusFailureText('Authentication is checked when you send a request.'),
    ).toBe(false);
    expect(isCodexLoginStatusFailureText('Not logged in')).toBe(true);
  });
});
