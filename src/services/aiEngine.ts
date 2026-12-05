import type { EngineSettings } from '../types/studio';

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
    const timer = setTimeout(() => controller.abort(), 1800);
    const res = await fetch(`${settings.localBridgeUrl}/api/health`, {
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
 * Generates text using either Local Ollama (via Bridge) or Free Web Text endpoint.
 */
export async function generateAIText(
  prompt: string,
  systemPrompt: string,
  settings: EngineSettings
): Promise<string> {
  if (settings.mode !== 'web-free') {
    try {
      const res = await fetch(`${settings.localBridgeUrl}/api/llm/chat`, {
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
      if (settings.mode === 'local') {
        throw new Error('Local Bridge or Ollama is not reachable. Start `npm run bridge` and Ollama.');
      }
    }
  }

  // Free Web fallback (Pollinations Open Text API — no key required)
  const fullPrompt = `${systemPrompt}\n\nUser request:\n${prompt}`;
  const encoded = encodeURIComponent(fullPrompt);
  const res = await fetch(`https://text.pollinations.ai/${encoded}`);
  if (!res.ok) {
    throw new Error('Free web AI endpoint returned an error. Try configuring Ollama or an API key in Settings.');
  }
  return await res.text();
}

/**
 * Generates an image URL using either Local ComfyUI (via Bridge) or Free Web Pollinations Flux.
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
      const res = await fetch(`${settings.localBridgeUrl}/api/image/generate`, {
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
        throw new Error('Local ComfyUI bridge is offline.');
      }
    }
  }

  // Free Web Flux image generation (Pollinations)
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
  const res = await fetch(`${settings.localBridgeUrl}/api/upscayl`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      imageUrl,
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
