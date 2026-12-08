import { useEffect, useRef, useState } from 'react';
import { buildColorGradeFilter } from '../../utils/colorFilter';
import type { ColorGradeSettings } from '../../types/studio';

export type ScopeMode = 'Parade' | 'Waveform' | 'Vectorscope' | 'Histogram';

export interface SampledPixelStats {
  avgR: number;
  avgG: number;
  avgB: number;
  avgLuma: number;
  lumaStdDev: number;
  avgChroma: number;
}

/**
 * Samples genuine RGB pixel statistics from an image URL using an offscreen HTML5 Canvas.
 * Returns null if CORS taints the canvas or image fails to load.
 */
export async function sampleImagePixelStats(imageUrl: string): Promise<SampledPixelStats | null> {
  if (typeof document === 'undefined' || !imageUrl) return null;
  return await new Promise<SampledPixelStats | null>((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const sw = 96;
        const sh = 54;
        const off = document.createElement('canvas');
        off.width = sw;
        off.height = sh;
        const ctx = off.getContext('2d');
        if (!ctx) return resolve(null);
        ctx.drawImage(img, 0, 0, sw, sh);
        const data = ctx.getImageData(0, 0, sw, sh).data;
        let sumR = 0;
        let sumG = 0;
        let sumB = 0;
        let sumLuma = 0;
        let sumLumaSq = 0;
        let sumChroma = 0;
        const count = sw * sh;
        for (let i = 0; i < data.length; i += 4) {
          const r = data[i];
          const g = data[i + 1];
          const b = data[i + 2];
          const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
          const chroma = Math.max(r, g, b) - Math.min(r, g, b);
          sumR += r;
          sumG += g;
          sumB += b;
          sumLuma += y;
          sumLumaSq += y * y;
          sumChroma += chroma;
        }
        const avgLuma = sumLuma / count;
        const variance = Math.max(0, sumLumaSq / count - avgLuma * avgLuma);
        resolve({
          avgR: sumR / count,
          avgG: sumG / count,
          avgB: sumB / count,
          avgLuma,
          lumaStdDev: Math.sqrt(variance),
          avgChroma: sumChroma / count,
        });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => resolve(null);
    img.src = imageUrl;
  });
}

function drawCalibrationTestChart(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const barColors = ['#e5e5e5', '#d4c33a', '#44c2cf', '#49c452', '#c452c7', '#cf4444', '#4459cf', '#111111'];
  const bw = w / barColors.length;
  barColors.forEach((col, idx) => {
    ctx.fillStyle = col;
    ctx.fillRect(idx * bw, 0, bw + 1, h * 0.65);
  });
  const grad = ctx.createLinearGradient(0, h * 0.65, w, h);
  grad.addColorStop(0, '#000000');
  grad.addColorStop(0.5, '#808080');
  grad.addColorStop(1, '#ffffff');
  ctx.fillStyle = grad;
  ctx.fillRect(0, h * 0.65, w, h * 0.35);
}

/**
 * Real HTML5 Canvas Pixel-Sampled Broadcast Scopes:
 * Draws the active frame (or SMPTE color calibration strip when no frame exists) onto an
 * offscreen analysis canvas with `buildColorGradeFilter(grade)` applied, reads genuine
 * RGBA pixel values via `getImageData()`, and renders true Parade / Waveform / Vectorscope / Histogram traces.
 */
export function ColorScopesCanvas({
  mode,
  grade,
  imageUrl,
}: {
  mode: ScopeMode;
  grade: ColorGradeSettings;
  imageUrl?: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const loadedImgRef = useRef<{ url: string; img: HTMLImageElement } | null>(null);
  const [sampleSourceLabel, setSampleSourceLabel] = useState<'frame' | 'smpte' | 'cors'>('smpte');
  const [imgTick, setImgTick] = useState(0);

  useEffect(() => {
    if (!imageUrl) {
      loadedImgRef.current = null;
      setSampleSourceLabel('smpte');
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      if (cancelled) return;
      loadedImgRef.current = { url: imageUrl, img };
      setImgTick((t) => t + 1);
    };
    img.onerror = () => {
      if (cancelled) return;
      loadedImgRef.current = null;
      setSampleSourceLabel('cors');
      setImgTick((t) => t + 1);
    };
    img.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#080A0F';
    ctx.fillRect(0, 0, w, h);

    // Offscreen sampling buffer with active grade filter applied
    const sw = 128;
    const sh = 72;
    const off = document.createElement('canvas');
    off.width = sw;
    off.height = sh;
    const offCtx = off.getContext('2d');
    if (!offCtx) return;

    const filterCss = buildColorGradeFilter(grade);
    let data: Uint8ClampedArray;
    try {
      offCtx.filter = filterCss === 'none' ? 'none' : filterCss;
      if (loadedImgRef.current && loadedImgRef.current.url === imageUrl) {
        offCtx.drawImage(loadedImgRef.current.img, 0, 0, sw, sh);
        data = offCtx.getImageData(0, 0, sw, sh).data;
        setSampleSourceLabel('frame');
      } else {
        drawCalibrationTestChart(offCtx, sw, sh);
        data = offCtx.getImageData(0, 0, sw, sh).data;
        setSampleSourceLabel(imageUrl ? 'cors' : 'smpte');
      }
    } catch {
      offCtx.clearRect(0, 0, sw, sh);
      offCtx.filter = filterCss === 'none' ? 'none' : filterCss;
      drawCalibrationTestChart(offCtx, sw, sh);
      data = offCtx.getImageData(0, 0, sw, sh).data;
      setSampleSourceLabel('cors');
    }

    // Graticule for Parade / Waveform / Histogram
    if (mode !== 'Vectorscope') {
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.22)';
      ctx.lineWidth = 1;
      for (let i = 0; i <= 4; i++) {
        const y = Math.round((i / 4) * (h - 14)) + 7;
        ctx.beginPath();
        ctx.moveTo(26, y);
        ctx.lineTo(w - 4, y);
        ctx.stroke();
      }
      ctx.fillStyle = 'rgba(245, 158, 11, 0.65)';
      ctx.font = '8px monospace';
      ['1023', '768', '512', '256', '0'].forEach((lbl, idx) => {
        const y = Math.round((idx / 4) * (h - 14)) + 10;
        ctx.fillText(lbl, 2, y);
      });
    }

    const plotLeft = 28;
    const plotW = w - 34;
    const plotTop = 7;
    const plotH = h - 14;

    if (mode === 'Parade') {
      const segW = plotW / 3;
      const channelColors = [
        'rgba(244, 63, 94, 0.72)',
        'rgba(16, 185, 129, 0.72)',
        'rgba(56, 189, 248, 0.72)',
      ];
      for (let sx = 0; sx < sw; sx += 2) {
        const colRatio = sx / sw;
        for (let sy = 0; sy < sh; sy += 2) {
          const i = (sy * sw + sx) * 4;
          const rgb = [data[i], data[i + 1], data[i + 2]];
          for (let c = 0; c < 3; c++) {
            const xPos = plotLeft + c * (segW + 1) + colRatio * (segW - 2);
            const yPos = plotTop + (1 - rgb[c] / 255) * plotH;
            ctx.fillStyle = channelColors[c];
            ctx.fillRect(xPos, yPos, 1.5, 1.5);
          }
        }
      }
    } else if (mode === 'Waveform') {
      ctx.fillStyle = 'rgba(226, 232, 240, 0.55)';
      for (let sx = 0; sx < sw; sx++) {
        const xPos = plotLeft + (sx / sw) * plotW;
        for (let sy = 0; sy < sh; sy += 2) {
          const i = (sy * sw + sx) * 4;
          const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
          const yPos = plotTop + (1 - luma / 255) * plotH;
          ctx.fillRect(xPos, yPos, 1.5, 1.5);
        }
      }
    } else if (mode === 'Histogram') {
      const bins = [new Float32Array(64), new Float32Array(64), new Float32Array(64)];
      for (let i = 0; i < data.length; i += 4) {
        bins[0][Math.min(63, data[i] >> 2)]++;
        bins[1][Math.min(63, data[i + 1] >> 2)]++;
        bins[2][Math.min(63, data[i + 2] >> 2)]++;
      }
      let peak = 1;
      for (const ch of bins) {
        for (let b = 0; b < 64; b++) if (ch[b] > peak) peak = ch[b];
      }
      const colors = ['rgba(244, 63, 94, 0.52)', 'rgba(16, 185, 129, 0.52)', 'rgba(56, 189, 248, 0.52)'];
      bins.forEach((ch, idx) => {
        ctx.fillStyle = colors[idx];
        ctx.beginPath();
        ctx.moveTo(plotLeft, h - 7);
        for (let b = 0; b < 64; b++) {
          const barH = (ch[b] / peak) * (h - 20);
          ctx.lineTo(plotLeft + (b / 63) * plotW, h - 7 - barH);
        }
        ctx.lineTo(plotLeft + plotW, h - 7);
        ctx.closePath();
        ctx.fill();
      });
    } else if (mode === 'Vectorscope') {
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) * 0.42;

      ctx.strokeStyle = 'rgba(217, 119, 6, 0.28)';
      ctx.lineWidth = 1;
      [1, 0.65, 0.32].forEach((m) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r * m, 0, Math.PI * 2);
        ctx.stroke();
      });

      ctx.beginPath();
      ctx.moveTo(cx - r, cy);
      ctx.lineTo(cx + r, cy);
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx, cy + r);
      ctx.stroke();

      const skinAngle = (-123 * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(skinAngle) * r, cy + Math.sin(skinAngle) * r);
      ctx.stroke();

      const targets = [
        { lbl: 'R', deg: -103, col: '#F43F5E' },
        { lbl: 'Mg', deg: -61, col: '#E879F9' },
        { lbl: 'B', deg: 15, col: '#38BDF8' },
        { lbl: 'Cy', deg: 77, col: '#22D3EE' },
        { lbl: 'G', deg: 119, col: '#34D399' },
        { lbl: 'Yl', deg: -165, col: '#FACC15' },
      ];
      ctx.font = '8px monospace';
      targets.forEach((t) => {
        const rad = (t.deg * Math.PI) / 180;
        const tx = cx + Math.cos(rad) * r * 0.82;
        const ty = cy + Math.sin(rad) * r * 0.82;
        ctx.strokeStyle = t.col;
        ctx.strokeRect(tx - 3, ty - 3, 6, 6);
        ctx.fillStyle = t.col;
        ctx.fillText(t.lbl, tx + 5, ty + 3);
      });

      // Plot real Rec.709 Cb / Cr chroma cloud from sampled RGBA pixels
      for (let i = 0; i < data.length; i += 8) {
        const rr = data[i];
        const gg = data[i + 1];
        const bb = data[i + 2];
        const cb = (-0.1146 * rr - 0.3854 * gg + 0.5 * bb) / 128;
        const cr = (0.5 * rr - 0.4542 * gg - 0.0458 * bb) / 128;
        const px = cx + cb * r * 1.45;
        const py = cy - cr * r * 1.45;
        ctx.fillStyle = `rgba(${rr}, ${gg}, ${bb}, 0.55)`;
        ctx.fillRect(px, py, 1.5, 1.5);
      }

      ctx.fillStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.fillText('SKIN', cx - r * 0.85, cy - r * 0.65);
    }

    ctx.fillStyle = 'rgba(161, 161, 170, 0.7)';
    ctx.font = '7.5px monospace';
    ctx.fillText(
      sampleSourceLabel === 'frame'
        ? 'LIVE FRAME PX'
        : sampleSourceLabel === 'cors'
          ? 'CORS FALLBACK LUT'
          : 'SMPTE CALIBRATED',
      w - 88,
      h - 4
    );
  }, [mode, grade, imageUrl, imgTick, sampleSourceLabel]);

  return (
    <canvas
      ref={canvasRef}
      width={270}
      height={152}
      className="w-full h-full object-contain bg-[#080A0F]"
    />
  );
}
