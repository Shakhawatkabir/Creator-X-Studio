import { useEffect, useRef } from 'react';
import type { ColorGradeSettings } from '../../types/studio';

export type ScopeMode = 'Parade' | 'Waveform' | 'Vectorscope' | 'Histogram';

/**
 * Live HTML5 Canvas Broadcast Scopes matching DaVinci Resolve 21:
 * - RGB Parade (0–1023 separate R/G/B white-balance traces)
 * - Waveform (0–1023 Luma graph)
 * - Vectorscope (Circular Chroma Scope with official Skin Tone Line & R/Mg/B/Cy/G/Yl boxes!)
 * - Histogram (RGB tonal distribution)
 */
export function ColorScopesCanvas({
  mode,
  grade,
}: {
  mode: ScopeMode;
  grade: ColorGradeSettings;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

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

    const bypass = Boolean(grade.bypass);
    const exp = bypass ? 0 : grade.exposure;
    const cont = bypass ? 0 : grade.contrast;
    const sat = bypass ? 0 : grade.saturation;
    const temp = bypass ? 0 : grade.temperature;
    const tint = bypass ? 0 : grade.tint;
    const gain = bypass ? { r: 0, g: 0, b: 0 } : grade.gain;
    const lift = bypass ? { r: 0, g: 0, b: 0 } : grade.lift;
    const gamma = bypass ? { r: 0, g: 0, b: 0 } : grade.gamma;

    // Draw Resolve Amber Graticule for Parade / Waveform / Histogram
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

    if (mode === 'Parade') {
      const plotW = (w - 34) / 3;
      const channels = [
        { color: 'rgba(244, 63, 94, 0.85)', bias: exp * 0.45 + temp * 0.35 + gain.r * 0.55 + lift.r * 0.3, x0: 28 },
        { color: 'rgba(16, 185, 129, 0.85)', bias: exp * 0.45 - tint * 0.3 + gamma.g * 0.55, x0: 28 + plotW + 2 },
        { color: 'rgba(56, 189, 248, 0.85)', bias: exp * 0.45 - temp * 0.35 + gain.b * 0.55 + lift.b * 0.3, x0: 28 + plotW * 2 + 4 },
      ];
      const spread = 1 + cont / 120;
      for (const ch of channels) {
        ctx.fillStyle = ch.color;
        for (let x = 0; x < plotW - 2; x += 2) {
          const normX = x / plotW;
          const wave = Math.sin(normX * Math.PI * 2.4 + ch.x0) * 16 + Math.cos(normX * 9) * 8;
          const centerY = h * 0.52 - ch.bias * 0.55 + wave;
          const bandH = Math.max(12, 34 * spread);
          ctx.globalAlpha = 0.35;
          ctx.fillRect(ch.x0 + x, Math.max(6, centerY - bandH / 2), 1.5, Math.min(h - 12, bandH));
          ctx.globalAlpha = 0.9;
          ctx.fillRect(ch.x0 + x, Math.max(6, Math.min(h - 8, centerY)), 1.5, 2.5);
        }
      }
      ctx.globalAlpha = 1;
    } else if (mode === 'Waveform') {
      const plotX = 28;
      const plotW = w - 34;
      const spread = 1 + cont / 110;
      ctx.fillStyle = 'rgba(226, 232, 240, 0.85)';
      for (let x = 0; x < plotW; x += 2) {
        const nx = x / plotW;
        const luma = 52 + exp * 0.55 + Math.sin(nx * 7.5) * 18 * spread + Math.cos(nx * 19) * 8;
        const y = h - 8 - (Math.max(2, Math.min(98, luma)) / 100) * (h - 16);
        ctx.globalAlpha = 0.25;
        ctx.fillRect(plotX + x, Math.max(6, y - 16 * spread), 1.5, 32 * spread);
        ctx.globalAlpha = 0.85;
        ctx.fillRect(plotX + x, y, 1.5, 2.5);
      }
      ctx.globalAlpha = 1;
    } else if (mode === 'Histogram') {
      const plotX = 28;
      const plotW = w - 34;
      const specs = [
        { color: 'rgba(244, 63, 94, 0.55)', mean: 0.5 + (exp + temp * 0.5 + gain.r) / 180 },
        { color: 'rgba(16, 185, 129, 0.55)', mean: 0.5 + (exp - tint * 0.4 + gamma.g) / 180 },
        { color: 'rgba(56, 189, 248, 0.55)', mean: 0.5 + (exp - temp * 0.5 + gain.b) / 180 },
      ];
      const sigma = Math.max(0.08, 0.22 - cont / 450);
      for (const sp of specs) {
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.moveTo(plotX, h - 7);
        for (let i = 0; i <= 50; i++) {
          const t = i / 50;
          const d = (t - sp.mean) / sigma;
          const amp = Math.exp(-0.5 * d * d) * (h - 22);
          ctx.lineTo(plotX + t * plotW, h - 7 - amp);
        }
        ctx.lineTo(plotX + plotW, h - 7);
        ctx.closePath();
        ctx.fill();
      }
    } else if (mode === 'Vectorscope') {
      const cx = w / 2;
      const cy = h / 2;
      const r = Math.min(w, h) * 0.42;

      // Outer & inner graticule rings
      ctx.strokeStyle = 'rgba(217, 119, 6, 0.28)';
      ctx.lineWidth = 1;
      [1, 0.65, 0.32].forEach((m) => {
        ctx.beginPath();
        ctx.arc(cx, cy, r * m, 0, Math.PI * 2);
        ctx.stroke();
      });

      // Crosshairs
      ctx.beginPath();
      ctx.moveTo(cx - r, cy);
      ctx.lineTo(cx + r, cy);
      ctx.moveTo(cx, cy - r);
      ctx.lineTo(cx, cy + r);
      ctx.stroke();

      // Official Resolve Skin Tone Indicator Line (approx 123 deg / top-left quadrant!)
      const skinAngle = (-123 * Math.PI) / 180;
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx + Math.cos(skinAngle) * r, cy + Math.sin(skinAngle) * r);
      ctx.stroke();

      // Target Color Boxes (R, Mg, B, Cy, G, Yl)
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

      // Live Chroma Trace Cloud responding to Saturation, Temp, Tint, Hue & Gain!
      const satScale = Math.max(0.08, 1 + sat / 100);
      const shiftX = ((temp * 0.35 + (gain.r - gain.b) * 0.5) / 100) * r * 0.6;
      const shiftY = ((-tint * 0.35 - gain.g * 0.4) / 100) * r * 0.6;
      const hueRad = ((grade.hslHue ?? 0) * Math.PI) / 180;

      for (let i = 0; i < 95; i++) {
        const a = (i / 95) * Math.PI * 2 + hueRad;
        const mag = ((0.18 + Math.abs(Math.sin(i * 1.7)) * 0.38) * satScale) * r;
        const px = cx + Math.cos(a) * mag + shiftX;
        const py = cy + Math.sin(a) * mag + shiftY;
        ctx.fillStyle = `hsla(${Math.round(((a * 180) / Math.PI + 360) % 360)}, 85%, 65%, 0.65)`;
        ctx.fillRect(px, py, 2, 2);
      }

      ctx.fillStyle = 'rgba(251, 191, 36, 0.75)';
      ctx.fillText('SKIN', cx - r * 0.85, cy - r * 0.65);
    }
  }, [mode, grade]);

  return (
    <canvas
      ref={canvasRef}
      width={270}
      height={152}
      className="w-full h-full object-contain bg-[#080A0F]"
    />
  );
}
