import type { MediaAssetItem, SceneItem, StudioProject } from '../types/studio';

/** Formats seconds into SMPTE HH:MM:SS:FF display (01-hour base matching Resolve conventions). */
export function formatTimecode(totalSeconds: number, fps: number): string {
  const safeFps = fps > 0 ? fps : 24;
  const clamped = Math.max(0, totalSeconds);
  const hrs = Math.floor(clamped / 3600) + 1;
  const mins = Math.floor((clamped % 3600) / 60);
  const secs = Math.floor(clamped % 60);
  const frames = Math.floor((clamped - Math.floor(clamped)) * safeFps);
  return [hrs, mins, secs, frames].map((n) => String(n).padStart(2, '0')).join(':');
}

/** Parses and validates an imported Creator X Studio JSON project file. */
export async function parseProjectJsonFile(file: File): Promise<StudioProject | null> {
  try {
    const parsed = JSON.parse(await file.text()) as StudioProject;
    if (parsed && Array.isArray(parsed.scenes) && typeof parsed.title === 'string' && parsed.title.trim()) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export interface IndexedSceneAssetInput {
  kind: 'image' | 'video';
  url: string;
  mediaId?: string;
  frameType: 'first' | 'last' | 'video';
  upscaleStatus?: 'none' | '2x' | '4x';
  promptMetadata?: string;
  nameOverride?: string;
}

/**
 * Builds a consistently indexed MediaAssetItem payload tagged by Project, Scene #,
 * Shot label, Frame/Video type, Upscale tier, Version counter, and Prompt metadata.
 */
export function buildIndexedSceneMediaAsset(
  project: StudioProject,
  scene: SceneItem,
  opts: IndexedSceneAssetInput
): Omit<MediaAssetItem, 'id' | 'createdAt'> {
  const sceneCode = `S${String(scene.order).padStart(2, '0')}`;
  const slotKey = opts.frameType === 'last' ? 'endFrame' : 'startFrame';
  const defaultName =
    opts.frameType === 'video'
      ? `${sceneCode} ${scene.title} (${scene.durationSec}s Video)`
      : opts.frameType === 'last'
        ? `${sceneCode} ${scene.title} (Last Frame)`
        : `${sceneCode} ${scene.title} (First Frame)`;

  const versionCount =
    opts.frameType === 'video'
      ? (scene.videoVersions ?? []).length
      : (scene.frameVersions ?? []).filter((v) => v.slot === slotKey).length;

  const fallbackPrompt =
    opts.frameType === 'video'
      ? scene.visualPrompt || scene.title
      : scene[slotKey].prompt || scene.visualPrompt || scene.title;

  return {
    name: opts.nameOverride || defaultName,
    kind: opts.kind,
    url: opts.url,
    mediaId: opts.mediaId,
    bin: 'Generated',
    projectId: project.id,
    sceneId: scene.id,
    sceneOrder: scene.order,
    shotLabel: scene.shotType || 'Wide Shot',
    frameType: opts.frameType,
    upscaleStatus: opts.upscaleStatus ?? 'none',
    versionNo: Math.max(1, versionCount),
    promptMetadata: opts.promptMetadata?.trim() || fallbackPrompt,
  };
}
