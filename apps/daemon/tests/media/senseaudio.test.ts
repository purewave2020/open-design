import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { generateMedia } from '../../src/media/index.js';

const TEST_SENSEAUDIO_BASE_URL = 'https://senseaudio-gateway.example.test';
const WIRE_MODEL = 'senseaudio-tts-1.5-260319';

function buildOkResponse(audioBytes: Buffer, opts?: { audioLength?: number }) {
  return new Response(
    JSON.stringify({
      data: { audio: audioBytes.toString('hex'), status: 2 },
      extra_info: {
        audio_length: opts?.audioLength ?? 12340,
        audio_sample_rate: 32000,
        audio_size: audioBytes.length,
        bitrate: 128000,
        audio_format: 'mp3',
        audio_channel: 2,
        word_count: 8,
        usage_characters: 8,
      },
      trace_id: 'trace-test',
      base_resp: { status_code: 0, status_msg: 'success' },
    }),
    { status: 200, headers: { 'content-type': 'application/json' } },
  );
}

describe('senseaudio media generation', () => {
  let root: string;
  let projectRoot: string;
  let projectsRoot: string;
  const realFetch = globalThis.fetch;
  const originalMediaConfigDir = process.env.OD_MEDIA_CONFIG_DIR;
  const originalDataDir = process.env.OD_DATA_DIR;

  beforeEach(async () => {
    root = await mkdtemp(path.join(tmpdir(), 'od-senseaudio-'));
    projectRoot = path.join(root, 'project-root');
    projectsRoot = path.join(projectRoot, '.od', 'projects');
    await mkdir(projectsRoot, { recursive: true });
    delete process.env.OD_MEDIA_CONFIG_DIR;
    delete process.env.OD_DATA_DIR;
    delete process.env.OD_SENSEAUDIO_API_KEY;
    delete process.env.SENSEAUDIO_API_KEY;
  });

  afterEach(async () => {
    globalThis.fetch = realFetch;
    if (originalMediaConfigDir == null) {
      delete process.env.OD_MEDIA_CONFIG_DIR;
    } else {
      process.env.OD_MEDIA_CONFIG_DIR = originalMediaConfigDir;
    }
    if (originalDataDir == null) {
      delete process.env.OD_DATA_DIR;
    } else {
      process.env.OD_DATA_DIR = originalDataDir;
    }
    delete process.env.OD_SENSEAUDIO_API_KEY;
    delete process.env.SENSEAUDIO_API_KEY;
    await rm(root, { recursive: true, force: true });
  });

  async function writeConfig(data: unknown) {
    const file = path.join(projectRoot, '.od', 'media-config.json');
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, JSON.stringify(data), 'utf8');
  }

  it('forwards requestInit.dispatcher through SenseAudio image submit and download fetches', async () => {
    await writeConfig({
      providers: {
        senseaudio: {
          apiKey: 'sense-test-key',
          baseUrl: TEST_SENSEAUDIO_BASE_URL,
        },
      },
    });

    const dispatcher = {} as NonNullable<RequestInit['dispatcher']>;
    const fetchMock = vi.fn(async (input: unknown, init?: RequestInit) => {
      if (String(input) === `${TEST_SENSEAUDIO_BASE_URL}/v1/image/sync`) {
        expect(init?.dispatcher).toBe(dispatcher);
        return new Response(JSON.stringify({
          url: 'https://93.184.216.34/senseaudio-image.png',
          base_resp: { status_code: 0, status_msg: 'success' },
        }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        });
      }
      expect(String(input)).toBe('https://93.184.216.34/senseaudio-image.png');
      // Asset download goes through assertAndFetchExternalAsset which replaces
      // the caller's dispatcher with a validating one (issue #5478).
      expect(init?.dispatcher).toBeDefined();
      expect(init?.redirect).toBe('error');
      return new Response(Buffer.from([0x89, 0x50, 0x4e, 0x47]));
    });
    vi.stubGlobal('fetch', fetchMock);

    const result = await generateMedia({
      projectRoot,
      projectsRoot,
      projectId: 'project-1',
      surface: 'image',
      model: 'senseaudio-image-2.0-260319',
      prompt: 'A reference render.',
      output: 'senseaudio-image.png',
      requestInit: { dispatcher },
    });

    expect(result.providerId).toBe('senseaudio');
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
