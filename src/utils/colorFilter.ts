import type { ClipColorTag, ColorGradeSettings, SceneItem, StudioProject } from '../types/studio';

/**
 * Resolves the effective ColorGrade for a clip:
 * Uses per-clip ColorGrade when present, otherwise inherits project-wide Timeline ColorGrade.
 */
export function getEffectiveColorGrade(
  project: Pick<StudioProject, 'colorGrade'>,
  scene?: Pick<SceneItem, 'colorGrade'>
): ColorGradeSettings {
  return scene?.colorGrade ?? project.colorGrade;
}

/**
 * Shared DaVinci Resolve-style CSS/Canvas filter builder.
 * Every change made on the Color page (Wheels, Offset, Curves, HSL, Nodes, .cube LUT, Bypass)
 * automatically reflects identically on Edit, Video Studio, and Deliver!
 */
export function buildColorGradeFilter(g: ColorGradeSettings): string {
  if (g.bypass) return 'none';

  const nodes = g.nodes ?? { primary: true, lut: true, vignette: true };
  const offset = g.offset ?? { r: 0, g: 0, b: 0 };
  const curves = g.curves ?? { shadow: 0, midtone: 0, highlight: 0 };
  const wm = g.wheelMaster ?? { lift: 0, gamma: 0, gain: 0, offset: 0 };
  const hc = g.hueCurves ?? { hueVsHue: 0, hueVsSat: 0, hueVsLum: 0, lumVsSat: 0, satVsSat: 0 };
  const hslHue = g.hslHue ?? 0;
  const hslSat = g.hslSat ?? 50;
  const hslLum = g.hslLum ?? 50;

  const extraNodesBoost = (g.nodeGraph ?? []).reduce(
    (acc, n) => {
      if (!n.enabled) return acc;
      acc.exp += n.exposure ?? 0;
      acc.contrast += (n.contrast ?? 0) + (n.kind === 'layer' ? 4 : 0);
      acc.sat += (n.saturation ?? 0) + (n.kind === 'parallel' ? 5 : 0);
      acc.temp += n.temperature ?? 0;
      acc.tint += n.tint ?? 0;
      return acc;
    },
    { exp: 0, contrast: 0, sat: 0, temp: 0, tint: 0 }
  );

  const masterBright = (wm.lift * 0.25 + wm.gamma * 0.4 + wm.gain * 0.35 + wm.offset * 0.5) + hc.hueVsLum * 0.3;
  const wheelShiftHue = (g.lift.r + g.gamma.r + g.gain.r + offset.r) * 0.25 + hslHue + hc.hueVsHue * 0.8;
  const wheelBright =
    (g.gain.g + g.gamma.g + offset.g) * 0.15 +
    (hslLum - 50) * 0.4 +
    curves.midtone * 0.45 +
    curves.highlight * 0.2 +
    masterBright +
    extraNodesBoost.exp;
  const curveContrast = (curves.highlight - curves.shadow) * 0.55 + extraNodesBoost.contrast;
  const satBoost = hc.hueVsSat * 0.5 + hc.lumVsSat * 0.3 + hc.satVsSat * 0.3 + extraNodesBoost.sat;

  const brightness = Math.max(20, 100 + (nodes.primary ? g.exposure + wheelBright : 0));
  const contrast = Math.max(20, 100 + (nodes.primary ? g.contrast + curveContrast : 0));
  const saturate = Math.max(0, 100 + (nodes.lut ? g.saturation + (hslSat - 50) + satBoost : 0));
  const hueRotate = (nodes.lut ? (g.tint + extraNodesBoost.tint) * 0.6 : 0) + (nodes.primary ? wheelShiftHue : 0);
  const sepia = Math.max(0, nodes.lut ? (g.temperature + extraNodesBoost.temp) * 0.38 : 0);

  return `brightness(${brightness}%) contrast(${contrast}%) saturate(${saturate}%) hue-rotate(${hueRotate}deg) sepia(${sepia}%)`;
}

export function getEffectiveVignette(g: ColorGradeSettings): number {
  if (g.bypass) return 0;
  const nodes = g.nodes ?? { primary: true, lut: true, vignette: true };
  return nodes.vignette ? g.vignette : 0;
}

export const CLIP_COLOR_TAGS: { id: ClipColorTag; label: string; dot: string; bar: string; bg: string }[] = [
  { id: 'default', label: 'Blue', dot: 'bg-sky-400', bar: 'bg-sky-400', bg: 'bg-[#1d3247] border-[#335476]' },
  { id: 'cyan', label: 'Cyan', dot: 'bg-cyan-400', bar: 'bg-cyan-400', bg: 'bg-[#163844] border-[#28687d]' },
  { id: 'emerald', label: 'Green', dot: 'bg-emerald-400', bar: 'bg-emerald-400', bg: 'bg-[#163b2d] border-[#266b51]' },
  { id: 'amber', label: 'Orange', dot: 'bg-amber-400', bar: 'bg-amber-400', bg: 'bg-[#3d2f16] border-[#6e5322]' },
  { id: 'rose', label: 'Crimson', dot: 'bg-rose-400', bar: 'bg-rose-400', bg: 'bg-[#3d1c24] border-[#733041]' },
  { id: 'violet', label: 'Violet', dot: 'bg-violet-400', bar: 'bg-violet-400', bg: 'bg-[#2c1f45] border-[#523980]' },
];

export function getClipColorClasses(tag?: ClipColorTag) {
  return CLIP_COLOR_TAGS.find((t) => t.id === (tag ?? 'default')) ?? CLIP_COLOR_TAGS[0];
}
