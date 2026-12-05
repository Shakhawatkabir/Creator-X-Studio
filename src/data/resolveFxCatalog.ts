import type { ClipEffectItem, OverlayClipItem, SceneItem } from '../types/studio';

export interface ResolveFxDefinition {
  fxId: string;
  name: string;
  group: string;
  inspectorCategory: 'fusion' | 'openfx' | 'audio';
  treeSection: 'filters' | 'audiofx' | 'effects';
  badge: string;
  defaultParams: Record<string, number | string | boolean>;
}

/**
 * DaVinci Resolve 21 Resolve FX, Fusion FX, and Fairlight Audio FX catalog
 * matching the user's Resolve 21 Effects Browser screenshots.
 */
export const RESOLVE_FX_CATALOG: ResolveFxDefinition[] = [
  // Fusion Effects (including exact Repeat controls from Screenshots 7-8!)
  {
    fxId: 'fusion-repeat',
    name: 'Repeat',
    group: 'Fusion Effects',
    inspectorCategory: 'fusion',
    treeSection: 'effects',
    badge: 'FUS',
    defaultParams: {
      centerX: 0.5,
      centerY: 0.5,
      angle: 0,
      border: 0,
      invert: false,
      solid: true,
      width: 0.283,
      height: 0.5,
      cornerRadius: 0,
      copies: 4,
      timeOffset: 0,
      xPosition: 0.14,
      yPosition: 0.08,
      pivotX: 0.5,
      pivotY: 0.5,
      size: 0.92,
      dupAngle: 0,
      randomSeed: 0,
      randomSize: 0,
      blend: 0.85,
    },
  },
  // Resolve FX Blur
  {
    fxId: 'gaussian-blur',
    name: 'Gaussian Blur',
    group: 'Resolve FX Blur',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'BLR',
    defaultParams: { strength: 0.4, splitHV: false, hStrength: 0.4, vStrength: 0.4, globalBlend: 1, useAlpha: true },
  },
  {
    fxId: 'box-blur',
    name: 'Box Blur',
    group: 'Resolve FX Blur',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'BLR',
    defaultParams: { strength: 0.35, globalBlend: 1 },
  },
  {
    fxId: 'cine-focus',
    name: 'CineFocus',
    group: 'Resolve FX Blur',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'BLR',
    defaultParams: { strength: 0.3, globalBlend: 1 },
  },
  {
    fxId: 'directional-blur',
    name: 'Directional Blur',
    group: 'Resolve FX Blur',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'BLR',
    defaultParams: { strength: 0.35, angle: 0, globalBlend: 1 },
  },
  {
    fxId: 'lens-blur',
    name: 'Lens Blur',
    group: 'Resolve FX Blur',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'BLR',
    defaultParams: { strength: 0.45, highlightBoost: 0.3, globalBlend: 1 },
  },
  {
    fxId: 'mosaic-blur',
    name: 'Mosaic Blur',
    group: 'Resolve FX Blur',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'BLR',
    defaultParams: { pixelFrequency: 24, strength: 0.5, globalBlend: 1 },
  },
  {
    fxId: 'radial-blur',
    name: 'Radial Blur',
    group: 'Resolve FX Blur',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'BLR',
    defaultParams: { strength: 0.35, globalBlend: 1 },
  },
  {
    fxId: 'zoom-blur',
    name: 'Zoom Blur',
    group: 'Resolve FX Blur',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'BLR',
    defaultParams: { strength: 0.35, globalBlend: 1 },
  },
  {
    fxId: 'tilt-shift-blur',
    name: 'Tilt-Shift Blur',
    group: 'Resolve FX Blur',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'BLR',
    defaultParams: { strength: 0.4, focusBand: 0.4, globalBlend: 1 },
  },

  // Resolve FX Color
  {
    fxId: 'contrast-pop',
    name: 'Contrast Pop',
    group: 'Resolve FX Color',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'CLR',
    defaultParams: { detailAmount: 0.45, globalBlend: 1 },
  },
  {
    fxId: 'dehaze',
    name: 'Dehaze',
    group: 'Resolve FX Color',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'CLR',
    defaultParams: { strength: 0.35, globalBlend: 1 },
  },
  {
    fxId: 'invert-color',
    name: 'Invert Color',
    group: 'Resolve FX Color',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'CLR',
    defaultParams: { strength: 1.0, globalBlend: 1 },
  },
  {
    fxId: 'false-color',
    name: 'False Color',
    group: 'Resolve FX Color',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'CLR',
    defaultParams: { strength: 0.85, globalBlend: 1 },
  },
  {
    fxId: 'color-compressor',
    name: 'Color Compressor',
    group: 'Resolve FX Color',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'CLR',
    defaultParams: { hue: 0.35, saturation: 0.4, globalBlend: 1 },
  },

  // Resolve FX Light
  {
    fxId: 'glow',
    name: 'Glow',
    group: 'Resolve FX Light',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'LGT',
    defaultParams: { shineThreshold: 0.65, spread: 0.45, gain: 0.55, globalBlend: 1 },
  },
  {
    fxId: 'cinematic-haze',
    name: 'Cinematic Haze',
    group: 'Resolve FX Light',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'LGT',
    defaultParams: { strength: 0.35, warmth: 0.25, globalBlend: 1 },
  },
  {
    fxId: 'lens-flare',
    name: 'Lens Flare',
    group: 'Resolve FX Light',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'LGT',
    defaultParams: { brightness: 0.5, posX: 0.28, posY: 0.25, globalBlend: 1 },
  },
  {
    fxId: 'light-rays',
    name: 'Light Rays',
    group: 'Resolve FX Light',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'LGT',
    defaultParams: { length: 0.5, brightness: 0.45, globalBlend: 1 },
  },

  // Resolve FX Key & Refine
  {
    fxId: '3d-keyer',
    name: '3D Keyer',
    group: 'Resolve FX Key',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'KEY',
    defaultParams: { despill: 0.45, tolerance: 0.35, globalBlend: 1 },
  },
  {
    fxId: 'luma-keyer',
    name: 'Luma Keyer',
    group: 'Resolve FX Key',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'KEY',
    defaultParams: { threshold: 0.25, softness: 0.2, globalBlend: 1 },
  },
  {
    fxId: 'beauty',
    name: 'Beauty',
    group: 'Resolve FX Refine',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'REF',
    defaultParams: { smooth: 0.3, detailRecovery: 0.4, globalBlend: 1 },
  },
  {
    fxId: 'relight',
    name: 'Relight',
    group: 'Resolve FX Refine',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'REF',
    defaultParams: { brightness: 0.4, angle: 35, globalBlend: 1 },
  },
  {
    fxId: 'depth-map',
    name: 'Depth Map',
    group: 'Resolve FX Refine',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'REF',
    defaultParams: { nearBlur: 0.2, farBlur: 0.45, globalBlend: 1 },
  },

  // Resolve FX Revival & Sharpen
  {
    fxId: 'noise-reduction',
    name: 'Noise Reduction',
    group: 'Resolve FX Revival',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'REV',
    defaultParams: { spatialThreshold: 0.25, globalBlend: 1 },
  },
  {
    fxId: 'sharpen',
    name: 'Sharpen',
    group: 'Resolve FX Sharpen',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'SHP',
    defaultParams: { amount: 0.4, globalBlend: 1 },
  },
  {
    fxId: 'ultrasharpen',
    name: 'UltraSharpen',
    group: 'Resolve FX Sharpen',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'SHP',
    defaultParams: { amount: 0.55, edgeRadius: 0.4, globalBlend: 1 },
  },

  // Resolve FX Stylize & Texture
  {
    fxId: 'drop-shadow',
    name: 'Drop Shadow',
    group: 'Resolve FX Stylize',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'STY',
    defaultParams: { shadowStrength: 0.65, offsetX: 12, offsetY: 14, blur: 22, globalBlend: 1 },
  },
  {
    fxId: 'scanlines',
    name: 'Scanlines',
    group: 'Resolve FX Stylize',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'STY',
    defaultParams: { lineFrequency: 36, opacity: 0.42, globalBlend: 1 },
  },
  {
    fxId: 'mirrors',
    name: 'Mirrors',
    group: 'Resolve FX Stylize',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'STY',
    defaultParams: { mirrorAngle: 0, globalBlend: 1 },
  },
  {
    fxId: 'pencil-sketch',
    name: 'Pencil Sketch',
    group: 'Resolve FX Stylize',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'STY',
    defaultParams: { strength: 0.7, globalBlend: 1 },
  },
  {
    fxId: 'analog-damage',
    name: 'Analog Damage',
    group: 'Resolve FX Texture',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'TEX',
    defaultParams: { vhsNoise: 0.45, scanlineAmt: 0.35, chromaticShift: 0.4, globalBlend: 1 },
  },
  {
    fxId: 'fast-noise',
    name: 'Fast Noise',
    group: 'Resolve FX Texture',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'TEX',
    defaultParams: { opacity: 0.25, contrast: 0.5, globalBlend: 1 },
  },
  {
    fxId: 'texture-pop',
    name: 'Texture Pop',
    group: 'Resolve FX Texture',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'TEX',
    defaultParams: { detail: 0.5, globalBlend: 1 },
  },

  // Resolve FX Temporal, Transform, Warp
  {
    fxId: 'motion-blur',
    name: 'Motion Blur',
    group: 'Resolve FX Temporal',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'TMP',
    defaultParams: { shutterAngle: 180, strength: 0.3, globalBlend: 1 },
  },
  {
    fxId: 'picture-in-picture',
    name: 'Picture In Picture',
    group: 'Resolve FX Transform',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'TRF',
    defaultParams: { scale: 0.42, posX: 28, posY: -24, borderWidth: 2, globalBlend: 1 },
  },
  {
    fxId: 'lens-distortion',
    name: 'Lens Distortion',
    group: 'Resolve FX Warp',
    inspectorCategory: 'openfx',
    treeSection: 'filters',
    badge: 'WRP',
    defaultParams: { distortion: 0.22, globalBlend: 1 },
  },

  // Fairlight Audio FX
  {
    fxId: 'fairlight-reverb',
    name: 'Reverb',
    group: 'Fairlight FX',
    inspectorCategory: 'audio',
    treeSection: 'audiofx',
    badge: 'AUD',
    defaultParams: { roomSize: 0.45, wetDry: 0.3, decaySec: 1.8 },
  },
  {
    fxId: 'fairlight-compressor',
    name: 'Dynamics / Compressor',
    group: 'Fairlight FX',
    inspectorCategory: 'audio',
    treeSection: 'audiofx',
    badge: 'AUD',
    defaultParams: { thresholdDb: -18, ratio: 4, makeupDb: 3 },
  },
  {
    fxId: 'fairlight-deesser',
    name: 'De-Esser',
    group: 'Fairlight FX',
    inspectorCategory: 'audio',
    treeSection: 'audiofx',
    badge: 'AUD',
    defaultParams: { frequencyHz: 6500, amount: 0.5 },
  },
  {
    fxId: 'fairlight-delay',
    name: 'Echo / Delay',
    group: 'Fairlight FX',
    inspectorCategory: 'audio',
    treeSection: 'audiofx',
    badge: 'AUD',
    defaultParams: { delayMs: 280, feedback: 0.35, wetDry: 0.25 },
  },
];

export const RESOLVE_TITLE_PRESETS: {
  id: string;
  group: string;
  label: string;
  preset: Omit<OverlayClipItem, 'id' | 'startTimeSec'>;
}[] = [
  {
    id: 'basic-title',
    group: 'Titles',
    label: 'Text Title (Basic)',
    preset: {
      name: 'Text Title',
      kind: 'title',
      durationSec: 4,
      text: 'CINEMATIC TITLE',
      subtext: 'DIRECTED IN CREATOR X STUDIO',
      color: '#ffffff',
      bgColor: 'transparent',
      fontSize: 42,
      fontFamily: 'Inter',
      fontWeight: '800',
      align: 'center',
      anchor: 'middle',
      posX: 0,
      posY: 0,
      opacity: 100,
      compositeMode: 'normal',
      dropShadow: { enabled: true, color: '#000000', offsetX: 0, offsetY: 4, blur: 18, opacity: 75 },
      background: {
        enabled: false,
        color: '#000000',
        outlineColor: '#ffffff',
        outlineWidth: 0,
        width: 0.9,
        height: 0.16,
        cornerRadius: 0.04,
        centerX: 0,
        centerY: 0,
        opacity: 50,
      },
    },
  },
  {
    id: 'big-title',
    group: 'Big Titles',
    label: 'Big Impact Hero Title',
    preset: {
      name: 'Big Title',
      kind: 'title',
      durationSec: 4,
      text: 'CHAPTER ONE',
      subtext: 'THE BEGINNING',
      color: '#f8fafc',
      bgColor: 'transparent',
      fontSize: 58,
      fontFamily: 'Impact',
      fontWeight: '900',
      align: 'center',
      anchor: 'middle',
      posX: 0,
      posY: -4,
      opacity: 100,
      compositeMode: 'normal',
      dropShadow: { enabled: true, color: '#000000', offsetX: 4, offsetY: 6, blur: 24, opacity: 85 },
    },
  },
  {
    id: 'liquid-glass-lt',
    group: 'Lower Thirds',
    label: 'Liquid Glass Lower Third',
    preset: {
      name: 'Liquid Glass LT',
      kind: 'lower-third',
      durationSec: 4.5,
      text: 'ARIF RAHMAN',
      subtext: 'COURIER • DHAKA SECTOR 7',
      color: '#ffffff',
      bgColor: '#22d3ee',
      fontSize: 22,
      fontFamily: 'Inter',
      fontWeight: '700',
      align: 'left',
      anchor: 'bottom',
      posX: -26,
      posY: 32,
      opacity: 96,
      compositeMode: 'normal',
      dropShadow: { enabled: true, color: '#000000', offsetX: 0, offsetY: 6, blur: 20, opacity: 65 },
      background: {
        enabled: true,
        color: '#0b0d14',
        outlineColor: '#22d3ee',
        outlineWidth: 1,
        width: 0.85,
        height: 0.2,
        cornerRadius: 0.14,
        centerX: 0,
        centerY: 0,
        opacity: 62,
      },
    },
  },
  {
    id: 'minimal-lt',
    group: 'Lower Thirds',
    label: 'Minimal Resolve Lower Third',
    preset: {
      name: 'Minimal LT',
      kind: 'lower-third',
      durationSec: 4,
      text: 'SCENE TITLE',
      subtext: 'LOCATION • NIGHT',
      color: '#ffffff',
      bgColor: '#e5484d',
      fontSize: 20,
      fontFamily: 'Open Sans',
      fontWeight: '700',
      align: 'left',
      anchor: 'bottom',
      posX: -28,
      posY: 34,
      opacity: 95,
      compositeMode: 'normal',
      background: {
        enabled: true,
        color: '#000000',
        outlineColor: '#e5484d',
        outlineWidth: 0,
        width: 0.9,
        height: 0.16,
        cornerRadius: 0.04,
        centerX: 0,
        centerY: 0,
        opacity: 70,
      },
    },
  },
  {
    id: 'social-post-callout',
    group: 'Social Media Posts',
    label: 'Social Media Callout Card',
    preset: {
      name: 'Social Callout',
      kind: 'title',
      durationSec: 3.5,
      text: 'SUBSCRIBE FOR PART 2',
      subtext: '@CREATORXSTUDIO',
      color: '#facc15',
      bgColor: '#0f172a',
      fontSize: 26,
      fontFamily: 'Inter',
      fontWeight: '800',
      align: 'center',
      anchor: 'bottom',
      posX: 0,
      posY: 28,
      opacity: 96,
      compositeMode: 'normal',
      background: {
        enabled: true,
        color: '#0f172a',
        outlineColor: '#facc15',
        outlineWidth: 2,
        width: 0.8,
        height: 0.16,
        cornerRadius: 0.2,
        centerX: 0,
        centerY: 0,
        opacity: 85,
      },
    },
  },
];

export const RESOLVE_GENERATOR_PRESETS: {
  id: string;
  label: string;
  preset: Omit<OverlayClipItem, 'id' | 'startTimeSec'>;
}[] = [
  {
    id: 'solid-color',
    label: 'Solid Color',
    preset: {
      name: 'Solid Color',
      kind: 'solid',
      durationSec: 5,
      text: '',
      color: '#ffffff',
      bgColor: '#000000',
      fontSize: 24,
      posX: 0,
      posY: 0,
      opacity: 90,
      compositeMode: 'normal',
    },
  },
  {
    id: 'cinema-gradient',
    label: 'Light Leak / Cinema Gradient',
    preset: {
      name: 'Cinema Gradient',
      kind: 'gradient',
      durationSec: 5,
      text: '',
      color: '#22d3ee',
      bgColor: '#1e1b4b',
      fontSize: 24,
      posX: 0,
      posY: 0,
      opacity: 45,
      compositeMode: 'screen',
    },
  },
  {
    id: 'warm-flare-grad',
    label: 'Warm Sunset Wash',
    preset: {
      name: 'Warm Wash',
      kind: 'gradient',
      durationSec: 5,
      text: '',
      color: '#f97316',
      bgColor: '#7c2d12',
      fontSize: 24,
      posX: 0,
      posY: 0,
      opacity: 35,
      compositeMode: 'overlay',
    },
  },
];

export function createEffectFromDefinition(def: ResolveFxDefinition): ClipEffectItem {
  return {
    id: `fx_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    fxId: def.fxId,
    name: def.name,
    category: def.inspectorCategory,
    enabled: true,
    params: { ...def.defaultParams },
  };
}

export interface ComputedFxVisuals {
  extraCssFilter: string;
  extraScale: number;
  extraPosX: number;
  extraPosY: number;
  scanlinesOpacity: number;
  glowStrength: number;
  hazeStrength: number;
  analogNoise: number;
  flare?: { brightness: number; posX: number; posY: number };
  dropShadowCss?: string;
  repeatConfig?: {
    copies: number;
    xPos: number;
    yPos: number;
    size: number;
    angle: number;
    blend: number;
  };
  pipBorderPx?: number;
}

/**
 * Evaluates ALL active Resolve FX / Fusion FX / Dynamic Zoom / Lens Correction on a scene
 * into live CSS/Canvas visual parameters so Edit Viewer and Video Renderer match 1:1!
 */
export function computeSceneFxVisuals(
  scene: SceneItem | undefined,
  localProgress01: number,
  bypassFx = false
): ComputedFxVisuals {
  const out: ComputedFxVisuals = {
    extraCssFilter: '',
    extraScale: 1,
    extraPosX: 0,
    extraPosY: 0,
    scanlinesOpacity: 0,
    glowStrength: 0,
    hazeStrength: 0,
    analogNoise: 0,
  };
  if (!scene || bypassFx) return out;

  const filters: string[] = [];

  // Dynamic Zoom (Ease In / Out / Swap)
  if (scene.dynamicZoom?.enabled) {
    let t = Math.max(0, Math.min(1, localProgress01));
    if (scene.dynamicZoom.ease === 'ease-in') t = t * t;
    else if (scene.dynamicZoom.ease === 'ease-out') t = 1 - (1 - t) * (1 - t);
    else if (scene.dynamicZoom.ease === 'ease-in-out') t = t * t * (3 - 2 * t);
    const dirT = scene.dynamicZoom.swap ? 1 - t : t;
    out.extraScale *= 1 + dirT * 0.22;
  }

  // Lens Correction distortion compensation
  if (scene.lensCorrection?.enabled && Math.abs(scene.lensCorrection.distortion) > 0.01) {
    out.extraScale *= 1 + Math.abs(scene.lensCorrection.distortion) * 0.12;
  }

  // Stabilization gentle zoom lock
  if (scene.stabilization?.enabled && scene.stabilization.zoomLock) {
    out.extraScale *= 1 + scene.stabilization.strength * 0.08;
  }

  // AI Super Scale subtle sharpening preview
  if (scene.superScale?.enabled) {
    const sh = scene.superScale.sharpness || 0.3;
    filters.push(`contrast(${Math.round(100 + sh * 14)}%)`);
  }

  // Applied Open FX & Fusion Effects
  for (const fx of scene.effects ?? []) {
    if (!fx.enabled) continue;
    const blend = typeof fx.params.globalBlend === 'number' ? fx.params.globalBlend : 1;
    if (blend <= 0) continue;

    switch (fx.fxId) {
      case 'gaussian-blur':
      case 'box-blur':
      case 'cine-focus':
      case 'directional-blur':
      case 'lens-blur':
      case 'radial-blur':
      case 'zoom-blur':
      case 'tilt-shift-blur':
      case 'motion-blur': {
        const s = Number(fx.params.strength ?? 0.4) * blend;
        filters.push(`blur(${(s * 14).toFixed(1)}px)`);
        break;
      }
      case 'mosaic-blur': {
        const s = Number(fx.params.strength ?? 0.5) * blend;
        filters.push(`blur(${(s * 4).toFixed(1)}px) contrast(${Math.round(100 + s * 35)}%)`);
        break;
      }
      case 'contrast-pop':
      case 'texture-pop': {
        const amt = Number(fx.params.detailAmount ?? fx.params.detail ?? 0.45) * blend;
        filters.push(`contrast(${Math.round(100 + amt * 45)}%) saturate(${Math.round(100 + amt * 18)}%)`);
        break;
      }
      case 'dehaze': {
        const s = Number(fx.params.strength ?? 0.35) * blend;
        filters.push(`contrast(${Math.round(100 + s * 30)}%) saturate(${Math.round(100 + s * 22)}%)`);
        break;
      }
      case 'invert-color': {
        const s = Number(fx.params.strength ?? 1) * blend;
        filters.push(`invert(${Math.round(s * 100)}%)`);
        break;
      }
      case 'false-color': {
        const s = Number(fx.params.strength ?? 0.85) * blend;
        filters.push(`hue-rotate(${Math.round(s * 165)}deg) saturate(${Math.round(100 + s * 180)}%) contrast(130%)`);
        break;
      }
      case 'glow': {
        const g = Number(fx.params.gain ?? 0.55) * blend;
        out.glowStrength = Math.max(out.glowStrength, g);
        filters.push(`brightness(${Math.round(100 + g * 18)}%)`);
        break;
      }
      case 'cinematic-haze': {
        out.hazeStrength = Math.max(out.hazeStrength, Number(fx.params.strength ?? 0.35) * blend);
        break;
      }
      case 'lens-flare': {
        out.flare = {
          brightness: Number(fx.params.brightness ?? 0.5) * blend,
          posX: Number(fx.params.posX ?? 0.28),
          posY: Number(fx.params.posY ?? 0.25),
        };
        break;
      }
      case 'sharpen':
      case 'ultrasharpen': {
        const a = Number(fx.params.amount ?? 0.4) * blend;
        filters.push(`contrast(${Math.round(100 + a * 26)}%)`);
        break;
      }
      case 'beauty': {
        const sm = Number(fx.params.smooth ?? 0.3) * blend;
        filters.push(`blur(${(sm * 1.4).toFixed(1)}px) brightness(${Math.round(100 + sm * 8)}%)`);
        break;
      }
      case 'pencil-sketch': {
        const s = Number(fx.params.strength ?? 0.7) * blend;
        filters.push(`grayscale(${Math.round(s * 100)}%) contrast(${Math.round(100 + s * 95)}%) brightness(112%)`);
        break;
      }
      case 'scanlines': {
        out.scanlinesOpacity = Math.max(out.scanlinesOpacity, Number(fx.params.opacity ?? 0.4) * blend);
        break;
      }
      case 'analog-damage': {
        out.analogNoise = Math.max(out.analogNoise, Number(fx.params.vhsNoise ?? 0.45) * blend);
        out.scanlinesOpacity = Math.max(out.scanlinesOpacity, Number(fx.params.scanlineAmt ?? 0.35) * blend);
        filters.push(`contrast(112%) saturate(118%)`);
        break;
      }
      case 'fast-noise': {
        out.analogNoise = Math.max(out.analogNoise, Number(fx.params.opacity ?? 0.25) * blend);
        break;
      }
      case 'drop-shadow': {
        const ox = Number(fx.params.offsetX ?? 12);
        const oy = Number(fx.params.offsetY ?? 14);
        const bl = Number(fx.params.blur ?? 22);
        const st = Number(fx.params.shadowStrength ?? 0.65) * blend;
        out.dropShadowCss = `drop-shadow(${ox}px ${oy}px ${bl}px rgba(0,0,0,${st.toFixed(2)}))`;
        filters.push(out.dropShadowCss);
        break;
      }
      case 'picture-in-picture': {
        out.extraScale *= Number(fx.params.scale ?? 0.45);
        out.extraPosX += Number(fx.params.posX ?? 28) * 3;
        out.extraPosY += Number(fx.params.posY ?? -24) * 2;
        out.pipBorderPx = Number(fx.params.borderWidth ?? 2);
        break;
      }
      case 'fusion-repeat': {
        out.repeatConfig = {
          copies: Math.max(1, Math.min(8, Math.round(Number(fx.params.copies ?? 4)))),
          xPos: Number(fx.params.xPosition ?? 0.14),
          yPos: Number(fx.params.yPosition ?? 0.08),
          size: Number(fx.params.size ?? 0.92),
          angle: Number(fx.params.dupAngle ?? 0),
          blend: Number(fx.params.blend ?? 0.85),
        };
        break;
      }
      default:
        break;
    }
  }

  out.extraCssFilter = filters.join(' ');
  return out;
}
