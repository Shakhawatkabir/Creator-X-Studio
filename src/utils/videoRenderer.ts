import type { AudioClipItem, DataBurnInSettings, SceneItem, StudioProject, SubtitleStyle } from '../types/studio';
import {
  buildColorGradeFilter,
  getEffectiveColorGrade,
  getEffectiveVignette,
} from './colorFilter';
import { evaluateAudioVolumeAt, evaluateSceneTransformAt } from './keyframes';
import { connectFairlightChain, inferSfxPreset, synthesizeProceduralSfxBuffer } from './audioTools';
import { computeSceneFxVisuals } from '../data/resolveFxCatalog';

function formatBurnInTimecode(sec: number, fps: number): string {
  const totalSec = Math.max(0, sec);
  const h = 1 + Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.floor(totalSec % 60);
  const f = Math.floor((totalSec - Math.floor(totalSec)) * Math.max(1, fps));
  return [h, m, s, f].map((n) => String(n).padStart(2, '0')).join(':');
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function loadVideo(url: string): Promise<HTMLVideoElement | null> {
  return new Promise((resolve) => {
    const vid = document.createElement('video');
    vid.crossOrigin = 'anonymous';
    vid.muted = true;
    vid.playsInline = true;
    vid.preload = 'auto';
    const done = (ok: boolean) => {
      vid.onloadeddata = null;
      vid.onerror = null;
      resolve(ok ? vid : null);
    };
    const timer = setTimeout(() => done(false), 5000);
    vid.onloadeddata = () => {
      clearTimeout(timer);
      done(true);
    };
    vid.onerror = () => {
      clearTimeout(timer);
      done(false);
    };
    vid.src = url;
  });
}

function seekVideoTo(vid: HTMLVideoElement, targetSec: number): Promise<void> {
  return new Promise((resolve) => {
    const clamped = Math.max(0, Math.min(Math.max(0.01, (vid.duration || 10) - 0.04), targetSec));
    if (Math.abs(vid.currentTime - clamped) < 0.03) {
      resolve();
      return;
    }
    const timer = setTimeout(resolve, 140);
    const onSeeked = () => {
      clearTimeout(timer);
      vid.removeEventListener('seeked', onSeeked);
      resolve();
    };
    vid.addEventListener('seeked', onSeeked);
    try {
      vid.currentTime = clamped;
    } catch {
      clearTimeout(timer);
      resolve();
    }
  });
}

function drawCoverSource(
  ctx: CanvasRenderingContext2D,
  source: HTMLImageElement | HTMLVideoElement,
  srcW: number,
  srcH: number,
  w: number,
  h: number
) {
  if (!srcW || !srcH) return;
  const imgRatio = srcW / srcH;
  const canvasRatio = w / h;
  let drawW = w;
  let drawH = h;
  if (imgRatio > canvasRatio) {
    drawH = h;
    drawW = drawH * imgRatio;
  } else {
    drawW = w;
    drawH = drawW / imgRatio;
  }
  const x = (w - drawW) / 2;
  const y = (h - drawH) / 2;
  ctx.drawImage(source, x, y, drawW, drawH);
}

function drawWrappedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  cx: number,
  bottomY: number,
  maxWidth: number,
  lineHeight: number,
  style: SubtitleStyle
) {
  const words = text.trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else {
      line = test;
    }
  }
  if (line) lines.push(line);

  const totalH = lines.length * lineHeight;
  const topY = bottomY - totalH;

  if (style.preset === 'cinema') {
    const boxW = Math.min(
      maxWidth + 32,
      Math.max(...lines.map((l) => ctx.measureText(l).width)) + 36
    );
    ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.fillRect(cx - boxW / 2, topY - 10, boxW, totalH + 18);
  } else if (style.preset === 'reels-pop') {
    const boxW = Math.min(
      maxWidth + 36,
      Math.max(...lines.map((l) => ctx.measureText(l).width)) + 40
    );
    ctx.fillStyle = 'rgba(15, 16, 22, 0.85)';
    ctx.fillRect(cx - boxW / 2, topY - 10, boxW, totalH + 18);
  }

  lines.forEach((ln, idx) => {
    const y = topY + idx * lineHeight + lineHeight * 0.78;
    if (style.preset === 'netflix-bold' || style.preset === 'reels-pop') {
      ctx.lineWidth = Math.max(4, Math.round(style.fontSize * 0.16));
      ctx.strokeStyle = 'rgba(0,0,0,0.92)';
      ctx.strokeText(ln, cx, y);
    }
    if (style.preset === 'cyber-glow') {
      ctx.shadowColor = style.accentColor;
      ctx.shadowBlur = 16;
    }
    ctx.fillStyle = style.preset === 'reels-pop' ? style.accentColor : style.color;
    ctx.fillText(ln, cx, y);
    ctx.shadowBlur = 0;
  });
}

async function prepareAudioBuffers(
  audioCtx: AudioContext,
  project: StudioProject
): Promise<{ clip: AudioClipItem; buffer: AudioBuffer }[]> {
  const anySolo = project.audioClips.some((c) => c.solo);
  const trackStates = project.trackStates;
  const activeClips = project.audioClips.filter((clip) => {
    const trackId = clip.type === 'voiceover' ? 'A1' : clip.type === 'music' ? 'A2' : 'A3';
    if (trackStates?.[trackId]?.muted) return false;
    if (clip.muted) return false;
    if (anySolo && !clip.solo) return false;
    return Boolean(clip.audioUrl) || clip.type === 'sfx';
  });

  const results: { clip: AudioClipItem; buffer: AudioBuffer }[] = [];
  for (const clip of activeClips) {
    try {
      if (clip.audioUrl) {
        const res = await fetch(clip.audioUrl);
        const ab = await res.arrayBuffer();
        const decoded = await audioCtx.decodeAudioData(ab.slice(0));
        results.push({ clip, buffer: decoded });
      } else if (clip.type === 'sfx') {
        const preset = inferSfxPreset(`${clip.name} ${clip.promptOrText}`);
        const synth = await synthesizeProceduralSfxBuffer(
          preset,
          Math.min(6, clip.durationSec),
          audioCtx.sampleRate
        );
        results.push({ clip, buffer: synth });
      }
    } catch {
      // Skip unreadable clip cleanly
    }
  }
  return results;
}

/**
 * Full-featured NLE Video + Audio Muxing Renderer in the browser:
 * - Renders V1 video clips (<video>) or Start→End images
 * - Applies Edit Inspector Transforms, Cropping, Flip, Composite Modes & Keyframe Animation
 * - Applies Per-Clip or Timeline Color Grade + Vignette
 * - Renders V2 Titles, Lower Thirds, Solid Color & Gradients
 * - Renders ST1 Timed Subtitles with Reels/Cinema styling
 * - Muxes Fairlight A1/A2/A3 real audio tracks (uploaded MP3/WAV, recorded VO, TTS, SFX) with Volume Keyframes / Auto-Ducking!
 */
export async function renderAnimaticPreviewFallback(
  project: StudioProject,
  scenesToRender: SceneItem[],
  options: {
    width: number;
    height: number;
    fps: number;
    includeSubtitles?: boolean;
    includeAudio?: boolean;
    ignoreExistingVideoUrl?: boolean;
    timelineOffsetSec?: number;
    burnIn?: DataBurnInSettings;
    signal?: AbortSignal;
    onProgress?: (percent: number) => void;
  }
): Promise<Blob> {
  const {
    width,
    height,
    fps,
    includeSubtitles = true,
    includeAudio = true,
    ignoreExistingVideoUrl = false,
    timelineOffsetSec = 0,
    burnIn,
    signal,
    onProgress,
  } = options;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  // Preload video clips (unless explicitly generating fresh from keyframes) & images for every scene
  const loadedFrames = await Promise.all(
    scenesToRender.map(async (s) => {
      const videoEl =
        !ignoreExistingVideoUrl && s.videoUrl ? await loadVideo(s.videoUrl) : null;
      const startImg =
        !videoEl && (s.startFrame.upscaledUrl || s.startFrame.imageUrl)
          ? await loadImage((s.startFrame.upscaledUrl || s.startFrame.imageUrl)!)
          : null;
      const endImg =
        !videoEl && (s.endFrame.upscaledUrl || s.endFrame.imageUrl)
          ? await loadImage((s.endFrame.upscaledUrl || s.endFrame.imageUrl)!)
          : null;
      return { scene: s, videoEl, startImg, endImg };
    })
  );

  // Setup optional Web Audio muxing graph
  let audioCtx: AudioContext | null = null;
  let audioDest: MediaStreamAudioDestinationNode | null = null;
  let preparedAudio: { clip: AudioClipItem; buffer: AudioBuffer }[] = [];

  if (includeAudio && typeof AudioContext !== 'undefined') {
    try {
      audioCtx = new AudioContext();
      if (audioCtx.state === 'suspended') await audioCtx.resume();
      preparedAudio = await prepareAudioBuffers(audioCtx, project);
      if (preparedAudio.length > 0) {
        audioDest = audioCtx.createMediaStreamDestination();
      } else {
        await audioCtx.close();
        audioCtx = null;
      }
    } catch {
      audioCtx = null;
      audioDest = null;
    }
  }

  const canvasStream = canvas.captureStream(fps);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...(audioDest ? audioDest.stream.getAudioTracks() : []),
  ]);

  const preferredMimes = audioDest
    ? ['video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']
    : ['video/webm;codecs=vp9', 'video/webm;codecs=vp8', 'video/webm'];
  const mimeType = preferredMimes.find((m) => MediaRecorder.isTypeSupported(m)) || 'video/webm';

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond:
      width >= 3840 || height >= 3840
        ? 18_000_000
        : width >= 1920 || height >= 1920
          ? 8_000_000
          : 4_000_000,
    ...(audioDest ? { audioBitsPerSecond: 192_000 } : {}),
  });

  const chunks: BlobPart[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const donePromise = new Promise<Blob>((resolve) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType }));
  });

  const totalSec = Math.max(
    1,
    scenesToRender.reduce((acc, s) => acc + s.durationSec, 0)
  );
  const v1Visible = project.trackStates?.V1?.visible ?? true;
  const overlays = (project.trackStates?.V2?.visible ?? true) ? project.overlayClips ?? [] : [];
  const st1Visible = (project.trackStates?.ST1?.visible ?? true) && includeSubtitles;
  const customSubtitles = project.subtitles ?? [];
  const subStyle: SubtitleStyle = project.subtitleStyle ?? {
    preset: 'cinema',
    fontSize: 24,
    color: '#ffffff',
    accentColor: '#facc15',
    posY: 10,
  };

  recorder.start();

  // Schedule all real audio tracks at exact timeline timestamps when audio is active!
  if (audioCtx && audioDest && preparedAudio.length > 0) {
    const startWall = audioCtx.currentTime + 0.05;
    for (const { clip, buffer } of preparedAudio) {
      const clipEnd = clip.startTimeSec + clip.durationSec;
      if (clipEnd <= timelineOffsetSec || clip.startTimeSec >= timelineOffsetSec + totalSec) continue;

      const src = audioCtx.createBufferSource();
      src.buffer = buffer;
      const gainNode = connectFairlightChain(audioCtx, src, audioDest, clip, 1);
      const relStart = Math.max(0, clip.startTimeSec - timelineOffsetSec);
      const offsetInAudio = Math.max(0, timelineOffsetSec - clip.startTimeSec);
      const playDur = Math.min(
        clip.durationSec - offsetInAudio,
        totalSec - relStart,
        Math.max(0.1, buffer.duration - offsetInAudio)
      );

      const baseGain = Math.max(0.0001, clip.volume / 100);
      if (clip.volumeKeyframes && clip.volumeKeyframes.length > 0) {
        const steps = Math.max(4, Math.ceil(playDur * 4));
        for (let k = 0; k <= steps; k++) {
          const localT = offsetInAudio + (k / steps) * playDur;
          const v = Math.max(0.0001, evaluateAudioVolumeAt(clip, localT) / 100);
          gainNode.gain.linearRampToValueAtTime(v, startWall + relStart + (k / steps) * playDur);
        }
      } else {
        gainNode.gain.setValueAtTime(baseGain, startWall + relStart);
        if ((clip.fadeInSec ?? 0) > 0 && offsetInAudio === 0) {
          gainNode.gain.setValueAtTime(0.0001, startWall + relStart);
          gainNode.gain.linearRampToValueAtTime(
            baseGain,
            startWall + relStart + Math.min(playDur / 2, clip.fadeInSec!)
          );
        }
        if ((clip.fadeOutSec ?? 0) > 0) {
          const fOut = Math.min(playDur / 2, clip.fadeOutSec!);
          gainNode.gain.setValueAtTime(baseGain, startWall + relStart + Math.max(0.05, playDur - fOut));
          gainNode.gain.linearRampToValueAtTime(0.0001, startWall + relStart + playDur);
        }
      }

      src.start(startWall + relStart, offsetInAudio, playDur);
    }
  }

  // Respect 24 / 30 / 60 FPS selection (never hardcode/clamp to 24 FPS)
  const encodeFps = Math.max(12, Math.min(60, Math.round(fps || 24)));
  const frameIntervalMs = audioDest
    ? 1000 / encodeFps
    : Math.max(8, Math.round(1000 / (encodeFps * 2.5)));
  const renderStartWall = performance.now();
  let frameCounter = 0;
  let elapsedTotal = 0;

  for (const item of loadedFrames) {
    const { scene, videoEl, startImg, endImg } = item;
    const totalFrames = Math.max(12, Math.round(scene.durationSec * encodeFps));
    const effectiveGrade = getEffectiveColorGrade(project, scene);
    const colorFilter = buildColorGradeFilter(effectiveGrade);
    const vignette = getEffectiveVignette(effectiveGrade);
    const crop = scene.crop ?? { left: 0, right: 0, top: 0, bottom: 0 };
    const speed = scene.speed ?? 1;

    for (let f = 0; f < totalFrames; f++) {
      if (signal?.aborted) {
        recorder.stop();
        if (audioCtx) {
          await audioCtx.close().catch(() => {});
        }
        throw new DOMException('Video generation cancelled', 'AbortError');
      }
      const t = f / Math.max(1, totalFrames - 1);
      const localSec = t * scene.durationSec;
      const timelineSec = timelineOffsetSec + elapsedTotal + localSec;

      const evalTr = evaluateSceneTransformAt(scene, localSec);
      const fxVis = computeSceneFxVisuals(scene, t, false);
      const hasCustomKfs = (scene.keyframes?.length ?? 0) > 0;
      const kenBurnsZoom = hasCustomKfs || videoEl || scene.dynamicZoom?.enabled ? 1 : 1 + t * 0.06;
      const combinedFilter = [colorFilter, fxVis.extraCssFilter].filter(Boolean).join(' ') || 'none';

      if (videoEl) {
        const videoTime = ((scene.trimStartSec || 0) + localSec * speed) % Math.max(0.2, videoEl.duration || scene.durationSec);
        await seekVideoTo(videoEl, videoTime);
      }

      ctx.save();
      ctx.fillStyle = '#0b0c0f';
      ctx.fillRect(0, 0, width, height);

      if (v1Visible) {
        ctx.save();
        // Apply Edit Inspector Cropping
        if (crop.left > 0 || crop.right > 0 || crop.top > 0 || crop.bottom > 0) {
          const cx = (crop.left / 100) * width;
          const cy = (crop.top / 100) * height;
          const cw = width * (1 - (crop.left + crop.right) / 100);
          const ch = height * (1 - (crop.top + crop.bottom) / 100);
          ctx.beginPath();
          ctx.rect(cx, cy, Math.max(1, cw), Math.max(1, ch));
          ctx.clip();
        }

        // Apply Edit Inspector Transform, Dynamic Zoom, Resolve FX & Keyframe Animation
        ctx.translate(
          width / 2 + ((evalTr.posX + fxVis.extraPosX) / 640) * width,
          height / 2 + ((evalTr.posY + fxVis.extraPosY) / 360) * height
        );
        ctx.rotate((evalTr.rotation * Math.PI) / 180);
        ctx.scale(
          evalTr.zoom * kenBurnsZoom * fxVis.extraScale * (evalTr.flipH ? -1 : 1),
          evalTr.zoomY * kenBurnsZoom * fxVis.extraScale * (evalTr.flipV ? -1 : 1)
        );
        ctx.translate(-width / 2, -height / 2);

        ctx.filter = combinedFilter;
        ctx.globalAlpha = Math.max(0, Math.min(1, evalTr.opacity / 100));

        if (videoEl) {
          drawCoverSource(ctx, videoEl, videoEl.videoWidth || width, videoEl.videoHeight || height, width, height);
        } else if (startImg) {
          drawCoverSource(ctx, startImg, startImg.width, startImg.height, width, height);
          if (endImg && t > 0.35) {
            const blend = Math.min(1, (t - 0.35) / 0.65);
            ctx.globalAlpha = Math.max(0, Math.min(1, (evalTr.opacity / 100) * blend));
            drawCoverSource(ctx, endImg, endImg.width, endImg.height, width, height);
          }
        } else {
          const grad = ctx.createLinearGradient(0, 0, width, height);
          grad.addColorStop(0, '#0f172a');
          grad.addColorStop(0.5, '#1e1b4b');
          grad.addColorStop(1, '#09090b');
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);
          ctx.filter = 'none';
          ctx.fillStyle = '#22d3ee';
          ctx.font = `bold ${Math.round(height * 0.032)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(`SCENE ${scene.order} • ${scene.cameraMove.toUpperCase()}`, width / 2, height * 0.42);
          ctx.fillStyle = '#ffffff';
          ctx.font = `bold ${Math.round(height * 0.06)}px sans-serif`;
          ctx.fillText(scene.title, width / 2, height * 0.52);
        }
        ctx.restore();
      }

      // Resolve FX Canvas Overlay Passes (Glow, Haze, Scanlines)
      if (fxVis.glowStrength > 0) {
        ctx.save();
        ctx.filter = 'none';
        ctx.globalCompositeOperation = 'screen';
        const gr = ctx.createRadialGradient(width / 2, height * 0.45, 10, width / 2, height * 0.45, width * 0.55);
        gr.addColorStop(0, `rgba(255,245,220,${(fxVis.glowStrength * 0.4).toFixed(2)})`);
        gr.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = gr;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
      if (fxVis.scanlinesOpacity > 0) {
        ctx.save();
        ctx.filter = 'none';
        ctx.fillStyle = `rgba(0,0,0,${(fxVis.scanlinesOpacity * 0.55).toFixed(2)})`;
        for (let y = 0; y < height; y += 6) ctx.fillRect(0, y, width, 2);
        ctx.restore();
      }

      // Transition fade-black at clip tail
      if (scene.transition === 'fade-black' && t > 0.85) {
        const fade = (t - 0.85) / 0.15;
        ctx.fillStyle = `rgba(0,0,0,${Math.min(1, fade)})`;
        ctx.fillRect(0, 0, width, height);
      }

      // V2 OVERLAYS (Titles, Lower Thirds, Solid Color, Gradient)
      for (const ov of overlays) {
        if (timelineSec < ov.startTimeSec || timelineSec > ov.startTimeSec + ov.durationSec) continue;
        ctx.save();
        ctx.filter = 'none';
        ctx.globalAlpha = Math.max(0, Math.min(1, ov.opacity / 100));
        if (ov.compositeMode && ov.compositeMode !== 'normal') {
          ctx.globalCompositeOperation = ov.compositeMode as GlobalCompositeOperation;
        }
        if (ov.kind === 'solid') {
          ctx.fillStyle = ov.bgColor || '#000000';
          ctx.fillRect(0, 0, width, height);
        } else if (ov.kind === 'gradient') {
          const lg = ctx.createLinearGradient(0, 0, width, height);
          lg.addColorStop(0, ov.color || '#22d3ee');
          lg.addColorStop(1, ov.bgColor || '#1e1b4b');
          ctx.fillStyle = lg;
          ctx.fillRect(0, 0, width, height);
        } else if (ov.kind === 'title' || ov.kind === 'lower-third') {
          const tx = width / 2 + (ov.posX / 100) * width;
          const ty = height / 2 + (ov.posY / 100) * height;
          const fSize = Math.round((ov.fontSize / 720) * height * 1.4 * (ov.zoom ?? 1));
          const bg = ov.background;
          if (bg?.enabled) {
            const bw = width * 0.45 * bg.width;
            const bh = fSize * 2.5;
            ctx.save();
            ctx.globalAlpha = (ov.opacity / 100) * (bg.opacity / 100);
            ctx.fillStyle = bg.color || '#000000';
            ctx.fillRect(tx - bw / 2, ty - bh / 2, bw, bh);
            if (bg.outlineWidth > 0) {
              ctx.strokeStyle = bg.outlineColor || '#ffffff';
              ctx.lineWidth = bg.outlineWidth * 2;
              ctx.strokeRect(tx - bw / 2, ty - bh / 2, bw, bh);
            }
            ctx.restore();
          } else if (ov.kind === 'lower-third') {
            ctx.fillStyle = 'rgba(0,0,0,0.75)';
            ctx.fillRect(tx - width * 0.18, ty - fSize * 1.1, width * 0.36, fSize * 2.4);
            ctx.fillStyle = ov.bgColor || '#e5484d';
            ctx.fillRect(tx - width * 0.18, ty - fSize * 1.1, 6, fSize * 2.4);
          }
          if (ov.dropShadow?.enabled) {
            ctx.shadowColor = ov.dropShadow.color;
            ctx.shadowOffsetX = ov.dropShadow.offsetX;
            ctx.shadowOffsetY = ov.dropShadow.offsetY;
            ctx.shadowBlur = ov.dropShadow.blur;
          }
          ctx.fillStyle = ov.color || '#ffffff';
          ctx.font = `${ov.fontWeight || '800'} ${fSize}px ${ov.fontFamily || 'sans-serif'}`;
          ctx.textAlign = ov.align === 'left' ? 'left' : ov.align === 'right' ? 'right' : 'center';
          ctx.fillText(ov.text || '', tx, ty);
          ctx.shadowBlur = 0;
          if (ov.subtext) {
            ctx.fillStyle = '#d4d4d8';
            ctx.font = `600 ${Math.round(fSize * 0.45)}px ${ov.fontFamily || 'sans-serif'}`;
            ctx.fillText(ov.subtext.toUpperCase(), tx, ty + fSize * 0.7);
          }
        }
        ctx.restore();
      }

      // Vignette overlay
      if (vignette > 0) {
        ctx.filter = 'none';
        const rad = ctx.createRadialGradient(
          width / 2,
          height / 2,
          width * 0.25,
          width / 2,
          height / 2,
          width * 0.65
        );
        rad.addColorStop(0, 'rgba(0,0,0,0)');
        rad.addColorStop(1, `rgba(0,0,0,${(vignette / 100) * 0.85})`);
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, width, height);
      }

      // ST1 SUBTITLE TRACK (or Scene Voiceover fallback)
      if (st1Visible) {
        const activeSub =
          customSubtitles.length > 0
            ? customSubtitles.find(
                (c) => timelineSec >= c.startTimeSec && timelineSec <= c.startTimeSec + c.durationSec
              )?.text
            : scene.voiceoverText?.trim();

        if (activeSub) {
          ctx.save();
          ctx.filter = 'none';
          const scaledFont = Math.max(16, Math.round((subStyle.fontSize / 720) * height * 1.25));
          ctx.font = `${subStyle.preset === 'cinema' ? '600' : '800'} ${scaledFont}px sans-serif`;
          ctx.textAlign = 'center';
          const bottomY = height * (1 - subStyle.posY / 100);
          drawWrappedText(ctx, activeSub, width / 2, bottomY, width * 0.82, scaledFont * 1.3, subStyle);
          ctx.restore();
        }
      }

      // DATA BURN-IN OVERLAY (Timecode, Frame Counter, Clip Name, Project Title, Watermark)
      if (burnIn?.enabled) {
        ctx.save();
        ctx.filter = 'none';
        const pad = Math.round(width * 0.02);
        const fontPx = Math.max(12, Math.round(height * 0.022));
        ctx.font = `600 ${fontPx}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const drawBadge = (text: string, x: number, y: number, align: CanvasTextAlign) => {
          ctx.textAlign = align;
          const m = ctx.measureText(text);
          const bw = m.width + 16;
          const bh = fontPx + 10;
          const bx = align === 'right' ? x - bw : align === 'center' ? x - bw / 2 : x;
          ctx.fillStyle = 'rgba(0, 0, 0, 0.68)';
          ctx.fillRect(bx, y - fontPx, bw, bh);
          ctx.fillStyle = '#f4f4f5';
          ctx.fillText(text, align === 'right' ? x - 8 : align === 'center' ? x : x + 8, y);
        };
        if (burnIn.showProjectTitle) {
          drawBadge(project.title.toUpperCase(), pad, pad + fontPx, 'left');
        }
        if (burnIn.showClipName) {
          drawBadge(`S${String(scene.order).padStart(2, '0')} • ${scene.title}`, width - pad, pad + fontPx, 'right');
        }
        if (burnIn.showTimecode) {
          drawBadge(formatBurnInTimecode(timelineSec, fps), pad, height - pad, 'left');
        }
        if (burnIn.showFrameNumber) {
          drawBadge(`F${String(frameCounter + 1).padStart(4, '0')}`, width - pad, height - pad, 'right');
        }
        if (burnIn.watermarkText?.trim()) {
          ctx.save();
          ctx.translate(width / 2, height / 2);
          ctx.rotate(-0.18);
          ctx.globalAlpha = 0.24;
          ctx.fillStyle = '#ffffff';
          ctx.font = `800 ${Math.round(height * 0.065)}px sans-serif`;
          ctx.textAlign = 'center';
          ctx.fillText(burnIn.watermarkText.trim().toUpperCase(), 0, 0);
          ctx.restore();
        }
        ctx.restore();
      }

      ctx.restore();

      frameCounter++;
      const overallPct = Math.min(99, Math.round(((elapsedTotal + localSec) / totalSec) * 100));
      onProgress?.(overallPct);

      // Drift-corrected pacing so audio & video match to the millisecond
      const targetWall = renderStartWall + frameCounter * frameIntervalMs;
      const waitMs = Math.max(1, Math.round(targetWall - performance.now()));
      await new Promise((r) => setTimeout(r, waitMs));
    }

    elapsedTotal += scene.durationSec;
  }

  recorder.stop();
  const blob = await donePromise;
  if (audioCtx) {
    try {
      await audioCtx.close();
    } catch {
      // ignore
    }
  }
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
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
