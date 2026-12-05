import type { EngineSettings } from '../types/studio';
import { bridgeFetch } from '../utils/bridgeClient';
import {
  DEFAULT_OPENROUTER_TASK_MODELS,
  TASK_ROUTING_META,
  type AITaskKind,
  type OpenRouterModelInfo,
} from '../data/openrouterModels';

export interface OpenRouterKeyStatus {
  ok: boolean;
  source: 'settings' | 'env' | 'none';
  label?: string;
  isFreeTier?: boolean;
  remainingDaily?: number;
  dailyLimit?: number;
  error?: string;
}

export function resolveOpenRouterKey(settings: EngineSettings): {
  key: string;
  source: 'settings' | 'env' | 'none';
} {
  const fromSettings = settings.openrouterApiKey?.trim();
  if (fromSettings) return { key: fromSettings, source: 'settings' };
  const env = (import.meta as unknown as { env?: Record<string, string | undefined> }).env;
  const fromEnv = env?.VITE_OPENROUTER_API_KEY?.trim();
  if (fromEnv) return { key: fromEnv, source: 'env' };
  return { key: '', source: 'none' };
}

export async function testOpenRouterConnection(
  settings: EngineSettings
): Promise<OpenRouterKeyStatus> {
  const { key, source } = resolveOpenRouterKey(settings);
  if (!key) {
    return { ok: false, source: 'none', error: 'No OpenRouter API key configured.' };
  }
  try {
    const res = await fetch('https://openrouter.ai/api/v1/auth/key', {
      headers: { Authorization: `Bearer ${key}` },
    });
    if (!res.ok) {
      return { ok: false, source, error: `HTTP ${res.status} — Invalid or expired key` };
    }
    const json = await res.json();
    const d = json?.data ?? {};
    return {
      ok: true,
      source,
      label: d.label,
      isFreeTier: Boolean(d.is_free_tier),
      remainingDaily: d.free_model_daily_requests?.remaining,
      dailyLimit: d.free_model_daily_requests?.limit,
    };
  } catch {
    return { ok: false, source, error: 'Network error reaching OpenRouter.' };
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
  taskKind: AITaskKind = 'chat'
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

  // 2. OpenRouter Smart Task-Routed Free Models (with automatic failover cascade)
  const { key: orKey } = resolveOpenRouterKey(settings);
  if (orKey) {
    const primaryModel =
      settings.openrouterTaskModels?.[taskKind] || DEFAULT_OPENROUTER_TASK_MODELS[taskKind];
    const meta = TASK_ROUTING_META.find((t) => t.key === taskKind);
    const candidates = Array.from(
      new Set([primaryModel, ...(meta?.fallbacks ?? []), 'openrouter/free'])
    );

    for (const modelId of candidates) {
      try {
        const res = await fetch('https://openrouter.ai/api/v1/chat/completions', {
          method: 'POST',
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

  // 2. Google Gemini API (if user entered free Gemini key in Preferences)
  if (settings.geminiApiKey.trim()) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${encodeURIComponent(
          settings.geminiApiKey.trim()
        )}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            system_instruction: { parts: [{ text: systemPrompt }] },
            contents: [{ role: 'user', parts: [{ text: prompt }] }],
          }),
        }
      );
      if (res.ok) {
        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) return text;
      }
    } catch {
      // fall through to next provider
    }
  }

  // 3. Groq API (if user entered free Groq key in Preferences)
  if (settings.groqApiKey.trim()) {
    try {
      const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
        method: 'POST',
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
      if (res.ok) {
        const data = await res.json();
        const text = data?.choices?.[0]?.message?.content;
        if (text) return text;
      }
    } catch {
      // fall through to free zero-key web endpoint
    }
  }

  // 4. Zero-key Free Web POST (Pollinations OpenAI-compatible)
  try {
    const postRes = await fetch('https://text.pollinations.ai/openai', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'openai',
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: prompt },
        ],
      }),
    });
    if (postRes.ok) {
      const data = await postRes.json();
      const text = data?.choices?.[0]?.message?.content;
      if (text) return text;
    }
  } catch {
    // fallback to GET below
  }

  const encoded = encodeURIComponent(`${systemPrompt}\n\nUser request:\n${prompt}`.slice(0, 1800));
  const res = await fetch(`https://text.pollinations.ai/${encoded}`);
  if (!res.ok) {
    throw new Error('Free web AI endpoint unavailable. Configure Ollama, Gemini, or Groq in Preferences (Ctrl+,).');
  }
  return await res.text();
}

/**
 * Generates an image using:
 * 1) Local ComfyUI via Bridge (Local / Hybrid mode)
 * 2) Hugging Face FLUX.1-schnell (if huggingfaceToken is provided)
 * 3) Zero-key Free Pollinations Flux URL
 */
export async function generateAIImage(
  prompt: string,
  options: { width?: number; height?: number; seed?: number },
  settings: EngineSettings
): Promise<string> {
  const width = options.width ?? 1280;
  const height = options.height ?? 720;
  const seed = options.seed ?? Math.floor(Math.random() * 1_000_000);

  if (settings.mode !== 'web-free') {
    try {
      const res = await bridgeFetch(settings.localBridgeUrl, '/api/image/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          comfyUiUrl: settings.comfyUiUrl,
          prompt,
          width,
          height,
          seed,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.imageUrl) return data.imageUrl;
      }
    } catch {
      if (settings.mode === 'local') {
        throw new Error('Local ComfyUI bridge is offline. Start `npm.cmd run bridge` and ComfyUI.');
      }
    }
  }

  // Optional Hugging Face Inference FLUX.1-schnell
  if (settings.huggingfaceToken.trim()) {
    try {
      const hfRes = await fetch(
        'https://api-inference.huggingface.co/models/black-forest-labs/FLUX.1-schnell',
        {
          method: 'POST',
          headers: {
            Authorization: `Bearer ${settings.huggingfaceToken.trim()}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ inputs: prompt }),
        }
      );
      if (hfRes.ok) {
        const blob = await hfRes.blob();
        return await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onloadend = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(blob);
        });
      }
    } catch {
      // fall back to zero-key Pollinations Flux
    }
  }

  const cleanPrompt = encodeURIComponent(prompt.trim() || 'cinematic film still, atmospheric lighting');
  return `https://image.pollinations.ai/prompt/${cleanPrompt}?width=${width}&height=${height}&seed=${seed}&nologo=true`;
}

/**
 * Upscales an image via Local Upscayl-NCNN Vulkan binary (via Bridge).
 */
export async function upscaleImageLocal(
  imageUrl: string,
  settings: EngineSettings
): Promise<{ upscaledUrl: string; engine: string }> {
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

  const res = await bridgeFetch(settings.localBridgeUrl, '/api/upscayl', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageUrl: payloadUrl,
      binaryPath: settings.upscaylBinaryPath,
      model: settings.upscaylModel,
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || 'Local Upscayl-NCNN engine unavailable.');
  }
  return await res.json();
}
