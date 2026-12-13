import type { EngineSettings, SceneItem, StudioProject } from '../types/studio';
import { upscaleImageCanvasFallback } from './upscaylEngine';
import { bridgeFetch } from '../utils/bridgeClient';
import { loadMediaBlob } from '../utils/mediaDb';
import { renderAnimaticPreviewFallback } from '../utils/videoRenderer';
import {
  DEFAULT_OPENROUTER_TASK_MODELS,
  TASK_ROUTING_META,
  type AITaskKind,
  type OpenRouterModelInfo,
} from '../data/openrouterModels';

export interface OpenRouterKeyStatus {
  ok: boolean;
  source: 'settings' | 'server' | 'none';
  label?: string;
  isFreeTier?: boolean;
  remainingDaily?: number;
  dailyLimit?: number;
  usedDaily?: number;
  rateLimited?: boolean;
  error?: string;
}

export function resolveOpenRouterKey(settings: EngineSettings): {
  key: string;
  source: 'settings' | 'server' | 'none';
} {
  const fromSettings = settings.openrouterApiKey?.trim();
  if (fromSettings) return { key: fromSettings, source: 'settings' };
  // Never read VITE_* provider secrets from browser bundles — server-managed keys run via `/api/ai/chat`
  return { key: '', source: 'none' };
}

export async function testOpenRouterConnection(
  settings: EngineSettings
): Promise<OpenRouterKeyStatus> {
  const { key } = resolveOpenRouterKey(settings);
  if (!key) {
    // Check server-managed `/api/ai/health` proxy (Vercel Serverless or Local Bridge)
    try {
      const sRes = await fetch('/api/ai/health');
      if (sRes.ok) {
        const sData = await sRes.json();
        if (sData?.providers?.openrouter) {
          const q = sData.openrouterQuota;
          return {
            ok: q?.valid !== false,
            source: 'server',
            label: q?.label || 'Server-Managed Proxy (@openrouter/sdk)',
            isFreeTier: Boolean(q?.isFreeTier ?? true),
            remainingDaily: typeof q?.remainingDaily === 'number' ? q.remainingDaily : undefined,
            dailyLimit: typeof q?.dailyLimit === 'number' ? q.dailyLimit : undefined,
            usedDaily: typeof q?.usedDaily === 'number' ? q.usedDaily : undefined,
            rateLimited: Boolean(q?.rateLimited),
            error: q?.rateLimited
              ? 'OpenRouter free daily quota reached (0 remaining). Resilient auto-fallback is active.'
              : q?.valid === false
                ? `OpenRouter server key invalid (HTTP ${q.status || 401})`
                : undefined,
          };
        }
      }
    } catch {
      // ignore
    }
    return { ok: false, source: 'none', error: 'No OpenRouter API key configured on server or in session.' };
  }
  try {
    const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) {
      return { ok: false, source: 'settings', error: `HTTP ${res.status} — Invalid or expired key` };
    }
    const json = await res.json();
    const d = json?.data ?? {};
    const remainingDaily = d.free_model_daily_requests?.remaining;
    const dailyLimit = d.free_model_daily_requests?.limit;
    const rateLimited = Boolean(d.is_free_tier) && remainingDaily === 0;
    return {
      ok: true,
      source: 'settings',
      label: d.label,
      isFreeTier: Boolean(d.is_free_tier),
      remainingDaily,
      dailyLimit,
      usedDaily: d.free_model_daily_requests?.used,
      rateLimited,
      error: rateLimited
        ? 'Free daily quota reached (0 remaining). Auto-fallback to Groq/Gemini/Free Cloud active.'
        : undefined,
    };
  } catch {
    return { ok: false, source: 'settings', error: 'Network error reaching OpenRouter.' };
  }
}

export async function fetchLiveOpenRouterFreeModels(): Promise<OpenRouterModelInfo[]> {
  const res = await fetch('https://openrouter.ai/api/v1/models');
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const data = Array.isArray(json?.data) ? json.data : [];
  return data
    .filter(
      (m: { id?: string; pricing?: { prompt?: string; completion?: string } }) =>
        typeof m.id === 'string' &&
        (m.id.endsWith(':free') ||
          m.id === 'openrouter/free' ||
          (m.pricing?.prompt === '0' && m.pricing?.completion === '0'))
    )
    .map((m: { id: string; name?: string; context_length?: number }) => ({
      id: m.id,
      name: m.name || m.id,
      contextK: Math.round((m.context_length ?? 128000) / 1000),
      specialty: 'Live OpenRouter Free Model',
      bestFor: ['story', 'storyboard', 'visual', 'reasoning', 'chat'] as AITaskKind[],
    }));
}

export interface BridgeHealth {
  online: boolean;
  services?: {
    ollama: boolean;
    comfyui: boolean;
    upscayl: boolean;
    ffmpeg: boolean;
    localAudio: boolean;
  };
}

/**
 * Checks whether the local Creator X Bridge (server/index.mjs) is running.
 */
export async function checkLocalBridge(settings: EngineSettings): Promise<BridgeHealth> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 1600);
    const res = await bridgeFetch(settings.localBridgeUrl, '/api/health', {
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!res.ok) return { online: false };
    const data = await res.json();
    return { online: true, services: data.services };
  } catch {
    return { online: false };
  }
}

/**
 * Generates text using:
 * 1) Local Ollama via Bridge (Local / Hybrid mode)
 * 2) Gemini Free Tier API (if geminiApiKey is provided)
 * 3) Groq Free Tier API (if groqApiKey is provided)
 * 4) Zero-key Pollinations OpenAI-compatible POST endpoint (with GET fallback)
 */
export async function generateAIText(
  prompt: string,
  systemPrompt: string,
  settings: EngineSettings,
  taskKind: AITaskKind = 'chat',
  options?: { skipServerProxy?: boolean }
): Promise<string> {
  // 1. Local Ollama via Bridge (when explicitly in local mode or bridge available)
  if (settings.mode === 'local') {
    try {
      const res = await bridgeFetch(settings.localBridgeUrl, '/api/llm/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ollamaUrl: settings.ollamaUrl,
          model: settings.ollamaModel,
          system: systemPrompt,
          prompt,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.text) return data.text;
      }
    } catch {
      throw new Error('Local Bridge or Ollama is offline. Run `npm.cmd run bridge` and start Ollama.');
    }
  }

  // 2. Server-Managed AI Proxy (`/api/ai/chat` — runs @openrouter/sdk streaming + fallbacks cleanly on server)
  const primaryModel =
    settings.openrouterTaskModels?.[taskKind] || DEFAULT_OPENROUTER_TASK_MODELS[taskKind];
  const meta = TASK_ROUTING_META.find((t) => t.key === taskKind);
  const candidates = Array.from(
    new Set([primaryModel, 'nvidia/nemotron-3-ultra-550b-a55b:free', ...(meta?.fallbacks ?? []), 'openrouter/free'])
  );

  if (!options?.skipServerProxy) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 32000);
      const proxyRes = await fetch('/api/ai/chat', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system: systemPrompt,
          prompt,
          models: candidates,
          apiKey: settings.openrouterApiKey?.trim() || undefined,
        }),
      });
      clearTimeout(timer);
      if (proxyRes.ok) {
        const proxyData = await proxyRes.json();
        if (proxyData?.ok && typeof proxyData.text === 'string' && proxyData.text.trim()) {
          return proxyData.text.trim();
        }
      }
    } catch {
      // Server proxy unavailable (e.g. offline static file://) — fall through cleanly
    }
  }

  // 2b. Optional user-supplied session OpenRouter key (if explicitly typed in Settings & direct CORS call needed)
  const { key: orKey } = resolveOpenRouterKey(settings);
  if (orKey) {
    for (const modelId of candidates) {
      try {
        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 22000);
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          signal: controller.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${orKey}`,
            'HTTP-Referer': typeof window !== 'undefined' ? window.location.origin : 'https://creator-x-studio.vercel.app',
            'X-Title': 'Creator X Studio',
          },
          body: JSON.stringify({
            model: modelId,
            messages: [
              { role: 'system', content: systemPrompt },
              { role: 'user', content: prompt },
            ],
          }),
        });
        clearTimeout(timer);
        if (res.status === 429) {
          const errTxt = await res.text().catch(() => '');
          if (/free-models-per-day|daily/i.test(errTxt)) break;
        }
        if (res.ok) {
          const data = await res.json();
          const content = data?.choices?.[0]?.message?.content;
          if (typeof content === 'string' && content.trim()) {
            return content.trim();
          }
        }
      } catch {
        // cascade to next free model
      }
    }
  }

  // 3. Hybrid Local Ollama fallback if OpenRouter wasn't used
  if (settings.mode === 'hybrid') {
    try {
      const res = await bridgeFetch(settings.localBridgeUrl, '/api/llm/chat', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ollamaUrl: settings.ollamaUrl,
          model: settings.ollamaModel,
          system: systemPrompt,
          prompt,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.text) return data.text;
      }
    } catch {
      // fall through
    }
  }

  // 4. Google Gemini API (if user entered free Gemini key in Preferences)
  if (settings.geminiApiKey.trim()) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          settings.geminiApiKey.trim()
        )}`,
        {
          method: 'POST',
          signal: controller.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
          }),
        }
      );
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
      }
    } catch {
      // fall through to next provider
    }
  }

  // 5. Groq API (if user entered free Groq key in Preferences)
  if (settings.groqApiKey.trim()) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${settings.groqApiKey.trim()}`,
        },
        body: JSON.stringify({
          model: 'llama-3.3-70b-versatile',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
        }),
      });
      clearTimeout(timer);
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text) return text;
      }
    } catch {
      // fall through to free zero-key web endpoint
    }
  }

  // 6. Zero-key Free Web POST (Pollinations OpenAI-compatible with explicit timeout & transient 429/5xx backoff)
  const sleepMs = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 20000);
      const postRes = await fetch('https://text.pollinations.ai/openai', {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: 'openai',
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: prompt },
          ],
        }),
      });
      clearTimeout(timer);
      if (postRes.ok) {
        const data = await postRes.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text) return text;
      }
      if (attempt === 0 && [429, 502, 503, 504].includes(postRes.status)) {
        await sleepMs(1200);
        continue;
      }
      break;
    } catch {
      if (attempt === 0) {
        await sleepMs(1200);
        continue;
      }
    }
  }

  const encoded = encodeURIComponent(`${systemPrompt}\n\nUser request:\n${prompt}`.slice(0, 1800));
  let res: Response | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 16000);
    try {
      res = await fetch(`https://text.pollinations.ai/${encoded}`, { signal: controller.signal });
      clearTimeout(timer);
      if (res.ok) return await res.text();
      if (attempt === 0 && [429, 502, 503, 504].includes(res.status)) {
        await sleepMs(1200);
        continue;
      }
      break;
    } catch (err) {
      clearTimeout(timer);
      if (attempt === 0) {
        await sleepMs(1200);
        continue;
      }
      throw err;
    }
  }
  throw new Error('AI providers rate-limited or offline. Add OpenRouter credits or Gemini/Groq key in Setup.');
}

export type ReferenceRole = 'character' | 'style' | 'start_frame' | 'end_frame';

export interface ImageReferenceInput {
  mediaId?: string;
  dataUrl?: string;
  url?: string;
  role: ReferenceRole;
  weight: number;
  label?: string;
}

export interface GenerateAIImageOptions {
  model?: string;
  negativePrompt?: string;
  referenceImages?: ImageReferenceInput[];
  seed?: number;
  aspectRatio?: StudioProject['aspectRatio'];
  width?: number;
  height?: number;
  steps?: number;
  cfgScale?: number;
  signal?: AbortSignal;
}

export interface GenerateAIImageResult {
  imageUrl: string;
  modelUsed: string;
  seedUsed: number;
  width: number;
  height: number;
}

export type GenerationErrorCode =
  | 'RATE_LIMITED'
  | 'PROVIDER_OFFLINE'
  | 'AUTH_MISSING'
  | 'NETWORK_ERROR'
  | 'INVALID_RESPONSE';

export class GenerationError extends Error {
  code: GenerationErrorCode;
  title: string;
  provider: string;
  hint: string;
  retryAfterSec?: number;

  constructor(opts: {
    code: GenerationErrorCode;
    title: string;
    message: string;
    provider: string;
    hint: string;
    retryAfterSec?: number;
  }) {
    super(opts.message);
    this.name = 'GenerationError';
    this.code = opts.code;
    this.title = opts.title;
    this.provider = opts.provider;
    this.hint = opts.hint;
    this.retryAfterSec = opts.retryAfterSec;
  }
}

export interface FormattedGenerationError {
  code: GenerationErrorCode;
  title: string;
  message: string;
  provider: string;
  hint: string;
  retryAfterSec?: number;
}

export function formatGenerationError(err: unknown): FormattedGenerationError {
  if (err instanceof GenerationError) {
    return {
      code: err.code,
      title: err.title,
      message: err.message,
      provider: err.provider,
      hint: err.hint,
      retryAfterSec: err.retryAfterSec,
    };
  }
  const raw = err instanceof Error ? err.message : String(err || 'Generation failed.');
  if (/429|rate.?limit|45\s*sec|cooldown|quota/i.test(raw)) {
    return {
      code: 'RATE_LIMITED',
      title: 'Provider Rate Limit Reached',
      message: raw,
      provider: 'Cloud Image Provider',
      hint: 'Wait for the cooldown to finish, or configure a free Hugging Face Token or Local ComfyUI in AI Settings for unlimited generation.',
      retryAfterSec: 45,
    };
  }
  if (/offline|ECONNREFUSED|bridge|fetch failed|network/i.test(raw)) {
    return {
      code: 'PROVIDER_OFFLINE',
      title: 'AI Engine Offline / Unreachable',
      message: raw,
      provider: 'Local / Network Engine',
      hint: 'Check your internet connection, start Local AI Bridge (`npm run bridge`), or switch Engine Mode to Hybrid / Web Free in Settings.',
    };
  }
  return {
    code: 'INVALID_RESPONSE',
    title: 'Generation Failed',
    message: raw || 'The AI provider could not complete this generation request.',
    provider: 'AI Engine',
    hint: 'Review your prompt or switch provider/model in AI Settings and click Retry.',
  };
}

const POLLINATIONS_COOLDOWN_MS = 45_000;
let lastPollinationsRequestAt = 0;
let openrouterImageSkipUntil = 0;

export function resetPollinationsCooldownForTests() {
  lastPollinationsRequestAt = 0;
}

export function resolveImageDimensions(
  aspectRatio: StudioProject['aspectRatio'] = '16:9',
  explicitWidth?: number,
  explicitHeight?: number
): { width: number; height: number } {
  if (explicitWidth && explicitHeight) {
    return { width: explicitWidth, height: explicitHeight };
  }
  switch (aspectRatio) {
    case '9:16':
      return { width: 768, height: 1344 };
    case '1:1':
      return { width: 1024, height: 1024 };
    case '2.39:1':
      return { width: 1536, height: 640 }; // True 2.39:1 anamorphic widescreen (divisible by 64)
    case '16:9':
    default:
      return { width: 1280, height: 720 };
  }
}

export function resolveVideoDimensions(
  aspectRatio: StudioProject['aspectRatio'] = '16:9'
): { width: number; height: number } {
  switch (aspectRatio) {
    case '9:16':
      return { width: 720, height: 1280 };
    case '1:1':
      return { width: 960, height: 960 };
    case '2.39:1':
      return { width: 1280, height: 536 }; // Anamorphic 2.39:1 (even / divisible by 8)
    case '16:9':
    default:
      return { width: 1280, height: 720 };
  }
}

async function blobToDataUrl(blob: Blob): Promise<string> {
  return await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Failed to encode Blob to data URL'));
    reader.readAsDataURL(blob);
  });
}

async function resolveMediaSourceToDataUrl(source?: {
  mediaId?: string;
  dataUrl?: string;
  url?: string;
}): Promise<string | undefined> {
  if (!source) return undefined;
  if (source.dataUrl?.startsWith('data:')) return source.dataUrl;
  if (source.mediaId) {
    const blob = await loadMediaBlob(source.mediaId);
    if (blob) return await blobToDataUrl(blob);
  }
  if (source.url) {
    if (source.url.startsWith('data:')) return source.url;
    if (source.url.startsWith('blob:')) {
      const res = await fetch(source.url);
      return await blobToDataUrl(await res.blob());
    }
    if (source.url.startsWith('https://')) {
      try {
        const res = await fetch(source.url, { mode: 'cors' });
        if (res.ok) return await blobToDataUrl(await res.blob());
      } catch {
        return source.url; // server can safely fetch https:// URL directly
      }
    }
  }
  return undefined;
}

function mapUiImageModelToProviders(uiModel?: string): {
  hfModel: string;
  pollinationsModel: string;
} {
  const m = (uiModel || '').toLowerCase();
  if (m.includes('photoreal') || m.includes('cinema')) {
    return {
      hfModel: 'stabilityai/stable-diffusion-xl-base-1.0',
      pollinationsModel: 'flux-realism',
    };
  }
  if (m.includes('3d') || m.includes('stylized')) {
    return {
      hfModel: 'playgroundai/playground-v2.5-1024px-aesthetic',
      pollinationsModel: 'flux-3d',
    };
  }
  if (m.includes('flux')) {
    return {
      hfModel: 'black-forest-labs/FLUX.1-schnell',
      pollinationsModel: 'flux',
    };
  }
  return {
    hfModel: 'black-forest-labs/FLUX.1-schnell',
    pollinationsModel: 'flux',
  };
}

/**
 * Unified AI Image Generator (`generateAIImage`):
 * Transmits `model`, `negativePrompt`, `referenceImages` (resolved from IndexedDB `mediaId`s),
 * `seed`, and `aspectRatio` (including `2.39:1` -> `1536x640`) across:
 * 1) Local ComfyUI via Bridge (`/api/image/generate` with real `LoadImage -> VAEEncode` reference conditioning)
 * 2) Hugging Face Inference API (mapped to selected model + `negative_prompt` / `width` / `height` / `seed`)
 * 3) Pollinations Flux model-mapped endpoint (`model=flux | flux-realism | flux-3d`)
 */
export async function generateAIImage(
  prompt: string,
  options: GenerateAIImageOptions,
  settings: EngineSettings
): Promise<GenerateAIImageResult> {
  const { width, height } = resolveImageDimensions(
    options.aspectRatio,
    options.width,
    options.height
  );
  const seed = options.seed ?? Math.floor(Math.random() * 900_000) + 100_000;
  const negativePrompt = options.negativePrompt?.trim() || '';
  const refs = options.referenceImages ?? [];
  const { hfModel, pollinationsModel } = mapUiImageModelToProviders(options.model);

  // Resolve reference images from IndexedDB `mediaId` / URLs for provider transmission
  const resolvedRefs = await Promise.all(
    refs.map(async (r) => {
      const dataUrl = await resolveMediaSourceToDataUrl(r);
      return {
        role: r.role,
        weight: r.weight,
        label: r.label,
        dataUrl,
      };
    })
  );
  const validRefs = resolvedRefs.filter((r) => Boolean(r.dataUrl));

  // 1. Local ComfyUI Bridge (supports reference image VAEEncode conditioning + exact checkpoint selection)
  if (settings.mode !== 'web-free') {
    try {
      const res = await bridgeFetch(settings.localBridgeUrl, '/api/image/generate', {
        method: 'POST',
        signal: options.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          comfyUiUrl: settings.comfyUiUrl,
          checkpoint: settings.preferredComfyCheckpoint?.trim() || undefined,
          model: options.model,
          prompt,
          negativePrompt,
          width,
          height,
          seed,
          steps: options.steps,
          cfgScale: options.cfgScale,
          referenceImages: validRefs,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.imageUrl) {
          return {
            imageUrl: data.imageUrl,
            modelUsed: data.engine || options.model || 'ComfyUI',
            seedUsed: seed,
            width,
            height,
          };
        }
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
      if (settings.mode === 'local') {
        throw new GenerationError({
          code: 'PROVIDER_OFFLINE',
          title: 'Local ComfyUI Engine Offline',
          message: 'Local ComfyUI bridge is unreachable while Engine Mode is set to Local Only.',
          provider: 'Local ComfyUI',
          hint: 'Start Local Bridge & ComfyUI, or switch Engine Mode to Hybrid / Web Free in Settings.',
        });
      }
    }
  }

  // If cloud text-to-image is used AND visual reference images exist, extract concise visual traits via VL model if OpenRouter key is available
  let conditionedPrompt = prompt.trim() || 'cinematic film still, atmospheric lighting';
  if (validRefs.length > 0) {
    const refLabels = validRefs
      .map((r) => `${r.role} ref${r.label ? ` (${r.label})` : ''} [weight ${r.weight.toFixed(2)}]`)
      .join(', ');
    const { key: orKey } = resolveOpenRouterKey(settings);
    const firstRefData = validRefs[0].dataUrl;
    if (orKey && firstRefData?.startsWith('data:image/')) {
      try {
        const vlRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
          signal: options.signal,
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${orKey}`,
            'X-Title': 'Creator X Studio Reference Conditioning',
          },
          body: JSON.stringify({
            model: 'nvidia/nemotron-3.5-super-vl:free',
            messages: [
              {
                role: 'user',
                content: [
                  {
                    type: 'text',
                    text: 'Describe the exact facial features, hair, skin tone, clothing, and color palette in 1 concise phrase (max 35 words) for strict image-generation identity lock.',
                  },
                  { type: 'image_url', image_url: { url: firstRefData } },
                ],
              },
            ],
          }),
        });
        if (vlRes.ok) {
          const vlJson = await vlRes.json();
          const desc = vlJson?.choices?.[0]?.message?.content?.trim();
          if (desc) {
            conditionedPrompt = `${conditionedPrompt} | Reference visual lock (${refLabels}): ${desc}`;
          }
        }
      } catch {
        // non-fatal if VL rate-limited
      }
    }
  }

  // 1.5 Optional OpenRouter Image Generation (watermark-free when credits/key allow; 5-min cooldown on 402/403)
  const { key: orImageKey } = resolveOpenRouterKey(settings);
  if (orImageKey && Date.now() >= openrouterImageSkipUntil) {
    try {
      const orImagePrompt = negativePrompt
        ? `${conditionedPrompt}. Avoid: ${negativePrompt}`
        : conditionedPrompt;
      const orRes = await fetch('https://openrouter.ai/api/v1/chat/completions', {
        method: 'POST',
        signal: options.signal,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${orImageKey}`,
          'X-Title': 'Creator X Studio Image Generation',
        },
        body: JSON.stringify({
          model: 'google/gemini-3.1-flash-lite-image',
          modalities: ['image', 'text'],
          messages: [{ role: 'user', content: orImagePrompt }],
        }),
      });
      if (orRes.status === 402 || orRes.status === 403) {
        openrouterImageSkipUntil = Date.now() + 5 * 60_000;
      } else if (orRes.ok) {
        const orJson = await orRes.json();
        const imageUrl = orJson?.choices?.[0]?.message?.images?.[0]?.image_url?.url;
        if (
          typeof imageUrl === 'string' &&
          (imageUrl.startsWith('data:image/') || imageUrl.startsWith('https://'))
        ) {
          return {
            imageUrl,
            modelUsed: 'OpenRouter (Nano Banana 2 Lite)',
            seedUsed: seed,
            width,
            height,
          };
        }
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
    }
  }

  // 2. Hugging Face Inference API (model-mapped + negative_prompt + dimensions + seed)
  let hfFailureReason = '';
  if (settings.huggingfaceToken.trim()) {
    const hfEndpoints = [
      `https://router.huggingface.co/hf-inference/models/${hfModel}`,
      `https://api-inference.huggingface.co/models/${hfModel}`,
    ];
    for (const endpoint of hfEndpoints) {
      try {
        const hfRes = await fetch(endpoint, {
          method: 'POST',
          signal: options.signal,
          headers: {
            Authorization: `Bearer ${settings.huggingfaceToken.trim()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            inputs: conditionedPrompt,
            parameters: {
              ...(negativePrompt ? { negative_prompt: negativePrompt } : {}),
              width,
              height,
              seed,
              ...(typeof options.steps === 'number' ? { num_inference_steps: options.steps } : {}),
              ...(typeof options.cfgScale === 'number' ? { guidance_scale: options.cfgScale } : {}),
            },
          }),
        });
        const ct = hfRes.headers.get('content-type') || '';
        if (hfRes.ok && ct.startsWith('image/')) {
          const blob = await hfRes.blob();
          if (blob.size > 1000) {
            const dataUrl = await blobToDataUrl(blob);
            return {
              imageUrl: dataUrl,
              modelUsed: `HF (${hfModel.split('/')[1] || hfModel})`,
              seedUsed: seed,
              width,
              height,
            };
          }
        }
        if (hfRes.status === 429) {
          hfFailureReason = 'Hugging Face rate limit reached (429).';
        } else if (hfRes.status === 401 || hfRes.status === 403) {
          hfFailureReason = 'Hugging Face token invalid or lacks inference permission.';
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
        hfFailureReason = err instanceof Error ? err.message : 'Hugging Face request failed.';
      }
    }
  }

  // 2.5 Optional Vercel Serverless Proxy (/api/ai/image -> reads server HUGGINGFACE_TOKEN / OPENROUTER_API_KEY)
  if (
    typeof window !== 'undefined' &&
    settings.mode !== 'local' &&
    !settings.huggingfaceToken.trim()
  ) {
    try {
      const proxyRes = await fetch('/api/ai/image', {
        method: 'POST',
        signal: options.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: conditionedPrompt,
          negativePrompt,
          model: hfModel,
          width,
          height,
          seed,
          steps: options.steps,
          cfgScale: options.cfgScale,
        }),
      });
      if (proxyRes.ok) {
        const proxyJson = await proxyRes.json();
        if (
          typeof proxyJson?.imageUrl === 'string' &&
          (proxyJson.imageUrl.startsWith('data:image/') || proxyJson.imageUrl.startsWith('https://'))
        ) {
          return {
            imageUrl: proxyJson.imageUrl,
            modelUsed: String(proxyJson.modelUsed || 'Server Image Proxy'),
            seedUsed: seed,
            width,
            height,
          };
        }
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
    }
  }

  // 3. Pollinations Flux API with 45s Free Tier Cooldown Protection + Real Blob Validation
  // Prevents saving Pollinations' "Free limit reached: 1 free image every 45 seconds" banner image as an asset.
  const elapsedMs = Date.now() - lastPollinationsRequestAt;
  if (lastPollinationsRequestAt > 0 && elapsedMs < POLLINATIONS_COOLDOWN_MS) {
    const waitSec = Math.max(1, Math.ceil((POLLINATIONS_COOLDOWN_MS - elapsedMs) / 1000));
    throw new GenerationError({
      code: 'RATE_LIMITED',
      title: `Free Image Cooldown Active (${waitSec}s remaining)`,
      message: `Pollinations free tier allows 1 image every 45 seconds.${hfFailureReason ? ` (${hfFailureReason})` : ''} Wait ${waitSec}s before generating again.`,
      provider: 'Pollinations Free',
      hint: 'Wait for the countdown, or add a Hugging Face Token / run Local ComfyUI in AI Settings for unlimited fast generation.',
      retryAfterSec: waitSec,
    });
  }

  const fullPollinationsPrompt = negativePrompt
    ? `${conditionedPrompt} --no ${negativePrompt}`
    : conditionedPrompt;
  const encoded = encodeURIComponent(fullPollinationsPrompt.slice(0, 1600));

  const attemptUrls = [
    `https://image.pollinations.ai/prompt/${encoded}?model=${encodeURIComponent(
      pollinationsModel
    )}&width=${width}&height=${height}&seed=${seed}&nologo=true`,
    `https://image.pollinations.ai/prompt/${encoded}?model=flux&width=${Math.min(width, 768)}&height=${Math.min(height, 768)}&seed=${seed}&nologo=true`,
  ];

  let pollRes: Response | null = null;
  let pollCt = '';
  let lastStatus = 0;

  for (let attempt = 0; attempt < attemptUrls.length; attempt++) {
    try {
      const res = await fetch(attemptUrls[attempt], { signal: options.signal });
      const ct = (res.headers.get('content-type') || '').toLowerCase();
      pollRes = res;
      pollCt = ct;
      lastStatus = res.status;

      if (res.status === 429) {
        lastPollinationsRequestAt = Date.now();
        break;
      }
      if (res.ok && ct.startsWith('image/')) {
        lastPollinationsRequestAt = Date.now();
        break;
      }
      // Retry on transient 5xx / non-image JSON from Pollinations
      if (attempt < attemptUrls.length - 1 && (res.status >= 500 || !ct.startsWith('image/'))) {
        await new Promise((r) => setTimeout(r, 1500));
        continue;
      }
    } catch (err) {
      if ((err as Error)?.name === 'AbortError') throw err;
      if (attempt === attemptUrls.length - 1) {
        throw new GenerationError({
          code: 'NETWORK_ERROR',
          title: 'Image Service Unreachable',
          message: err instanceof Error ? err.message : 'Network error connecting to image provider.',
          provider: 'Pollinations Free',
          hint: 'Check your internet connection, retry, or enable Local ComfyUI in AI Settings.',
        });
      }
      await new Promise((r) => setTimeout(r, 1200));
    }
  }

  if (!pollRes) {
    throw new GenerationError({
      code: 'NETWORK_ERROR',
      title: 'Image Service Unreachable',
      message: 'No response received from image provider.',
      provider: 'Pollinations Free',
      hint: 'Check your internet connection or switch Engine Mode in AI Settings.',
    });
  }

  if (pollRes.status === 429) {
    const retryHdr = Number(pollRes.headers.get('retry-after') || '45');
    const retryAfterSec = Number.isFinite(retryHdr) && retryHdr > 0 ? retryHdr : 45;
    throw new GenerationError({
      code: 'RATE_LIMITED',
      title: 'Free Image Limit Reached',
      message: 'Pollinations free tier rate limit reached (1 free image every 45 seconds).',
      provider: 'Pollinations Free',
      hint: 'Wait 45 seconds and click Retry, or add a free Hugging Face Token / Local ComfyUI in AI Settings.',
      retryAfterSec,
    });
  }

  if (!pollRes.ok || !pollCt.startsWith('image/')) {
    let detail = '';
    if (pollCt.includes('json')) {
      try {
        const j = await pollRes.json();
        detail = j?.error || j?.message || '';
      } catch {
        // ignore parse error
      }
    }
    throw new GenerationError({
      code: 'INVALID_RESPONSE',
      title: `Image Provider Error (${lastStatus || 'Bad Response'})`,
      message: `Image server returned ${lastStatus || 'an invalid'} (${pollCt || 'unknown'})${detail ? `: ${detail}` : ' response instead of an image.'}`,
      provider: 'Pollinations Free',
      hint: 'Pollinations free tier is temporarily busy. Click Retry in a few seconds, or add a Hugging Face Token / Local ComfyUI in AI Settings.',
      retryAfterSec: lastStatus >= 500 ? 5 : 45,
    });
  }

  const pollBlob = await pollRes.blob();
  if (pollBlob.size < 4000) {
    throw new GenerationError({
      code: 'RATE_LIMITED',
      title: 'Incomplete / Blocked Image Returned',
      message: `Provider returned an undersized placeholder (${pollBlob.size} bytes) likely due to free-tier throttling.`,
      provider: 'Pollinations Free',
      hint: 'Wait 45 seconds and retry, or configure Hugging Face Token / Local ComfyUI.',
      retryAfterSec: 45,
    });
  }

  const verifiedDataUrl = await blobToDataUrl(pollBlob);

  return {
    imageUrl: verifiedDataUrl,
    modelUsed: `Pollinations (${pollinationsModel})`,
    seedUsed: seed,
    width,
    height,
  };
}

export interface GenerateAIVideoOptions {
  project: StudioProject;
  scene: SceneItem;
  model: string;
  genMode: 'i2v' | 'first-last' | 't2v';
  prompt: string;
  negativePrompt?: string;
  motionIntensity: 'low' | 'balanced' | 'high';
  durationSec: number;
  fps: 24 | 30 | 60;
  aspectRatio: StudioProject['aspectRatio'];
  seed: number;
  startFrame?: { mediaId?: string; url?: string };
  endFrame?: { mediaId?: string; url?: string };
  signal?: AbortSignal;
  onProgress?: (percent: number, stageLabel?: string) => void;
}

export interface GenerateAIVideoResult {
  blob: Blob;
  modelUsed: string;
  seedUsed: number;
  isAnimaticFallback: boolean;
}

/**
 * Real AI Video Generation Pipeline (`generateAIVideo`):
 * 1) If user explicitly selected `"Offline Animatic Preview"`, runs `renderAnimaticPreviewFallback` with `ignoreExistingVideoUrl: true`.
 * 2) Dispatches to Local Bridge `/api/video/generate` (ComfyUI Wan 2.1/2.2 I2V, Wan First+Last Frame, or LTX-Video).
 * 3) Dispatches to Hugging Face Video Inference API (`Wan-AI/Wan2.1-I2V-14B-480P` / `Wan-AI/Wan2.1-T2V-1.3B` / `Lightricks/LTX-Video`) if `huggingfaceToken` is set.
 * 4) If no AI video backend/provider is online or configured, cleanly falls back to `renderAnimaticPreviewFallback` (fresh from keyframes, NEVER reusing old `videoUrl`) and flags `isAnimaticFallback: true`.
 */
export async function generateAIVideo(
  opts: GenerateAIVideoOptions,
  settings: EngineSettings
): Promise<GenerateAIVideoResult> {
  const { width, height } = resolveVideoDimensions(opts.aspectRatio);
  const explicitOffline = opts.model.toLowerCase().includes('offline animatic');

  // Resolve fresh keyframe binaries strictly from `startFrame` / `endFrame` (never `scene.videoUrl`)
  const startFrameDataUrl =
    opts.genMode !== 't2v' ? await resolveMediaSourceToDataUrl(opts.startFrame) : undefined;
  const endFrameDataUrl =
    opts.genMode === 'first-last' ? await resolveMediaSourceToDataUrl(opts.endFrame) : undefined;

  if (!explicitOffline) {
    // 1. Local Bridge ComfyUI Video Engine (Wan 2.1 / Wan 2.2 / LTX-Video)
    if (settings.mode !== 'web-free') {
      try {
        opts.onProgress?.(12, 'Dispatching to Local ComfyUI Video Engine...');
        const res = await bridgeFetch(settings.localBridgeUrl, '/api/video/generate', {
          method: 'POST',
          signal: opts.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            comfyUiUrl: settings.comfyUiUrl,
            model: opts.model,
            genMode: opts.genMode,
            prompt: opts.prompt,
            negativePrompt: opts.negativePrompt,
            motionIntensity: opts.motionIntensity,
            durationSec: opts.durationSec,
            fps: opts.fps,
            width,
            height,
            seed: opts.seed,
            startFrameDataUrl,
            endFrameDataUrl,
          }),
        });
        if (res.ok) {
          opts.onProgress?.(92, 'Downloading rendered AI video clip...');
          const blob = await res.blob();
          if (blob.size > 0) {
            const modelHeader = res.headers.get('X-Model-Used') || opts.model;
            opts.onProgress?.(100, 'Complete');
            return {
              blob,
              modelUsed: modelHeader,
              seedUsed: opts.seed,
              isAnimaticFallback: false,
            };
          }
        } else if (settings.mode === 'local') {
          const errData = await res.json().catch(() => ({}));
          throw new GenerationError({
            code: 'PROVIDER_OFFLINE',
            title: 'Local Video Engine Unavailable',
            message:
              errData.error ||
              'Local ComfyUI video engine unavailable. Install Wan 2.1/LTX-Video nodes or switch to Hybrid/Offline Animatic mode.',
            provider: 'Local ComfyUI Video',
            hint: 'Start Local AI Bridge + ComfyUI with Wan 2.1/LTX nodes, or switch Engine Mode to Hybrid in AI Settings.',
          });
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
        if (err instanceof GenerationError) throw err;
        if (settings.mode === 'local') {
          throw new GenerationError({
            code: 'PROVIDER_OFFLINE',
            title: 'Local Video Engine Offline',
            message: err instanceof Error ? err.message : 'Local ComfyUI bridge unreachable.',
            provider: 'Local ComfyUI Video',
            hint: 'Start `npm run bridge` + ComfyUI, or switch to Hybrid / Offline Animatic mode.',
          });
        }
      }
    }

    // 2. Hugging Face Cloud Video Inference (Wan 2.1 / LTX-Video)
    if (settings.huggingfaceToken.trim()) {
      const mLower = opts.model.toLowerCase();
      const hfVideoModel = mLower.includes('ltx')
        ? 'Lightricks/LTX-Video'
        : startFrameDataUrl && opts.genMode !== 't2v'
        ? 'Wan-AI/Wan2.1-I2V-14B-480P'
        : 'Wan-AI/Wan2.1-T2V-1.3B';
      try {
        opts.onProgress?.(18, `Generating via ${hfVideoModel}...`);
        const numFrames = Math.max(17, Math.min(81, Math.round(opts.durationSec * opts.fps)));
        const hfBody =
          startFrameDataUrl && opts.genMode !== 't2v'
            ? {
                inputs: startFrameDataUrl,
                parameters: {
                  prompt: opts.prompt,
                  negative_prompt: opts.negativePrompt,
                  num_frames: numFrames,
                  fps: opts.fps,
                  seed: opts.seed,
                  guidance_scale:
                    opts.motionIntensity === 'high'
                      ? 7.0
                      : opts.motionIntensity === 'low'
                      ? 4.5
                      : 6.0,
                },
              }
            : {
                inputs: opts.prompt,
                parameters: {
                  negative_prompt: opts.negativePrompt,
                  num_frames: numFrames,
                  fps: opts.fps,
                  seed: opts.seed,
                },
              };

        const hfRes = await fetch(`https://api-inference.huggingface.co/models/${hfVideoModel}`, {
          method: 'POST',
          signal: opts.signal,
          headers: {
            Authorization: `Bearer ${settings.huggingfaceToken.trim()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify(hfBody),
        });
        if (hfRes.ok) {
          const blob = await hfRes.blob();
          if (blob.size > 0) {
            opts.onProgress?.(100, 'Complete');
            return {
              blob,
              modelUsed: `HF (${hfVideoModel.split('/')[1]})`,
              seedUsed: opts.seed,
              isAnimaticFallback: false,
            };
          }
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
      }
    }
    // 2.5 Optional Vercel Serverless Video Proxy (/api/ai/video -> reads server HUGGINGFACE_TOKEN)
    if (
      typeof window !== 'undefined' &&
      settings.mode !== 'local' &&
      !settings.huggingfaceToken.trim()
    ) {
      try {
        const mLower = opts.model.toLowerCase();
        const hfVideoModel = mLower.includes('ltx')
          ? 'Lightricks/LTX-Video'
          : startFrameDataUrl && opts.genMode !== 't2v'
            ? 'Wan-AI/Wan2.1-I2V-14B-480P'
            : 'Wan-AI/Wan2.1-T2V-1.3B';
        const numFrames = Math.max(17, Math.min(81, Math.round(opts.durationSec * opts.fps)));
        const proxyRes = await fetch('/api/ai/video', {
          method: 'POST',
          signal: opts.signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            prompt: opts.prompt,
            negativePrompt: opts.negativePrompt,
            model: hfVideoModel,
            startFrameDataUrl: opts.genMode !== 't2v' ? startFrameDataUrl : undefined,
            numFrames,
            fps: opts.fps,
            seed: opts.seed,
          }),
        });
        if (proxyRes.ok) {
          const blob = await proxyRes.blob();
          if (blob.size > 0) {
            opts.onProgress?.(100, 'Complete');
            return {
              blob,
              modelUsed: proxyRes.headers.get('X-Model-Used') || 'Server Video Proxy',
              seedUsed: opts.seed,
              isAnimaticFallback: false,
            };
          }
        }
      } catch (err) {
        if ((err as Error)?.name === 'AbortError') throw err;
      }
    }
  }

  // 3. Explicit Offline Animatic Preview Fallback (builds fresh from current startFrame/endFrame, NEVER reusing old scene.videoUrl)
  opts.onProgress?.(10, 'Rendering Offline Animatic Preview...');
  const freshSceneSnapshot: SceneItem = {
    ...opts.scene,
    durationSec: opts.durationSec,
    videoUrl: undefined,
    videoMediaId: undefined,
    startFrame: {
      ...opts.scene.startFrame,
      imageUrl: opts.startFrame?.url ?? opts.scene.startFrame.imageUrl,
      mediaId: opts.startFrame?.mediaId ?? opts.scene.startFrame.mediaId,
    },
    endFrame: {
      ...opts.scene.endFrame,
      imageUrl:
        opts.genMode === 'first-last'
          ? opts.endFrame?.url ?? opts.scene.endFrame.imageUrl
          : undefined,
      mediaId:
        opts.genMode === 'first-last'
          ? opts.endFrame?.mediaId ?? opts.scene.endFrame.mediaId
          : undefined,
    },
  };

  const blob = await renderAnimaticPreviewFallback(opts.project, [freshSceneSnapshot], {
    width,
    height,
    fps: opts.fps,
    includeSubtitles: false,
    includeAudio: false,
    ignoreExistingVideoUrl: true,
    signal: opts.signal,
    onProgress: (pct) => opts.onProgress?.(pct, 'Rendering Animatic Preview...'),
  });

  return {
    blob,
    modelUsed: explicitOffline
      ? 'Offline Animatic Preview'
      : `${opts.model} (Animatic Fallback — configure ComfyUI Video or HF Token for AI Video)`,
    seedUsed: opts.seed,
    isAnimaticFallback: true,
  };
}

export interface UpscaylStatusResult {
  installed: boolean;
  binaryPath: string | null;
  modelsDir: string | null;
  availableModels: string[];
}

export async function checkUpscaylStatus(
  settings: EngineSettings
): Promise<UpscaylStatusResult> {
  try {
    const qs = new URLSearchParams({
      binaryPath: settings.upscaylBinaryPath || 'upscayl-bin',
      modelsPath: settings.upscaylModelsPath || '',
    });
    const res = await bridgeFetch(settings.localBridgeUrl, `/api/upscayl/status?${qs.toString()}`);
    if (!res.ok) return { installed: false, binaryPath: null, modelsDir: null, availableModels: [] };
    return await res.json();
  } catch {
    return { installed: false, binaryPath: null, modelsDir: null, availableModels: [] };
  }
}

/**
 * Upscales an image via Local Upscayl-NCNN Vulkan binary (via Bridge).
 * Automatically falls back to progressive browser Canvas crisp upscaling if local upscayl-bin is offline.
 */
export async function upscaleImageLocal(
  imageUrl: string,
  settings: EngineSettings,
  overrides?: {
    model?: string;
    scale?: 2 | 3 | 4;
    format?: 'png' | 'jpg' | 'webp';
    tta?: boolean;
  }
): Promise<{ upscaledUrl: string; engine: string }> {
  const model = overrides?.model ?? settings.upscaylModel ?? 'upscayl-standard-4x';
  const scale = overrides?.scale ?? settings.upscaylScale ?? 4;
  const format = overrides?.format ?? settings.upscaylFormat ?? 'png';
  const tta = overrides?.tta ?? Boolean(settings.upscaylTta);

  let payloadUrl = imageUrl;
  if (imageUrl.startsWith('blob:')) {
    const blobRes = await fetch(imageUrl);
    const blob = await blobRes.blob();
    payloadUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(String(reader.result || ''));
      reader.onerror = () => reject(new Error('Failed to read image blob'));
      reader.readAsDataURL(blob);
    });
  }

  try {
    const res = await bridgeFetch(settings.localBridgeUrl, '/api/upscayl', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageUrl: payloadUrl,
        binaryPath: settings.upscaylBinaryPath,
        modelsPath: settings.upscaylModelsPath || '',
        model,
        scale,
        format,
        tileSize: settings.upscaylTileSize ?? 0,
        gpuId: settings.upscaylGpuId || 'auto',
        compression: settings.upscaylCompression ?? 0,
        tta,
      }),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch {
    // Bridge offline or upscayl-bin not installed: proceed to crisp browser fallback below
  }

  if (typeof document !== 'undefined') {
    const fallback = await upscaleImageCanvasFallback(payloadUrl, {
      scale,
      format,
      compression: settings.upscaylCompression ?? 0,
      model,
    });
    return {
      upscaledUrl: fallback.upscaledUrl,
      engine: fallback.engine,
    };
  }

  throw new Error('Local Upscayl-NCNN engine unavailable.');
}

export interface KeyframePairVLMResult {
  status: 'checked' | 'unavailable' | 'error';
  model?: string;
  summary: string;
}

/**
 * Real VLM visual continuity inspection comparing First Frame (A) vs Last Frame (B).
 * Never fabricates visual scores when Vision credentials/URLs are unavailable.
 */
export async function inspectKeyframePairWithVLM(
  startSource: string | undefined,
  endSource: string | undefined,
  shotLabel: string,
  settings: EngineSettings
): Promise<KeyframePairVLMResult> {
  if (!startSource || !endSource) {
    return {
      status: 'unavailable',
      summary: 'Both First Frame (A) and Last Frame (B) are required before running visual continuity inspection.',
    };
  }
  const { key: orKey } = resolveOpenRouterKey(settings);
  if (!orKey) {
    return {
      status: 'unavailable',
      summary:
        'OpenRouter Vision credentials are not configured in active Engine Settings; deterministic readiness checks remain shown above.',
    };
  }

  const [startUrl, endUrl] = await Promise.all([
    resolveMediaSourceToDataUrl({ url: startSource }),
    resolveMediaSourceToDataUrl({ url: endSource }),
  ]);

  if (!startUrl || !endUrl) {
    return {
      status: 'unavailable',
      summary: 'Unable to resolve local blob frames into Vision-compatible payloads for inspection.',
    };
  }

  try {
    const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${orKey}`,
        'X-Title': 'Creator X Studio VLM Continuity Check',
      },
      body: JSON.stringify({
        model: 'nvidia/nemotron-3.5-super-vl:free',
        messages: [
          {
            role: 'user',
            content: [
              {
                type: 'text',
                text: `Compare these two sequential keyframes for shot "${shotLabel}" (Frame A start -> Frame B end). Briefly verify in 3 crisp bullet points: (1) character face/wardrobe consistency, (2) background/lighting continuity, and (3) any visual discontinuity risking video interpolation morphing.`,
              },
              { type: 'image_url', image_url: { url: startUrl } },
              { type: 'image_url', image_url: { url: endUrl } },
            ],
          },
        ],
      }),
    });
    if (!res.ok) {
      return {
        status: 'error',
        summary: `Vision provider returned HTTP ${res.status}. Try again later or verify API quota.`,
      };
    }
    const json = await res.json();
    const content = json?.choices?.[0]?.message?.content?.trim();
    if (!content) {
      return { status: 'error', summary: 'Vision provider returned an empty analysis.' };
    }
    return {
      status: 'checked',
      model: 'nvidia/nemotron-3.5-super-vl:free',
      summary: content,
    };
  } catch (err) {
    return {
      status: 'error',
      summary: err instanceof Error ? err.message : 'Vision request failed.',
    };
  }
}
