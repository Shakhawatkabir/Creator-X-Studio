import type { SceneItem, StudioProject } from '../types/studio';
import { buildColorGradeFilter, getEffectiveVignette } from './colorFilter';

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function drawCover(
  ctx: CanvasRenderingContext2D,
  img: HTMLImageElement,
  w: number,
  h: number,
  zoom = 1
) {
  const imgRatio = img.width / img.height;
  const canvasRatio = w / h;
  let drawW = w;
  let drawH = h;
  if (imgRatio > canvasRatio) {
    drawH = h * zoom;
    drawW = drawH * imgRatio;
  } else {
    drawW = w * zoom;
    drawH = drawW / imgRatio;
  }
  const x = (w - drawW) / 2;
  const y = (h - drawH) / 2;
  ctx.drawImage(img, x, y, drawW, drawH);
}

/**
 * Renders either the full project timeline or a single scene into a REAL playable
 * WebM video file right inside the browser (works on Vercel Web & Local PC with zero installs).
 */
export async function renderScenesToVideoBlob(
  project: StudioProject,
  scenesToRender: SceneItem[],
  options: {
    width: number;
    height: number;
    fps: number;
    includeSubtitles?: boolean;
    onProgress?: (percent: number) => void;
  }
): Promise<Blob> {
  const { width, height, fps, includeSubtitles = true, onProgress } = options;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Preload available start/end frame images
  const loadedFrames = await Promise.all(
    scenesToRender.map(async (s) => ({
      scene: s,
      startImg: s.startFrame.upscaledUrl || s.startFrame.imageUrl
        ? await loadImage((s.startFrame.upscaledUrl || s.startFrame.imageUrl)!)
        : null,
      endImg: s.endFrame.upscaledUrl || s.endFrame.imageUrl
        ? await loadImage((s.endFrame.upscaledUrl || s.endFrame.imageUrl)!)
        : null,
    }))
  );

  const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
    ? 'video/webm;codecs=vp9'
    : 'video/webm';

  const stream = canvas.captureStream(fps);
  const recorder = new MediaRecorder(stream, {
    mimeType,
    videoBitsPerSecond: width >= 1920 ? 5_000_000 : 2_500_000,
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  recorder.start();

  const totalSec = Math.max(
    1,
    scenesToRender.reduce((acc, s) => acc + s.durationSec, 0)
  );
  const colorFilter = buildColorGradeFilter(project.colorGrade);
  const vignette = getEffectiveVignette(project.colorGrade);
  const overlays = (project.trackStates?.V2?.visible ?? true) ? project.overlayClips ?? [] : [];

  // Render at real-time cadence (capped smoothly so a 15s timeline renders in ~3-5s fast mode)
  const speedMultiplier = 3; // 3x faster-than-realtime canvas encoding
  const frameIntervalMs = Math.max(16, Math.round(1000 / (fps * speedMultiplier)));
  let elapsedTotal = 0;

  for (const item of loadedFrames) {
    const { scene, startImg, endImg } = item;
    const totalFrames = Math.max(12, Math.round(scene.durationSec * Math.min(fps, 24)));

    for (let f = 0; f < totalFrames; f++) {
      const t = f / Math.max(1, totalFrames - 1); // 0 -> 1 progress inside scene
      const zoom = 1 + t * 0.08; // smooth Ken Burns camera push-in

      ctx.save();
      ctx.fillStyle = '#0b0c0f';
      ctx.fillRect(0, 0, width, height);
      ctx.filter = colorFilter;

      if (startImg) {
        ctx.globalAlpha = 1;
        drawCover(ctx, startImg, width, height, zoom);
        if (endImg && t > 0.35) {
          ctx.globalAlpha = Math.min(1, (t - 0.35) / 0.65);
          drawCover(ctx, endImg, width, height, 1.08 - (1 - t) * 0.06);
        }
      } else {
        // Cinema title card fallback when no image frame was generated yet
        const grad = ctx.createLinearGradient(0, 0, width, height);
        grad.addColorStop(0, '#121b28');
        grad.addColorStop(0.5, '#13151d');
        grad.addColorStop(1, '#261a14');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, width, height);

        ctx.filter = 'none';
        ctx.fillStyle = '#22d3ee';
        ctx.font = `bold ${Math.round(height * 0.028)}px monospace`;
        ctx.textAlign = 'center';
        ctx.fillText(`SCENE ${scene.order} • ${scene.cameraMove.toUpperCase()}`, width / 2, height * 0.42);

        ctx.fillStyle = '#f4f4f5';
        ctx.font = `bold ${Math.round(height * 0.052)}px sans-serif`;
        ctx.fillText(scene.title, width / 2, height * 0.5);

        ctx.fillStyle = '#a1a1aa';
        ctx.font = `${Math.round(height * 0.025)}px sans-serif`;
        ctx.fillText(scene.description.slice(0, 78), width / 2, height * 0.57);
      }
      ctx.restore();

      // Render V2 Overlays (Titles, Lower Thirds, Solid Color Generators, Gradients) synced from Edit Page!
      const activeOverlays = overlays.filter(
        (ov) => elapsedTotal >= ov.startTimeSec && elapsedTotal <= ov.startTimeSec + ov.durationSec
      );
      for (const ov of activeOverlays) {
        ctx.save();
        ctx.globalAlpha = ov.opacity / 100;
        if (ov.kind === 'solid') {
          ctx.fillStyle = ov.bgColor;
          ctx.fillRect(0, 0, width, height);
        } else if (ov.kind === 'gradient') {
          const g = ctx.createLinearGradient(0, 0, width, height);
          g.addColorStop(0, ov.color);
          g.addColorStop(1, ov.bgColor);
          ctx.fillStyle = g;
          ctx.fillRect(0, 0, width, height);
        } else if (ov.kind === 'title' || ov.kind === 'lower-third') {
          const cx = width / 2 + (ov.posX / 100) * width;
          const cy = height / 2 + (ov.posY / 100) * height;
          const scaledFont = Math.round((ov.fontSize / 720) * height * 1.45);
          ctx.font = `bold ${scaledFont}px sans-serif`;
          ctx.textAlign = ov.kind === 'lower-third' ? 'left' : 'center';
          if (ov.kind === 'lower-third') {
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(cx - 16, cy - scaledFont, width * 0.42, scaledFont * 2.1);
            ctx.fillStyle = ov.bgColor;
            ctx.fillRect(cx - 16, cy - scaledFont, 6, scaledFont * 2.1);
          }
          ctx.fillStyle = ov.color;
          ctx.fillText(ov.text || '', cx, cy);
          if (ov.subtext) {
            ctx.font = `600 ${Math.round(scaledFont * 0.42)}px sans-serif`;
            ctx.fillStyle = '#d4d4d8';
            ctx.fillText(ov.subtext, cx, cy + scaledFont * 0.65);
          }
        }
        ctx.restore();
      }

      // Vignette overlay
      if (vignette > 0) {
        const rad = ctx.createRadialGradient(
          width / 2,
          height / 2,
          width * 0.25,
          width / 2,
          height / 2,
          width * 0.72
        );
        rad.addColorStop(0, 'rgba(0,0,0,0)');
        rad.addColorStop(1, `rgba(0,0,0,${Math.min(0.85, vignette / 100)})`);
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, width, height);
      }

      // Burn-in subtitles if voiceover exists
      if (includeSubtitles && scene.voiceoverText.trim()) {
        const fontSize = Math.round(height * 0.032);
        ctx.font = `600 ${fontSize}px sans-serif`;
        ctx.textAlign = 'center';
        const text = scene.voiceoverText.trim();
        const textW = Math.min(width * 0.84, ctx.measureText(text).width + 40);
        const boxH = fontSize * 1.9;
        const boxY = height - boxH - height * 0.06;
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fillRect((width - textW) / 2, boxY, textW, boxH);
        ctx.fillStyle = '#ffffff';
        ctx.fillText(text, width / 2, boxY + fontSize * 1.25, width * 0.8);
      }

      elapsedTotal += scene.durationSec / totalFrames;
      onProgress?.(Math.min(99, Math.round((elapsedTotal / totalSec) * 100)));
      await new Promise((r) => setTimeout(r, frameIntervalMs));
    }
  }

  recorder.stop();
  const blob = await donePromise;
  onProgress?.(100);
  return blob;
}

export function triggerBlobDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
