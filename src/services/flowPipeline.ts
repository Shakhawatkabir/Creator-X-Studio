import { runStudioAgent } from './agentOrchestrator';
import { extractNamedCharactersFromText } from './entityExtractor';
import type {
  AudioClipItem,
  BlueprintCharacterRequirement,
  BlueprintEnvironmentPlan,
  BlueprintScenePlan,
  BlueprintSectionKey,
  BlueprintShotPlan,
  CharacterProfile,
  CreativeBrief,
  DirectorsVisionState,
  EngineSettings,
  ProductionBlueprint,
  SceneAppearancePlan,
  SceneItem,
  ShotCoverageGap,
  ShotCoverageReport,
  StudioProject,
} from '../types/studio';

export interface FlowGenerationRequest {
  idea: string;
  originalIdea?: string;
  refinedMode?: ProductionBlueprint['refinedMode'];
  sceneCount: number | 'auto';
  characterCount?: number | 'auto';
  targetDurationSec?: number;
  stylePreset: string;
  subgenre?: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '2.39:1';
  fps?: 24 | 30 | 60;
  tone: string;
  audience?: string;
  platform?: string;
  language?: string;
  narrativeStructure?: NonNullable<CreativeBrief['narrativeStructure']>;
  cinematicRefs?: string;
  detectedCorrections?: string[];
  suggestedImprovements?: string[];
  ambiguities?: string[];
  assumptions?: string[];
}

export interface IdeaRefinementResult {
  originalIdea: string;
  refinedIdea: string;
  languageDetected: string;
  needsFix: boolean;
  issuesFound: string[];
  detectedCorrections: string[];
  suggestedImprovements: string[];
  ambiguities: string[];
  assumptions: string[];
  clarificationQuestion?: string;
  suggestedGenre: string;
  suggestedSubgenre: string;
  suggestedSceneCount: number;
  suggestedShotCount: number;
  suggestedCharacterCount: number;
  suggestedDurationSec: number;
}

export interface FlowPipelineOutput {
  title: string;
  logline: string;
  genre: string;
  storyScript: string;
  characters: CharacterProfile[];
  scenes: SceneItem[];
  audioClips: AudioClipItem[];
  productionBlueprint: ProductionBlueprint;
  sceneAppearances: SceneAppearancePlan[];
  source: 'ai' | 'smart-fallback';
}

const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 8)}`;
const nowIso = () => new Date().toISOString();

export function computeShotCode(sceneOrder: number, indexInScene: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const letter =
    indexInScene < letters.length
      ? letters[indexInScene]
      : `${letters[Math.floor(indexInScene / letters.length) - 1] ?? 'A'}${letters[indexInScene % letters.length]}`;
  return `${Math.max(1, sceneOrder)}${letter}`;
}

export function detectIdeaLanguage(text: string): string {
  const hasBangla = /[\u0980-\u09FF]/.test(text);
  const hasLatin = /[A-Za-z]/.test(text);
  if (hasBangla && hasLatin) return 'Bengali + English Mixed';
  if (hasBangla) return 'Bengali';
  if (/\b(ami|tumi|korte|hobe|korbo|kemon|ekta|akta|kintu|jeno|tarpor)\b/i.test(text)) {
    return 'Banglish / Romanized Bengali';
  }
  return 'English';
}

function extractJsonBlock(raw: string): unknown | null {
  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenced ? fenced[1] : raw;
  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) return null;
  try {
    return JSON.parse(candidate.slice(start, end + 1));
  } catch {
    return null;
  }
}

function resolveResolutionLabel(aspect: StudioProject['aspectRatio']): string {
  switch (aspect) {
    case '9:16':
      return '1080x1920';
    case '1:1':
      return '1080x1080';
    case '2.39:1':
      return '2560x1080 (Scope)';
    default:
      return '1920x1080';
  }
}

/**
 * Distributes exact integer seconds across shots so shot durations sum cleanly
 * to the target runtime without arbitrary drift.
 */
function reconcileShotDurations(shots: BlueprintShotPlan[], targetTotalSec: number): BlueprintShotPlan[] {
  if (shots.length === 0) return shots;
  const target = Math.max(shots.length * 2, Math.round(targetTotalSec));
  const rawSum = shots.reduce((acc, sh) => acc + Math.max(2, sh.durationSec), 0);
  if (rawSum === target) return shots;

  const scale = target / rawSum;
  const adjusted = shots.map((sh) => ({
    ...sh,
    durationSec: Math.max(2, Math.round(Math.max(2, sh.durationSec) * scale)),
  }));
  let diff = target - adjusted.reduce((acc, sh) => acc + sh.durationSec, 0);
  let i = 0;
  while (diff !== 0 && i < adjusted.length * 4) {
    const idx = i % adjusted.length;
    if (diff > 0) {
      adjusted[idx].durationSec += 1;
      diff -= 1;
    } else if (adjusted[idx].durationSec > 2) {
      adjusted[idx].durationSec -= 1;
      diff += 1;
    }
    i += 1;
  }
  return adjusted;
}

function detectWeatherOrDamageFromText(text: string): string | null {
  const lower = text.toLowerCase();
  if (/\b(rain|monsoon|downpour|soaked|wet|puddle)\b/.test(lower)) {
    return 'Wet / rain-soaked clothes & damp hair';
  }
  if (/\b(mud|dust|dirt|ash|grime)\b/.test(lower)) {
    return 'Dusty / weathered fabric & smudges';
  }
  if (/\b(snow|blizzard|frost)\b/.test(lower)) {
    return 'Frost & snow flecks on shoulders & coat';
  }
  if (/\b(torn|bruise|blood|scratch|battle|fight)\b/.test(lower)) {
    return 'Scuffed / distressed wardrobe & slight abrasions';
  }
  return null;
}

/**
 * Generates scene/shot appearance plans for every character & shot pair,
 * automatically carrying weather/damage states forward until a narrative change occurs.
 */
export function buildSceneAppearancesFromBlueprint(
  blueprint: ProductionBlueprint,
  characters: CharacterProfile[],
  scenes: SceneItem[]
): SceneAppearancePlan[] {
  const plans: SceneAppearancePlan[] = [];
  const activeCarryState = new Map<string, string>();
  const charById = new Map(characters.map((c) => [c.id, c]));

  for (const sc of scenes) {
    const scenePlan = blueprint.scenePlans.find((sp) => sp.id === sc.sourceScenePlanId);
    const shotPlan = blueprint.shotPlans.find((sh) => sh.id === sc.sourceShotPlanId);
    const narrativeText = `${sc.title} ${sc.description} ${sc.atmosphere || ''} ${scenePlan?.continuityRequirements || ''}`;
    const detectedCondition = detectWeatherOrDamageFromText(narrativeText);
    const cleanClothesCue = /\b(clean clothes|new outfit|changed outfit|freshly dressed|dry coat)\b/i.test(
      narrativeText
    );

    const participantIds =
      sc.characterIds.length > 0
        ? sc.characterIds
        : characters[0]
          ? [characters[0].id]
          : [];

    for (const cid of participantIds) {
      const ch = charById.get(cid);
      if (!ch) continue;
      if (cleanClothesCue) {
        activeCarryState.delete(cid);
      } else if (detectedCondition) {
        activeCarryState.set(cid, detectedCondition);
      }
      const ongoingState = activeCarryState.get(cid) || 'Clean & intact';
      const carriedFromPrior = Boolean(!detectedCondition && !cleanClothesCue && activeCarryState.has(cid));

      plans.push({
        id: uid('app'),
        sceneId: sc.id,
        shotId: shotPlan?.id,
        characterId: cid,
        outfit: ch.outfit || 'Signature look',
        clothingColorsAndMaterials:
          ch.outfitVariants?.[0]?.colorsAndMaterials ||
          `${blueprint.creativeDirection.colorMood || 'Matte dark textures'} matching ${ch.outfit || 'primary outfit'}`,
        accessories: sc.props || scenePlan?.props.join(', ') || 'Story-essential personal carry item',
        hairState: ongoingState.includes('Wet') ? 'Damp hair strands across forehead' : ch.hairstyle || 'Standard styled',
        makeupDetails: ongoingState.includes('Wet') ? 'Natural rain sheen on skin' : 'Natural cinematic finish',
        weatherOrDamageState: ongoingState,
        emotionalExpression: ch.expressionGuidelines || 'Focused emotional intent matching scene beat',
        bodyPosture: shotPlan?.characterBlocking || sc.characterBlocking || 'Natural grounded stance facing key light',
        props: sc.props || scenePlan?.props.join(', ') || 'None specified',
        characterPosition: shotPlan?.composition || 'Rule-of-thirds frame balance',
        environmentInteraction: `${sc.location || 'Primary set'} (${sc.timeOfDay || 'Night'}) — ${shotPlan?.subjectAction || sc.description}`,
        continuityCarryOverNote: carriedFromPrior
          ? `Inherited "${ongoingState}" from previous scene for visual continuity.`
          : scenePlan?.continuityRequirements || ch.continuityRules || '',
        approvalStatus: 'draft',
      });
    }
  }
  return plans;
}

const SHOT_TEMPLATES: {
  shotType: string;
  cameraAngle: string;
  lens: string;
  focalPerspective: string;
  cameraMovement: string;
  plannedCutType: BlueprintShotPlan['plannedCutType'];
  composition: string;
}[] = [
  {
    shotType: 'Establishing Wide',
    cameraAngle: 'Eye-Level',
    lens: '24mm Anamorphic',
    focalPerspective: 'Deep spatial geography showing character in environment',
    cameraMovement: 'Slow dolly-in',
    plannedCutType: 'Hard Cut',
    composition: 'Wide rule-of-thirds environmental framing with foreground depth',
  },
  {
    shotType: 'Medium Shot',
    cameraAngle: 'Low Angle',
    lens: '35mm Prime',
    focalPerspective: 'Heroic perspective elevating subject authority',
    cameraMovement: 'Smooth lateral track',
    plannedCutType: 'Match Cut',
    composition: 'Waist-up framing with strong negative space lead room',
  },
  {
    shotType: 'Close-Up',
    cameraAngle: 'Eye-Level',
    lens: '85mm Portrait',
    focalPerspective: 'Intimate emotional isolation with shallow bokeh',
    cameraMovement: 'Locked tripod micro-breath',
    plannedCutType: 'J-Cut / L-Cut',
    composition: 'Clean eye-line framing, rim light separation',
  },
  {
    shotType: 'Insert / Detail',
    cameraAngle: 'High Angle',
    lens: '50mm Macro',
    focalPerspective: 'Tactile prop emphasis bridging story cause and effect',
    cameraMovement: 'Subtle push-in',
    plannedCutType: 'Hard Cut',
    composition: 'Diagonal centered detail crop',
  },
  {
    shotType: 'Over-the-Shoulder',
    cameraAngle: 'Three-Quarter Rear',
    lens: '40mm Anamorphic',
    focalPerspective: 'Subjective spatial engagement into facing action',
    cameraMovement: 'Handheld gentle drift',
    plannedCutType: 'Hard Cut',
    composition: 'Soft foreground shoulder anchoring distant subject',
  },
  {
    shotType: 'Medium Close-Up',
    cameraAngle: 'Dutch Tilt',
    lens: '35mm Anamorphic',
    focalPerspective: 'Heightened dramatic urgency during turning point',
    cameraMovement: 'Dynamic arc orbit',
    plannedCutType: 'Smash Cut',
    composition: 'Canted horizon with diagonal key light shaft',
  },
];

function buildSmartFallback(req: FlowGenerationRequest): FlowPipelineOutput {
  const cleanIdea = req.idea.trim() || 'A visionary creator uncovers a hidden truth before midnight';
  const originalIdea = (req.originalIdea || req.idea || cleanIdea).trim();
  const targetRuntime = Math.max(12, Math.min(300, req.targetDurationSec ?? 30));

  // Distinguish ScenePlans (dramatic locations/beats) from ShotPlans (individual editorial cuts)
  const narrativeSceneCount =
    req.sceneCount === 'auto'
      ? 3
      : Math.max(2, Math.min(6, Math.ceil(req.sceneCount / 2)));
  const totalShotCount =
    req.sceneCount === 'auto'
      ? Math.max(4, Math.min(8, Math.round(targetRuntime / 5)))
      : Math.max(narrativeSceneCount, Math.min(12, req.sceneCount));

  const charCount =
    req.characterCount === 'auto' || !req.characterCount
      ? 2
      : Math.max(1, Math.min(4, req.characterCount));

  const shortTitle = cleanIdea
    .split(/\s+/)
    .slice(0, 5)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');

  const extractedNames = extractNamedCharactersFromText(req.idea);

  const archetypes: { role: string; personality: string; age: string }[] = [
    { role: 'Lead', personality: 'Focused, resourceful, emotionally grounded under pressure', age: '27' },
    { role: 'Co-Lead / Ally', personality: 'Observant, warm, raises stakes through contrast', age: '29' },
    { role: 'Counterpart / Obstacle', personality: 'Calculated, composed, drives narrative tension', age: '38' },
    { role: 'Mentor / Witness', personality: 'Measured, perceptive, anchors the story theme', age: '52' },
  ];

  const characters: CharacterProfile[] = Array.from({ length: charCount }, (_, i) => {
    const arch = archetypes[i % archetypes.length];
    const extracted = extractedNames[i];
    const resolvedName = extracted?.name || (i === 0 ? 'Central Traveler' : `Ensemble Member ${i + 1}`);
    const resolvedAge = extracted?.age || arch.age;
    const resolvedRole = extracted?.archetype || arch.role;
    return {
      id: uid('char'),
      name: resolvedName,
      role: resolvedRole,
      age: resolvedAge,
      appearance: `Expressive features and realistic silhouette crafted for ${req.stylePreset}`,
      facialTraits: i === 0 ? 'Defined jawline, intense observant eyes, realistic skin texture' : 'Warm expressive eyes, clean natural facial structure',
      hairstyle: i === 0 ? 'Textured practical short-medium dark hair' : 'Tailored shoulder-length / neat cut',
      skinTone: 'Natural balanced complexion under cinema lighting',
      bodyProportions: 'Realistic medium cinematic build',
      expressionGuidelines: 'Subtle restraint turning into quiet determination',
      outfit: `Functional ${req.stylePreset} wardrobe with tactile layered outerwear`,
      outfitVariants: [
        {
          id: uid('out'),
          name: 'Hero Wardrobe (Scene 1)',
          description: `Layered practical ${req.stylePreset} outfit matched to story world`,
          colorsAndMaterials: 'Matte slate fabric, worn leather accents, muted contrast stitching',
          accessories: 'Practical wristwatch and small story bag',
        },
      ],
      lockLevel: 'hard',
      continuityRules: `Preserve ${resolvedName}'s facial structure, hairstyle, and signature outerwear silhouette across all cuts.`,
      personality: `${req.tone}; ${arch.personality}`,
      voiceStyle: `Natural, controlled cadence matching a ${req.tone} mood`,
      visualPrompt: `${req.stylePreset} portrait of ${resolvedName} (${resolvedAge}), realistic lighting, 85mm cinema prime, detailed character sheet`,
      seed: Math.floor(Math.random() * 899999) + 100000,
      approvalStatus: 'draft',
      updatedAt: nowIso(),
    };
  });

  const locations = [
    { name: 'Primary Exterior Approach', time: 'Blue Hour / Dusk', light: 'Cool ambient skylight with warm street accents', styling: 'Textured wet pavement, practical signage, deep depth layers', bg: 'Distant skyline silhouette and atmospheric depth haze', objs: ['Practical streetlamps', 'Reflective wet pavement', 'Layered architectural signage'] },
    { name: 'Intimate Interior Hub', time: 'Night', light: 'Focused warm tungsten key lamp against cool shadow fill', styling: 'Tactile practical desk surfaces, atmospheric haze in light beam', bg: 'Out-of-focus practical shelving and frosted glass window', objs: ['Worktable props', 'Practical desk lamp', 'Glass window condensation'] },
    { name: 'Climax Vantage Point', time: 'Late Night / Dawn Edge', light: 'High-contrast rim separation and volumetric backlight', styling: 'Open elevated space with dramatic foreground framing', bg: 'Sweeping horizon catching emerging light', objs: ['Metal railing', 'Foreground silhouettes', 'Drifting atmospheric mist'] },
  ];

  const bpId = uid('bp');
  const scenePlans: BlueprintScenePlan[] = [];
  let rawShotPlans: BlueprintShotPlan[] = [];
  const environmentPlan: BlueprintEnvironmentPlan[] = [];

  for (let sIdx = 0; sIdx < narrativeSceneCount; sIdx += 1) {
    const spId = `sp_${sIdx + 1}_${uid('sc')}`;
    const loc = locations[sIdx % locations.length];
    const shotsForScene = Math.max(
      1,
      Math.floor(totalShotCount / narrativeSceneCount) + (sIdx < totalShotCount % narrativeSceneCount ? 1 : 0)
    );
    const shotIds: string[] = [];

    for (let k = 0; k < shotsForScene; k += 1) {
      const globalShotIdx = rawShotPlans.length;
      const tpl = SHOT_TEMPLATES[(globalShotIdx + sIdx) % SHOT_TEMPLATES.length];
      const shId = `sh_${globalShotIdx + 1}_${uid('st')}`;
      shotIds.push(shId);

      rawShotPlans.push({
        id: shId,
        scenePlanId: spId,
        shotOrder: globalShotIdx + 1,
        shotCode: computeShotCode(sIdx + 1, k),
        shotType: tpl.shotType,
        cameraAngle: tpl.cameraAngle,
        lens: tpl.lens,
        focalPerspective: tpl.focalPerspective,
        cameraMovement: tpl.cameraMovement,
        characterBlocking: `${characters[0]?.name || 'Protagonist'} positioned on ${k % 2 === 0 ? 'left third facing right' : 'center-right moving toward light'}`,
        subjectAction: k === 0 ? `Establishes ${loc.name.toLowerCase()} and character intent` : `Advances dramatic beat ${globalShotIdx + 1} for "${cleanIdea}"`,
        composition: tpl.composition,
        durationSec: Math.max(3, Math.round(targetRuntime / totalShotCount)),
        transition: globalShotIdx === totalShotCount - 1 ? 'fade-black' : 'cut',
        plannedCutType: tpl.plannedCutType,
        dialogue: '',
        voiceoverCue:
          globalShotIdx === 0
            ? `Every turning point begins when hesitation gives way to action.`
            : globalShotIdx === totalShotCount - 1
              ? `By the time the light breaks, the choice is irreversible.`
              : `Step closer — every detail reveals the stakes.`,
        musicCue: `${req.tone} cinematic pulse (${sIdx === narrativeSceneCount - 1 ? 'climax lift' : 'steady build'})`,
        sfxCue: k === 0 ? `${loc.name} ambient stereo bed` : 'Subtle tactile movement & cinematic transition air',
        visualContinuityRefs: [loc.name, loc.time, characters[0]?.name || 'Lead'],
        characterIds: characters.slice(0, sIdx === 0 && k === 0 ? 1 : characters.length).map((c) => c.id),
        coverageStatus: 'planned',
        priority: k === 0 ? 'essential' : 'coverage',
      });
    }

    const reqChars = Array.from(
      new Set(rawShotPlans.filter((sh) => sh.scenePlanId === spId).flatMap((sh) => sh.characterIds))
    );

    scenePlans.push({
      id: spId,
      order: sIdx + 1,
      title: sIdx === 0 ? 'Opening Hook & Arrival' : sIdx === narrativeSceneCount - 1 ? 'Climax & Resolution' : 'Escalation & Discovery',
      narrativePurpose:
        sIdx === 0
          ? 'Establish protagonist goal, world atmosphere, and dramatic question.'
          : sIdx === narrativeSceneCount - 1
            ? 'Deliver decisive payoff and emotional resonance.'
            : 'Deepen conflict through visual discovery and character tension.',
      description: `Narrative Scene ${sIdx + 1} set in ${loc.name}: develops "${cleanIdea}" across ${shotIds.length} distinct camera setups.`,
      location: loc.name,
      timeOfDay: loc.time,
      durationSec: 0,
      requiredCharacterIds: reqChars,
      environment: `${loc.name} — ${loc.styling}`,
      props: loc.objs,
      lighting: loc.light,
      narrativeBeat: sIdx === 0 ? 'Act 1 Hook' : sIdx === narrativeSceneCount - 1 ? 'Act 3 Payoff' : 'Act 2 Turn',
      continuityRequirements: `Maintain ${loc.time} key light direction (${loc.light}) and matching wardrobe/weather state.`,
      transition: sIdx === narrativeSceneCount - 1 ? 'fade-black' : 'crossfade',
      shotIds,
    });

    environmentPlan.push({
      id: uid('env'),
      name: loc.name,
      description: `Physical set in ${loc.time} supporting clear foreground, midground character action, and background depth.`,
      stylingDetails: loc.styling,
      backgroundDetails: loc.bg,
      environmentalObjects: loc.objs,
      foregroundMidBackground: `Foreground: practical edges · Midground: character blocking · Background: ${loc.bg}`,
      lightingSetup: loc.light,
      timeOfDay: loc.time,
      sceneIds: [spId],
    });
  }

  rawShotPlans = reconcileShotDurations(rawShotPlans, targetRuntime);
  for (const sp of scenePlans) {
    sp.durationSec = rawShotPlans
      .filter((sh) => sh.scenePlanId === sp.id)
      .reduce((acc, sh) => acc + sh.durationSec, 0);
  }

  const totalSec = rawShotPlans.reduce((a, sh) => a + sh.durationSec, 0);

  const blueprint: ProductionBlueprint = {
    id: bpId,
    version: 1,
    label: 'v1 Auto-Planned Production Blueprint',
    createdAt: nowIso(),
    updatedAt: nowIso(),
    originalIdea,
    refinedIdea: cleanIdea,
    refinedMode: req.refinedMode ?? 'refined',
    languageDetected: req.language || detectIdeaLanguage(originalIdea),
    corrections: {
      detectedCorrections: req.detectedCorrections ?? [],
      suggestedImprovements: req.suggestedImprovements ?? ['Added multi-shot camera variety per narrative scene', 'Reconciled shot durations cleanly with target runtime'],
      ambiguities: req.ambiguities ?? [],
    },
    assumptions:
      req.assumptions && req.assumptions.length > 0
        ? req.assumptions
        : [
            `Grouped story into ${scenePlans.length} narrative scenes split across ${rawShotPlans.length} camera setups/cuts.`,
            `Planned ${totalSec}s total runtime at ${req.fps ?? 24}fps in ${req.aspectRatio} aspect ratio.`,
          ],
    overview: {
      title: shortTitle,
      logline: `${cleanIdea} — structured in ${req.stylePreset} (${req.tone}) across ${scenePlans.length} scenes and ${rawShotPlans.length} shots.`,
      genre: req.stylePreset,
      subgenre: req.subgenre || req.tone || 'Contemporary Cinema',
      coreMessage: 'Clear visual tension resolved through focused protagonist action.',
    },
    creativeDirection: {
      tone: req.tone || 'Cinematic',
      narrativeStructure: req.narrativeStructure ?? 'three-act',
      visualStyle: `${req.stylePreset}, natural depth of field, motivated practical light`,
      cinematicRefs: req.cinematicRefs || 'Naturalistic anamorphic cinema grammar',
      colorMood: req.tone.toLowerCase().includes('dark') || req.tone.toLowerCase().includes('noir') ? 'Teal shadow & warm practical tungsten' : 'Balanced filmic contrast',
      aspectRatio: req.aspectRatio,
      targetDurationSec: totalSec,
      audience: req.audience || 'Digital & Cinema audience',
      platform: req.platform || 'YouTube / Film',
      language: req.language || detectIdeaLanguage(originalIdea),
    },
    story: {
      completeStory: `BEGINNING: ${cleanIdea}\n\nMIDDLE: Tension escalates inside ${scenePlans[Math.min(1, scenePlans.length - 1)]?.location || 'the central location'} as obstacles force an immediate choice.\n\nCLIMAX & ENDING: In ${scenePlans[scenePlans.length - 1]?.location || 'the climax setting'}, the protagonist commits to the decisive action with lasting visual resonance.`,
      screenplay: rawShotPlans
        .map((sh) => {
          const sp = scenePlans.find((s) => s.id === sh.scenePlanId)!;
          return `SCENE ${sp.order} · SHOT ${sh.shotOrder} — ${sp.location.toUpperCase()} (${sp.timeOfDay.toUpperCase()}) [${sh.shotType} · ${sh.cameraAngle} · ${sh.lens}]\nACTION: ${sh.subjectAction}. BLOCKING: ${sh.characterBlocking}.\n${sh.voiceoverCue ? `VO: "${sh.voiceoverCue}"` : 'VISUAL BEAT'}`;
        })
        .join('\n\n'),
      dialogueSummary: 'Lean visual-first storytelling supported by purposeful voiceover/dialogue hooks.',
      narrationPlan: `${req.tone} grounded narration paced across key structural beats.`,
    },
    characterRequirements: characters.map((c) => ({
      id: c.id,
      name: c.name,
      role: c.role,
      age: c.age,
      appearanceSummary: c.appearance,
      physicalCharacteristics: [c.facialTraits, c.hairstyle, c.skinTone, c.bodyProportions].filter(Boolean).join(' · '),
      personality: c.personality,
      wardrobeSummary: c.outfit,
      voiceDirection: c.voiceStyle,
      sceneIds: scenePlans.filter((sp) => sp.requiredCharacterIds.includes(c.id)).map((sp) => sp.id),
    })),
    scenePlans,
    shotPlans: rawShotPlans,
    environmentPlan,
    wardrobeDirection: {
      overview: `Grounded ${req.stylePreset} costumes with clean silhouette contrast against environment palettes.`,
      continuityRules: 'Carry over any rain, dust, or damage state from earlier scenes unless a costume change occurs.',
    },
    audioPlan: {
      voiceDirection: 'Intimate, controlled vocal performance avoiding over-theatrical pacing.',
      musicDirection: `${req.tone} score building gradually from sparse pulse to climax swell.`,
      soundEffectDirection: 'Realistic environmental room tone, footstep foley, and crisp transitional rises.',
      dialoguePacing: 'Leave 0.5s visual breathing room before/after key lines.',
    },
    technicalSettings: {
      aspectRatio: req.aspectRatio,
      fps: req.fps ?? 24,
      resolution: resolveResolutionLabel(req.aspectRatio),
      pacingNotes: `Average shot duration ${(totalSec / Math.max(1, rawShotPlans.length)).toFixed(1)}s across ${rawShotPlans.length} cuts.`,
      expectedEditorialCuts: rawShotPlans.length,
      totalRuntimeSec: totalSec,
      shotDurationSumSec: totalSec,
    },
    productionNotes: {
      complexity: rawShotPlans.length > 6 ? 'High Cinema' : 'Moderate',
      productionRisks: ['Maintain face & hair consistency between wide establishing and 85mm close-ups'],
      continuityNotes: ['Verify key light direction matches across reverse angles within each ScenePlan'],
    },
    approvalMetadata: {
      status: 'draft',
    },
  };

  const scenes: SceneItem[] = materializeScenesFromBlueprint(blueprint, characters);
  const sceneAppearances = buildSceneAppearancesFromBlueprint(blueprint, characters, scenes);
  const audioClips = buildAudioClipsFromScenes(blueprint, scenes);

  return {
    title: blueprint.overview.title,
    logline: blueprint.overview.logline,
    genre: blueprint.overview.genre,
    storyScript: blueprint.story.screenplay,
    characters,
    scenes,
    audioClips,
    productionBlueprint: blueprint,
    sceneAppearances,
    source: 'smart-fallback',
  };
}

/**
 * Projects structured ProductionBlueprint ShotPlans + ScenePlans into ordered
 * SceneItem records so Board, Image, Video, Edit, Color, Audio, Deliver operate seamlessly.
 */
export function materializeScenesFromBlueprint(
  blueprint: ProductionBlueprint,
  characters: CharacterProfile[]
): SceneItem[] {
  const spById = new Map(blueprint.scenePlans.map((sp) => [sp.id, sp]));
  const charById = new Map(characters.map((c) => [c.id, c]));

  return blueprint.shotPlans.map((sh, idx) => {
    const sp = spById.get(sh.scenePlanId);
    const participants = (sh.characterIds.length > 0 ? sh.characterIds : sp?.requiredCharacterIds ?? [])
      .map((id) => charById.get(id))
      .filter((c): c is CharacterProfile => Boolean(c));
    const charSnippet = participants.map((c) => `${c.name} (${c.appearance})`).join(', ');

    return {
      id: sh.id,
      order: idx + 1,
      title: sp ? `S${sp.order}.${sh.shotOrder} ${sp.title} · ${sh.shotType}` : `Shot ${idx + 1} · ${sh.shotType}`,
      description: sh.subjectAction || sp?.description || '',
      narrativePurpose: sp?.narrativePurpose,
      shotType: sh.shotType,
      cameraAngle: sh.cameraAngle,
      lensComposition: `${sh.lens} — ${sh.composition}`,
      focalPerspective: sh.focalPerspective,
      cameraMove: sh.cameraMovement,
      characterBlocking: sh.characterBlocking,
      subjectAction: sh.subjectAction,
      location: sp?.location || 'Primary Set',
      timeOfDay: sp?.timeOfDay || 'Night',
      environmentDetails: sp?.environment,
      props: sp?.props.join(', '),
      atmosphere: blueprint.creativeDirection.tone,
      lighting: sp?.lighting || 'Cinematic natural contrast',
      visualPrompt:
        sh.visualPrompt ||
        [
          `${blueprint.creativeDirection.visualStyle}`,
          `${sh.shotType}, ${sh.cameraAngle}, ${sh.lens}`,
          sp ? `${sp.location} (${sp.timeOfDay})` : '',
          sh.subjectAction,
          sh.characterBlocking,
          charSnippet ? `Characters: ${charSnippet}` : '',
          sp?.lighting || '',
        ]
          .filter(Boolean)
          .join('. '),
      durationSec: sh.durationSec,
      characterIds: participants.map((c) => c.id),
      sourceScenePlanId: sp?.id,
      sourceShotPlanId: sh.id,
      continuityNotes: sp?.continuityRequirements,
      dialogue: sh.dialogue,
      voiceoverText: sh.voiceoverCue,
      sfxCues: sh.sfxCue,
      musicMood: sh.musicCue,
      startFrame: {
        prompt: `Start frame [${sh.shotType} · ${sh.cameraAngle} · ${sh.lens}]: ${sh.subjectAction}. ${sh.composition}. ${sp?.lighting || ''}`.trim(),
        status: 'idle',
      },
      endFrame: {
        prompt: `End frame [${sh.shotType} · ${sh.cameraMovement}]: ${sh.characterBlocking}. ${sh.subjectAction}`.trim(),
        status: 'idle',
      },
      videoStatus: 'idle',
      transition: sh.transition,
      trimStartSec: 0,
      trimEndSec: sh.durationSec,
      approvalStatus: 'draft',
    };
  });
}

function buildAudioClipsFromScenes(
  blueprint: ProductionBlueprint,
  scenes: SceneItem[]
): AudioClipItem[] {
  const clips: AudioClipItem[] = [];
  let cursor = 0;
  for (const s of scenes) {
    if (s.voiceoverText.trim()) {
      clips.push({
        id: uid('aud'),
        name: `VO — S${s.order} ${s.title}`,
        type: 'voiceover',
        sceneId: s.id,
        promptOrText: s.voiceoverText,
        startTimeSec: cursor,
        durationSec: s.durationSec,
        volume: 92,
        muted: false,
        solo: false,
      });
    }
    cursor += s.durationSec;
  }

  clips.push({
    id: uid('aud'),
    name: `Music — ${blueprint.overview.title} Score`,
    type: 'music',
    promptOrText: blueprint.audioPlan.musicDirection || `${blueprint.creativeDirection.tone} cinematic underscore`,
    startTimeSec: 0,
    durationSec: Math.max(5, cursor),
    volume: 68,
    muted: false,
    solo: false,
  });

  if (scenes[0]?.sfxCues || blueprint.audioPlan.soundEffectDirection) {
    clips.push({
      id: uid('aud'),
      name: 'SFX — Master Ambience Bed',
      type: 'sfx',
      sceneId: scenes[0]?.id,
      promptOrText: scenes[0]?.sfxCues || blueprint.audioPlan.soundEffectDirection,
      startTimeSec: 0,
      durationSec: Math.max(5, cursor),
      volume: 55,
      muted: false,
      solo: false,
    });
  }

  return clips;
}

/**
 * Inspects casual, multilingual (Bengali / English / Mixed), or incomplete user ideas.
 * Repairs spelling & grammar without silently replacing originalIdea or translating unless requested.
 */
export async function refineRawIdeaText(
  rawIdea: string,
  settings: EngineSettings,
  opts?: { translateToEnglish?: boolean; alternativeTo?: string }
): Promise<IdeaRefinementResult> {
  const original = rawIdea.trim();
  if (!original) {
    throw new Error('Write an idea first before refining.');
  }
  const detectedLang = detectIdeaLanguage(original);
  const translateRule = opts?.translateToEnglish
    ? 'Translate the refined version into natural English if it is not already in English.'
    : 'CRITICAL: Keep the refinedIdea in the SAME language the user wrote in (do NOT translate Bengali into English or English into Bengali unless requested!). Fix spelling, grammar, and sentence flow cleanly while keeping original intent.';
  const altRule = opts?.alternativeTo
    ? `Offer a distinct creative alternative angle/hook compared to this prior refinement:\n"${opts.alternativeTo}"`
    : 'Clarify sentence flow and dramatic premise without distorting user intent.';

  try {
    const res = await runStudioAgent({
      agentId: 'story-architect',
      skill: 'idea-development',
      prompt: `The user wrote this raw film/video idea (${detectedLang}):
"${original}"

${translateRule}
${altRule}
Identify detected corrections, creative suggestions, any ambiguities, and clean assumptions made.
Only include "clarificationQuestion" if a critical creative choice cannot reasonably be inferred.
Respond ONLY with valid JSON:
{
  "needsFix": true,
  "detectedCorrections": ["spelling or grammar cleanup note"],
  "suggestedImprovements": ["creative escalation or visual contrast suggestion"],
  "ambiguities": ["optional noted ambiguity or assumption"],
  "assumptions": ["clear assumption if any detail was implied"],
  "clarificationQuestion": "",
  "refinedIdea": "polished non-destructive version preserving exact meaning",
  "suggestedGenre": "Sci-Fi Noir / Drama / Commercial / Documentary",
  "suggestedSubgenre": "e.g. Cyberpunk Thriller",
  "suggestedSceneCount": 3,
  "suggestedShotCount": 6,
  "suggestedCharacterCount": 2,
  "suggestedDurationSec": 30
}`,
      settings,
    });
    const parsed = extractJsonBlock(res.text) as Record<string, unknown> | null;
    if (parsed?.refinedIdea && String(parsed.refinedIdea).trim().length > 8) {
      const corrections = Array.isArray(parsed.detectedCorrections)
        ? parsed.detectedCorrections.map(String)
        : [];
      const improvements = Array.isArray(parsed.suggestedImprovements)
        ? parsed.suggestedImprovements.map(String)
        : [];
      const ambiguities = Array.isArray(parsed.ambiguities)
        ? parsed.ambiguities.map(String)
        : [];
      const assumptions = Array.isArray(parsed.assumptions)
        ? parsed.assumptions.map(String)
        : [];

      return {
        originalIdea: original,
        refinedIdea: String(parsed.refinedIdea).trim(),
        languageDetected: detectedLang,
        needsFix: Boolean(parsed.needsFix ?? String(parsed.refinedIdea).trim() !== original),
        issuesFound: [...corrections, ...improvements].slice(0, 5),
        detectedCorrections: corrections,
        suggestedImprovements: improvements,
        ambiguities,
        assumptions,
        clarificationQuestion: parsed.clarificationQuestion ? String(parsed.clarificationQuestion).trim() || undefined : undefined,
        suggestedGenre: String(parsed.suggestedGenre || 'Cinematic Realism'),
        suggestedSubgenre: String(parsed.suggestedSubgenre || 'Contemporary Drama'),
        suggestedSceneCount: Math.max(2, Math.min(6, Number(parsed.suggestedSceneCount) || 3)),
        suggestedShotCount: Math.max(3, Math.min(12, Number(parsed.suggestedShotCount) || 6)),
        suggestedCharacterCount: Math.max(1, Math.min(4, Number(parsed.suggestedCharacterCount) || 2)),
        suggestedDurationSec: Math.max(15, Math.min(180, Number(parsed.suggestedDurationSec) || 30)),
      };
    }
  } catch {
    // Deterministic cleanup fallback below
  }

  const normalized = original
    .replace(/\s+/g, ' ')
    .replace(/(^|[.!?]\s+)([a-z])/g, (_, p, ch: string) => `${p}${ch.toUpperCase()}`);
  const wordCount = normalized.split(/\s+/).length;
  const corrections =
    normalized !== original ? ['Normalized whitespace and sentence capitalization'] : [];
  const improvements = [
    wordCount < 14
      ? 'Short concept expanded with spatial mood, protagonist objective, and visual contrast.'
      : 'Refined narrative beat clarity while preserving original language & meaning.',
    ...(opts?.alternativeTo ? ['Introduced sharper emotional stakes and distinct visual opening hook.'] : []),
  ];
  const refinedText = opts?.alternativeTo
    ? `${normalized}${/[.!?।]$/.test(normalized) ? '' : '.'} Reframed with higher visual tension, distinct perspective shifts, and tight dramatic payoff.`
    : wordCount < 14
      ? `${normalized}${/[.!?।]$/.test(normalized) ? '' : '.'} Visualized with clear protagonist intent, expressive lighting, and structured pacing.`
      : normalized;

  return {
    originalIdea: original,
    refinedIdea: refinedText,
    languageDetected: detectedLang,
    needsFix: normalized !== original || wordCount < 14 || Boolean(opts?.alternativeTo),
    issuesFound: [...corrections, ...improvements],
    detectedCorrections: corrections,
    suggestedImprovements: improvements,
    ambiguities: wordCount < 10 ? ['Ending beat left open — assumed dramatic visual resolution'] : [],
    assumptions: [`Preserved ${detectedLang} phrasing without forced translation`, 'Assumed 3-scene progression with varied shot angles'],
    suggestedGenre: 'Cinematic Realism',
    suggestedSubgenre: 'Narrative Short',
    suggestedSceneCount: wordCount > 45 ? 4 : 3,
    suggestedShotCount: wordCount > 45 ? 8 : 6,
    suggestedCharacterCount: 2,
    suggestedDurationSec: wordCount > 45 ? 40 : 30,
  };
}

/**
 * Generates the complete ProductionBlueprint (ScenePlans + ShotPlans + CharacterRequirements
 * + Environments + AudioPlan + TechnicalSettings) AND materializes editable project records.
 */
export async function generateFullFlowPipeline(
  req: FlowGenerationRequest,
  settings: EngineSettings
): Promise<FlowPipelineOutput> {
  const targetRuntime = Math.max(12, Math.min(300, req.targetDurationSec ?? 30));
  const systemPrompt = `You are the Principal Film Architect in Creator X Studio.
Return ONLY valid JSON (no markdown chatter) matching this schema:
{
  "overview": {
    "title": "Short cinematic title",
    "logline": "1-2 sentence hook",
    "genre": "Primary genre",
    "subgenre": "Specific subgenre",
    "coreMessage": "Theme / core message"
  },
  "creativeDirection": {
    "tone": "Tone/mood",
    "colorMood": "Color palette & lighting philosophy",
    "visualStyle": "Visual & lens philosophy"
  },
  "story": {
    "completeStory": "Structured beginning, middle, climax, resolution",
    "screenplay": "Formatted script with scene headers, action, and VO/dialogue",
    "dialogueSummary": "Summary of dialogue approach",
    "narrationPlan": "Voiceover/narration pacing plan"
  },
  "characters": [
    {
      "name": "Name",
      "role": "Protagonist / Ally / Antagonist",
      "age": "26",
      "appearance": "Detailed face & physical build",
      "facialTraits": "Jawline, eye shape, marks",
      "hairstyle": "Hairstyle details",
      "skinTone": "Skin tone",
      "bodyProportions": "Body proportions",
      "expressionGuidelines": "Emotional expressions",
      "outfit": "Primary clothing, materials & accessories",
      "personality": "Character traits",
      "voiceStyle": "Voice & pacing direction",
      "visualPrompt": "Detailed portrait generation prompt"
    }
  ],
  "environmentPlan": [
    {
      "name": "Location Name",
      "description": "Physical space details",
      "stylingDetails": "Textures, architecture, color accents",
      "backgroundDetails": "Background elements",
      "environmentalObjects": ["prop 1", "prop 2"],
      "foregroundMidBackground": "Depth layering notes",
      "lightingSetup": "Practical + key/rim light plan",
      "timeOfDay": "Blue Hour / Night / Dawn"
    }
  ],
  "scenePlans": [
    {
      "title": "Narrative Scene Title",
      "narrativePurpose": "Why this scene exists dramatically",
      "description": "Scene dramatic overview",
      "location": "Exact location name from environmentPlan",
      "timeOfDay": "Night | Dawn | Golden Hour | Day",
      "environment": "Environmental condition",
      "props": ["prop 1"],
      "lighting": "Scene lighting key",
      "narrativeBeat": "Act 1 Hook | Rising Action | Climax | Resolution",
      "continuityRequirements": "Wardrobe, weather, prop carry-over rules",
      "shots": [
        {
          "shotType": "Establishing Wide | Wide Shot | Medium Shot | Over-the-Shoulder | Close-Up | Insert / Detail | POV",
          "cameraAngle": "Eye-Level | Low Angle | High Angle | Dutch Tilt | Three-Quarter Rear",
          "lens": "24mm Anamorphic | 35mm Prime | 50mm | 85mm Portrait",
          "focalPerspective": "Why this focal choice matters",
          "cameraMovement": "Slow dolly-in | Smooth track | Locked tripod | Handheld drift",
          "characterBlocking": "Exact character placement & motion",
          "subjectAction": "What visibly happens in this shot",
          "composition": "Rule of thirds / depth notes",
          "durationSec": 5,
          "plannedCutType": "Hard Cut | Match Cut | J-Cut / L-Cut | Dissolve | Smash Cut",
          "transition": "cut | crossfade | fade-black | whip-pan",
          "characterNames": ["Exact name from characters array"],
          "dialogue": "Spoken dialogue if any",
          "voiceoverCue": "VO line for this shot",
          "musicCue": "Music cue & energy",
          "sfxCue": "SFX & ambience cues"
        }
      ]
    }
  ],
  "wardrobeDirection": {
    "overview": "Costume design coherence",
    "continuityRules": "Rain, dirt, damage carry-over guidelines"
  },
  "audioPlan": {
    "voiceDirection": "Voice performance direction",
    "musicDirection": "Score instrumentation & BPM mood",
    "soundEffectDirection": "Foley & ambience plan",
    "dialoguePacing": "Breathing space & rhythm"
  },
  "productionNotes": {
    "complexity": "Moderate | High Cinema | Low",
    "productionRisks": ["Risk 1"],
    "continuityNotes": ["Continuity check 1"]
  }
}
Make every shot logically varied (do NOT repeat identical consecutive camera angles). Sum shot durations close to ${targetRuntime}s.`;

  const shotDirective =
    req.sceneCount === 'auto'
      ? `Decide the optimal number of narrative scenePlans (2 to 4) split into distinct varied shots (total 4 to 8 shots) summing ~${targetRuntime}s.`
      : `Design 2 to 4 narrative scenePlans totaling exactly ${req.sceneCount} varied shots summing ~${targetRuntime}s.`;
  const castDirective =
    req.characterCount === 'auto' || !req.characterCount
      ? 'Automatically extract 1 to 3 story-essential characters.'
      : `Create exactly ${req.characterCount} distinct characters.`;

  const userPrompt = `Idea: ${req.idea}
Style: ${req.stylePreset}${req.subgenre ? ` (${req.subgenre})` : ''}
Tone: ${req.tone}
Target Duration: ${targetRuntime}s · Aspect: ${req.aspectRatio} · FPS: ${req.fps ?? 24}
${shotDirective}
${castDirective}`;

  try {
    const agentRes = await runStudioAgent({
      agentId: 'director-shot',
      skill: 'json-pipeline',
      prompt: userPrompt,
      systemOverride: systemPrompt,
      settings,
    });
    const parsed = extractJsonBlock(agentRes.text) as Record<string, unknown> | null;
    if (!parsed || !Array.isArray(parsed.scenePlans) || parsed.scenePlans.length === 0) {
      return buildSmartFallback(req);
    }

    const rawChars = Array.isArray(parsed.characters) ? (parsed.characters as Record<string, unknown>[]) : [];
    const characters: CharacterProfile[] = rawChars.map((c, idx) => ({
      id: uid('char'),
      name: String(c.name || `Character ${idx + 1}`),
      role: String(c.role || 'Lead'),
      age: String(c.age || '26'),
      appearance: String(c.appearance || ''),
      facialTraits: c.facialTraits ? String(c.facialTraits) : undefined,
      hairstyle: c.hairstyle ? String(c.hairstyle) : undefined,
      skinTone: c.skinTone ? String(c.skinTone) : undefined,
      bodyProportions: c.bodyProportions ? String(c.bodyProportions) : undefined,
      expressionGuidelines: c.expressionGuidelines ? String(c.expressionGuidelines) : undefined,
      outfit: String(c.outfit || ''),
      outfitVariants: [
        {
          id: uid('out'),
          name: 'Primary Look',
          description: String(c.outfit || `Signature ${req.stylePreset} wardrobe`),
        },
      ],
      lockLevel: 'hard',
      continuityRules: 'Keep facial structure, hair, and key outfit details consistent across scenes.',
      personality: String(c.personality || ''),
      voiceStyle: String(c.voiceStyle || ''),
      visualPrompt: String(c.visualPrompt || ''),
      seed: Math.floor(Math.random() * 899999) + 100000,
      approvalStatus: 'draft',
      updatedAt: nowIso(),
    }));

    const scenePlans: BlueprintScenePlan[] = [];
    let allShots: BlueprintShotPlan[] = [];
    let globalShotCounter = 0;

    (parsed.scenePlans as Record<string, unknown>[]).forEach((sp, sIdx) => {
      const spId = `sp_${sIdx + 1}_${uid('sc')}`;
      const rawShots = Array.isArray(sp.shots) && sp.shots.length > 0 ? (sp.shots as Record<string, unknown>[]) : [sp];
      const shotIds: string[] = [];

      rawShots.forEach((sh, shIdx) => {
        globalShotCounter += 1;
        const shId = `sh_${globalShotCounter}_${uid('st')}`;
        shotIds.push(shId);
        const charNames = Array.isArray(sh.characterNames)
          ? sh.characterNames.map((n) => String(n).toLowerCase())
          : [];
        const matchedChars = characters.filter((c) => charNames.includes(c.name.toLowerCase()));
        const charIds =
          matchedChars.length > 0
            ? matchedChars.map((c) => c.id)
            : characters[0]
              ? [characters[0].id]
              : [];

        const transitionRaw = String(sh.transition || 'cut');
        const transition: SceneItem['transition'] =
          transitionRaw === 'crossfade' || transitionRaw === 'fade-black' || transitionRaw === 'whip-pan'
            ? transitionRaw
            : 'cut';

        allShots.push({
          id: shId,
          scenePlanId: spId,
          shotOrder: globalShotCounter,
          shotCode: computeShotCode(sIdx + 1, shIdx),
          shotType: String(sh.shotType || SHOT_TEMPLATES[(globalShotCounter - 1) % SHOT_TEMPLATES.length].shotType),
          cameraAngle: String(sh.cameraAngle || SHOT_TEMPLATES[(globalShotCounter - 1) % SHOT_TEMPLATES.length].cameraAngle),
          lens: String(sh.lens || '35mm Anamorphic'),
          focalPerspective: String(sh.focalPerspective || 'Balanced cinematic spatial perspective'),
          cameraMovement: String(sh.cameraMovement || 'Smooth dolly push-in'),
          characterBlocking: String(sh.characterBlocking || 'Subject positioned naturally in key light'),
          subjectAction: String(sh.subjectAction || sp.description || ''),
          composition: String(sh.composition || 'Rule of thirds with clear foreground separation'),
          durationSec: Math.max(2, Math.min(20, Number(sh.durationSec) || 5)),
          transition,
          plannedCutType: (['Hard Cut', 'Match Cut', 'J-Cut / L-Cut', 'Dissolve', 'Smash Cut'].includes(String(sh.plannedCutType))
            ? String(sh.plannedCutType)
            : 'Hard Cut') as BlueprintShotPlan['plannedCutType'],
          dialogue: String(sh.dialogue || ''),
          voiceoverCue: String(sh.voiceoverCue || ''),
          musicCue: String(sh.musicCue || req.tone),
          sfxCue: String(sh.sfxCue || ''),
          visualContinuityRefs: [String(sp.location || ''), String(sp.timeOfDay || '')].filter(Boolean),
          characterIds: charIds,
          coverageStatus: 'planned',
          priority: shIdx === 0 ? 'essential' : 'coverage',
        });
      });

      const reqCharIds = Array.from(
        new Set(allShots.filter((x) => x.scenePlanId === spId).flatMap((x) => x.characterIds))
      );

      scenePlans.push({
        id: spId,
        order: sIdx + 1,
        title: String(sp.title || `Scene ${sIdx + 1}`),
        narrativePurpose: String(sp.narrativePurpose || 'Advance the core story conflict'),
        description: String(sp.description || ''),
        location: String(sp.location || 'Primary Set'),
        timeOfDay: String(sp.timeOfDay || 'Night'),
        durationSec: 0,
        requiredCharacterIds: reqCharIds,
        environment: String(sp.environment || sp.location || 'Primary Set'),
        props: Array.isArray(sp.props) ? sp.props.map(String) : [],
        lighting: String(sp.lighting || 'Cinematic dramatic lighting'),
        narrativeBeat: String(sp.narrativeBeat || `Scene ${sIdx + 1} Beat`),
        continuityRequirements: String(sp.continuityRequirements || 'Preserve costume and key lighting direction.'),
        transition: 'crossfade',
        shotIds,
      });
    });

    allShots = reconcileShotDurations(allShots, targetRuntime);
    for (const sp of scenePlans) {
      sp.durationSec = allShots
        .filter((sh) => sh.scenePlanId === sp.id)
        .reduce((acc, sh) => acc + sh.durationSec, 0);
    }

    const totalSec = allShots.reduce((a, sh) => a + sh.durationSec, 0);
    const overviewRaw = (parsed.overview ?? {}) as Record<string, unknown>;
    const cdRaw = (parsed.creativeDirection ?? {}) as Record<string, unknown>;
    const storyRaw = (parsed.story ?? {}) as Record<string, unknown>;
    const wardRaw = (parsed.wardrobeDirection ?? {}) as Record<string, unknown>;
    const audRaw = (parsed.audioPlan ?? {}) as Record<string, unknown>;
    const prodRaw = (parsed.productionNotes ?? {}) as Record<string, unknown>;
    const rawEnvs = Array.isArray(parsed.environmentPlan) ? (parsed.environmentPlan as Record<string, unknown>[]) : [];

    const environmentPlan: BlueprintEnvironmentPlan[] =
      rawEnvs.length > 0
        ? rawEnvs.map((e) => ({
            id: uid('env'),
            name: String(e.name || 'Primary Set'),
            description: String(e.description || ''),
            stylingDetails: String(e.stylingDetails || ''),
            backgroundDetails: String(e.backgroundDetails || ''),
            environmentalObjects: Array.isArray(e.environmentalObjects) ? e.environmentalObjects.map(String) : [],
            foregroundMidBackground: String(e.foregroundMidBackground || ''),
            lightingSetup: String(e.lightingSetup || ''),
            timeOfDay: String(e.timeOfDay || 'Night'),
            sceneIds: scenePlans
              .filter((sp) => sp.location.toLowerCase().includes(String(e.name || '').toLowerCase()))
              .map((sp) => sp.id),
          }))
        : scenePlans.map((sp) => ({
            id: uid('env'),
            name: sp.location,
            description: sp.environment,
            stylingDetails: sp.lighting,
            backgroundDetails: 'Depth-layered practical setting',
            environmentalObjects: sp.props,
            foregroundMidBackground: 'Foreground framing -> Midground subject -> Atmospheric background',
            lightingSetup: sp.lighting,
            timeOfDay: sp.timeOfDay,
            sceneIds: [sp.id],
          }));

    const originalIdea = (req.originalIdea || req.idea).trim();
    const blueprint: ProductionBlueprint = {
      id: uid('bp'),
      version: 1,
      label: 'v1 AI Production Blueprint',
      createdAt: nowIso(),
      updatedAt: nowIso(),
      originalIdea,
      refinedIdea: req.idea.trim(),
      refinedMode: req.refinedMode ?? 'refined',
      languageDetected: req.language || detectIdeaLanguage(originalIdea),
      corrections: {
        detectedCorrections: req.detectedCorrections ?? [],
        suggestedImprovements: req.suggestedImprovements ?? [],
        ambiguities: req.ambiguities ?? [],
      },
      assumptions:
        req.assumptions && req.assumptions.length > 0
          ? req.assumptions
          : [`Balanced ${scenePlans.length} narrative scenes into ${allShots.length} varied shots (${totalSec}s runtime).`],
      overview: {
        title: String(overviewRaw.title || parsed.title || 'Untitled Production'),
        logline: String(overviewRaw.logline || parsed.logline || req.idea),
        genre: String(overviewRaw.genre || req.stylePreset),
        subgenre: String(overviewRaw.subgenre || req.subgenre || req.tone),
        coreMessage: String(overviewRaw.coreMessage || 'Visually driven dramatic transformation'),
      },
      creativeDirection: {
        tone: String(cdRaw.tone || req.tone),
        narrativeStructure: req.narrativeStructure ?? 'three-act',
        visualStyle: String(cdRaw.visualStyle || `${req.stylePreset} cinema framing`),
        cinematicRefs: req.cinematicRefs || 'Naturalistic cinema visual grammar',
        colorMood: String(cdRaw.colorMood || 'Motivated cinema contrast'),
        aspectRatio: req.aspectRatio,
        targetDurationSec: totalSec,
        audience: req.audience || 'Digital & Cinema audience',
        platform: req.platform || 'YouTube / Film',
        language: req.language || detectIdeaLanguage(originalIdea),
      },
      story: {
        completeStory: String(storyRaw.completeStory || req.idea),
        screenplay: String(storyRaw.screenplay || ''),
        dialogueSummary: String(storyRaw.dialogueSummary || 'Focused dialogue & visual beats'),
        narrationPlan: String(storyRaw.narrationPlan || 'Balanced voiceover & visual storytelling'),
      },
      characterRequirements: characters.map((c) => ({
        id: c.id,
        name: c.name,
        role: c.role,
        age: c.age,
        appearanceSummary: c.appearance,
        physicalCharacteristics: [c.facialTraits, c.hairstyle, c.skinTone, c.bodyProportions].filter(Boolean).join(' · '),
        personality: c.personality,
        wardrobeSummary: c.outfit,
        voiceDirection: c.voiceStyle,
        sceneIds: scenePlans.filter((sp) => sp.requiredCharacterIds.includes(c.id)).map((sp) => sp.id),
      })),
      scenePlans,
      shotPlans: allShots,
      environmentPlan,
      wardrobeDirection: {
        overview: String(wardRaw.overview || 'Distinct silhouettes per role aligned with color script.'),
        continuityRules: String(wardRaw.continuityRules || 'Maintain environmental wear/wetness sequentially across cuts.'),
      },
      audioPlan: {
        voiceDirection: String(audRaw.voiceDirection || 'Natural, emotionally calibrated voice delivery.'),
        musicDirection: String(audRaw.musicDirection || `${req.tone} cinematic score`),
        soundEffectDirection: String(audRaw.soundEffectDirection || 'Layered ambience and tactile foley.'),
        dialoguePacing: String(audRaw.dialoguePacing || 'Leave breathing room for visual cuts.'),
      },
      technicalSettings: {
        aspectRatio: req.aspectRatio,
        fps: req.fps ?? 24,
        resolution: resolveResolutionLabel(req.aspectRatio),
        pacingNotes: `${allShots.length} shots across ${scenePlans.length} scenes (avg ${(totalSec / Math.max(1, allShots.length)).toFixed(1)}s/cut)`,
        expectedEditorialCuts: allShots.length,
        totalRuntimeSec: totalSec,
        shotDurationSumSec: totalSec,
      },
      productionNotes: {
        complexity: (prodRaw.complexity === 'Low' || prodRaw.complexity === 'High Cinema' ? prodRaw.complexity : 'Moderate'),
        productionRisks: Array.isArray(prodRaw.productionRisks) ? prodRaw.productionRisks.map(String) : ['Maintain cast continuity across focal length changes'],
        continuityNotes: Array.isArray(prodRaw.continuityNotes) ? prodRaw.continuityNotes.map(String) : ['Check match-cut sightlines between consecutive shots'],
      },
      approvalMetadata: {
        status: 'draft',
      },
    };

    const scenes = materializeScenesFromBlueprint(blueprint, characters);
    const sceneAppearances = buildSceneAppearancesFromBlueprint(blueprint, characters, scenes);
    const audioClips = buildAudioClipsFromScenes(blueprint, scenes);

    return {
      title: blueprint.overview.title,
      logline: blueprint.overview.logline,
      genre: blueprint.overview.genre,
      storyScript: blueprint.story.screenplay,
      characters,
      scenes,
      audioClips,
      productionBlueprint: blueprint,
      sceneAppearances,
      source: 'ai',
    };
  } catch {
    return buildSmartFallback(req);
  }
}

/**
 * Regenerates ONE targeted section of a ProductionBlueprint without discarding
 * unrelated approved sections or scenes.
 */
export async function regenerateBlueprintSection(
  blueprint: ProductionBlueprint,
  section: BlueprintSectionKey,
  settings: EngineSettings
): Promise<Partial<ProductionBlueprint>> {
  const prompt = `Regenerate ONLY the "${section}" section of this Creator X Studio ProductionBlueprint.
Title: ${blueprint.overview.title}
Genre: ${blueprint.overview.genre} · Tone: ${blueprint.creativeDirection.tone}
Idea: ${blueprint.refinedIdea}
Current Story Summary: ${blueprint.story.completeStory.slice(0, 600)}
Return a clean updated text summary or JSON payload specifically enhancing this section.`;

  try {
    const res = await runStudioAgent({
      agentId: 'story-architect',
      skill: 'idea-development',
      prompt,
      settings,
    });
    const text = res.text.trim();
    if (section === 'overview') {
      return {
        overview: {
          ...blueprint.overview,
          logline: text.split('\n')[0]?.slice(0, 220) || blueprint.overview.logline,
        },
      };
    }
    if (section === 'story') {
      return {
        story: {
          ...blueprint.story,
          completeStory: text,
        },
      };
    }
    if (section === 'audioPlan') {
      return {
        audioPlan: {
          ...blueprint.audioPlan,
          musicDirection: text.slice(0, 260),
        },
      };
    }
    if (section === 'wardrobeDirection') {
      return {
        wardrobeDirection: {
          ...blueprint.wardrobeDirection,
          overview: text.slice(0, 320),
        },
      };
    }
    if (section === 'productionNotes') {
      return {
        productionNotes: {
          ...blueprint.productionNotes,
          continuityNotes: [text.slice(0, 240)],
        },
      };
    }
  } catch {
    // Fallback deterministic refresh below
  }

  if (section === 'overview') {
    return {
      overview: {
        ...blueprint.overview,
        coreMessage: `${blueprint.overview.coreMessage} — sharpened dramatic stake`,
      },
    };
  }
  if (section === 'wardrobeDirection') {
    return {
      wardrobeDirection: {
        ...blueprint.wardrobeDirection,
        continuityRules: `${blueprint.wardrobeDirection.continuityRules} Verify prop and outerwear state between consecutive cuts.`,
      },
    };
  }
  if (section === 'audioPlan') {
    return {
      audioPlan: {
        ...blueprint.audioPlan,
        soundEffectDirection: `${blueprint.audioPlan.soundEffectDirection} Layer clean J-cut atmospheric lead-ins.`,
      },
    };
  }
  return { updatedAt: nowIso() };
}

/**
 * Safely synthesizes a valid v4.2 ProductionBlueprint from any legacy StudioProject
 * so old projects immediately gain structured ScenePlans, ShotPlans, and Environments
 * without discarding any existing scenes, characters, or media assets.
 */
export function synthesizeBlueprintFromLegacyProject(project: StudioProject): ProductionBlueprint {
  if (project.productionBlueprint) return project.productionBlueprint;

  const scenePlans: BlueprintScenePlan[] = [];
  const shotPlans: BlueprintShotPlan[] = [];

  // Group legacy scenes 1:1 (or merge same location if consecutive) cleanly while keeping exact IDs
  project.scenes.forEach((sc, idx) => {
    const spId = sc.sourceScenePlanId || `sp_legacy_${sc.id}`;
    const shId = sc.sourceShotPlanId || sc.id;
    const sp: BlueprintScenePlan = {
      id: spId,
      order: idx + 1,
      title: sc.title,
      narrativePurpose: sc.narrativePurpose || `Scene ${idx + 1} progression`,
      description: sc.description,
      location: sc.location || 'Primary Set',
      timeOfDay: sc.timeOfDay || 'Night',
      durationSec: sc.durationSec,
      requiredCharacterIds: sc.characterIds,
      environment: sc.environmentDetails || sc.location || 'Legacy scene environment',
      props: sc.props ? sc.props.split(',').map((p) => p.trim()).filter(Boolean) : [],
      lighting: sc.lighting,
      narrativeBeat: `Beat ${idx + 1}`,
      continuityRequirements: sc.continuityNotes || 'Preserve existing character & lighting continuity',
      transition: sc.transition,
      shotIds: [shId],
    };
    const sh: BlueprintShotPlan = {
      id: shId,
      scenePlanId: spId,
      shotOrder: idx + 1,
      shotCode: computeShotCode(idx + 1, 0),
      shotType: sc.shotType || (idx === 0 ? 'Establishing Wide' : 'Medium Shot'),
      cameraAngle: sc.cameraAngle || 'Eye-Level',
      lens: sc.lensComposition || '35mm Anamorphic',
      focalPerspective: sc.focalPerspective || 'Migrated legacy shot perspective',
      cameraMovement: sc.cameraMove || 'Static',
      characterBlocking: sc.characterBlocking || 'Primary subject framed cleanly',
      subjectAction: sc.subjectAction || sc.description,
      composition: sc.lensComposition || 'Balanced framing',
      durationSec: sc.durationSec,
      transition: sc.transition,
      plannedCutType: sc.transition === 'cut' ? 'Hard Cut' : 'Dissolve',
      dialogue: sc.dialogue,
      voiceoverCue: sc.voiceoverText,
      musicCue: sc.musicMood,
      sfxCue: sc.sfxCues,
      visualContinuityRefs: [sc.location || '', sc.timeOfDay || ''].filter(Boolean),
      characterIds: sc.characterIds,
      visualPrompt: sc.visualPrompt,
      continuityRequirements: sc.continuityNotes,
      coverageStatus: 'planned',
      priority: idx === 0 ? 'essential' : 'coverage',
    };
    scenePlans.push(sp);
    shotPlans.push(sh);
  });

  const totalDur = shotPlans.reduce((a, s) => a + s.durationSec, 0);
  const original = (project.originalIdea || project.ideaNotes || project.logline || project.title).trim();

  const characterRequirements: BlueprintCharacterRequirement[] = project.characters.map((c) => ({
    id: c.id,
    name: c.name,
    role: c.role,
    age: c.age,
    appearanceSummary: c.appearance,
    physicalCharacteristics: [c.facialTraits, c.hairstyle, c.skinTone, c.bodyProportions].filter(Boolean).join(' · '),
    personality: c.personality,
    wardrobeSummary: c.outfit,
    voiceDirection: c.voiceStyle,
    sceneIds: scenePlans.filter((sp) => sp.requiredCharacterIds.includes(c.id)).map((sp) => sp.id),
  }));

  const envMap = new Map<string, BlueprintEnvironmentPlan>();
  for (const sp of scenePlans) {
    const existing = envMap.get(sp.location);
    if (existing) {
      existing.sceneIds.push(sp.id);
    } else {
      envMap.set(sp.location, {
        id: uid('env'),
        name: sp.location,
        description: sp.environment,
        stylingDetails: sp.lighting,
        backgroundDetails: 'Migrated set backdrop',
        environmentalObjects: sp.props,
        foregroundMidBackground: 'Standard layered composition',
        lightingSetup: sp.lighting,
        timeOfDay: sp.timeOfDay,
        sceneIds: [sp.id],
      });
    }
  }

  return {
    id: uid('bp'),
    version: 1,
    label: 'Migrated Blueprint Snapshot',
    createdAt: project.updatedAt || nowIso(),
    updatedAt: nowIso(),
    originalIdea: original,
    refinedIdea: project.ideaNotes || original,
    refinedMode: 'original-kept',
    languageDetected: detectIdeaLanguage(original),
    corrections: { detectedCorrections: [], suggestedImprovements: [], ambiguities: [] },
    assumptions: ['Synthesized automatically from existing project data without discarding legacy assets.'],
    overview: {
      title: project.title,
      logline: project.logline || original,
      genre: project.genre,
      subgenre: project.creativeBrief?.subgenre || project.genre,
      coreMessage: project.creativeBrief?.goal || 'Cohesive narrative visual production',
    },
    creativeDirection: {
      tone: project.creativeBrief?.toneTags.join(', ') || 'Cinematic',
      narrativeStructure: project.creativeBrief?.narrativeStructure ?? 'three-act',
      visualStyle: project.creativeBrief?.styleRef || project.genre,
      cinematicRefs: project.creativeBrief?.cinematicRefs || '',
      colorMood: project.colorGrade?.preset || 'Neutral',
      aspectRatio: project.aspectRatio,
      targetDurationSec: totalDur || project.creativeBrief?.targetDurationSec || 30,
      audience: project.creativeBrief?.audience || 'General audience',
      platform: project.creativeBrief?.platform || 'YouTube (16:9)',
      language: project.creativeBrief?.language || detectIdeaLanguage(original),
    },
    story: {
      completeStory: project.ideaNotes || project.logline,
      screenplay: project.storyScript,
      dialogueSummary: 'Migrated from scene script & dialogue fields',
      narrationPlan: project.creativeBrief?.narrationDirection || 'Scene-by-scene narration',
    },
    characterRequirements,
    scenePlans,
    shotPlans,
    environmentPlan: Array.from(envMap.values()),
    wardrobeDirection: {
      overview: 'Inherited from Character Bible & outfit variants.',
      continuityRules: 'Preserve primary identity & scene continuity notes.',
    },
    audioPlan: {
      voiceDirection: project.creativeBrief?.narrationDirection || 'Balanced narration',
      musicDirection: project.creativeBrief?.musicDirection || 'Atmospheric score',
      soundEffectDirection: project.creativeBrief?.soundDesignDirection || 'Environmental ambience & foley',
      dialoguePacing: 'Natural editorial pacing',
    },
    technicalSettings: {
      aspectRatio: project.aspectRatio,
      fps: project.fps,
      resolution: resolveResolutionLabel(project.aspectRatio),
      pacingNotes: `${shotPlans.length} shots across ${scenePlans.length} scenes`,
      expectedEditorialCuts: shotPlans.length,
      totalRuntimeSec: totalDur,
      shotDurationSumSec: totalDur,
    },
    productionNotes: {
      complexity: shotPlans.length > 5 ? 'High Cinema' : 'Moderate',
      productionRisks: [],
      continuityNotes: [],
    },
    approvalMetadata: {
      status: project.stageApprovals?.brainstorm?.approved ? 'approved' : 'draft',
      approvedAt: project.stageApprovals?.brainstorm?.approvedAt,
    },
  };
}

export function buildDefaultDirectorsVision(project: StudioProject): DirectorsVisionState {
  const bp = project.productionBlueprint;
  return {
    treatment:
      project.directorsVision?.treatment ||
      bp?.creativeDirection.visualStyle ||
      project.creativeBrief?.styleRef ||
      '',
    visualApproach:
      project.directorsVision?.visualApproach ||
      (bp
        ? `${bp.creativeDirection.aspectRatio} framing · ${bp.creativeDirection.tone} tone${bp.creativeDirection.cinematicRefs ? ` · Refs: ${bp.creativeDirection.cinematicRefs}` : ''}`
        : `${project.aspectRatio} cinematic visual discipline`),
    lightingPhilosophy:
      project.directorsVision?.lightingPhilosophy ||
      bp?.creativeDirection.colorMood ||
      'Motivated practical key light with controlled shadow separation',
    colorPalette:
      project.directorsVision?.colorPalette?.length
        ? project.directorsVision.colorPalette
        : [
            { id: 'sw_shadow', name: 'Key Shadow', hex: '#141821', role: 'Deep ambient base' },
            { id: 'sw_warm', name: 'Practical Tungsten', hex: '#E89B4B', role: 'Motivated warm key' },
            { id: 'sw_accent', name: 'Hero Accent', hex: '#F04B5B', role: 'Dramatic focal highlight' },
            { id: 'sw_neutral', name: 'Atmosphere Mid', hex: '#64748B', role: 'Cool fill / haze' },
          ],
    lookbookItems: project.directorsVision?.lookbookItems ?? [],
    sceneDirections: project.directorsVision?.sceneDirections ?? {},
    provenance: project.directorsVision?.provenance ?? 'derived',
    updatedAt: nowIso(),
  };
}

/**
 * Evaluates scene-by-scene shot coverage completeness and runtime alignment
 * for the Shot List Editor & Stage 01 validation.
 */
export function analyzeShotCoverageGaps(blueprint: ProductionBlueprint): ShotCoverageReport {
  const gaps: ShotCoverageGap[] = [];
  let coveredScenes = 0;

  for (const sp of blueprint.scenePlans) {
    const shots = blueprint.shotPlans.filter((sh) => sh.scenePlanId === sp.id);
    if (shots.length === 0) {
      gaps.push({
        scenePlanId: sp.id,
        sceneTitle: sp.title,
        sceneOrder: sp.order,
        kind: 'no_shots',
        severity: 'critical',
        message: `Scene ${sp.order} ("${sp.title}") has 0 shots planned.`,
      });
      continue;
    }

    coveredScenes += 1;

    const hasEstablishing = shots.some((sh) =>
      /\b(establishing|wide|ews|ws|master|full)\b/i.test(`${sh.shotType} ${sh.framingSize || ''}`)
    );
    if (!hasEstablishing) {
      gaps.push({
        scenePlanId: sp.id,
        sceneTitle: sp.title,
        sceneOrder: sp.order,
        kind: 'missing_establishing',
        severity: 'warning',
        message: `Scene ${sp.order} ("${sp.title}") lacks a Wide/Establishing shot to anchor geography.`,
      });
    }

    const hasCloseCoverage = shots.some((sh) =>
      /\b(close|cu|ecu|mcu|insert|detail|reaction|over-the-shoulder|ots)\b/i.test(
        `${sh.shotType} ${sh.framingSize || ''}`
      )
    );
    if (shots.length >= 2 && !hasCloseCoverage) {
      gaps.push({
        scenePlanId: sp.id,
        sceneTitle: sp.title,
        sceneOrder: sp.order,
        kind: 'missing_closeup',
        severity: 'info',
        message: `Scene ${sp.order} ("${sp.title}") has no Close-Up / Insert coverage for emotional beats.`,
      });
    }

    const hasContinuity =
      Boolean(sp.continuityRequirements?.trim()) ||
      shots.some((sh) => Boolean(sh.continuityRequirements?.trim()) || sh.visualContinuityRefs.length > 0);
    if (!hasContinuity) {
      gaps.push({
        scenePlanId: sp.id,
        sceneTitle: sp.title,
        sceneOrder: sp.order,
        kind: 'missing_continuity',
        severity: 'info',
        message: `Scene ${sp.order} ("${sp.title}") has no continuity notes or visual refs.`,
      });
    }
  }

  const totalDurationSec = blueprint.shotPlans.reduce((acc, sh) => acc + Math.max(0, sh.durationSec), 0);
  const targetDurationSec = blueprint.creativeDirection.targetDurationSec || totalDurationSec || 30;

  return {
    totalScenes: blueprint.scenePlans.length,
    coveredScenes,
    totalShots: blueprint.shotPlans.length,
    totalDurationSec,
    targetDurationSec,
    runtimeDriftSec: totalDurationSec - targetDurationSec,
    gaps,
  };
}
