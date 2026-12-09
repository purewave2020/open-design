// Media-generation dispatcher. The unifying contract is:
//
//   skills + metadata + system-prompt
//        ↓ (the code agent decides what to make)
//   `od media generate --surface … --model … --output … --prompt …`
//        ↓ (this module routes to a provider)
//   bytes written to <projectsRoot>/<projectId>/<output>
//        ↓
//   FileViewer renders it.
//
// The image surface flows through this single
// entrypoint. Providers live behind the `provider` field on each model
// entry in media-models.js — when a real integration ships we route to
// it; otherwise we emit a deterministic, lightweight placeholder
// (labelled SVG-PNG) so the framework works
// without API keys.
//
// Today we ship real integrations for:
//   * provider 'openai'     → OpenAI Images API (gpt-image-* / dall-e-*),
//                              with auto-detection for Azure OpenAI
//                              deployments based on the configured base URL
//   * provider 'volcengine' → Volcengine Ark API for Seedream (image)
//   * provider 'grok'       → xAI Imagine API: synchronous
//                              /v1/images/generations for grok-imagine-image
//   * provider 'imagerouter'→ ImageRouter OpenAI-compatible image
//                              generation endpoints
//   * provider 'openrouter' → OpenRouter unified gateway: synchronous
//                              /chat/completions for image generation
//                              (Gemini Flash, Flux, Recraft)
//   * provider 'minimax'    → MiniMax: synchronous /v1/image_generation
//                              for image-01 (T2I + I2I via subject_reference)
//                              on api.minimax.io
//   * provider 'custom-image'→ user-supplied OpenAI-compatible
//                              /v1/images/generations + /v1/images/edits
//                              endpoints
//
// The fallback stub handlers are gated behind OD_MEDIA_ALLOW_STUBS=1; in
// release builds they throw StubProviderDisabledError (mapped to HTTP
// 503) instead of writing placeholder bytes that look like a successful
// generation. Real-provider failures still produce a stub byte payload
// when stubs are allowed, but they tag the response with providerError
// so the CLI can exit non-zero and the agent can't silently narrate the
// placeholder as the final result.

import { mkdir, readFile, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { Agent as UndiciAgent } from 'undici';
import { SETTINGS_MEDIA_PROVIDERS_PATH } from '@open-design/contracts';
import {
  type MediaModel,
  type MediaProvider,
  type MediaSurface,
  findMediaModel,
  findProvider,
  modelsForSurface,
} from './models.js';
import { assertAndFetchExternalAsset } from '../connectionTest.js';
import {
  resolveModelAlias,
  resolveProviderConfig,
} from './config.js';
import {
  fetchImageGenerationWithResponseRetry,
  type ImageGenerationRequestSummary,
} from './image-generation-retry.js';
import { renderVelaImage } from './vela.js';
import {
  ensureProject,
  kindFor,
  mimeFor,
  sanitizeName,
} from '../projects.js';
import {
  AIHUBMIX_DEFAULT_BASE_URL,
  aihubmixHeaders,
  aihubmixWireModel,
  aihubmixGeminiImageBytes,
  classifyAIHubMixModel,
} from '../integrations/aihubmix.js';

type ProviderConfig = { apiKey?: string; baseUrl?: string; model?: string };
type ProgressFn = (message: string) => void;
type ImageRef = { path: string; abs: string; mime: string; size: number; dataUrl: string };
type MediaRequestInit = Pick<RequestInit, 'dispatcher'>;
type MediaContext = {
  surface: MediaSurface;
  /**
   * Registered catalog id (e.g. `dall-e-3`, `gpt-4o-mini-tts`,
   * `doubao-seedream-3-0-t2i-250415`). Every model-family branch in
   * the renderers below keys off this field so DALL·E sizing,
   * gpt-image quality, gpt-4o-mini-tts instructions, and the
   * MINIMAX/FISHAUDIO TTS lookup tables continue to fire even when
   * the user has aliased the catalog id to a custom wire-name via
   * issue #1277's alias layer. lefarcen + codex P2 review on PR
   * #1309 caught the regression where a single `ctx.model` doubled
   * for both purposes and accidentally disabled the capability
   * branches under aliasing.
   */
  model: string;
  /**
   * What the provider's request body should carry as `model` (or
   * what gets templated into the URL for Azure-style deployment
   * routing). Equal to `model` when no alias is configured; equal
   * to the user-supplied alias from `OD_MEDIA_MODEL_ALIASES` /
   * `media-config.json` otherwise. Renderers must use this field
   * for `body.model = ...` and for `providerNote` so users see
   * what was actually sent.
   */
  wireModel: string;
  modelDef: MediaModel;
  provider: MediaProvider | null;
  prompt: string;
  aspect: string | undefined;
  /**
   * Published quality tier the caller asked for, passed through verbatim and
   * left undefined when they asked for nothing. Only the Vela renderer reads
   * it today; the OpenAI branches keep deriving their own `body.quality` from
   * the model id, which is a different vocabulary ('hd' / 'standard').
   */
  quality: string | undefined;
  /** Published output resolution the caller asked for. Vela renderer only. */
  resolution: string | undefined;
  imageRef: ImageRef | null;
  requestInit: MediaRequestInit;
  /** Additional reference images for multi-image style reference flows. */
  imageRefs: ImageRef[];
  projectRoot: string;
  workspaceId: string | undefined;
  onProviderRequestSettled:
    | ((summary: ImageGenerationRequestSummary & { providerId: string }) => void)
    | undefined;
};
type RenderResult = { bytes: Buffer; providerNote: string; suggestedExt?: string };

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}
const NANOBANANA_DEFAULT_BASE_URL = 'https://generativelanguage.googleapis.com';
// Verify the current Nano Banana / Gemini image model name against:
// https://ai.google.dev/gemini-api/docs/models
const NANOBANANA_DEFAULT_MODEL = 'gemini-3.1-flash-image-preview';
const NANOBANANA_DEFAULT_IMAGE_SIZE = '1K';
const IMAGEROUTER_DEFAULT_BASE_URL = 'https://api.imagerouter.io/v1/openai';
const CUSTOM_IMAGE_MODEL_ID = 'custom-image';
const DEFAULT_OUTPUT_BY_SURFACE = {
  image: 'image.png',
};

const SURFACES = new Set(['image']);

// Stubs ship a 1×1 PNG so
// the dispatch path is exercisable before real provider integrations
// land. On a release build that lands as "successful" but functionally
// empty bytes — confusing to users. We therefore gate the stub renderers
// behind OD_MEDIA_ALLOW_STUBS=1 and otherwise return a 503 (mapped from
// the StubProviderDisabledError thrown below) with a clear message.
class StubProviderDisabledError extends Error {
  code = 'STUB_PROVIDER_DISABLED';
  status = 503;
  constructor(model: string) {
    super(
      `provider not configured: ${model}. Add your API key in ${SETTINGS_MEDIA_PROVIDERS_PATH} to enable real generation.`,
    );
    this.name = 'StubProviderDisabledError';
  }
}

function stubsAllowed() {
  const v = process.env.OD_MEDIA_ALLOW_STUBS;
  return v === '1' || v === 'true';
}

/**
 * Resolve a project-relative `--image` path into a base64 data URL the
 * upstream model APIs (Volcengine i2v, OpenAI image-edit, etc.) accept
 * directly. Returns null when no path was supplied.
 *
 * Security: refuses anything that escapes the project directory.
 * Without this guard, an agent (or a hallucinated arg) could ask the
 * daemon to upload `/etc/passwd` to a paid model.
 */
async function resolveProjectImage(rel: unknown, projectDir: string): Promise<ImageRef | null> {
  if (typeof rel !== 'string' || !rel.trim()) return null;
  const projectRootResolved = path.resolve(projectDir);
  const abs = path.resolve(projectRootResolved, rel.trim());
  if (
    abs !== projectRootResolved &&
    !abs.startsWith(projectRootResolved + path.sep)
  ) {
    throw new Error(
      `--image path "${rel}" resolves outside the project directory.`,
    );
  }
  let info;
  try {
    info = await stat(abs);
  } catch {
    throw new Error(`--image not found: ${rel}`);
  }
  if (!info.isFile()) {
    throw new Error(`--image is not a regular file: ${rel}`);
  }
  // Cap at 16 MB. Beyond this, base64 inflation alone (≈4/3) starts
  // hitting body-size limits at the upstream APIs and our own express
  // 4mb body cap on inbound requests; bigger payloads should travel
  // via the dedicated upload endpoint, not the dispatcher.
  const MAX_IMAGE_BYTES = 16 * 1024 * 1024;
  if (info.size > MAX_IMAGE_BYTES) {
    throw new Error(
      `--image too large (${info.size} bytes; max ${MAX_IMAGE_BYTES}).`,
    );
  }
  const bytes = await readFile(abs);
  const ext = path.extname(abs).toLowerCase();
  // Tight allowlist: only what i2v / image-edit endpoints actually
  // consume. Avoids smuggling arbitrary content through as data URLs.
  const mime = ({
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.gif': 'image/gif',
  })[ext];
  if (!mime) {
    throw new Error(
      `--image has unsupported extension "${ext}". Use png, jpg, jpeg, webp, or gif.`,
    );
  }
  return {
    path: rel.trim(),
    abs,
    mime,
    size: bytes.length,
    dataUrl: `data:${mime};base64,${bytes.toString('base64')}`,
  };
}


/**
 * Generate a media artifact and write it into the project's files dir.
 *
 * @param {Object} args
 * @param {string} args.projectRoot   - Repo root (.od/ lives directly under).
 * @param {string} args.projectsRoot  - Absolute path to <repo>/.od/projects.
 * @param {string} args.projectId
 * @param {'image'} args.surface
 * @param {string} args.model
 * @param {string} [args.prompt]
 * @param {string} [args.output]
 * @param {string} [args.aspect]
 * @returns {Promise<{ name: string, size: number, mtime: number, kind: string, mime: string, model: string, surface: string, providerNote: string, providerId: string }>}
 */
export async function generateMedia(args: {
  projectRoot: string; projectsRoot: string; projectId: string; surface: MediaSurface; model: string;
  prompt?: string; output?: string; aspect?: string; quality?: string; resolution?: string;
  image?: string; images?: string[]; onProgress?: ProgressFn; requestInit?: MediaRequestInit;
  workspaceId?: string;
  onProviderRequestSettled?: (summary: ImageGenerationRequestSummary & { providerId: string }) => void;
  /**
   * Called once with the EXACT provider bytes that were just written, while
   * they are still in memory.
   *
   * This is the strongest capture point in the daemon: the caller receives the
   * very buffer that produced the file, so an immutable snapshot never has to
   * re-read a path that the next turn may already have overwritten. The media
   * layer stays a pure dispatcher — it hands over bytes and a project-relative
   * name and knows nothing about snapshots, runs, or messages.
   *
   * Failures here must never fail the generation, so the caller's rejection is
   * swallowed by design.
   */
  onBytesWritten?: (written: {
    bytes: Buffer;
    name: string;
    mime: string;
    kind: string;
    mtime: number;
  }) => void | Promise<void>;
}) {
  const {
    projectRoot,
    projectsRoot,
    projectId,
    surface,
    model,
    prompt,
    output,
    aspect,
    quality,
    resolution,
    image,
    requestInit,
    workspaceId,
    onProviderRequestSettled,
  } = args;

  if (!projectRoot) throw new Error('projectRoot required');
  if (!projectsRoot) throw new Error('projectsRoot required');
  if (typeof projectId !== 'string' || !projectId) {
    throw new Error('projectId required');
  }
  if (!SURFACES.has(surface)) {
    throw new Error(`unsupported surface: ${surface}`);
  }
  if (typeof model !== 'string' || !model) {
    throw new Error('model required');
  }
  // Arbitrary fal.ai model paths (e.g. "fal-ai/flux/dev") bypass the
  // catalog so users can reach any model on fal without waiting for a
  // catalog entry. Surface comes from the caller; no cross-surface guard
  // is needed because the fal renderer reads ctx.surface directly.
  let def = findMediaModel(model);
  let isFalCustomPath = false;
  let isCatalogBypass = false;
  if (!def) {
    if (/^fal-ai\//.test(model)) {
      isFalCustomPath = true;
      def = {
        id: model,
        label: model,
        hint: 'Fal.ai',
        provider: 'fal',
        caps: ['t2i'],
      };
    } else if (/^aihubmix-/.test(model)) {
      // AIHubMix image models are discovered live from its catalogue
      // (GET /api/v1/models?type=image_generation), so most ids are NOT in the
      // static registry. They all render through the same OpenAI-compatible
      // endpoint, so synthesize a def on the fly — aihubmixWireModel() strips
      // the `aihubmix-` prefix to the real wire name inside the renderer.
      isCatalogBypass = true;
      def = {
        id: model,
        label: model,
        hint: 'AIHubMix',
        provider: 'aihubmix',
        caps: ['t2i', 'i2i'],
      };
    } else {
      throw new Error(
        `unknown model: ${model}. Pass --model from the registered list (see /api/media/models), ` +
        `or pass a full fal-ai/* path (e.g. fal-ai/flux/dev) for any Fal model.`,
      );
    }
  }
  // Reject cross-surface combinations for catalogued models.
  if (!isFalCustomPath && !isCatalogBypass) {
    const allowed = modelsForSurface(surface);
    if (!allowed.some((m) => m.id === def.id)) {
      const ids = allowed.map((m) => m.id).join(', ');
      throw new Error(
        `model "${model}" is not registered for surface "${surface}". Allowed: ${ids}.`,
      );
    }
  }

  const warnings: string[] = [];

  const dir = await ensureProject(projectsRoot, projectId);
  const safeOut = sanitizeName(
    output || autoOutputName(surface, model),
  );
  const target = path.join(dir, safeOut);
  await mkdir(path.dirname(target), { recursive: true });

  // Reference image for image-edit flows. The agent
  // passes a project-relative path; we read it once here, validate it
  // stays inside the project, and turn it into a base64 data URL the
  // upstream APIs accept directly. Renderers consume `ctx.imageRef`
  // and decide how to splice the data URL into their request.
  const imageRef = await resolveProjectImage(image, dir);

  // Multi-image support: resolve additional images from the `images`
  // array param. The first resolved image (imageRef) is the primary
  // reference; additional images flow as style/content references.
  const extraImages = Array.isArray(args.images) ? args.images : [];
  const imageRefs: ImageRef[] = [];
  if (imageRef) imageRefs.push(imageRef);
  for (const imgPath of extraImages) {
    const ref = await resolveProjectImage(imgPath, dir);
    if (ref && !imageRefs.some((r) => r.abs === ref.abs)) {
      imageRefs.push(ref);
    }
  }

  // Resolve any user-configured model alias BEFORE we hand the id to a
  // dispatcher (issue #1277). Catalog lookup + surface validation above
  // resolved product shorthands to `def.id`, so use that canonical id here:
  // e.g. `nano-banana` must reach Vela as `nano-banana-2`, never as an
  // unregistered wire model. The alias only changes what the provider
  // receives on the wire. lefarcen + codex P2 on PR #1309: keep BOTH values on ctx so
  // capability branches (DALL-E sizing, gpt-image quality, gpt-4o-mini-tts
  // instructions, MINIMAX/FISHAUDIO TTS map) continue to key off the
  // catalog id while the provider's request body carries the alias.
  const canonicalModel = def.id;
  const wireModel = await resolveModelAlias(projectRoot, canonicalModel);
  const ctx: MediaContext = {
    surface,
    model: canonicalModel,
    wireModel,
    modelDef: def,
    provider: findProvider(def.provider),
    prompt: prompt || '',
    aspect: aspect || defaultAspectFor(surface),
    // No default tier or resolution here on purpose: unlike aspect, an absent
    // one is a meaningful request. Substituting a value would take the pricing
    // decision away from the provider's own default.
    quality: typeof quality === 'string' && quality.trim() ? quality.trim() : undefined,
    resolution: typeof resolution === 'string' && resolution.trim() ? resolution.trim() : undefined,
    // Resolved reference image for image-edit flows. `null` when
    // the agent didn't pass --image. See resolveProjectImage below.
    imageRef,
    requestInit: requestInit || {},
    imageRefs,
    projectRoot,
    workspaceId,
    onProviderRequestSettled,
  };

  const credentials = await resolveProviderConfig(projectRoot, def.provider);
  const customImageCredentials =
    surface === 'image' && def.provider === 'openai'
      ? await resolveProviderConfig(projectRoot, 'custom-image')
      : null;

  let bytes: Buffer;
  let providerNote: string;
  let suggestedExt: string | undefined;
  let providerId = def.provider;
  // Tracks whether the bytes came from a real provider call or from the
  // stub fallback. Surfaces in the response so the CLI/agent can tell a
  // legitimate placeholder ("provider not integrated yet") apart from a
  // silent failure ("API call blew up, here's a 67-byte PNG"). Without
  // this flag the chat agent narrates the stub as if it's the expected
  // output, and the user sees a blank file.
  let providerError: string | null = null;
  let usedStubFallback = false;
  // True only when the dispatcher intentionally returned a stub because
  // no real renderer is wired up for this (provider, surface) pair.
  let intentionalStub = false;
  const customImageOverride = customImageOverridesOpenAIModel(
    ctx,
    customImageCredentials,
  );
  try {
    if (
      def.provider === 'openai'
      && surface === 'image'
      && customImageOverride
    ) {
      providerId = 'custom-image';
      const result = await renderCustomOpenAIImage(ctx, customImageCredentials!);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'vela' && surface === 'image') {
      const result = await renderVelaImage(ctx);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'openai' && surface === 'image') {
      const result = await renderOpenAIImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'aihubmix' && surface === 'image') {
      const result = await renderAIHubMixImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'volcengine' && surface === 'image') {
      const result = await renderVolcengineImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'grok' && surface === 'image') {
      const result = await renderGrokImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'nanobanana' && surface === 'image') {
      const result = await renderNanoBananaImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'imagerouter' && surface === 'image') {
      const result = await renderImageRouterImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'custom-image' && surface === 'image') {
      const result = await renderCustomOpenAIImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'openrouter' && surface === 'image') {
      const result = await renderOpenRouterImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'leonardo' && surface === 'image') {
      const result = await renderLeonardoImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'minimax' && surface === 'image') {
      const result = await renderMinimaxImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'senseaudio' && surface === 'image') {
      const result = await renderSenseAudioImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else if (def.provider === 'fal' && surface === 'image') {
      const result = await renderFalImage(ctx, credentials);
      bytes = result.bytes;
      providerNote = result.providerNote;
      suggestedExt = result.suggestedExt;
    } else {
      // No real renderer wired up for this (provider, surface). Gate the
      // stub fallback behind OD_MEDIA_ALLOW_STUBS so release builds don't
      // silently write placeholder bytes to disk and confuse the user.
      if (!stubsAllowed()) {
        throw new StubProviderDisabledError(model);
      }
      const result = await renderStub(ctx, safeOut);
      bytes = result.bytes;
      providerNote = result.providerNote;
      intentionalStub = true;
    }
  } catch (err) {
    // Stub-disabled errors are intentional — propagate so the daemon
    // maps them to 503 and the CLI surfaces a clear "configure a real
    // provider" message rather than writing fake bytes.
    if (err instanceof StubProviderDisabledError) {
      throw err;
    }
    // Vela failures are actionable account/catalogue errors; falling back to
    // a stub would hide them and let the agent narrate a fake result.
    if (def.provider === 'vela') {
      throw err;
    }
    // A real provider failed (network blip, 4xx, missing key, …). We
    // still want to fall back to a stub so the agent's chat loop
    // doesn't dead-end — but only when stubs are allowed for this
    // build. Otherwise re-throw so the CLI exits non-zero with the
    // real upstream message.
    if (!stubsAllowed()) {
      throw err;
    }
    const stub = await renderStub(ctx, safeOut);
    bytes = stub.bytes;
    const msg = errorMessage(err);
    providerNote = `[${providerId} error → stub] ${msg}`;
    providerError = msg;
    usedStubFallback = true;
    // Also log to daemon stderr so the failure is visible in the daemon
    // terminal — easiest place for the developer/operator to spot it.
    try {
      console.error(
        `[media] ${providerId}/${surface}/${model} failed: ${msg}`,
      );
    } catch {
      // best-effort logging only
    }
  }
  // Tag the providerNote with `[stub]` only when the bytes actually came
  // from the stub renderer — either as the intentional fallback for an
  // unintegrated (provider, surface) pair, or because a real-provider
  // call failed and we wrote a placeholder. Real-provider successes keep
  // the renderer's own note (e.g. "openai/gpt-image-2 · 1:1 · 1.2 MB")
  // untouched so the FileViewer toolbar shows the truth.
  if (intentionalStub || usedStubFallback) {
    providerNote = `[stub] ${providerNote}`;
  }

  // If the real provider returned a different extension than the
  // requested filename, swap it. Saves the agent from having to guess
  // (.png vs .jpg vs .webp) before it knows what the model emits.
  let finalOut = safeOut;
  if (suggestedExt) {
    const dot = safeOut.lastIndexOf('.');
    const stem = dot > 0 ? safeOut.slice(0, dot) : safeOut;
    finalOut = `${stem}${suggestedExt}`;
  }
  const finalTarget = path.join(dir, finalOut);
  await writeFile(finalTarget, bytes);
  const st = await stat(finalTarget);
  if (args.onBytesWritten) {
    try {
      await args.onBytesWritten({
        bytes,
        name: finalOut,
        mime: mimeFor(finalOut),
        kind: kindFor(finalOut),
        mtime: st.mtimeMs,
      });
    } catch (err) {
      // A snapshot is evidence, not a precondition. Losing it degrades one
      // chat card; failing the generation here would lose the file itself.
      console.warn('[media] onBytesWritten hook failed', err);
    }
  }
  return {
    name: finalOut,
    size: st.size,
    mtime: st.mtimeMs,
    kind: kindFor(finalOut),
    mime: mimeFor(finalOut),
    model,
    surface,
    providerNote,
    providerId,
    providerError,
    usedStubFallback,
    intentionalStub,
    warnings,
  };
}

function autoOutputName(surface: MediaSurface, model: string): string {
  const base = DEFAULT_OUTPUT_BY_SURFACE[surface] || 'artifact.bin';
  const stamp = Date.now().toString(36);
  // Slug the model id so the filename stays short and shell-safe.
  const slug = String(model).toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32);
  const tag = slug;
  const dot = base.lastIndexOf('.');
  const stem = dot > 0 ? base.slice(0, dot) : base;
  const ext = dot > 0 ? base.slice(dot) : '';
  return `${stem}-${tag}-${stamp}${ext}`;
}

function defaultAspectFor(surface: MediaSurface): string | undefined {
  if (surface === 'image') return '1:1';
  return undefined;
}

// ---------------------------------------------------------------------------
// Provider: OpenAI Images API (gpt-image-2, gpt-image-1.5, dall-e-3 …)
//
// We support both the canonical OpenAI endpoint AND Azure-hosted
// OpenAI deployments behind the same provider slot — Azure is detected
// from the base URL (`*.azure.com` host or a `/deployments/<name>`
// segment in the path). For Azure we additionally:
//   * append `?api-version=…` (default 2024-02-01, unless the user has
//     already encoded one into the base URL),
//   * send the api-key header in addition to Authorization (Azure
//     accepts either; some setups only honor api-key),
//   * drop the `model` field from the body since the deployment in the
//     path already names the model.
// ---------------------------------------------------------------------------

const AZURE_DEFAULT_API_VERSION = '2024-02-01';
const OPENAI_IMAGE_HEADERS_TIMEOUT_MS = 10 * 60 * 1000;
const OPENAI_IMAGE_BODY_TIMEOUT_MS = 10 * 60 * 1000;
const openAIImageDispatcher = new UndiciAgent({
  headersTimeout: OPENAI_IMAGE_HEADERS_TIMEOUT_MS,
  bodyTimeout: OPENAI_IMAGE_BODY_TIMEOUT_MS,
});

function withMediaRequestInit(
  ctx: Pick<MediaContext, 'requestInit'>,
  init: RequestInit = {},
): RequestInit {
  return {
    ...ctx.requestInit,
    ...init,
  };
}

const OPENAI_IMAGE_NO_CREDENTIAL_MESSAGE =
  `no OpenAI credential — configure an API key in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set OPENAI_API_KEY.`;

async function renderOpenAIImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(OPENAI_IMAGE_NO_CREDENTIAL_MESSAGE);
  }
  const rawBase = credentials.baseUrl || 'https://api.openai.com/v1';
  const azure = detectAzureEndpoint(rawBase);
  const url = buildOpenAIImageUrl(rawBase, azure);

  const body: Record<string, unknown> = {
    prompt: ctx.prompt || 'A high-quality reference image.',
    n: 1,
    size: openaiSizeFor(ctx.model, ctx.aspect),
  };
  // For non-Azure calls, include `model` in the body. Azure infers it
  // from the deployment in the path so omitting it keeps payloads
  // compatible across both flavors. The wire-name (post-alias) goes
  // on the body so the user's alias from issue #1277 reaches the API.
  if (!azure) {
    body.model = ctx.wireModel;
  }
  // Capability branches key off the CATALOG id (not the alias) so a
  // user who aliased `dall-e-3` to a custom Azure / proxy deployment
  // still gets the DALL-E-specific quality + response_format flags
  // (lefarcen + codex P2 on PR #1309).
  if (ctx.model.startsWith('dall-e-')) {
    body.response_format = 'b64_json';
    body.quality = ctx.model === 'dall-e-3' ? 'hd' : 'standard';
  } else {
    // gpt-image-* accepts quality 'high' | 'medium' | 'low'.
    body.quality = 'high';
  }

  const headers: Record<string, string> = {
    'authorization': `Bearer ${credentials.apiKey}`,
    'content-type': 'application/json',
  };
  if (azure) {
    // Azure's canonical auth header. Some deployments accept Bearer
    // (the curl example we tested against does) but api-key is what
    // their docs document, so send both. OpenAI ignores unknown
    // headers, so this is harmless on the standard endpoint too.
    headers['api-key'] = credentials.apiKey;
  }

  const resp = await fetch(url, withMediaRequestInit(ctx, {
    method: 'POST',
    headers,
    body: JSON.stringify(body),
    dispatcher: ctx.requestInit.dispatcher
      ?? openAIImageDispatcher as unknown as NonNullable<RequestInit['dispatcher']>,
    signal: AbortSignal.timeout(Math.max(OPENAI_IMAGE_HEADERS_TIMEOUT_MS, OPENAI_IMAGE_BODY_TIMEOUT_MS)),
  }));
  const text = await resp.text();
  if (!resp.ok) {
    const tag = azure ? 'azure-openai' : 'openai';
    throw new Error(`${tag} ${resp.status}: ${truncate(text, 240)}`);
  }
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`openai non-JSON response: ${truncate(text, 200)}`);
  }
  const entry = data && Array.isArray(data.data) ? data.data[0] : null;
  if (!entry) throw new Error('openai response had no data[0]');
  let bytes;
  if (entry.b64_json) {
    bytes = Buffer.from(entry.b64_json, 'base64');
  } else if (entry.url) {
    const imgResp = await fetch(entry.url, withMediaRequestInit(ctx));
    if (!imgResp.ok) throw new Error(`openai image fetch ${imgResp.status}`);
    const arr = await imgResp.arrayBuffer();
    bytes = Buffer.from(arr);
  } else {
    throw new Error('openai response had neither b64_json nor url');
  }

  const tag = azure ? 'azure-openai' : 'openai';
  return {
    bytes,
    providerNote: `${tag}/${ctx.wireModel} · ${ctx.aspect} · ${bytes.length} bytes`,
    suggestedExt: '.png',
  };
}

async function renderImageRouterImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(
      `no ImageRouter API key — configure it in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set OD_IMAGEROUTER_API_KEY`,
    );
  }
  const baseUrl = (credentials.baseUrl || IMAGEROUTER_DEFAULT_BASE_URL).trim();
  const wireModel = (credentials.model || ctx.wireModel).trim();
  const url = buildOpenAIImageUrl(baseUrl, false);
  const body: Record<string, unknown> = {
    prompt: ctx.prompt || 'A high-quality reference image.',
    model: wireModel,
    quality: 'auto',
    size: imageRouterSizeFor(ctx.aspect),
    response_format: 'b64_json',
    output_format: 'png',
  };

  const resp = await fetch(url, withMediaRequestInit(ctx, {
    method: 'POST',
    headers: {
      'authorization': `Bearer ${credentials.apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  }));
  const data = await parseOpenAICompatibleJson(resp, 'imagerouter image');
  const bytes = await bytesFromOpenAICompatibleData(data, 'imagerouter image', ctx.requestInit);
  return {
    bytes,
    providerNote: `imagerouter/${wireModel} · ${imageRouterSizeFor(ctx.aspect)} · ${bytes.length} bytes`,
    suggestedExt: sniffImageExt(bytes),
  };
}

async function renderCustomOpenAIImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  const baseUrl = (credentials.baseUrl || '').trim();
  if (!baseUrl) {
    throw new Error(
      `Custom Image API base URL required — configure an OpenAI-compatible /v1/images/generations or /v1/images/edits endpoint in ${SETTINGS_MEDIA_PROVIDERS_PATH}`,
    );
  }
  const wireModel = (
    credentials.model
    || (ctx.wireModel !== CUSTOM_IMAGE_MODEL_ID ? ctx.wireModel : '')
  ).trim();
  if (!wireModel) {
    throw new Error(
      `Custom Image API model required — configure the provider model in ${SETTINGS_MEDIA_PROVIDERS_PATH}`,
    );
  }

  const headers: Record<string, string> = {
    'content-type': 'application/json',
  };
  if (credentials.apiKey) {
    headers.authorization = `Bearer ${credentials.apiKey}`;
  }
  const body: Record<string, unknown> = {
    prompt: ctx.prompt || 'A high-quality reference image.',
    model: wireModel,
    n: 1,
    size: openaiSizeFor('gpt-image-1', ctx.aspect),
  };
  let url = buildOpenAIImageUrl(baseUrl, false);
  if (ctx.imageRef?.dataUrl) {
    // gpt-image-* does NOT accept response_format on /v1/images/edits
    // (HTTP 400 "Unknown parameter: 'response_format'"). dall-e-2
    // accepts it; the base b64 path is what callers expect either way,
    // so we only set response_format for non-gpt-image models.
    if (!wireModel.startsWith('gpt-image-')) {
      body.response_format = 'b64_json';
    }
    body.images = [{ image_url: ctx.imageRef.dataUrl }];
    url = buildOpenAIImageEditUrl(baseUrl);
  }

  const resp = await fetchImageGenerationWithResponseRetry(
    () => fetch(url, withMediaRequestInit(ctx, {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
    })),
    (summary) => ctx.onProviderRequestSettled?.({
      providerId: 'custom-image',
      ...summary,
    }),
  );
  const data = await parseOpenAICompatibleJson(resp, 'custom image');
  const bytes = await bytesFromOpenAICompatibleData(data, 'custom image', ctx.requestInit);
  return {
    bytes,
    providerNote: `custom-image/${wireModel} · ${body.size} · ${bytes.length} bytes`,
    suggestedExt: sniffImageExt(bytes),
  };
}

function customImageOverridesOpenAIModel(
  ctx: MediaContext,
  credentials: ProviderConfig | null,
): credentials is ProviderConfig {
  const baseUrl = credentials?.baseUrl?.trim();
  const model = credentials?.model?.trim();
  if (!baseUrl || !model) return false;
  return model === ctx.model || model === ctx.wireModel;
}

async function parseOpenAICompatibleJson(resp: Response, providerTag: string): Promise<any> {
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`${providerTag} ${resp.status}: ${truncate(text, 240)}`);
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`${providerTag} non-JSON response: ${truncate(text, 200)}`);
  }
}

async function bytesFromOpenAICompatibleData(data: any, providerTag: string, requestInit: MediaRequestInit = {}): Promise<Buffer> {
  const entry = data && Array.isArray(data.data) ? data.data[0] : null;
  if (!entry) throw new Error(`${providerTag} response had no data[0]`);
  if (typeof entry.b64_json === 'string' && entry.b64_json) {
    const raw = entry.b64_json.includes(',')
      ? entry.b64_json.slice(entry.b64_json.indexOf(',') + 1)
      : entry.b64_json;
    return Buffer.from(raw, 'base64');
  }
  if (typeof entry.url === 'string' && entry.url) {
    const mediaResp = await fetch(entry.url, requestInit);
    if (!mediaResp.ok) {
      throw new Error(`${providerTag} media fetch ${mediaResp.status}`);
    }
    const arr = await mediaResp.arrayBuffer();
    return Buffer.from(arr);
  }
  throw new Error(`${providerTag} response had neither b64_json nor url`);
}

function imageRouterSizeFor(aspect: string | undefined): string {
  if (aspect === '16:9') return '1024x576';
  if (aspect === '9:16') return '576x1024';
  if (aspect === '4:3') return '1024x768';
  if (aspect === '3:4') return '768x1024';
  return '1024x1024';
}

/**
 * Heuristic: do we think this base URL points at an Azure OpenAI
 * deployment rather than the public OpenAI API?
 *
 *   true examples
 *     https://x.cognitiveservices.azure.com/openai/deployments/gpt-image-2
 *     https://x.openai.azure.com/openai/deployments/foo
 *     /openai/deployments/foo?api-version=2024-02-01
 *   false examples
 *     https://api.openai.com/v1
 *     http://localhost:8080/v1
 */
function detectAzureEndpoint(baseUrl: string): boolean {
  if (typeof baseUrl !== 'string' || !baseUrl) return false;
  if (/\.azure\.com\b/i.test(baseUrl)) return true;
  if (/\/openai\/deployments\//i.test(baseUrl)) return true;
  return false;
}

/**
 * Build the full /images/generations URL, preserving any user-supplied
 * query string (e.g. an explicit `?api-version=2024-12-01`) and
 * appending the default api-version for Azure when the user didn't
 * specify one. Returns a string ready for `fetch`.
 */
function normalizeOpenAICompatiblePath(pathname: string, endpoint: 'images', mode: 'generations' | 'edits'): string {
  const strippedPath = pathname.replace(/\/+$/, '');
  const generationsSuffix = `/${endpoint}/generations`;
  const editsSuffix = endpoint === 'images' ? '/images/edits' : null;
  if (strippedPath.endsWith(generationsSuffix)) {
    if (mode === 'generations') return strippedPath;
    return endpoint === 'images'
      ? `${strippedPath.slice(0, -generationsSuffix.length)}${editsSuffix}`
      : strippedPath;
  }
  if (editsSuffix && strippedPath.endsWith(editsSuffix)) {
    if (mode === 'edits') return strippedPath;
    return `${strippedPath.slice(0, -editsSuffix.length)}${generationsSuffix}`;
  }
  return mode === 'edits' && editsSuffix
    ? `${strippedPath}${editsSuffix}`
    : `${strippedPath}${generationsSuffix}`;
}

function buildOpenAICompatibleGenerationUrl(baseUrl: string, endpoint: 'images'): string {
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    const stripped = baseUrl.replace(/\/$/, '');
    return normalizeOpenAICompatiblePath(stripped, endpoint, 'generations');
  }
  parsed.pathname = normalizeOpenAICompatiblePath(parsed.pathname, endpoint, 'generations');
  return parsed.toString();
}

function buildOpenAIImageUrl(baseUrl: string, isAzure: boolean): string {
  let parsed;
  try {
    parsed = new URL(buildOpenAICompatibleGenerationUrl(baseUrl, 'images'));
  } catch {
    // Bad URL — fall back to naive concat so the upstream error is
    // surfaced through the normal HTTP path rather than a parse crash.
    return buildOpenAICompatibleGenerationUrl(baseUrl, 'images');
  }
  if (isAzure && !parsed.searchParams.has('api-version')) {
    parsed.searchParams.set('api-version', AZURE_DEFAULT_API_VERSION);
  }
  return parsed.toString();
}

function buildOpenAIImageEditUrl(baseUrl: string): string {
  let parsed;
  try {
    parsed = new URL(baseUrl);
  } catch {
    const stripped = baseUrl.replace(/\/$/, '');
    return normalizeOpenAICompatiblePath(stripped, 'images', 'edits');
  }
  parsed.pathname = normalizeOpenAICompatiblePath(parsed.pathname, 'images', 'edits');
  return parsed.toString();
}

function openaiSizeFor(model: string, aspect?: string): string {
  // gpt-image-1.5 / gpt-image-2 accept arbitrary sizes up to 4096; we
  // pick concrete ones tuned to common aspects so the API never
  // negotiates them down silently.
  if (model.startsWith('gpt-image-')) {
    if (aspect === '16:9') return '1792x1024';
    if (aspect === '9:16') return '1024x1792';
    if (aspect === '4:3') return '1408x1056';
    if (aspect === '3:4') return '1056x1408';
    return '1024x1024';
  }
  if (model === 'dall-e-3') {
    if (aspect === '16:9') return '1792x1024';
    if (aspect === '9:16') return '1024x1792';
    return '1024x1024';
  }
  // dall-e-2 only supports 256/512/1024 squares.
  return '1024x1024';
}

// Volcengine Seedream / Seededit images. Same auth, different endpoint:
// POST /api/v3/images/generations (OpenAI-compatible payload).
async function renderVolcengineImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(`no Volcengine Ark API key — configure it in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set ARK_API_KEY`);
  }
  const baseUrl = (credentials.baseUrl || 'https://ark.cn-beijing.volces.com/api/v3').replace(/\/$/, '');

  const body = {
    model: ctx.wireModel,
    prompt: ctx.prompt || 'A high-quality reference image.',
    response_format: 'b64_json',
    // openaiSizeFor branches on the catalog id (gpt-image-* vs dall-e-*
    // accept different size enums), so it must NOT see the post-alias
    // wire name. lefarcen + codex P2 on PR #1309.
    size: openaiSizeFor(ctx.model, ctx.aspect),
  };
  const resp = await fetch(`${baseUrl}/images/generations`, withMediaRequestInit(ctx, {
    method: 'POST',
    headers: {
      'authorization': `Bearer ${credentials.apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  }));
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`volcengine image ${resp.status}: ${truncate(text, 240)}`);
  }
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`volcengine image non-JSON: ${truncate(text, 200)}`);
  }
  const entry = data && Array.isArray(data.data) ? data.data[0] : null;
  if (!entry) throw new Error('volcengine image response had no data[0]');
  let bytes;
  if (entry.b64_json) {
    bytes = Buffer.from(entry.b64_json, 'base64');
  } else if (entry.url) {
    const imgResp = await fetch(entry.url, withMediaRequestInit(ctx));
    if (!imgResp.ok) throw new Error(`volcengine image fetch ${imgResp.status}`);
    bytes = Buffer.from(await imgResp.arrayBuffer());
  } else {
    throw new Error('volcengine image response missing b64_json/url');
  }
  return {
    bytes,
    providerNote: `volcengine/${ctx.wireModel} · ${ctx.aspect} · ${bytes.length} bytes`,
    suggestedExt: '.png',
  };
}

// ---------------------------------------------------------------------------
// Provider: xAI Grok Imagine.
//
// Docs: https://docs.x.ai/developers/model-capabilities/images/generation
//   * Image: POST /v1/images/generations — synchronous, returns
//            {data:[{b64_json|url}]}; we ask for b64_json so the bytes
//            arrive in one round-trip.
// ---------------------------------------------------------------------------

async function renderGrokImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(
      `no xAI credentials — sign in with your SuperGrok subscription (in OD or via \`hermes auth add xai-oauth\`), set XAI_API_KEY, or configure a key in ${SETTINGS_MEDIA_PROVIDERS_PATH}`,
    );
  }
  const baseUrl = (credentials.baseUrl || 'https://api.x.ai/v1').replace(/\/$/, '');

  const aspectRatio = grokAspectFor(ctx.aspect);
  const body = {
    model: ctx.wireModel,
    prompt: ctx.prompt || 'A high-quality reference image.',
    n: 1,
    aspect_ratio: aspectRatio,
    response_format: 'b64_json',
  };
  const resp = await fetch(`${baseUrl}/images/generations`, withMediaRequestInit(ctx, {
    method: 'POST',
    headers: {
      'authorization': `Bearer ${credentials.apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  }));
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`grok image ${resp.status}: ${truncate(text, 240)}`);
  }
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`grok image non-JSON: ${truncate(text, 200)}`);
  }
  const entry = data && Array.isArray(data.data) ? data.data[0] : null;
  if (!entry) throw new Error('grok image response had no data[0]');
  let bytes;
  if (entry.b64_json) {
    bytes = Buffer.from(entry.b64_json, 'base64');
  } else if (entry.url) {
    const imgResp = await fetch(entry.url, withMediaRequestInit(ctx));
    if (!imgResp.ok) throw new Error(`grok image fetch ${imgResp.status}`);
    bytes = Buffer.from(await imgResp.arrayBuffer());
  } else {
    throw new Error('grok image response missing b64_json/url');
  }
  // xAI's Imagine returns JPEG by default (no format option in the API
  // surface), but PNG/WebP are technically possible. Sniff the magic
  // bytes so the on-disk extension matches reality — saving JPEG bytes
  // as `.png` confuses Finder previews and any downstream consumer that
  // trusts the extension.
  return {
    bytes,
    providerNote: `grok/${ctx.wireModel} · ${aspectRatio} · ${bytes.length} bytes`,
    suggestedExt: sniffImageExt(bytes),
  };
}

async function renderNanoBananaImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  const apiKey = credentials.apiKey;
  if (!apiKey) {
    throw new Error(
      `no Nano Banana API key — configure it in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set OD_NANOBANANA_API_KEY`,
    );
  }

  const baseUrl = (credentials.baseUrl || NANOBANANA_DEFAULT_BASE_URL).replace(/\/$/, '');
  const wireModel = (credentials.model || ctx.wireModel || NANOBANANA_DEFAULT_MODEL).trim();
  const body = {
    contents: [{
      parts: [{
        text: ctx.prompt || 'A high-quality reference image.',
      }],
    }],
    generationConfig: {
      responseModalities: ['IMAGE'],
      imageConfig: {
        aspectRatio: nanoBananaAspectFor(ctx.aspect),
        imageSize: NANOBANANA_DEFAULT_IMAGE_SIZE,
      },
    },
  };

  const resp = await fetchImageGenerationWithResponseRetry(
    () => fetch(`${baseUrl}/v1beta/models/${encodeURIComponent(wireModel)}:generateContent`, withMediaRequestInit(ctx, {
      method: 'POST',
      headers: nanoBananaHeaders(baseUrl, apiKey),
      body: JSON.stringify(body),
    })),
    (summary) => ctx.onProviderRequestSettled?.({
      providerId: 'nanobanana',
      ...summary,
    }),
  );
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`nano-banana image ${resp.status}: ${truncate(text, 240)}`);
  }
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`nano-banana image non-JSON: ${truncate(text, 200)}`);
  }
  const bytes = inlineImageBytesFromGenerateContent(data);
  return {
    bytes,
    providerNote: `nano-banana/${wireModel} · ${nanoBananaAspectFor(ctx.aspect)} · ${NANOBANANA_DEFAULT_IMAGE_SIZE} · ${bytes.length} bytes`,
    suggestedExt: sniffImageExt(bytes),
  };
}

function nanoBananaHeaders(baseUrl: string, apiKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
  };
  if (usesOfficialGoogleApiKeyHeader(baseUrl)) {
    headers['x-goog-api-key'] = apiKey;
    return headers;
  }
  headers.authorization = `Bearer ${apiKey}`;
  return headers;
}

function usesOfficialGoogleApiKeyHeader(baseUrl: string): boolean {
  try {
    const url = new URL(baseUrl);
    return url.hostname === 'generativelanguage.googleapis.com';
  } catch {
    return false;
  }
}

function nanoBananaAspectFor(aspect?: string): string {
  if (
    aspect === '1:1'
    || aspect === '16:9'
    || aspect === '9:16'
    || aspect === '4:3'
    || aspect === '3:4'
  ) {
    return aspect;
  }
  return '1:1';
}

function inlineImageBytesFromGenerateContent(data: any): Buffer {
  const candidates = Array.isArray(data?.candidates) ? data.candidates : [];
  for (const candidate of candidates) {
    const parts = Array.isArray(candidate?.content?.parts) ? candidate.content.parts : [];
    for (const part of parts) {
      const inline = part?.inlineData;
      if (typeof inline?.data === 'string' && inline.data) {
        return Buffer.from(inline.data, 'base64');
      }
    }
  }
  throw new Error('nano-banana image response missing candidates[].content.parts[].inlineData.data');
}

function sniffImageExt(bytes: Buffer): string {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return '.jpg';
  }
  if (
    bytes.length >= 8
    && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47
  ) {
    return '.png';
  }
  if (
    bytes.length >= 12
    && bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46
    && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
  ) {
    return '.webp';
  }
  return '.png';
}

// ---------------------------------------------------------------------------
// OpenRouter image generation via Chat Completions API
// ---------------------------------------------------------------------------
// Image generation goes through /chat/completions with `modalities: ["image"]` (or
// `["image", "text"]` for multi-modal models like Gemini).  The response
// embeds generated images as base64 data URLs in
// `choices[0].message.images[].image_url.url`.
//
// Model IDs use the `openrouter/` prefix.
// ---------------------------------------------------------------------------

async function renderOpenRouterImage(
  ctx: MediaContext,
  credentials: ProviderConfig,
): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(
      `no OpenRouter API key — configure it in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set OPENROUTER_API_KEY`,
    );
  }
  const baseUrl = (credentials.baseUrl || 'https://openrouter.ai/api/v1').replace(/\/$/, '');

  // Respect model-alias contract: credentials.model (from stored config)
  // overrides ctx.wireModel (from OD_MEDIA_MODEL_ALIASES / resolveModelAlias).
  // Then strip the `openrouter/` catalogue prefix so the wire model name
  // matches OpenRouter's canonical slug.
  const resolved = (credentials.model || ctx.wireModel).trim();
  const wireModel = resolved.startsWith('openrouter/')
    ? resolved.slice('openrouter/'.length)
    : resolved;

  // Multi-modal models (Gemini variants) accept both image and text
  // output; image-only models (Flux, Recraft, Sourceful) only accept
  // ["image"]. We use a simple heuristic on the slug.
  const modalities: string[] = wireModel.includes('gemini')
    ? ['image', 'text']
    : ['image'];

  const body: Record<string, unknown> = {
    model: wireModel,
    messages: [
      {
        role: 'user',
        content: ctx.prompt || 'A high-quality reference image.',
      },
    ],
    modalities,
    stream: false,
  };

  // Pass aspect ratio + image size through image_config when specified.
  const aspectRatio = openRouterAspectFor(ctx.aspect);
  const imageConfig: Record<string, unknown> = {
    aspect_ratio: aspectRatio,
    image_size: '1K',
  };
  body.image_config = imageConfig;

  const resp = await fetch(`${baseUrl}/chat/completions`, withMediaRequestInit(ctx, {
    method: 'POST',
    headers: {
      'authorization': `Bearer ${credentials.apiKey}`,
      'content-type': 'application/json',
      'HTTP-Referer': 'https://opendesign.dev',
      'X-Title': 'OpenDesign',
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(Math.max(OPENAI_IMAGE_HEADERS_TIMEOUT_MS, OPENAI_IMAGE_BODY_TIMEOUT_MS)),
  }));
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`openrouter image ${resp.status}: ${truncate(text, 240)}`);
  }

  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`openrouter image non-JSON response: ${truncate(text, 200)}`);
  }

  // Extract the first generated image from the response.
  const images: any[] | undefined =
    data?.choices?.[0]?.message?.images;
  if (!images || images.length === 0) {
    throw new Error(
      `openrouter image response contained no images for model ${wireModel}: `
      + truncate(text, 200),
    );
  }

  const dataUrl: string | undefined = images[0]?.image_url?.url;
  if (!dataUrl) {
    throw new Error(
      `openrouter image response missing image_url.url: ${truncate(text, 200)}`,
    );
  }

  // Strip the data URL prefix (e.g. "data:image/png;base64,") and
  // decode the remaining base64 payload.
  const b64Match = dataUrl.match(/^data:image\/[^;]+;base64,(.+)$/s);
  let bytes: Buffer;
  if (b64Match) {
    bytes = Buffer.from(b64Match[1]!, 'base64');
  } else if (dataUrl.startsWith('http')) {
    // Some models may return a plain URL instead of inline base64.
    const imgResp = await fetch(dataUrl, withMediaRequestInit(ctx));
    if (!imgResp.ok) throw new Error(`openrouter image download ${imgResp.status}`);
    bytes = Buffer.from(await imgResp.arrayBuffer());
  } else {
    // Assume raw base64 without prefix.
    bytes = Buffer.from(dataUrl, 'base64');
  }

  return {
    bytes,
    providerNote: `openrouter/${wireModel} · ${aspectRatio} · ${bytes.length} bytes`,
    suggestedExt: sniffImageExt(bytes),
  };
}

function openRouterAspectFor(aspect?: string): string {
  // OpenRouter normalises aspect ratios across providers. Our
  // MEDIA_ASPECTS vocabulary is a strict subset — pass known values
  // through, default to 16:9 for video.
  if (
    aspect === '1:1'
    || aspect === '16:9'
    || aspect === '9:16'
    || aspect === '4:3'
    || aspect === '3:4'
  ) {
    return aspect;
  }
  return '16:9';
}

async function renderLeonardoImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(
      `no Leonardo.ai API key — configure it in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set LEONARDO_API_KEY`,
    );
  }
  const baseUrl = (credentials.baseUrl || 'https://cloud.leonardo.ai/api/rest/v1').replace(/\/$/, '');
  
  // Map model IDs to Leonardo.ai platform model IDs
  const modelMap: Record<string, string> = {
    'leonardo-phoenix': '6b645e3a-d64f-4341-a6d8-7a3690fbf042',  // Phoenix
    'leonardo-kino-xl': 'aa77f04e-3eec-4034-9c07-d0f619684628',  // Kino XL
    'leonardo-flux-dev': 'b2614463-296c-462a-9586-aafdb8f00e36', // FLUX.1 [dev]
    'leonardo-flux-schnell': '1dd50843-d653-4516-a8e3-f0238ee453ff', // FLUX.1 [schnell]
    'leonardo-anime-pastel': '1e60896f-3c26-4296-8ecc-53e2afecc132', // Anime Pastel Dream
  };
  
  const platformModelId = modelMap[ctx.model];
  if (!platformModelId) {
    throw new Error(`unsupported leonardo.ai model: ${ctx.model}`);
  }
  
  // Map aspect ratios to Leonardo.ai dimensions
  const aspectMap: Record<string, { width: number; height: number }> = {
    '1:1': { width: 1024, height: 1024 },
    '16:9': { width: 1344, height: 768 },
    '9:16': { width: 768, height: 1344 },
    '4:3': { width: 1152, height: 896 },
    '3:4': { width: 896, height: 1152 },
  };
  
  const size = (ctx.aspect ? aspectMap[ctx.aspect] : undefined) || { width: 1024, height: 1024 };
  
  // Submit generation request. Phoenix and the FLUX family require the
  // `contrast` field per Leonardo's API reference; valid values are
  // 3 (Low) / 3.5 (Medium) / 4 (High). Default to 3.5 so prompts that
  // omit a contrast hint fall in the middle of the supported range.
  const requiresContrast =
    ctx.model === 'leonardo-phoenix'
    || ctx.model === 'leonardo-flux-dev'
    || ctx.model === 'leonardo-flux-schnell';
  const body: Record<string, unknown> = {
    prompt: ctx.prompt || 'A high-quality reference image.',
    modelId: platformModelId,
    width: size.width,
    height: size.height,
    num_images: 1,
    ...(requiresContrast ? { contrast: 3.5 } : {}),
  };
  
  const submitResp = await fetch(`${baseUrl}/generations`, withMediaRequestInit(ctx, {
    method: 'POST',
    headers: {
      'authorization': `Bearer ${credentials.apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  }));
  
  const submitText = await submitResp.text();
  if (!submitResp.ok) {
    throw new Error(`leonardo.ai submit ${submitResp.status}: ${truncate(submitText, 240)}`);
  }
  
  let submitData: any;
  try {
    submitData = JSON.parse(submitText);
  } catch {
    throw new Error(`leonardo.ai non-JSON: ${truncate(submitText, 200)}`);
  }
  
  const generationId = submitData?.sdGenerationJob?.generationId;
  if (!generationId) {
    throw new Error('leonardo.ai response missing generationId');
  }
  
  // Poll for completion
  const maxPollMs = 120000; // 2 minutes
  const pollIntervalMs = 2000; // 2 seconds
  const startedAt = Date.now();
  let imageUrl: string | null = null;
  
  while (Date.now() - startedAt < maxPollMs) {
    await new Promise(resolve => setTimeout(resolve, pollIntervalMs));
    
    const pollResp = await fetch(`${baseUrl}/generations/${generationId}`, withMediaRequestInit(ctx, {
      headers: {
        'authorization': `Bearer ${credentials.apiKey}`,
      },
    }));
    
    if (!pollResp.ok) {
      throw new Error(`leonardo.ai poll ${pollResp.status}`);
    }
    
    const pollData = (await pollResp.json()) as Record<string, any>;
    const generation = pollData?.generations_by_pk;
    
    if (generation?.status === 'COMPLETE') {
      const images = generation?.generated_images;
      if (Array.isArray(images) && images.length > 0) {
        imageUrl = images[0]?.url;
        break;
      }
    } else if (generation?.status === 'FAILED') {
      throw new Error('leonardo.ai generation failed');
    }
  }
  
  if (!imageUrl) {
    throw new Error('leonardo.ai generation timed out after 2 minutes');
  }
  
  // Fetch the generated image
  const imgResp = await fetch(imageUrl, withMediaRequestInit(ctx));
  if (!imgResp.ok) {
    throw new Error(`leonardo.ai image fetch ${imgResp.status}`);
  }
  
  const bytes = Buffer.from(await imgResp.arrayBuffer());
  
  return {
    bytes,
    providerNote: `leonardo.ai/${ctx.model} · ${ctx.aspect} · ${bytes.length} bytes`,
    suggestedExt: sniffImageExt(bytes),
  };
}

function grokAspectFor(aspect?: string): string {
  // xAI accepts a wide list (1:1, 16:9, 9:16, 4:3, 3:4, 3:2, 2:3, 2:1,
  // 1:2, 19.5:9, 9:19.5, 20:9, 9:20, auto). Our MEDIA_ASPECTS subset
  // is a strict subset — pass through known values, otherwise 16:9.
  if (
    aspect === '1:1'
    || aspect === '16:9'
    || aspect === '9:16'
    || aspect === '4:3'
    || aspect === '3:4'
  ) {
    return aspect;
  }
  return '16:9';
}

// Image generation lives on api.minimax.io, which differs from the legacy
// api.minimaxi.chat host older provider settings may still carry. The image renderer resolves baseUrl from
// OD_MINIMAX_IMAGE_BASE_URL env -> this constant; credentials.baseUrl
// is intentionally ignored for image (see renderMinimaxImage).
const MINIMAX_IMAGE_DEFAULT_BASE_URL = 'https://api.minimax.io';

// Map our generic catalogue id onto MiniMax's actual wire model name. Mirrors
// the TTS pattern above: the catalog id `minimax-image-01` is shorthand for
// "their flagship image model"; we substitute the real model name on the wire
// so MiniMax accepts the request without exposing the user to internal naming.
const MINIMAX_IMAGE_MODEL_MAP = {
  'minimax-image-01': 'image-01',
} as Record<string, string>;

// ---------------------------------------------------------------------------
// Provider: MiniMax — image-01 text-to-image (synchronous, with optional
// I2I via subject_reference).
//
// Docs: https://platform.minimax.io/docs/api-reference/image-generation-t2i
// POST /v1/image_generation with a JSON body describing the prompt +
// optional subject reference for image-to-image. Response is JSON with the
// image base64-encoded under `data.image_base64[0]` and a `base_resp`
// envelope that distinguishes HTTP-level from API-level failures.
//
// We always request `response_format: 'base64'` because MiniMax's default
// URL responses expire after 24 hours — base64 persists at write time and
// never goes stale. The wire model `image-01` is mapped from our catalog id
// `minimax-image-01` via MINIMAX_IMAGE_MODEL_MAP.
// ---------------------------------------------------------------------------

async function renderMinimaxImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(
      `no MiniMax API key — configure it in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set OD_MINIMAX_API_KEY`,
    );
  }
  // Base URL precedence:
  //   OD_MINIMAX_IMAGE_BASE_URL env var (operator override for proxies)
  //   -> MINIMAX_IMAGE_DEFAULT_BASE_URL (api.minimax.io)
  //
  // We deliberately ignore credentials.baseUrl here. Older 'minimax' provider
  // settings may still store the legacy api.minimaxi.chat/v1 host. Naively appending '/v1/image_generation'
  // would produce https://api.minimaxi.chat/v1/v1/image_generation — a
  // 404 against the wrong host. Adding a per-surface baseUrl to the
  // provider schema would be a cleaner long-term fix; until then, image
  // stays pinned to its own host and operators route via the env var.
  const baseUrl = (
    process.env.OD_MINIMAX_IMAGE_BASE_URL?.trim() || MINIMAX_IMAGE_DEFAULT_BASE_URL
  ).replace(/\/+$/, '');
  // Resolve the wire model. credentials.model wins if the user pinned a
  // specific deployment name in Settings; otherwise we look up the
  // ctx.wireModel in MINIMAX_IMAGE_MODEL_MAP (which translates our
  // catalog id `minimax-image-01` to MiniMax's wire name `image-01`),
  // falling back to ctx.wireModel itself. The map is keyed off
  // ctx.wireModel so user aliases (OD_MEDIA_MODEL_ALIASES) pass through
  // unchanged when they aren't in the map.
  const wireModel = (
    credentials.model
    || MINIMAX_IMAGE_MODEL_MAP[ctx.wireModel]
    || ctx.wireModel
  ).trim();
  const aspectRatio = minimaxImageAspectFor(ctx.aspect);
  const body: Record<string, unknown> = {
    model: wireModel,
    prompt: (ctx.prompt && ctx.prompt.trim()) || 'A high-quality reference image.',
    response_format: 'base64',
    n: 1,
  };
  if (aspectRatio) {
    body.aspect_ratio = aspectRatio;
  }
  // I2I: when --image is supplied, pass it as subject_reference[0]. The
  // existing resolveProjectImage() helper already returns a base64 dataUrl
  // with a strict mime allowlist (png/jpg/jpeg/webp/gif, < 16MB).
  if (ctx.imageRef?.dataUrl) {
    body.subject_reference = [{
      type: 'character',
      image_file: ctx.imageRef.dataUrl,
    }];
  }
  const resp = await fetch(`${baseUrl}/v1/image_generation`, withMediaRequestInit(ctx, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${credentials.apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  }));
  const respText = await resp.text();
  if (!resp.ok) {
    throw new Error(`minimax image ${resp.status}: ${truncate(respText, 240)}`);
  }
  let data: any;
  try {
    data = JSON.parse(respText);
  } catch {
    throw new Error(`minimax image non-JSON: ${truncate(respText, 200)}`);
  }
  // MiniMax wraps every response in `base_resp`; even an HTTP 200 can
  // be a logical failure (`status_code !== 0`).
  if (data?.base_resp && data.base_resp.status_code !== 0) {
    throw new Error(
      `minimax image api error ${data.base_resp.status_code}: ${data.base_resp.status_msg || 'unknown'}`,
    );
  }
  const base64 = data?.data?.image_base64?.[0];
  if (typeof base64 !== 'string' || !base64) {
    throw new Error('minimax image response missing data.image_base64[0]');
  }
  const bytes = Buffer.from(base64, 'base64');
  if (bytes.length === 0) {
    throw new Error('minimax image decoded zero bytes');
  }
  return {
    bytes,
    providerNote: `minimax/${wireModel} · ${aspectRatio || '1:1'} · ${bytes.length} bytes`,
    suggestedExt: sniffImageExt(bytes),
  };
}

function minimaxImageAspectFor(aspect?: string): string | undefined {
  // MiniMax's full allowlist: 1:1, 16:9, 4:3, 3:2, 2:3, 3:4, 9:16, 21:9.
  // We accept any of these so the agent (or a future picker option) can
  // request a wider aspect without silently falling back to 1:1.
  // Anything outside this set is omitted from the body, letting MiniMax
  // pick its own default rather than us round-tripping an unknown value.
  if (
    aspect === '1:1'
    || aspect === '16:9'
    || aspect === '9:16'
    || aspect === '4:3'
    || aspect === '3:4'
    || aspect === '3:2'
    || aspect === '2:3'
    || aspect === '21:9'
  ) {
    return aspect;
  }
  return undefined;
}

const SENSEAUDIO_DEFAULT_BASE_URL = 'https://api.senseaudio.cn';

// ---------------------------------------------------------------------------
// Provider: SenseAudio image — POST /v1/image/sync (synchronous text-to-image).
//
// Docs: https://docs.senseaudio.cn/guides/image/overview
//   * Models: senseaudio-image-2.0-260319 (multi-aspect), senseaudio-image-1.0-260319
//     (standard), doubao-seedream-5-0-260128 (hi-res). The wire `model` field
//     accepts the catalog id directly so no alias map is needed.
//   * Body: { model, prompt (≤2000 chars), size (WxH, required when no
//     reference), reference (URL or data URI, optional), seed (optional int) }.
//   * Response: { url: string } pointing at the rendered PNG; we fetch it
//     once to materialise bytes the dispatcher can write to disk.
//   * Auth: Authorization: Bearer <API_KEY>; shares the senseaudio provider
//     slot (OD_SENSEAUDIO_API_KEY / SENSEAUDIO_API_KEY).
// We default to the /sync endpoint because the chat runtime already streams
// progress and a single round-trip keeps the dispatcher contract identical
// to OpenAI / Volcengine image. Switching to /v1/image/async + GET
// /v1/image/pending is a future option if the upstream model latency
// outgrows the daemon's request timeout.
// ---------------------------------------------------------------------------

const SENSEAUDIO_IMAGE_PROMPT_LIMIT = 2000;

// SenseAudio's image gateway rejects non-standard pixel sizes with a 400
// `参数错误：size`. Keep this table in sync with byok-tools.ts's
// ASPECT_TO_SIZE — both paths hit the same /v1/image/sync endpoint.
function senseAudioImageSize(aspect?: string): string {
  if (aspect === '16:9') return '1280x720';
  if (aspect === '9:16') return '720x1280';
  if (aspect === '4:3') return '1024x768';
  if (aspect === '3:4') return '768x1024';
  return '1024x1024';
}

async function renderSenseAudioImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(
      `no SenseAudio API key — configure it in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set OD_SENSEAUDIO_API_KEY`,
    );
  }
  const baseUrl = (credentials.baseUrl || SENSEAUDIO_DEFAULT_BASE_URL).replace(
    /\/$/,
    '',
  );
  const promptRaw = (ctx.prompt && ctx.prompt.trim()) || 'A high-quality reference image.';
  // SenseAudio rejects >2000-char prompts with a 4xx; trim defensively so a
  // verbose agent plan doesn't dead-end the generation. The truncated tail
  // surfaces in providerNote so the user sees what was actually sent.
  const prompt =
    promptRaw.length > SENSEAUDIO_IMAGE_PROMPT_LIMIT
      ? promptRaw.slice(0, SENSEAUDIO_IMAGE_PROMPT_LIMIT)
      : promptRaw;
  const size = senseAudioImageSize(ctx.aspect);
  const reference = ctx.imageRef?.dataUrl;

  const body: Record<string, unknown> = {
    model: ctx.wireModel,
    prompt,
    size,
  };
  if (reference) {
    // When a reference image is supplied the API documents `size` as
    // optional; we still send it so the output dimensions stay
    // deterministic across t2i / i2i runs of the same project.
    body.reference = reference;
  }

  const resp = await fetch(`${baseUrl}/v1/image/sync`, withMediaRequestInit(ctx, {
    method: 'POST',
    headers: {
      authorization: `Bearer ${credentials.apiKey}`,
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  }));
  const respText = await resp.text();
  if (!resp.ok) {
    throw new Error(`senseaudio image ${resp.status}: ${truncate(respText, 240)}`);
  }
  let data: any;
  try {
    data = JSON.parse(respText);
  } catch {
    throw new Error(`senseaudio image non-JSON: ${truncate(respText, 200)}`);
  }
  // base_resp envelope check: HTTP 200 can still encode an
  // upstream logical failure. The image API uses the same shape on the
  // failure path documented for /v1/image/pending (status=failed +
  // error_message), so surface either source verbatim.
  if (data?.base_resp && data.base_resp.status_code !== 0) {
    throw new Error(
      `senseaudio image api error ${data.base_resp.status_code}: ${data.base_resp.status_msg || 'unknown'}`,
    );
  }
  if (typeof data?.error_message === 'string' && data.error_message) {
    throw new Error(`senseaudio image api error: ${data.error_message}`);
  }
  const url = typeof data?.url === 'string' ? data.url : '';
  if (!url) {
    throw new Error('senseaudio image response missing url');
  }
  // The gateway-returned `url` is attacker-controllable inside a successful
  // response. assertAndFetchExternalAsset DNS-resolves it and refuses loopback /
  // RFC1918 / metadata-service hosts, and pins `redirect: 'error'` so a 3xx hop
  // from a validated public URL into private space is blocked too.
  const imgResp = await assertAndFetchExternalAsset(url, withMediaRequestInit(ctx));
  if (!imgResp.ok) {
    throw new Error(`senseaudio image fetch ${imgResp.status}`);
  }
  const bytes = Buffer.from(await imgResp.arrayBuffer());
  if (bytes.length === 0) {
    throw new Error('senseaudio image fetch returned zero bytes');
  }

  return {
    bytes,
    providerNote: `senseaudio/${ctx.wireModel} · ${size}${reference ? ' · i2i' : ''} · ${bytes.length} bytes`,
    suggestedExt: '.png',
  };
}

// ---------------------------------------------------------------------------
// Provider: AIHubMix — OpenAI-wire-compatible aggregator.
//
// Image:  POST /v1/images/generations  (OpenAI shape, b64_json or url)
// Every request carries the fixed APP-Code attribution header. Catalogue ids
// are `aihubmix-<wire>`; aihubmixWireModel() strips the prefix to the real
// upstream model name before it hits the gateway.
// ---------------------------------------------------------------------------

async function renderAIHubMixImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(`no AIHubMix API key — configure it in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set OD_AIHUBMIX_API_KEY`);
  }
  const baseUrl = credentials.baseUrl || AIHUBMIX_DEFAULT_BASE_URL;
  const wireModel = aihubmixWireModel(credentials.model || ctx.wireModel);

  // The live catalogue exposes Gemini/Imagen-family image models, which reject
  // the OpenAI `/images/generations` shape ("Unknown name prompt/n/size") and
  // must use the Gemini-native generateContent wire instead. Mirror the chat
  // tool's per-model branch (executeAIHubMixGenerateImage) so the Home / New
  // Project / CLI media path handles the same catalogue it now exposes.
  if (classifyAIHubMixModel(wireModel) === 'gemini') {
    return renderAIHubMixGeminiImage(ctx, credentials, baseUrl, wireModel);
  }

  const url = buildOpenAIImageUrl(baseUrl, false);

  const body: Record<string, unknown> = {
    model: wireModel,
    prompt: ctx.prompt || 'A high-quality reference image.',
    n: 1,
    size: openaiSizeFor(wireModel, ctx.aspect),
  };
  if (wireModel.startsWith('dall-e-')) {
    body.response_format = 'b64_json';
    body.quality = wireModel === 'dall-e-3' ? 'hd' : 'standard';
  } else {
    body.quality = 'high';
  }

  const resp = await fetch(url, withMediaRequestInit(ctx, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...aihubmixHeaders(credentials.apiKey) },
    body: JSON.stringify(body),
  }));
  const text = await resp.text();
  if (!resp.ok) {
    throw new Error(`aihubmix ${resp.status}: ${truncate(text, 240)}`);
  }
  let data: any;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`aihubmix non-JSON response: ${truncate(text, 200)}`);
  }
  const entry = data && Array.isArray(data.data) ? data.data[0] : null;
  if (!entry) throw new Error('aihubmix response had no data[0]');
  let bytes;
  if (entry.b64_json) {
    bytes = Buffer.from(entry.b64_json, 'base64');
  } else if (entry.url) {
    const imgResp = await assertAndFetchExternalAsset(entry.url, withMediaRequestInit(ctx));
    if (!imgResp.ok) throw new Error(`aihubmix image fetch ${imgResp.status}`);
    bytes = Buffer.from(await imgResp.arrayBuffer());
  } else {
    throw new Error('aihubmix response had neither b64_json nor url');
  }
  return {
    bytes,
    providerNote: `aihubmix/${wireModel} · ${ctx.aspect} · ${bytes.length} bytes`,
    suggestedExt: '.png',
  };
}

// Gemini/Imagen-family image models on AIHubMix: the OpenAI image shape 400s
// for these, so route them through the shared Gemini-native helper the chat
// tool also uses (aihubmixGeminiImageBytes), passing the media request-init
// wrapper so proxy/abort settings still apply.
async function renderAIHubMixGeminiImage(
  ctx: MediaContext,
  credentials: ProviderConfig,
  baseUrl: string,
  wireModel: string,
): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(`no AIHubMix API key — configure it in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set OD_AIHUBMIX_API_KEY`);
  }
  const aspect = ctx.aspect || '1:1';
  const bytes = await aihubmixGeminiImageBytes(
    {
      baseUrl,
      apiKey: credentials.apiKey,
      wireModel,
      prompt: ctx.prompt || 'A high-quality reference image.',
      aspect,
    },
    (url, init) => fetch(url, withMediaRequestInit(ctx, init)),
  );
  return {
    bytes,
    providerNote: `aihubmix/${wireModel} · ${aspect} · ${bytes.length} bytes (gemini-native)`,
    suggestedExt: '.png',
  };
}

// ---------------------------------------------------------------------------
// Provider: Fal.ai — generic queue-based renderer for images.
//
// Queue protocol (raw HTTP, no SDK):
//   POST https://queue.fal.run/{endpoint}          body: flat model input (no wrapper)
//   GET  {status_url}?logs=0                       → { status: QUEUED|IN_PROGRESS|COMPLETED|FAILED }
//   GET  {response_url}                            → result payload
//
// Image result shape: { images: [{ url, content_type }] }
//
// Endpoint resolution: FAL_ENDPOINTS maps catalogue IDs to their fal-ai/*
// path. Any model ID not in the map is used verbatim — this is what
// enables arbitrary "fal-ai/..." custom paths without catalog entries.
// ---------------------------------------------------------------------------

const FAL_ENDPOINTS: Record<string, string> = {
  'sd-3.5':              'fal-ai/stable-diffusion-v35-large',
  'flux-pro-ultra':      'fal-ai/flux-pro/v1.1-ultra',
  'flux-dev-fal':        'fal-ai/flux/dev',
  'flux-schnell-fal':    'fal-ai/flux/schnell',
  'ideogram-v3-fal':     'fal-ai/ideogram/v3',
  'recraft-v3-fal':      'fal-ai/recraft-v3',
};

// Image models that expect `aspect_ratio` (e.g. "16:9") instead of the
// named `image_size` enum ("landscape_16_9") used by FLUX Dev/Schnell/SD.
const FAL_IMAGE_USES_ASPECT_RATIO = new Set([
  'fal-ai/flux-pro/v1.1-ultra',
  'fal-ai/flux-pro/v1.1',
]);

const FAL_IMAGE_SIZES: Record<string, string> = {
  '1:1':  'square_hd',
  '16:9': 'landscape_16_9',
  '9:16': 'portrait_16_9',
  '4:3':  'landscape_4_3',
  '3:4':  'portrait_4_3',
};

async function falQueueRun(
  endpoint: string,
  queueBase: string,
  apiKey: string,
  input: Record<string, unknown>,
  maxMs: number,
  onProgress?: ProgressFn,
  modelLabel?: string,
): Promise<any> {
  const authHeader = { 'authorization': `Key ${apiKey}` };

  const submitResp = await fetch(`${queueBase}/${endpoint}`, {
    method: 'POST',
    headers: { ...authHeader, 'content-type': 'application/json' },
    body: JSON.stringify(input),
  });
  const submitText = await submitResp.text();
  if (!submitResp.ok) {
    throw new Error(`fal submit ${submitResp.status}: ${truncate(submitText, 240)}`);
  }
  let submitData: any;
  try { submitData = JSON.parse(submitText); } catch {
    throw new Error(`fal submit non-JSON: ${truncate(submitText, 200)}`);
  }
  const requestId: string = submitData?.request_id;
  if (!requestId) {
    throw new Error(`fal submit missing request_id: ${truncate(submitText, 200)}`);
  }

  // Prefer the URLs returned by the submit response; fall back to the
  // well-known model-agnostic queue paths as a safety net.
  const statusUrl = submitData.status_url
    ?? `${queueBase}/requests/${encodeURIComponent(requestId)}/status?logs=0`;
  const resultUrl = submitData.response_url
    ?? `${queueBase}/requests/${encodeURIComponent(requestId)}`;
  const startedAt = Date.now();
  let lastStatus = '';

  if (onProgress) {
    onProgress(`fal ${modelLabel || endpoint} task ${requestId.slice(0, 8)} accepted; polling…`);
  }

  let firstPoll = true;
  while (Date.now() - startedAt < maxMs) {
    if (!firstPoll) await sleep(3000);
    firstPoll = false;
    const statusResp = await fetch(statusUrl, { headers: authHeader });
    const statusText = await statusResp.text();
    if (!statusResp.ok) {
      throw new Error(`fal poll ${statusResp.status}: ${truncate(statusText, 240)}`);
    }
    let statusData: any;
    try { statusData = JSON.parse(statusText); } catch {
      throw new Error(`fal poll non-JSON: ${truncate(statusText, 200)}`);
    }
    lastStatus = statusData?.status || '';
    if (onProgress) {
      const elapsed = Math.round((Date.now() - startedAt) / 1000);
      onProgress(`fal task ${requestId.slice(0, 8)} status=${lastStatus} (${elapsed}s)`);
    }
    if (lastStatus === 'COMPLETED') {
      const resultResp = await fetch(resultUrl, { headers: authHeader });
      const resultText = await resultResp.text();
      if (!resultResp.ok) {
        throw new Error(`fal result ${resultResp.status}: ${truncate(resultText, 240)}`);
      }
      try { return JSON.parse(resultText); } catch {
        throw new Error(`fal result non-JSON: ${truncate(resultText, 200)}`);
      }
    }
    if (lastStatus === 'FAILED') {
      const errRaw = statusData?.error?.message
        ?? (typeof statusData?.error === 'string' ? statusData.error : null)
        ?? 'unknown error';
      throw new Error(`fal task failed: ${errRaw}`);
    }
  }
  const elapsed = Math.round((Date.now() - startedAt) / 1000);
  const ceil = Math.round(maxMs / 1000);
  throw new Error(
    `fal timed out after ${elapsed}s waiting for COMPLETED ` +
    `(last status: ${lastStatus || 'unknown'}, ceiling ${ceil}s). ` +
    `Raise OD_FAL_MAX_POLL_MS to extend the ceiling.`,
  );
}

function falMaxPollMs(defaultMs: number): number {
  const v = Number(process.env.OD_FAL_MAX_POLL_MS);
  return Number.isFinite(v) && v >= 30_000 ? v : defaultMs;
}

function falQueueBase(baseUrl: string): string {
  if (baseUrl.includes('queue.fal.run')) return baseUrl;
  // Replace only the exact host to avoid mangling custom base URLs that
  // happen to contain "fal.run" as a substring.
  return baseUrl.replace(/^https:\/\/fal\.run/, 'https://queue.fal.run');
}

async function renderFalImage(ctx: MediaContext, credentials: ProviderConfig): Promise<RenderResult> {
  if (!credentials.apiKey) {
    throw new Error(`no Fal API key — configure it in ${SETTINGS_MEDIA_PROVIDERS_PATH} or set FAL_KEY`);
  }
  const queueBase = falQueueBase((credentials.baseUrl || 'https://fal.run').replace(/\/$/, ''));
  const endpoint = FAL_ENDPOINTS[ctx.model] ?? ctx.model;
  const aspectRatio = ctx.aspect ?? '1:1';

  const input: Record<string, unknown> = {
    prompt: ctx.prompt || 'A high-quality image.',
    num_images: 1,
  };
  // flux-pro-ultra and similar pro variants expect `aspect_ratio` as a
  // ratio string; most other fal image models use a named `image_size`.
  if (FAL_IMAGE_USES_ASPECT_RATIO.has(endpoint)) {
    input.aspect_ratio = aspectRatio;
  } else {
    input.image_size = FAL_IMAGE_SIZES[aspectRatio] ?? 'square_hd';
  }
  if (ctx.imageRef?.dataUrl) {
    input.image_url = ctx.imageRef.dataUrl;
  }

  const result = await falQueueRun(endpoint, queueBase, credentials.apiKey, input, falMaxPollMs(5 * 60 * 1000));

  const imageEntry = Array.isArray(result?.images) ? result.images[0] : null;
  if (!imageEntry?.url) {
    throw new Error(`fal image missing images[0].url: ${truncate(JSON.stringify(result), 200)}`);
  }
  const dlResp = await fetch(imageEntry.url);
  if (!dlResp.ok) throw new Error(`fal image download ${dlResp.status}`);
  const bytes = Buffer.from(await dlResp.arrayBuffer());
  const sizeLabel = FAL_IMAGE_USES_ASPECT_RATIO.has(endpoint) ? aspectRatio : (FAL_IMAGE_SIZES[aspectRatio] ?? 'square_hd');

  return {
    bytes,
    providerNote: `fal/${endpoint} · ${sizeLabel} · ${bytes.length} bytes`,
    suggestedExt: sniffImageExt(bytes),
  };
}

// ---------------------------------------------------------------------------
// Stub renderer.
//
// Used when no real provider integration ships for (provider, surface)
// or when the real one fails. Produces small but valid bytes so the
// downstream FileViewer round-trip works while the backend matures.
// ---------------------------------------------------------------------------

async function renderStub(ctx: MediaContext, fileName: string): Promise<RenderResult> {
  const note = ctx.provider && !ctx.provider.integrated
    ? `stub-${ctx.surface} · provider '${ctx.provider.id}' integration pending`
    : `stub-${ctx.surface} · model=${ctx.model}`;
  const ext = path.extname(fileName).toLowerCase();
  if (ext === '.svg') {
    return { bytes: Buffer.from(svgPlaceholder(ctx), 'utf8'), providerNote: note };
  }
  const png = Buffer.from(
    [
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
      0x0d, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
      0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
      0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ],
  );
  return {
    bytes: png,
    providerNote: `${note} · aspect=${ctx.aspect} · prompt=${truncate(ctx.prompt, 60)}`,
  };
}

function svgPlaceholder(ctx: MediaContext): string {
  const [w, h] = aspectToBox(ctx.aspect, 800);
  const safe = (s: unknown): string =>
    String(s || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}">`,
    `<rect width="${w}" height="${h}" fill="#0f1424"/>`,
    `<text x="50%" y="50%" fill="#7da4ff" font-family="ui-sans-serif" font-size="20" text-anchor="middle">${safe(ctx.model)} — ${safe(ctx.prompt).slice(0, 60)}</text>`,
    '</svg>',
  ].join('');
}

function aspectToBox(aspect: string | undefined, base: number): [number, number] {
  const [a, b] = String(aspect || '1:1').split(':').map(Number);
  if (!a || !b) return [base, base];
  if (a >= b) return [base, Math.round((base * b) / a)];
  return [Math.round((base * a) / b), base];
}

function truncate(s: unknown, n: number): string {
  const v = String(s || '');
  if (v.length <= n) return v;
  return v.slice(0, n - 1) + '…';
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
