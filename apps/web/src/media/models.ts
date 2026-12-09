/**
 * Single source of truth for the media-generation model registry.
 *
 * Both the frontend (NewProjectPanel model pickers, Settings dialog
 * provider list) and the daemon (od media generate dispatcher) consume
 * this registry. When you add a model entry here, the picker shows it,
 * the daemon can dispatch to it, and the Settings dialog knows which
 * API keys are needed.
 *
 * The model catalogue mirrors the breadth of lobehub's model-bank:
 * every image model that lobehub natively supports is listed
 * here so the user can pick from the same surface area without us
 * re-implementing every provider's transport. Providers without a
 * shipped integration fall back to a placeholder
 * with a clear "no provider integration yet" note. The contract the
 * code agent follows is identical regardless.
 *
 * The daemon imports the JS mirror of this file at
 * daemon/media-models.js (kept in sync by review).
 */

import type { MediaAspect } from '../types';

/**
 * Provider identifier — used both as a grouping key in the picker and as
 * the lookup key for API-credentials in `AppConfig.mediaProviders`. New
 * providers must be added to {@link MEDIA_PROVIDERS} below.
 */
export type MediaProviderId =
  | 'openai'
  | 'vela'
  | 'volcengine'
  | 'grok'
  | 'nanobanana'
  | 'imagerouter'
  | 'openrouter'
  | 'custom-image'
  | 'comfyui'
  | 'bfl'
  | 'fal'
  | 'replicate'
  | 'google'
  | 'midjourney'
  | 'minimax'
  | 'senseaudio'
  | 'aihubmix'
  | 'tavily'
  | 'leonardo'
  | 'stub';

export interface MediaProvider {
  id: MediaProviderId;
  /** Display name shown in Settings + ModelPicker headers. */
  label: string;
  /** Short marketing-style sub-label. */
  hint: string;
  /** Whether the daemon ships a real integration for this provider. */
  integrated: boolean;
  /** Whether the provider needs user-supplied credentials. */
  credentialsRequired?: boolean;
  /** Whether the provider should appear in Settings -> Media. */
  settingsVisible?: boolean;
  /** Default base URL the daemon hits when no override is configured. */
  defaultBaseUrl?: string;
  /** Documentation URL for getting an API key. */
  docsUrl?: string;
  /** Whether Settings should expose a custom model override field. */
  supportsCustomModel?: boolean;
  /** Placeholder text for custom model override fields in Settings. */
  customModelPlaceholder?: string;
}

/**
 * Catalogue of providers. The Settings dialog renders one section per
 * entry; the new-project model picker uses {@link integrated} to flag
 * cards that will silently fall back to a stub if the user hasn't
 * configured a key.
 */
export const MEDIA_PROVIDERS: MediaProvider[] = [
  {
    id: 'openai',
    label: 'OpenAI',
    hint: 'gpt-image-2 / dall-e-3',
    integrated: true,
    defaultBaseUrl: 'https://api.openai.com/v1',
    docsUrl: 'https://platform.openai.com/api-keys',
  },
  {
    id: 'vela',
    label: 'OpenDesign Cloud',
    hint: 'Managed image generation through Vela',
    integrated: true,
    credentialsRequired: false,
    settingsVisible: false,
  },
  {
    id: 'volcengine',
    label: 'Volcengine Ark (Doubao)',
    hint: 'Seedream',
    integrated: true,
    defaultBaseUrl: 'https://ark.cn-beijing.volces.com/api/v3',
    docsUrl: 'https://console.volcengine.com/ark',
  },
  {
    id: 'grok',
    label: 'xAI Grok Imagine',
    hint: 'grok-imagine-image',
    integrated: true,
    defaultBaseUrl: 'https://api.x.ai/v1',
    docsUrl: 'https://docs.x.ai/developers/model-capabilities/images/generation',
  },
  {
    id: 'nanobanana',
    label: 'Nano Banana',
    hint: 'Uses Google’s official API by default. You can also configure a custom gateway.',
    integrated: true,
    defaultBaseUrl: 'https://generativelanguage.googleapis.com',
    docsUrl: 'https://ai.google.dev/gemini-api/docs/api-key',
    supportsCustomModel: true,
  },
  {
    id: 'imagerouter',
    label: 'ImageRouter',
    hint: 'OpenAI-compatible image routing',
    integrated: true,
    defaultBaseUrl: 'https://api.imagerouter.io/v1/openai',
    docsUrl: 'https://docs.imagerouter.io/api-reference/image-generation/',
    supportsCustomModel: true,
    customModelPlaceholder: 'openai/gpt-image-2',
  },
  {
    id: 'openrouter',
    label: 'OpenRouter',
    hint: 'Unified gateway for image models',
    integrated: true,
    credentialsRequired: true,
    settingsVisible: true,
    defaultBaseUrl: 'https://openrouter.ai/api/v1',
    docsUrl: 'https://openrouter.ai/settings/keys',
  },
  {
    id: 'custom-image',
    label: 'Custom Image API',
    hint: 'OpenAI-compatible images/generations + images/edits (local or cloud)',
    integrated: true,
    docsUrl: 'https://platform.openai.com/docs/api-reference/images',
    supportsCustomModel: true,
    customModelPlaceholder: 'my-image-model',
  },
  {
    id: 'comfyui',
    label: 'ComfyUI',
    hint: 'Local JSON workflow server (planned adapter)',
    integrated: false,
    defaultBaseUrl: 'http://127.0.0.1:8188',
    docsUrl: 'https://docs.comfy.org/development/core-concepts/workflow',
  },
  {
    id: 'bfl',
    label: 'Black Forest Labs',
    hint: 'FLUX 1.1 Pro / FLUX Pro / Dev',
    integrated: false,
    defaultBaseUrl: 'https://api.bfl.ai',
    docsUrl: 'https://docs.bfl.ai/quick_start/create_account',
  },
  {
    id: 'fal',
    label: 'Fal.ai',
    hint: 'FLUX / Sora / Veo / Wan / Ideogram / Recraft and any fal-ai/* model',
    integrated: true,
    defaultBaseUrl: 'https://fal.run',
    docsUrl: 'https://fal.ai/dashboard/keys',
    supportsCustomModel: true,
  },
  {
    id: 'leonardo',
    label: 'Leonardo.ai',
    hint: 'Phoenix / Kino XL / FLUX',
    integrated: true,
    credentialsRequired: true,
    settingsVisible: true,
    defaultBaseUrl: 'https://cloud.leonardo.ai/api/rest/v1',
    docsUrl: 'https://docs.leonardo.ai/docs/create-an-api-key',
  },
  {
    id: 'replicate',
    label: 'Replicate',
    hint: 'FLUX / SDXL / Ideogram',
    integrated: false,
    defaultBaseUrl: 'https://api.replicate.com/v1',
    docsUrl: 'https://replicate.com/account/api-tokens',
  },
  {
    id: 'google',
    label: 'Google AI / Vertex',
    hint: 'Imagen 4 / Veo 3 / Lyria',
    integrated: false,
    docsUrl: 'https://ai.google.dev/gemini-api/docs/api-key',
  },
  {
    id: 'midjourney',
    label: 'Midjourney (proxy)',
    hint: 'midjourney-v7',
    integrated: false,
  },
  {
    id: 'minimax',
    label: 'MiniMax',
    hint: 'image-01',
    integrated: true,
    defaultBaseUrl: 'https://api.minimaxi.chat/v1',
    docsUrl: 'https://platform.minimaxi.com',
  },
  {
    id: 'senseaudio',
    label: 'SenseAudio',
    hint: '',
    integrated: true,
    defaultBaseUrl: 'https://api.senseaudio.cn',
    docsUrl: 'https://docs.senseaudio.cn',
  },
  {
    id: 'aihubmix',
    label: 'AIHubMix',
    hint: 'OpenAI-compatible aggregator · image',
    integrated: true,
    credentialsRequired: true,
    settingsVisible: true,
    defaultBaseUrl: 'https://aihubmix.com/v1',
    docsUrl: 'https://docs.aihubmix.com',
    supportsCustomModel: true,
    customModelPlaceholder: 'gpt-image-1 or dall-e-3',
  },
  {
    id: 'tavily',
    label: 'Tavily Search',
    hint: 'Agent-callable web research',
    integrated: true,
    defaultBaseUrl: 'https://api.tavily.com',
    docsUrl: 'https://app.tavily.com/home',
  },
  {
    id: 'stub',
    label: 'Stub (placeholder)',
    hint: 'Deterministic local placeholder bytes',
    integrated: true,
    // Internal fixture provider used by the daemon for deterministic
    // tests / offline demos. Hidden from Settings — end users have
    // nothing to configure here, and exposing it pollutes the provider list.
    settingsVisible: false,
  },
];

export interface MediaModel {
  /** Stable ID used in metadata.imageModel. */
  id: string;
  /** Short label shown in pickers. */
  label: string;
  /** Vendor / context hint shown under the label. */
  hint: string;
  /** Provider this model is dispatched through. */
  provider: MediaProviderId;
  /**
   * Capabilities the agent may rely on when planning. Used downstream by
   * the dispatcher to decide which provider call to make.
   */
  caps?: string[];
  /** Marks the default-checked card per surface in the picker. */
  default?: boolean;
}

/**
 * Image generation models. Mirrors the breadth of
 * `packages/model-bank/src/aiModels/openai.ts` and friends in lobehub.
 */
export const IMAGE_MODELS: MediaModel[] = [
  { id: 'vela/gpt-image-2', label: 'gpt-image-2 (Cloud)', hint: 'OpenDesign Cloud · managed image generation and editing', provider: 'vela', caps: ['t2i', 'i2i'], default: true },
  { id: 'vela/nano-banana-2', label: 'nano-banana-2 (Cloud)', hint: 'OpenDesign Cloud · managed image generation and editing', provider: 'vela', caps: ['t2i', 'i2i'] },
  { id: 'vela/nano-banana-2-lite', label: 'nano-banana-2-lite (Cloud)', hint: 'OpenDesign Cloud · fast managed image generation and editing', provider: 'vela', caps: ['t2i', 'i2i'] },
  { id: 'vela/seedream-5.0', label: 'seedream-5.0 (Cloud)', hint: 'OpenDesign Cloud · managed image generation and editing', provider: 'vela', caps: ['t2i', 'i2i'] },
  { id: 'vela/seedream-5.0-pro', label: 'seedream-5.0-pro (Cloud)', hint: 'OpenDesign Cloud · high-quality managed image generation and editing', provider: 'vela', caps: ['t2i', 'i2i'] },
  // OpenAI — fully integrated path.
  {
    id: 'gpt-image-2',
    label: 'gpt-image-2',
    hint: 'OpenAI · 4K, native multimodal',
    provider: 'openai',
    caps: ['t2i', 'i2i', 'inpaint'],
  },
  {
    id: 'gpt-image-1.5',
    label: 'gpt-image-1.5',
    hint: 'OpenAI · 4× faster than gpt-image-1',
    provider: 'openai',
    caps: ['t2i', 'i2i', 'inpaint'],
  },
  {
    id: 'gpt-image-1',
    label: 'gpt-image-1',
    hint: 'OpenAI · ChatGPT native',
    provider: 'openai',
    caps: ['t2i', 'i2i', 'inpaint'],
  },
  {
    id: 'gpt-image-1-mini',
    label: 'gpt-image-1-mini',
    hint: 'OpenAI · low-cost variant',
    provider: 'openai',
    caps: ['t2i', 'i2i'],
  },
  {
    id: 'dall-e-3',
    label: 'dall-e-3',
    hint: 'OpenAI · classic',
    provider: 'openai',
    caps: ['t2i'],
  },
  {
    id: 'dall-e-2',
    label: 'dall-e-2',
    hint: 'OpenAI · legacy',
    provider: 'openai',
    caps: ['t2i'],
  },
  // Volcengine — Doubao Seedream image generation.
  {
    id: 'doubao-seedream-3-0-t2i-250415',
    label: 'seedream-3.0',
    hint: 'ByteDance · Doubao image',
    provider: 'volcengine',
    caps: ['t2i'],
  },
  {
    id: 'doubao-seededit-3-0-i2i-250628',
    label: 'seededit-3.0',
    hint: 'ByteDance · image edit',
    provider: 'volcengine',
    caps: ['i2i'],
  },

  // SenseAudio — synchronous /v1/image/sync, Bearer auth, reference URL or data URI.
  {
    id: 'senseaudio-image-2.0-260319',
    label: 'senseaudio-image-2.0',
    hint: 'SenseAudio · multi-aspect, latest',
    provider: 'senseaudio',
    caps: ['t2i', 'i2i'],
  },
  {
    id: 'senseaudio-image-1.0-260319',
    label: 'senseaudio-image-1.0',
    hint: 'SenseAudio · standard',
    provider: 'senseaudio',
    caps: ['t2i', 'i2i'],
  },
  {
    id: 'doubao-seedream-5-0-260128',
    label: 'seedream-5.0',
    hint: 'SenseAudio · ByteDance Seedream 5.0 hi-res',
    provider: 'senseaudio',
    caps: ['t2i', 'i2i'],
  },

  // AIHubMix — OpenAI-compatible /v1/images/generations. Prefixed ids stay
  // unique against the openai-provider entries; the prefix is stripped to the
  // real wire name daemon-side.
  {
    id: 'aihubmix-gpt-image-1',
    label: 'gpt-image-1 (AIHubMix)',
    hint: 'AIHubMix · OpenAI gpt-image-1',
    provider: 'aihubmix',
    caps: ['t2i', 'i2i'],
  },
  {
    id: 'aihubmix-dall-e-3',
    label: 'dall-e-3 (AIHubMix)',
    hint: 'AIHubMix · OpenAI DALL·E 3',
    provider: 'aihubmix',
    caps: ['t2i'],
  },

  // MiniMax — synchronous /v1/image_generation, Bearer auth, base_resp envelope.
  // The wire name `image-01` is mapped from the catalog id `minimax-image-01` in
  // the renderer (see MINIMAX_IMAGE_MODEL_MAP in apps/daemon/src/media.ts).
  {
    id: 'minimax-image-01',
    label: 'image-01',
    hint: 'MiniMax · text + image-to-image',
    provider: 'minimax',
    caps: ['t2i', 'i2i'],
  },

  // xAI Grok Imagine — text-to-image (1k/2k, 11+ aspect ratios).
  {
    id: 'grok-imagine-image',
    label: 'grok-imagine-image',
    hint: 'xAI · 2K text-to-image',
    provider: 'grok',
    caps: ['t2i'],
  },

  // Nano Banana — Google-compatible generateContent image path.
  {
    id: 'gemini-3.1-flash-image-preview',
    label: 'nano-banana-2',
    hint: 'Nano Banana · text-to-image',
    provider: 'nanobanana',
    caps: ['t2i'],
  },

  // ImageRouter — OpenAI-compatible routed image models.
  {
    id: 'openai/gpt-image-2',
    label: 'openai/gpt-image-2',
    hint: 'ImageRouter · routed GPT Image',
    provider: 'imagerouter',
    caps: ['t2i'],
  },
  {
    id: 'openai/gpt-image-1.5',
    label: 'openai/gpt-image-1.5',
    hint: 'ImageRouter · routed GPT Image',
    provider: 'imagerouter',
    caps: ['t2i'],
  },
  {
    id: 'black-forest-labs/FLUX-1.1-pro',
    label: 'FLUX-1.1-pro',
    hint: 'ImageRouter · Black Forest Labs',
    provider: 'imagerouter',
    caps: ['t2i'],
  },

  // OpenRouter image models.
  { id: 'openrouter/google/gemini-2.5-flash-image', label: 'gemini-flash-image (OR)', hint: 'OpenRouter · Gemini', provider: 'openrouter', caps: ['t2i'] },
  { id: 'openrouter/black-forest-labs/flux-1.1-pro', label: 'flux-1.1-pro (OR)', hint: 'OpenRouter · BFL', provider: 'openrouter', caps: ['t2i'] },
  { id: 'openrouter/recraft/recraft-v3', label: 'recraft-v3 (OR)', hint: 'OpenRouter · Recraft', provider: 'openrouter', caps: ['t2i'] },

  // Custom OpenAI-compatible image generation + edit endpoints.
  {
    id: 'custom-image',
    label: 'custom-image',
    hint: 'Custom · OpenAI-compatible endpoint',
    provider: 'custom-image',
    caps: ['t2i', 'i2i'],
  },

  // Black Forest Labs FLUX family.
  { id: 'flux-1.1-pro', label: 'flux-1.1-pro', hint: 'BFL · flagship', provider: 'bfl', caps: ['t2i', 'i2i'] },
  { id: 'flux-pro', label: 'flux-pro', hint: 'BFL', provider: 'bfl', caps: ['t2i'] },
  { id: 'flux-dev', label: 'flux-dev', hint: 'BFL · open weights', provider: 'bfl', caps: ['t2i'] },
  { id: 'flux-schnell', label: 'flux-schnell', hint: 'BFL · fast', provider: 'bfl', caps: ['t2i'] },
  { id: 'flux-kontext-pro', label: 'flux-kontext-pro', hint: 'BFL · in-context edits', provider: 'bfl', caps: ['t2i', 'i2i'] },

  // Google.
  { id: 'imagen-4', label: 'imagen-4', hint: 'Google · latest', provider: 'google', caps: ['t2i'] },
  { id: 'imagen-3', label: 'imagen-3', hint: 'Google', provider: 'google', caps: ['t2i'] },
  { id: 'gemini-3-pro-image-preview', label: 'gemini-3-pro-image', hint: 'Google · Nano Banana Pro', provider: 'google', caps: ['t2i', 'i2i'] },

  // Replicate hosted image models.
  { id: 'ideogram-v2', label: 'ideogram-v2', hint: 'Replicate · typography', provider: 'replicate', caps: ['t2i'] },
  { id: 'sdxl', label: 'stable-diffusion-xl', hint: 'Replicate · SDXL', provider: 'replicate', caps: ['t2i'] },

  // Fal.ai image models — pass any fal-ai/* path as model for custom models.
  { id: 'flux-pro-ultra', label: 'flux-pro-ultra', hint: 'Fal · FLUX 1.1 Pro Ultra · highest quality', provider: 'fal', caps: ['t2i'] },
  { id: 'flux-dev-fal', label: 'flux-dev (fal)', hint: 'Fal · FLUX Dev · open weights', provider: 'fal', caps: ['t2i'] },
  { id: 'flux-schnell-fal', label: 'flux-schnell (fal)', hint: 'Fal · FLUX Schnell · fastest / cheapest', provider: 'fal', caps: ['t2i'] },
  { id: 'ideogram-v3-fal', label: 'ideogram-v3', hint: 'Fal · Ideogram v3 · typography + design', provider: 'fal', caps: ['t2i'] },
  { id: 'recraft-v3-fal', label: 'recraft-v3', hint: 'Fal · Recraft v3 · vector + illustration', provider: 'fal', caps: ['t2i'] },
  { id: 'sd-3.5', label: 'stable-diffusion-3.5', hint: 'Fal · SD 3.5', provider: 'fal', caps: ['t2i'] },

  // Leonardo.ai models
  { id: 'leonardo-phoenix', label: 'Phoenix', hint: 'Leonardo · versatile', provider: 'leonardo', caps: ['t2i'] },
  { id: 'leonardo-kino-xl', label: 'Kino XL', hint: 'Leonardo · cinematic', provider: 'leonardo', caps: ['t2i'] },
  { id: 'leonardo-flux-dev', label: 'FLUX Dev', hint: 'Leonardo · FLUX', provider: 'leonardo', caps: ['t2i'] },
  { id: 'leonardo-flux-schnell', label: 'FLUX Schnell', hint: 'Leonardo · fast', provider: 'leonardo', caps: ['t2i'] },
  { id: 'leonardo-anime-pastel', label: 'Anime Pastel Dream', hint: 'Leonardo · anime', provider: 'leonardo', caps: ['t2i'] },

  // Midjourney via community proxies.
  { id: 'midjourney-v7', label: 'midjourney-v7', hint: 'Midjourney · via proxy', provider: 'midjourney', caps: ['t2i'] },
];

export const MEDIA_ASPECTS: MediaAspect[] = ['1:1', '16:9', '9:16', '4:3', '3:4'];

export const DEFAULT_IMAGE_MODEL =
  IMAGE_MODELS.find((m) => m.default)?.id ?? IMAGE_MODELS[0]!.id;

/**
 * Look up a model record across all surfaces by ID. Returns null if the
 * agent passes an unknown model — the dispatcher rejects with a clear
 * error so the agent re-plans instead of silently falling back.
 */
const MEDIA_MODEL_ALIASES: Readonly<Record<string, string>> = {
  'nano-banana': 'vela/nano-banana-2',
  'nano-banana-2': 'vela/nano-banana-2',
  'nano-banana-2-lite': 'vela/nano-banana-2-lite',
  // Preserve existing project metadata while removing the Codex renderer.
  'codex-gpt-image-2': 'vela/gpt-image-2',
};

export function canonicalMediaModelId(id: string): string {
  return MEDIA_MODEL_ALIASES[id] ?? id;
}

/**
 * A prompt template recommends a model family; it is not an explicit BYOK
 * provider choice. Legacy first-party templates used the unqualified
 * `gpt-image-2` family id, so keep those on the managed Cloud route while
 * preserving `gpt-image-2` for users who select OpenAI directly.
 */
export function imageModelIdForPromptTemplate(id: string): string {
  const normalized = id.trim();
  if (normalized === 'gpt-image-2') return 'vela/gpt-image-2';
  return canonicalMediaModelId(normalized);
}

export function findMediaModel(id: string): MediaModel | null {
  const canonicalId = canonicalMediaModelId(id);
  return IMAGE_MODELS.find((m) => m.id === canonicalId) ?? null;
}

export function findProvider(id: MediaProviderId): MediaProvider | null {
  return MEDIA_PROVIDERS.find((p) => p.id === id) ?? null;
}

/**
 * Resolve the provider that owns a model id. Live AIHubMix catalogue ids are
 * `aihubmix-` prefixed and absent from the static registry, so match that
 * namespace first; every other id resolves through {@link findMediaModel}.
 * Returns undefined for unknown ids.
 */
export function mediaModelProviderId(id: string): MediaProviderId | undefined {
  if (id.startsWith('aihubmix-')) return 'aihubmix';
  return findMediaModel(id)?.provider;
}

/** All model IDs grouped by surface, used for prompt-side disclosure. */
export function modelIdsBySurface(): { image: string[] } {
  return {
    image: IMAGE_MODELS.map((m) => m.id),
  };
}

/**
 * Group a flat list of {@link MediaModel} by provider while preserving
 * the catalogue order. Used by the picker to render section headers.
 */
export function groupByProvider(models: MediaModel[]): Array<{
  provider: MediaProvider;
  models: MediaModel[];
}> {
  const order: MediaProviderId[] = [];
  const map = new Map<MediaProviderId, MediaModel[]>();
  for (const m of models) {
    if (!map.has(m.provider)) {
      order.push(m.provider);
      map.set(m.provider, []);
    }
    map.get(m.provider)!.push(m);
  }
  return order
    .map((id) => {
      const provider = findProvider(id);
      const list = map.get(id) ?? [];
      return provider ? { provider, models: list } : null;
    })
    .filter((entry): entry is { provider: MediaProvider; models: MediaModel[] } => entry != null);
}
