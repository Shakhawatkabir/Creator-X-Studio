import type { SceneItem, StudioProject } from '../types/studio';

export interface InheritedShotPromptResult {
  mergedPrompt: string;
  inheritedBadges: string[];
  lockedCharacterSeeds: number[];
}

export interface PairedKeyframeValidation {
  readyForVideo: boolean;
  hasFirst: boolean;
  hasLast: boolean;
  isUpscaled: boolean;
  continuityScore: number;
  warnings: string[];
}

/**
 * Merges upstream Idea Style/Mood, hard-locked Cast Traits/Seeds,
 * Consistent Background Set/Props, and Shot Technical Metadata into a unified prompt.
 */
export function buildInheritedShotPrompt(
  project: StudioProject,
  scene: SceneItem,
  slot: 'startFrame' | 'endFrame',
  userPrompt?: string
): InheritedShotPromptResult {
  const inheritedBadges: string[] = [];
  const lockedCharacterSeeds: number[] = [];

  const linkedChars = project.characters.filter((c) => scene.characterIds.includes(c.id));
  const charTokens = linkedChars.map((ch) => {
    if (ch.seed) lockedCharacterSeeds.push(ch.seed);
    inheritedBadges.push(`${ch.name}${ch.lockLevel === 'hard' ? ' (Locked)' : ''}`);
    const appearance = ch.facialTraits || ch.appearance || ch.role;
    const outfit = ch.outfit ? `, wearing ${ch.outfit}` : '';
    return `${ch.name} (${appearance}${outfit}${ch.seed ? `, seed#${ch.seed}` : ''})`;
  });

  const styleTokens: string[] = [];
  if (project.genre) {
    styleTokens.push(`${project.genre} aesthetic`);
    inheritedBadges.push(project.genre);
  }
  if (project.creativeBrief?.styleRef) {
    styleTokens.push(project.creativeBrief.styleRef);
  }
  if (project.creativeBrief?.toneTags?.length) {
    styleTokens.push(`mood: ${project.creativeBrief.toneTags.slice(0, 3).join(', ')}`);
  }
  if (project.aspectRatio) {
    styleTokens.push(`aspect framing ${project.aspectRatio}`);
  }

  const envTokens: string[] = [];
  if (scene.location) {
    envTokens.push(`consistent location: ${scene.location}`);
    inheritedBadges.push(`Set: ${scene.location}`);
  }
  if (scene.environmentDetails) envTokens.push(scene.environmentDetails);
  if (scene.timeOfDay) envTokens.push(`time: ${scene.timeOfDay}`);
  if (scene.lighting) envTokens.push(`lighting: ${scene.lighting}`);
  if (scene.atmosphere) envTokens.push(`atmosphere: ${scene.atmosphere}`);
  if (scene.props) {
    envTokens.push(`consistent props: ${scene.props}`);
    inheritedBadges.push(`Props: ${scene.props}`);
  }

  const techTokens = [
    scene.shotType || 'Wide Shot',
    scene.cameraAngle || 'Eye-Level',
    scene.lensComposition || '',
    scene.cameraMove ? `camera motion ${scene.cameraMove}` : '',
  ].filter(Boolean);

  const corePrompt =
    (userPrompt ?? scene[slot].prompt ?? scene.visualPrompt ?? scene.description ?? scene.title).trim();

  const continuityDirective =
    slot === 'endFrame'
      ? 'STRICT CONTINUITY MATCH WITH FIRST FRAME: preserve identical background architecture, light direction, cast wardrobe, and color temperature while advancing into final ending pose/action.'
      : 'OPENING KEYFRAME ANCHOR: crisp theatrical film still, zero text/watermarks.';

  const mergedPrompt = [
    techTokens.join(', '),
    corePrompt,
    charTokens.length > 0 ? `Cast: ${charTokens.join('; ')}` : '',
    envTokens.length > 0 ? `Environment: ${envTokens.join(' · ')}` : '',
    styleTokens.length > 0 ? `Style: ${styleTokens.join(' · ')}` : '',
    continuityDirective,
  ]
    .filter(Boolean)
    .join(' | ');

  return {
    mergedPrompt,
    inheritedBadges: Array.from(new Set(inheritedBadges)),
    lockedCharacterSeeds,
  };
}

/**
 * Validates paired [First Frame + Last Frame] readiness for Video Production.
 */
export function validatePairedKeyframes(scene: SceneItem): PairedKeyframeValidation {
  const hasFirst = Boolean(scene.startFrame.upscaledUrl || scene.startFrame.imageUrl);
  const hasLast = Boolean(scene.endFrame.upscaledUrl || scene.endFrame.imageUrl);
  const isUpscaled = Boolean(scene.startFrame.upscaledUrl || scene.endFrame.upscaledUrl);

  const warnings: string[] = [];
  if (!hasFirst) warnings.push('Missing First Frame (A) — generate in Storyboard or Image Studio.');
  if (!hasLast) warnings.push('Missing Matched Last Frame (B) — generate in Image Studio Bridge for locked start-to-end motion.');
  if (!isUpscaled && hasFirst) warnings.push('Frames not yet 2x/4x upscaled — optional 4K prep recommended.');
  if (!scene.location) warnings.push('Consistent Background location not specified.');

  let score = 0;
  if (hasFirst) score += 45;
  if (hasLast) score += 35;
  if (isUpscaled) score += 10;
  if (scene.keyframesSignedOff) score += 10;
  else if (hasFirst && hasLast && scene.location) score += 5;

  return {
    readyForVideo: hasFirst && hasLast,
    hasFirst,
    hasLast,
    isUpscaled,
    continuityScore: Math.min(100, score),
    warnings,
  };
}
