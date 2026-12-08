import type { CharacterProfile, SceneItem, StudioProject } from '../types/studio';

/**
 * Master Project Graph helpers.
 *
 * Every page reads the same Zustand project state. These helpers derive the
 * human-readable graph IDs (SCN-01, SH-01, CHAR-01, CLIP-01) and the live
 * cross-page sync status of a shot against the Cast versions it was rendered with.
 */

export type GraphEntityKind = 'SCN' | 'SH' | 'CHAR' | 'CLIP';

export function graphId(kind: GraphEntityKind, index: number): string {
  return `${kind}-${String(Math.max(1, index)).padStart(2, '0')}`;
}

export function characterGraphId(project: StudioProject, characterId: string): string {
  const idx = project.characters.findIndex((c) => c.id === characterId);
  return graphId('CHAR', idx + 1);
}

/** Scene (SCN) number from the blueprint scene plan the shot belongs to; falls back to shot order. */
export function sceneGraphId(project: StudioProject, shot: SceneItem): string {
  const plans = project.productionBlueprint?.scenePlans ?? [];
  if (shot.sourceScenePlanId) {
    const idx = plans.findIndex((p) => p.id === shot.sourceScenePlanId);
    if (idx >= 0) return graphId('SCN', idx + 1);
  }
  return graphId('SCN', shot.order);
}

export function shotGraphId(shot: SceneItem): string {
  return graphId('SH', shot.order);
}

export function clipGraphId(shot: SceneItem): string {
  return graphId('CLIP', shot.order);
}

export function currentCharacterVersion(c: CharacterProfile | undefined): number {
  return c?.version ?? 1;
}

/** Versions to stamp on a shot when its frames/clip are rendered (respects pinned versions). */
export function characterVersionStamp(
  shot: SceneItem,
  characters: CharacterProfile[]
): Record<string, number> {
  const out: Record<string, number> = {};
  for (const id of shot.characterIds) {
    const pinned = shot.pinnedCharacterVersions?.[id];
    out[id] = pinned ?? currentCharacterVersion(characters.find((c) => c.id === id));
  }
  return out;
}

export interface ShotCharacterSyncEntry {
  characterId: string;
  code: string;
  name: string;
  usedVersion: number;
  currentVersion: number;
  pinned: boolean;
  outdated: boolean;
}

export interface ShotSyncStatus {
  entries: ShotCharacterSyncEntry[];
  outdated: ShotCharacterSyncEntry[];
  pinned: ShotCharacterSyncEntry[];
  isOutdated: boolean;
}

/** Compare the Cast versions a shot was rendered with against the latest Cast versions. */
export function getShotSyncStatus(project: StudioProject, shot: SceneItem): ShotSyncStatus {
  const hasRender = Boolean(
    shot.startFrame?.imageUrl || shot.endFrame?.imageUrl || shot.videoUrl
  );
  const entries: ShotCharacterSyncEntry[] = shot.characterIds
    .map((id) => {
      const c = project.characters.find((ch) => ch.id === id);
      if (!c) return null;
      const currentVersion = currentCharacterVersion(c);
      const pinnedVersion = shot.pinnedCharacterVersions?.[id];
      const usedVersion = pinnedVersion ?? shot.characterVersionsUsed?.[id] ?? 1;
      const pinned = pinnedVersion !== undefined;
      return {
        characterId: id,
        code: characterGraphId(project, id),
        name: c.name,
        usedVersion,
        currentVersion,
        pinned,
        outdated: hasRender && !pinned && usedVersion < currentVersion,
      };
    })
    .filter((e): e is ShotCharacterSyncEntry => e !== null);
  const outdated = entries.filter((e) => e.outdated);
  return {
    entries,
    outdated,
    pinned: entries.filter((e) => e.pinned),
    isOutdated: outdated.length > 0,
  };
}
