import { execFile } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

// Image generation was removed: `od media` keeps stock photo search only.
const daemonRoot = fileURLToPath(new URL('..', import.meta.url));
const cliEntry = fileURLToPath(new URL('../src/cli.ts', import.meta.url));
const exec = promisify(execFile);
const rejectNetwork = 'data:text/javascript,' + encodeURIComponent(
  'globalThis.fetch = () => { process.stderr.write("Unexpected media network request\\n"); process.exit(97); };',
);
let dataDir: string;

beforeAll(async () => {
  dataDir = await mkdtemp(path.join(tmpdir(), 'od-media-cli-help-'));
});

afterAll(async () => {
  await rm(dataDir, { recursive: true, force: true });
});

async function runMedia(args: string[]) {
  try {
    const result = await exec(process.execPath, [
      '--import', 'tsx', '--import', rejectNetwork, cliEntry, 'media', ...args,
    ], {
      cwd: daemonRoot,
      timeout: 10_000,
      env: {
        ...process.env,
        NODE_OPTIONS: '',
        OD_DATA_DIR: dataDir,
        OD_DAEMON_URL: 'http://offline.invalid',
        OD_PROJECT_ID: '',
        OD_TOOL_TOKEN: '',
        OD_WORKSPACE_ID: '',
        OD_WORKSPACE_MEMBER_ID: '',
        OPEN_DESIGN_VELA_TELEMETRY: 'off',
      },
    });
    return { code: 0, ...result };
  } catch (error) {
    if (!error || typeof error !== 'object' || !('stdout' in error) || !('stderr' in error)) throw error;
    return {
      code: 'code' in error ? error.code : undefined,
      stdout: String(error.stdout),
      stderr: String(error.stderr),
    };
  }
}

describe('od media help', () => {
  it.each([[[]], [['help']], [['--help']]])('prints stock-search help for %j', async (args) => {
    const result = await runMedia(args);
    expect(result, result.stderr).toMatchObject({ code: 0, stderr: '' });
    expect(result.stdout).toContain('od media stock-search');
    expect(result.stdout).toContain('Stock search:');
    expect(result.stdout).not.toContain('media generate');
  });

  it.each(['generate', 'wait', 'models'])('rejects the removed `od media %s` subcommand offline', async (sub) => {
    const result = await runMedia([sub, '--surface', 'image', '--model', 'gpt-image-2', '--prompt', 'x']);
    expect(result.code).toBe(1);
    expect(result.stderr).toContain(`unknown subcommand: od media ${sub}`);
  });
});
