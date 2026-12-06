/**
 * Upscayl-NCNN Integration Module for Creator X Studio
 * Modeled after https://github.com/upscayl/upscayl & https://github.com/upscayl/upscayl-ncnn
 *
 * Provides:
 *  - Official Upscayl model registry (matching Upscayl Desktop models-list)
 *  - Safe upscayl-bin CLI argument builder (-i, -o, -n, -m, -s, -t, -g, -f, -c, -x)
 *  - High-quality progressive browser Canvas fallback when local Vulkan binary is offline
 */

export interface UpscaylModelDefinition {
  id: string;
  label: string;
  description: string;
  defaultScale: 2 | 3 | 4;
  category: 'photo' | 'art' | 'cinema' | 'fast';
}

export const UPSCAYL_MODELS: UpscaylModelDefinition[] = [
  {
    id: 'upscayl-standard-4x',
    label: 'Upscayl Standard 4x',
    description: 'Balanced general-purpose AI upscaler for photos & cinematic frames',
    defaultScale: 4,
    category: 'photo',
  },
  {
    id: 'upscayl-lite-4x',
    label: 'Upscayl Lite 4x',
    description: 'Faster lightweight 4x upscaler for quick previews & lower VRAM',
    defaultScale: 4,
    category: 'fast',
  },
  {
    id: 'realesrgan-x4plus',
    label: 'Real-ESRGAN x4+ (Classic)',
    description: 'Classic Real-ESRGAN NCNN model for film frames & CGI renders',
    defaultScale: 4,
    category: 'cinema',
  },
  {
    id: 'high-fidelity-4x',
    label: 'High Fidelity 4x',
    description: 'Preserves fine film grain, skin texture, and original sharpness',
    defaultScale: 4,
    category: 'cinema',
  },
  {
    id: 'digital-art-4x',
    label: 'Digital Art 4x',
    description: 'Optimized for concept art, illustrations, 2D animation & stylized frames',
    defaultScale: 4,
    category: 'art',
  },
  {
    id: 'ultrasharp-4x',
    label: 'UltraSharp 4x',
    description: 'High micro-detail photo & texture enhancement',
    defaultScale: 4,
    category: 'photo',
  },
  {
    id: 'remacri-4x',
    label: 'Remacri 4x',
    description: 'Natural sharp texture recovery for realistic scenes',
    defaultScale: 4,
    category: 'photo',
  },
  {
    id: 'ultramix-balanced-4x',
    label: 'UltraMix Balanced 4x',
    description: 'Hybrid balanced detail for mixed photo & CGI assets',
    defaultScale: 4,
    category: 'cinema',
  },
  {
    id: 'realesrgan-x4plus-anime',
    label: 'Anime / 2D 4x',
    description: 'Crisp line-art and cel-shaded anime frame upscaling',
    defaultScale: 4,
    category: 'art',
  },
];

export interface UpscaylCliOptions {
  inputPath: string;
  outputPath: string;
  model?: string;
  modelsPath?: string;
  scale?: 2 | 3 | 4;
  tileSize?: number; // 0 = auto, or >= 32
  gpuId?: string; // 'auto' or '0', '0,1'
  format?: 'png' | 'jpg' | 'webp';
  compression?: number; // 0..100
  tta?: boolean; // -x Test-Time Augmentation
}

export function sanitizeUpscaylModel(model?: string): string {
  const cleaned = String(model || 'realesrgan-x4plus')
    .trim()
    .replace(/[^a-zA-Z0-9_-]/g, '');
  return cleaned || 'realesrgan-x4plus';
}

export function sanitizeUpscaylGpuId(gpuId?: string): string | null {
  const raw = String(gpuId || '').trim().toLowerCase();
  if (!raw || raw === 'auto') return null;
  if (/^\d+(,\d+)*$/.test(raw)) return raw;
  return null;
}

/**
 * Builds official upscayl-ncnn (`upscayl-bin`) CLI arguments cleanly and safely.
 */
export function buildUpscaylCliArgs(opts: UpscaylCliOptions): string[] {
  const safeModel = sanitizeUpscaylModel(opts.model);
  const scale = opts.scale === 2 || opts.scale === 3 || opts.scale === 4 ? opts.scale : 4;
  const format =
    opts.format === 'jpg' || opts.format === 'webp' || opts.format === 'png'
      ? opts.format
      : 'png';
  const tile =
    typeof opts.tileSize === 'number' && Number.isFinite(opts.tileSize)
      ? opts.tileSize <= 0
        ? 0
        : Math.max(32, Math.min(1024, Math.round(opts.tileSize)))
      : 0;
  const compression =
    typeof opts.compression === 'number' && Number.isFinite(opts.compression)
      ? Math.max(0, Math.min(100, Math.round(opts.compression)))
      : 0;

  const args: string[] = [
    '-i',
    opts.inputPath,
    '-o',
    opts.outputPath,
    '-n',
    safeModel,
    '-s',
    String(scale),
    '-f',
    format,
  ];

  if (opts.modelsPath && opts.modelsPath.trim()) {
    args.push('-m', opts.modelsPath.trim());
  }
  if (tile > 0) {
    args.push('-t', String(tile));
  }
  const safeGpu = sanitizeUpscaylGpuId(opts.gpuId);
  if (safeGpu) {
    args.push('-g', safeGpu);
  }
  if (compression > 0) {
    args.push('-c', String(compression));
  }
  if (opts.tta) {
    args.push('-x');
  }

  return args;
}

/**
 * High-quality progressive browser fallback upscaler (2x stepped bicubic + subtle unsharp mask).
 * Used automatically when local upscayl-bin Vulkan engine is not installed or offline.
 */
export async function upscaleImageCanvasFallback(
  imageUrl: string,
  opts: {
    scale?: 2 | 3 | 4;
    format?: 'png' | 'jpg' | 'webp';
    compression?: number;
    model?: string;
  } = {}
): Promise<{ upscaledUrl: string; engine: string; width: number; height: number }> {
  const scale = opts.scale === 2 || opts.scale === 3 || opts.scale === 4 ? opts.scale : 4;
  const format = opts.format ?? 'png';
  const mime =
    format === 'jpg' ? 'image/jpeg' : format === 'webp' ? 'image/webp' : 'image/png';
  const quality =
    format === 'png'
      ? undefined
      : Math.max(0.5, Math.min(1, 1 - (opts.compression ?? 0) / 100));

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.crossOrigin = 'anonymous';
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Failed to load image for fallback upscaling'));
    el.src = imageUrl;
  });

  const srcW = Math.max(1, img.naturalWidth || img.width);
  const srcH = Math.max(1, img.naturalHeight || img.height);
  // Cap maximum dimension to 4096px in browser canvas to prevent GPU OOM
  const maxDim = 4096;
  const rawTargetW = srcW * scale;
  const rawTargetH = srcH * scale;
  const clampFactor = Math.min(1, maxDim / Math.max(rawTargetW, rawTargetH));
  const targetW = Math.max(1, Math.round(rawTargetW * clampFactor));
  const targetH = Math.max(1, Math.round(rawTargetH * clampFactor));

  // Progressive 2x stepping produces noticeably cleaner edges than a single 4x jump
  let curCanvas = document.createElement('canvas');
  curCanvas.width = srcW;
  curCanvas.height = srcH;
  const initCtx = curCanvas.getContext('2d');
  if (!initCtx) throw new Error('Canvas 2D context unavailable');
  initCtx.drawImage(img, 0, 0, srcW, srcH);

  let curW = srcW;
  let curH = srcH;
  while (curW * 2 <= targetW && curH * 2 <= targetH) {
    const nextW = curW * 2;
    const nextH = curH * 2;
    const next = document.createElement('canvas');
    next.width = nextW;
    next.height = nextH;
    const nctx = next.getContext('2d');
    if (!nctx) break;
    nctx.imageSmoothingEnabled = true;
    nctx.imageSmoothingQuality = 'high';
    nctx.drawImage(curCanvas, 0, 0, nextW, nextH);
    curCanvas = next;
    curW = nextW;
    curH = nextH;
  }

  if (curW !== targetW || curH !== targetH) {
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = targetW;
    finalCanvas.height = targetH;
    const fctx = finalCanvas.getContext('2d');
    if (fctx) {
      fctx.imageSmoothingEnabled = true;
      fctx.imageSmoothingQuality = 'high';
      fctx.drawImage(curCanvas, 0, 0, targetW, targetH);
      curCanvas = finalCanvas;
    }
  }

  // Subtle luminance-safe sharpen pass (3x3 unsharp kernel)
  const outCtx = curCanvas.getContext('2d');
  if (outCtx && targetW * targetH <= 4096 * 4096) {
    try {
      const imgData = outCtx.getImageData(0, 0, targetW, targetH);
      const src = new Uint8ClampedArray(imgData.data);
      const dst = imgData.data;
      const amount = 0.22;
      for (let y = 1; y < targetH - 1; y += 1) {
        const row = y * targetW;
        for (let x = 1; x < targetW - 1; x += 1) {
          const i = (row + x) * 4;
          const up = ((y - 1) * targetW + x) * 4;
          const dn = ((y + 1) * targetW + x) * 4;
          const lf = (row + x - 1) * 4;
          const rt = (row + x + 1) * 4;
          for (let c = 0; c < 3; c += 1) {
            const center = src[i + c];
            const blur = (src[up + c] + src[dn + c] + src[lf + c] + src[rt + c]) * 0.25;
            const sharpened = center + (center - blur) * amount;
            dst[i + c] = sharpened < 0 ? 0 : sharpened > 255 ? 255 : sharpened;
          }
        }
      }
      outCtx.putImageData(imgData, 0, 0);
    } catch {
      // Cross-origin tainted canvas fallback: keep smooth scaled canvas without pixel readback
    }
  }

  const upscaledUrl = curCanvas.toDataURL(mime, quality);
  return {
    upscaledUrl,
    engine: `Upscayl Crisp ${scale}x (Browser Fallback · ${sanitizeUpscaylModel(opts.model)})`,
    width: targetW,
    height: targetH,
  };
}
