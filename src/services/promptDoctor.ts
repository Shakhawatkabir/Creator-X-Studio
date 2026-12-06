import { runStudioAgent } from './agentOrchestrator';
import { OPENROUTER_FREE_MODELS } from '../data/openrouterModels';
import type { CharacterProfile, EngineSettings, SceneItem, StudioProject } from '../types/studio';

export type PromptTaskCategory = 'story' | 'storyboard' | 'character' | 'image' | 'video' | 'voiceover' | 'music' | 'sfx';

export interface PromptValidationIssue {
  severity: 'error' | 'warning';
  code: string;
  message: string;
  suggestion: string;
}

export interface PromptValidationResult {
  valid: boolean;
  issues: PromptValidationIssue[];
  charCount: number;
}

export interface PromptDoctorRepairResult {
  diagnosis: string;
  explanation: string;
  suggestedFix: string;
  beforePrompt: string;
  correctedPrompt: string;
  attempt: number;
  maxAttempts: number;
  usedFallback?: boolean;
}

export const MAX_PROMPT_REPAIR_ATTEMPTS = 3;

const CONTRADICTION_PAIRS: Array<[RegExp, RegExp, string, string]> = [
  [
    /\b(bright\s+daylight|noon\s+sun|midday\s+sunshine|sunny\s+afternoon)\b/i,
    /\b(pitch[\s-]+black\s+night|midnight\s+darkness|starlit\s+night)\b/i,
    'Lighting & Time contradiction: daylight and midnight terms both appear in the same prompt.',
    'Remove either the daytime or nighttime lighting keywords to anchor a single time of day.',
  ],
  [
    /\b(static\s+locked\s+tripod|completely\s+still\s+camera|frozen\s+frame)\b/i,
    /\b(fast\s+handheld\s+chase|whip[\s-]+pan|shaky\s+running\s+tracking)\b/i,
    'Camera motion contradiction: both locked-off static tripod and fast handheld movement are requested.',
    'Keep one primary camera behavior (either locked static framing or dynamic tracking movement).',
  ],
  [
    /\b(photorealistic|raw\s+live[\s-]+action\s+film|cinema\s+camera\s+footage)\b/i,
    /\b(2d\s+anime|watercolor\s+sketch|pixel\s+art|cel[\s-]+shaded\s+cartoon)\b/i,
    'Style contradiction: photorealistic live-action and 2D illustration/anime styles conflict.',
    'Commit to one cohesive visual medium matching the project Creative Brief.',
  ],
  [
    /\b(empty\s+deserted|nobody\s+around|solitary\s+alone)\b/i,
    /\b(bustling\s+dense\s+crowd|hundreds\s+of\s+people)\b/i,
    'Environment density contradiction: solitary empty scene conflicts with dense crowd keywords.',
    'Clarify whether the background is sparse/empty or crowded.',
  ],
];

const TEXT_ONLY_MODEL_SET = new Set(OPENROUTER_FREE_MODELS.map((m) => m.id));

/**
 * Task-aware structured prompt compiler respecting scene framing, brief style, and locked characters.
 */
export function buildStructuredPrompt(opts: {
  category: PromptTaskCategory;
  project: StudioProject;
  scene?: SceneItem;
  character?: CharacterProfile;
  customObjective?: string;
}): { positive: string; negative: string } {
  const briefStyle = opts.project.creativeBrief?.styleRef || opts.project.genre || 'Cinematic film';
  const arNote = opts.project.aspectRatio === '2.39:1' ? '2.39:1 anamorphic widescreen' : `${opts.project.aspectRatio} cinematic framing`;

  if (opts.category === 'character' && opts.character) {
    const c = opts.character;
    const hardTraits = [
      c.facialTraits ? `Facial traits: ${c.facialTraits}` : '',
      c.hairstyle ? `Hairstyle: ${c.hairstyle}` : '',
      c.skinTone ? `Skin tone: ${c.skinTone}` : '',
      c.bodyProportions ? `Build: ${c.bodyProportions}` : '',
      c.appearance,
      c.outfit ? `Wardrobe: ${c.outfit}` : '',
    ]
      .filter(Boolean)
      .join(', ');
    return {
      positive: [
        opts.customObjective || `Character reference study of ${c.name} (${c.age}, ${c.role})`,
        hardTraits,
        c.expressionGuidelines ? `Expression: ${c.expressionGuidelines}` : '',
        `Style: ${briefStyle}`,
        arNote,
        c.continuityRules ? `Continuity lock: ${c.continuityRules}` : '',
      ]
        .filter(Boolean)
        .join('. '),
      negative:
        'extra limbs, distorted hands, inconsistent clothing, changed hairstyle, washed out skin, blurry face, watermark, text overlay',
    };
  }

  if ((opts.category === 'image' || opts.category === 'video') && opts.scene) {
    const sc = opts.scene;
    const linkedChars = opts.project.characters.filter((c) => sc.characterIds.includes(c.id));
    const charSnippet = linkedChars
      .map((c) => `${c.name}: ${[c.appearance, c.facialTraits, c.hairstyle, c.outfit].filter(Boolean).join(', ')}`)
      .join(' | ');

    if (opts.category === 'video') {
      return {
        positive: [
          `Camera: ${sc.cameraMove || 'Smooth cinematic tracking'}`,
          `Subject Action: ${opts.customObjective || sc.description || sc.visualPrompt}`,
          sc.atmosphere ? `Atmosphere & Physics: ${sc.atmosphere}` : '',
          `Lighting: ${sc.lighting}`,
          charSnippet ? `Keep subject identity exact: ${charSnippet}` : '',
          `Style: ${briefStyle}, ${arNote}`,
        ]
          .filter(Boolean)
          .join('. '),
        negative:
          'warping faces, flickering textures, temporal jitter, morphing wardrobe, camera glitch, static frozen motion, watermark',
      };
    }

    return {
      positive: [
        opts.customObjective || sc.visualPrompt || sc.description,
        charSnippet ? `Subjects: ${charSnippet}` : '',
        sc.shotType || sc.cameraAngle || sc.lensComposition
          ? `Composition: ${[sc.shotType, sc.cameraAngle, sc.lensComposition].filter(Boolean).join(', ')}`
          : '',
        sc.location || sc.timeOfDay
          ? `Environment: ${[sc.location, sc.timeOfDay, sc.atmosphere].filter(Boolean).join(', ')}`
          : '',
        `Lighting: ${sc.lighting || 'Cinematic natural lighting'}`,
        `Style: ${briefStyle}, ${arNote}`,
        sc.continuityNotes ? `Continuity: ${sc.continuityNotes}` : '',
      ]
        .filter(Boolean)
        .join('. '),
      negative:
        'deformed anatomy, extra fingers, inconsistent face, text, subtitle, watermark, overexposed clipping, muddy blur',
    };
  }

  return {
    positive: opts.customObjective?.trim() || `${briefStyle} (${arNote}) — ${opts.project.logline}`,
    negative: 'incoherent structure, placeholder text, generic filler',
  };
}

/**
 * Deterministic pre-execution prompt validator checking required fields, contradictions,
 * hard-locked character traits, model capabilities, and length bounds.
 */
export function validatePromptRequest(params: {
  prompt: string;
  negativePrompt?: string;
  taskKind: PromptTaskCategory;
  model?: string;
  characters?: CharacterProfile[];
  minLength?: number;
  maxLength?: number;
}): PromptValidationResult {
  const prompt = (params.prompt || '').trim();
  const minLen = params.minLength ?? 10;
  const maxLen = params.maxLength ?? 4000;
  const issues: PromptValidationIssue[] = [];

  if (!prompt) {
    issues.push({
      severity: 'error',
      code: 'PROMPT_EMPTY',
      message: 'Prompt is empty and cannot be executed.',
      suggestion: 'Describe subject, composition, lighting, or use Prompt Doctor Auto-Fix.',
    });
  } else {
    if (prompt.length < minLen) {
      issues.push({
        severity: 'error',
        code: 'PROMPT_TOO_SHORT',
        message: `Prompt is too short (${prompt.length} chars; minimum ${minLen} chars required for reliable generation).`,
        suggestion: 'Add concrete visual/action details, lighting, and camera framing.',
      });
    }
    if (prompt.length > maxLen) {
      issues.push({
        severity: 'error',
        code: 'PROMPT_TOO_LONG',
        message: `Prompt exceeds max length (${prompt.length}/${maxLen} chars) and may be truncated by providers.`,
        suggestion: 'Condense repetitive adjectives while preserving core subject and camera rules.',
      });
    }
  }

  if (/\b(todo|tbd|placeholder|lorem ipsum|test prompt|something cool)\b/i.test(prompt)) {
    issues.push({
      severity: 'error',
      code: 'AMBIGUOUS_PLACEHOLDER',
      message: 'Prompt contains ambiguous placeholder text ("TODO", "TBD", or generic filler).',
      suggestion: 'Replace placeholder tokens with specific scene details.',
    });
  }

  for (const [rxA, rxB, message, suggestion] of CONTRADICTION_PAIRS) {
    if (rxA.test(prompt) && rxB.test(prompt)) {
      issues.push({
        severity: 'error',
        code: 'CONTRADICTORY_DIRECTIVES',
        message,
        suggestion,
      });
    }
  }

  // Model-capability check (never route image/video generation through a text-only LLM ID)
  if (
    params.model &&
    (params.taskKind === 'image' || params.taskKind === 'video') &&
    TEXT_ONLY_MODEL_SET.has(params.model)
  ) {
    issues.push({
      severity: 'error',
      code: 'MODEL_CAPABILITY_MISMATCH',
      message: `Selected model "${params.model}" is a text reasoning model and cannot render pixels/video frames directly.`,
      suggestion: 'Select a real image/video generator adapter (Pollinations FLUX, ComfyUI, Hugging Face, or Wan/LTX Video).',
    });
  }

  // Character HARD LOCK drift check for visual/storyboard/video prompts
  if (params.characters && params.characters.length > 0 && prompt.length >= minLen) {
    for (const ch of params.characters) {
      if (ch.lockLevel !== 'hard') continue;
      const charMentioned = new RegExp(`\\b${ch.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(prompt);
      if (!charMentioned && (params.taskKind === 'image' || params.taskKind === 'video')) {
        issues.push({
          severity: 'warning',
          code: 'MISSING_HARD_LOCKED_CHARACTER',
          message: `Hard-locked character "${ch.name}" is linked to this shot but not explicitly anchored in the prompt.`,
          suggestion: `Include "${ch.name}" and their locked look (${[ch.appearance, ch.outfit].filter(Boolean).join(', ')}) or click Auto-Fix.`,
        });
      }
      // Simple hair color / gender / coat conflict check
      if (ch.hairstyle && /blonde hair/i.test(ch.hairstyle) && /\bdark hair|black hair|red hair\b/i.test(prompt)) {
        issues.push({
          severity: 'warning',
          code: 'HARD_LOCK_TRAIT_DRIFT',
          message: `Prompt hairstyle conflicts with ${ch.name}'s HARD-LOCKED hairstyle ("${ch.hairstyle}").`,
          suggestion: `Restore "${ch.hairstyle}" in prompt or unlock ${ch.name} explicitly in Stage 03 Characters.`,
        });
      }
    }
  }

  return {
    valid: !issues.some((i) => i.severity === 'error'),
    issues,
    charCount: prompt.length,
  };
}

/**
 * Runs the Prompt Doctor Agent to diagnose flaws and produce a non-destructive
 * before/after corrected prompt suggestion. Enforces MAX_PROMPT_REPAIR_ATTEMPTS cap.
 */
export async function runPromptDoctorRepair(params: {
  prompt: string;
  taskKind: PromptTaskCategory;
  project: StudioProject;
  scene?: SceneItem;
  character?: CharacterProfile;
  issueHint?: string;
  attempt?: number;
  settings: EngineSettings;
}): Promise<PromptDoctorRepairResult> {
  const attempt = params.attempt ?? 1;
  if (attempt > MAX_PROMPT_REPAIR_ATTEMPTS) {
    throw new Error(
      `Prompt Doctor retry cap reached (${MAX_PROMPT_REPAIR_ATTEMPTS} attempts). Edit the prompt manually to resolve remaining domain decisions.`
    );
  }

  const beforePrompt = (params.prompt || '').trim();
  const validation = validatePromptRequest({
    prompt: beforePrompt,
    taskKind: params.taskKind,
    characters: params.scene
      ? params.project.characters.filter((c) => params.scene?.characterIds.includes(c.id))
      : params.character
        ? [params.character]
        : [],
  });

  const structuredFallback = buildStructuredPrompt({
    category: params.taskKind,
    project: params.project,
    scene: params.scene,
    character: params.character,
    customObjective: beforePrompt.replace(/\b(todo|tbd|placeholder)\b/gi, '').trim(),
  });

  const diagnosticSummary = [
    ...validation.issues.map((i) => `[${i.severity.toUpperCase()}] ${i.message}`),
    params.issueHint ? `[CONTEXT] ${params.issueHint}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  try {
    const res = await runStudioAgent({
      agentId: 'prompt-doctor',
      skill: 'prompt-auto-repair',
      prompt: `Repair this ${params.taskKind} prompt for Creator X Studio (${params.project.genre}, ${params.project.aspectRatio}).
Original prompt: "${beforePrompt || '(EMPTY)'}"
Issues detected:
${diagnosticSummary || 'Prompt is weak or lacks cinematography/continuity structure.'}
${params.scene ? `Scene title: "${params.scene.title}", Lighting: "${params.scene.lighting}", Camera: "${params.scene.cameraMove}"` : ''}
${params.character ? `Character lock (${params.character.lockLevel || 'soft'}): ${params.character.name}, ${params.character.appearance}, ${params.character.outfit}` : ''}

Respond ONLY with JSON:
{
  "diagnosis": "short root issue",
  "explanation": "1-2 sentences explaining why it failed/weakened generation",
  "suggestedFix": "1 sentence concrete improvement summary",
  "correctedPrompt": "complete ready-to-run prompt preserving user creative intent without contradictions"
}`,
      settings: params.settings,
    });

    const cleaned = res.text.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as Partial<PromptDoctorRepairResult>;
    if (parsed.correctedPrompt && parsed.correctedPrompt.trim().length >= 12) {
      return {
        diagnosis: parsed.diagnosis || (validation.issues[0]?.message ?? 'Prompt lacked structural specificity.'),
        explanation: parsed.explanation || 'Structured lighting, camera framing, and continuity anchors improve fidelity.',
        suggestedFix: parsed.suggestedFix || 'Removed ambiguities/contradictions and anchored visual specifications.',
        beforePrompt,
        correctedPrompt: parsed.correctedPrompt.trim(),
        attempt,
        maxAttempts: MAX_PROMPT_REPAIR_ATTEMPTS,
        usedFallback: false,
      };
    }
  } catch {
    // Deterministic fallback below preserves reliability offline
  }

  return {
    diagnosis: validation.issues[0]?.message || 'Prompt was incomplete or missing scene/character structure.',
    explanation:
      validation.issues[0]?.suggestion ||
      'Added explicit style, aspect framing, lighting, and linked subject identity cues from your project.',
    suggestedFix: 'Rebuilt structured prompt from Scene & Character Bible without altering approved assets.',
    beforePrompt,
    correctedPrompt: structuredFallback.positive,
    attempt,
    maxAttempts: MAX_PROMPT_REPAIR_ATTEMPTS,
    usedFallback: true,
  };
}
