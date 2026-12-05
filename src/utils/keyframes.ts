import type { AudioClipItem, ClipKeyframe, SceneItem, VolumeKeyframe } from '../types/studio';

export interface EvaluatedTransform {
  zoom: number;
  zoomY: number;
  linkZoom: boolean;
  posX: number;
  posY: number;
  rotation: number;
  flipH: boolean;
  flipV: boolean;
  opacity: number;
}

function smoothStep(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return c * c * (3 - 2 * c);
}

function interpolateProp(
  kfs: ClipKeyframe[],
  localSec: number,
  key: 'zoom' | 'posX' | 'posY' | 'rotation' | 'opacity',
  fallback: number
): number {
  const filtered = kfs
    .filter((k) => typeof k[key] === 'number')
    .sort((a, b) => a.timeSec - b.timeSec);
  if (filtered.length === 0) return fallback;
  if (localSec <= filtered[0].timeSec) return filtered[0][key] as number;
  const last = filtered[filtered.length - 1];
  if (localSec >= last.timeSec) return last[key] as number;

  for (let i = 0; i < filtered.length - 1; i++) {
    const a = filtered[i];
    const b = filtered[i + 1];
    if (localSec >= a.timeSec && localSec <= b.timeSec) {
      const span = Math.max(0.0001, b.timeSec - a.timeSec);
      const t = smoothStep((localSec - a.timeSec) / span);
      return (a[key] as number) + ((b[key] as number) - (a[key] as number)) * t;
    }
  }
  return fallback;
}

/**
 * Evaluates a scene's live transform at `localSec` (0 .. durationSec),
 * blending static Inspector values with any animated Keyframes.
 */
export function evaluateSceneTransformAt(
  scene: SceneItem | undefined,
  localSec: number
): EvaluatedTransform {
  const base = scene?.transform ?? {
    zoom: 1,
    zoomY: 1,
    linkZoom: true,
    posX: 0,
    posY: 0,
    rotation: 0,
    flipH: false,
    flipV: false,
    opacity: 100,
  };
  const kfs = scene?.keyframes ?? [];
  if (kfs.length === 0) {
    return {
      zoom: base.zoom,
      zoomY: base.zoomY ?? base.zoom,
      linkZoom: base.linkZoom ?? true,
      posX: base.posX ?? 0,
      posY: base.posY ?? 0,
      rotation: base.rotation,
      flipH: Boolean(base.flipH),
      flipV: Boolean(base.flipV),
      opacity: base.opacity,
    };
  }

  const zoom = interpolateProp(kfs, localSec, 'zoom', base.zoom);
  const ratioY = base.zoom > 0 ? (base.zoomY ?? base.zoom) / base.zoom : 1;

  return {
    zoom,
    zoomY: (base.linkZoom ?? true) ? zoom : zoom * ratioY,
    linkZoom: base.linkZoom ?? true,
    posX: interpolateProp(kfs, localSec, 'posX', base.posX ?? 0),
    posY: interpolateProp(kfs, localSec, 'posY', base.posY ?? 0),
    rotation: interpolateProp(kfs, localSec, 'rotation', base.rotation),
    flipH: Boolean(base.flipH),
    flipV: Boolean(base.flipV),
    opacity: interpolateProp(kfs, localSec, 'opacity', base.opacity),
  };
}

export function upsertClipKeyframe(
  existing: ClipKeyframe[] | undefined,
  localSec: number,
  patch: Partial<Omit<ClipKeyframe, 'id' | 'timeSec'>>
): ClipKeyframe[] {
  const snapped = Math.max(0, Math.round(localSec * 10) / 10);
  const list = [...(existing ?? [])];
  const idx = list.findIndex((k) => Math.abs(k.timeSec - snapped) <= 0.12);
  if (idx >= 0) {
    list[idx] = { ...list[idx], ...patch };
  } else {
    list.push({
      id: `kf_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      timeSec: snapped,
      ...patch,
    });
  }
  return list.sort((a, b) => a.timeSec - b.timeSec);
}

export function removeKeyframeNear(
  existing: ClipKeyframe[] | undefined,
  localSec: number,
  prop?: 'zoom' | 'posX' | 'posY' | 'rotation' | 'opacity'
): ClipKeyframe[] {
  const list = existing ?? [];
  return list
    .map((k) => {
      if (Math.abs(k.timeSec - localSec) > 0.15) return k;
      if (!prop) return null;
      const copy: ClipKeyframe = { ...k };
      delete copy[prop];
      const hasAny =
        copy.zoom !== undefined ||
        copy.posX !== undefined ||
        copy.posY !== undefined ||
        copy.rotation !== undefined ||
        copy.opacity !== undefined;
      return hasAny ? copy : null;
    })
    .filter((k): k is ClipKeyframe => k !== null);
}

export function hasKeyframeNear(
  existing: ClipKeyframe[] | undefined,
  localSec: number,
  prop?: 'zoom' | 'posX' | 'posY' | 'rotation' | 'opacity'
): boolean {
  return (existing ?? []).some(
    (k) => Math.abs(k.timeSec - localSec) <= 0.15 && (!prop || k[prop] !== undefined)
  );
}

/**
 * Evaluates an audio clip's volume (0..100) at `localSec`, supporting Auto-Ducking keyframes.
 */
export function evaluateAudioVolumeAt(clip: AudioClipItem, localSec: number): number {
  const kfs: VolumeKeyframe[] = clip.volumeKeyframes ?? [];
  if (kfs.length === 0) return clip.volume;
  const sorted = [...kfs].sort((a, b) => a.timeSec - b.timeSec);
  if (localSec <= sorted[0].timeSec) return sorted[0].value;
  if (localSec >= sorted[sorted.length - 1].timeSec) return sorted[sorted.length - 1].value;

  for (let i = 0; i < sorted.length - 1; i++) {
    const a = sorted[i];
    const b = sorted[i + 1];
    if (localSec >= a.timeSec && localSec <= b.timeSec) {
      const t = (localSec - a.timeSec) / Math.max(0.001, b.timeSec - a.timeSec);
      return a.value + (b.value - a.value) * t;
    }
  }
  return clip.volume;
}
