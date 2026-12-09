import { describe, expect, it } from 'vitest';

import { buildPlatformConfigPatch, parsePlatformArgs } from '../../src/platform-agent-cli.js';

describe('od platform argument parsing', () => {
  it('splits positionals from flags in either spelling', () => {
    expect(parsePlatformArgs(['config', 'set', '--enabled', 'true', '--public-url=https://od.example.com', '--json'])).toEqual({
      positionals: ['config', 'set'],
      flags: { enabled: 'true', 'public-url': 'https://od.example.com', json: true },
    });
  });

  it('rejects unknown options and missing values', () => {
    expect(() => parsePlatformArgs(['--nope'])).toThrow(/unknown option/u);
    expect(() => parsePlatformArgs(['config', 'set', '--auth'])).toThrow(/needs a value/u);
  });
});

describe('od platform config set', () => {
  it('maps flags onto the PUT body', async () => {
    const { flags } = parsePlatformArgs([
      '--enabled', 'false',
      '--agent-id', '1.2.156.3088.1.1.42',
      '--auth', 'apiKey',
      '--api-key-header', 'X-Token',
      '--max-concurrency', '4',
      '--timeout', '600',
      '--executor', 'default',
      '--secret', 's3cret',
    ]);
    expect(await buildPlatformConfigPatch(flags)).toEqual({
      enabled: false,
      agentId: '1.2.156.3088.1.1.42',
      authMode: 'apiKey',
      apiKeyHeader: 'X-Token',
      maxConcurrency: 4,
      timeoutSeconds: 600,
      executorAgentId: null,
      secret: 's3cret',
    });
  });

  it('accepts exactly one way to change the secret', async () => {
    expect(await buildPlatformConfigPatch(parsePlatformArgs(['--clear-secret']).flags)).toEqual({ secret: null });
    expect(await buildPlatformConfigPatch(parsePlatformArgs(['--regenerate-secret']).flags)).toEqual({ regenerateSecret: true });
    await expect(buildPlatformConfigPatch(parsePlatformArgs(['--clear-secret', '--secret', 'x']).flags))
      .rejects.toThrow(/only one/u);
  });

  it('validates enumerations', async () => {
    await expect(buildPlatformConfigPatch(parsePlatformArgs(['--auth', 'oauth']).flags)).rejects.toThrow(/--auth/u);
    await expect(buildPlatformConfigPatch(parsePlatformArgs(['--enabled', 'yes']).flags)).rejects.toThrow(/--enabled/u);
  });
});
