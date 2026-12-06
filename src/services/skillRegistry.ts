import type { AITaskKind } from '../data/openrouterModels';
import type { StudioAgentId } from '../types/studio';

export type SkillCategory =
  | 'brainstorm'
  | 'storyboard'
  | 'characters'
  | 'images'
  | 'video'
  | 'audio'
  | 'quality'
  | 'system';

export interface StudioSkillDefinition {
  id: string;
  name: string;
  category: SkillCategory;
  description: string;
  supportedTaskKinds: AITaskKind[];
  requiredFields: string[];
  outputFormat: 'json' | 'text' | 'prompt' | 'report' | 'media';
  minInputChars: number;
  maxInputChars: number;
  failureHandling: string;
}

export interface SkillValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export const STUDIO_SKILLS: StudioSkillDefinition[] = [
  {
    id: 'creative-brief-builder',
    name: 'Creative Brief Builder',
    category: 'brainstorm',
    description: 'Constructs structured creative briefs with genre, mood, target audience, duration, and sonic direction.',
    supportedTaskKinds: ['story', 'reasoning'],
    requiredFields: ['prompt'],
    outputFormat: 'json',
    minInputChars: 8,
    maxInputChars: 12000,
    failureHandling: 'Fallback to concise structured narrative summary with defaults for missing brief fields.',
  },
  {
    id: 'idea-development',
    name: 'Idea Development',
    category: 'brainstorm',
    description: 'Expands raw sparks into distinct concept variations with loglines and thematic hooks.',
    supportedTaskKinds: ['story', 'chat'],
    requiredFields: ['prompt'],
    outputFormat: 'json',
    minInputChars: 6,
    maxInputChars: 8000,
    failureHandling: 'Retry with balanced story model or return numbered concept pitches.',
  },
  {
    id: 'storytelling',
    name: 'Storytelling & Narrative Arc',
    category: 'brainstorm',
    description: 'Builds cohesive 3-act, hero-journey, documentary, or commercial arcs grounded in the brief.',
    supportedTaskKinds: ['story'],
    requiredFields: ['prompt'],
    outputFormat: 'text',
    minInputChars: 12,
    maxInputChars: 16000,
    failureHandling: 'Escalate from eco/balanced to ultra tier when narrative coherence checks fail.',
  },
  {
    id: 'screenplay-writing',
    name: 'Screenplay Writing',
    category: 'brainstorm',
    description: 'Formats action lines, scene headings, subtext, and natural character dialogue.',
    supportedTaskKinds: ['story'],
    requiredFields: ['prompt'],
    outputFormat: 'text',
    minInputChars: 12,
    maxInputChars: 20000,
    failureHandling: 'Split long scripts per act if context window pressure occurs.',
  },
  {
    id: 'scene-breakdown',
    name: 'Scene Breakdown',
    category: 'storyboard',
    description: 'Splits screenplays into ordered production scenes with timing, characters, and locations.',
    supportedTaskKinds: ['storyboard', 'reasoning'],
    requiredFields: ['prompt'],
    outputFormat: 'json',
    minInputChars: 15,
    maxInputChars: 20000,
    failureHandling: 'Enforce strict JSON schema extraction; repair malformed JSON with JSON extractor.',
  },
  {
    id: 'storyboard-planning',
    name: 'Storyboard Planning',
    category: 'storyboard',
    description: 'Plans full shot progression, transitions, start/end frames, and cross-scene audio cues.',
    supportedTaskKinds: ['storyboard'],
    requiredFields: ['prompt'],
    outputFormat: 'json',
    minInputChars: 15,
    maxInputChars: 20000,
    failureHandling: 'Preserve existing user scenes if breakdown fails; surface validation error.',
  },
  {
    id: 'shot-composition',
    name: 'Shot Composition & Camera',
    category: 'storyboard',
    description: 'Specifies shot size, camera angle, focal length, framing, lighting, and atmosphere.',
    supportedTaskKinds: ['storyboard', 'visual'],
    requiredFields: ['prompt'],
    outputFormat: 'text',
    minInputChars: 8,
    maxInputChars: 8000,
    failureHandling: 'Provide deterministic cinematography defaults when ambiguous.',
  },
  {
    id: 'character-bible',
    name: 'Character Bible Design',
    category: 'characters',
    description: 'Creates structured character dossiers including facial features, wardrobe, proportions, and expressions.',
    supportedTaskKinds: ['story', 'visual'],
    requiredFields: ['prompt'],
    outputFormat: 'json',
    minInputChars: 8,
    maxInputChars: 10000,
    failureHandling: 'Merge missing bible attributes safely without mutating hard-locked traits.',
  },
  {
    id: 'character-consistency',
    name: 'Character Consistency Guard',
    category: 'characters',
    description: 'Audits character prompts and generated visuals against HARD LOCK vs SOFT PREFERENCE identity traits.',
    supportedTaskKinds: ['reasoning', 'visual'],
    requiredFields: ['prompt'],
    outputFormat: 'report',
    minInputChars: 8,
    maxInputChars: 12000,
    failureHandling: 'Always run deterministic trait-diff check even if remote LLM call fails.',
  },
  {
    id: 'voice-profile-design',
    name: 'Voice Profile Design',
    category: 'characters',
    description: 'Defines character vocal timbre, delivery pacing, accent, and emotional cadence.',
    supportedTaskKinds: ['story', 'chat'],
    requiredFields: ['prompt'],
    outputFormat: 'text',
    minInputChars: 6,
    maxInputChars: 6000,
    failureHandling: 'Fall back to concise vocal direction template.',
  },
  {
    id: 'image-prompt-engineering',
    name: 'Image Prompt Engineering',
    category: 'images',
    description: 'Compiles structured keyframe prompts aligned with aspect ratio, character refs, and lighting.',
    supportedTaskKinds: ['visual'],
    requiredFields: ['prompt'],
    outputFormat: 'prompt',
    minInputChars: 8,
    maxInputChars: 6000,
    failureHandling: 'Run local template builder + Prompt Doctor validation before aborting.',
  },
  {
    id: 'negative-prompt-design',
    name: 'Negative Prompt Design',
    category: 'images',
    description: 'Builds artifact-suppression negative constraints tailored to model family and shot type.',
    supportedTaskKinds: ['visual', 'chat'],
    requiredFields: ['prompt'],
    outputFormat: 'prompt',
    minInputChars: 4,
    maxInputChars: 3000,
    failureHandling: 'Return proven baseline film artifact exclusions on network failure.',
  },
  {
    id: 'visual-style-consistency',
    name: 'Visual Style Consistency',
    category: 'images',
    description: 'Aligns lighting, lens language, palette, and production design across adjacent shots.',
    supportedTaskKinds: ['visual', 'reasoning'],
    requiredFields: ['prompt'],
    outputFormat: 'report',
    minInputChars: 8,
    maxInputChars: 12000,
    failureHandling: 'Flag diverging palettes or conflicting time-of-day cues as AMBER warnings.',
  },
  {
    id: 'image-quality-audit',
    name: 'Image Quality Audit',
    category: 'quality',
    description: 'Checks generated keyframes for resolution, aspect alignment, prompt adherence, and visual glitches.',
    supportedTaskKinds: ['reasoning', 'visual'],
    requiredFields: ['prompt'],
    outputFormat: 'report',
    minInputChars: 6,
    maxInputChars: 10000,
    failureHandling: 'Mark image NEEDS_REVIEW rather than silently approving.',
  },
  {
    id: 'motion-prompt-engineering',
    name: 'Motion Prompt Engineering',
    category: 'video',
    description: 'Translates start/end frames into camera trajectory, subject action, physics, and fixed constraints.',
    supportedTaskKinds: ['visual'],
    requiredFields: ['prompt'],
    outputFormat: 'prompt',
    minInputChars: 8,
    maxInputChars: 6000,
    failureHandling: 'Preserve explicit cameraMove + lighting metadata in structured fallback.',
  },
  {
    id: 'video-continuity',
    name: 'Video Continuity Audit',
    category: 'video',
    description: 'Validates frame-to-frame motion continuity, end-frame handoffs, and cut transitions across scenes.',
    supportedTaskKinds: ['reasoning', 'storyboard'],
    requiredFields: ['prompt'],
    outputFormat: 'report',
    minInputChars: 8,
    maxInputChars: 14000,
    failureHandling: 'Emit itemized AMBER/RED continuity report.',
  },
  {
    id: 'voiceover-direction',
    name: 'Voiceover Direction',
    category: 'audio',
    description: 'Adapts dialogue and narration scripts with breath marks, emphasis, emotion, and timing fits.',
    supportedTaskKinds: ['story', 'chat'],
    requiredFields: ['prompt'],
    outputFormat: 'text',
    minInputChars: 6,
    maxInputChars: 8000,
    failureHandling: 'Keep existing script timing intact on failure.',
  },
  {
    id: 'text-to-speech',
    name: 'Text-to-Speech Synthesis',
    category: 'audio',
    description: 'Renders playable WAV voiceover audio via Local TTS Bridge with procedural speech guide fallback.',
    supportedTaskKinds: ['chat'],
    requiredFields: ['prompt'],
    outputFormat: 'media',
    minInputChars: 2,
    maxInputChars: 4000,
    failureHandling: 'Report exact TTS bridge unavailability unless local fallback is explicitly requested.',
  },
  {
    id: 'music-direction',
    name: 'Music Direction',
    category: 'audio',
    description: 'Plans BPM, instrumentation, emotional intensity curve, and harmonic cues aligned to picture.',
    supportedTaskKinds: ['story', 'chat'],
    requiredFields: ['prompt'],
    outputFormat: 'text',
    minInputChars: 6,
    maxInputChars: 6000,
    failureHandling: 'Provide structured BPM & instrumentation recipe fallback.',
  },
  {
    id: 'music-generation',
    name: 'Cinematic Music Synthesis',
    category: 'audio',
    description: 'Generates multi-layered atmospheric underscore WAV audio matching scene duration and BPM.',
    supportedTaskKinds: ['chat'],
    requiredFields: ['prompt'],
    outputFormat: 'media',
    minInputChars: 4,
    maxInputChars: 3000,
    failureHandling: 'Synthesize local OfflineAudioContext score WAV when external music server is offline.',
  },
  {
    id: 'sound-design',
    name: 'Sound Effects & Foley Synthesis',
    category: 'audio',
    description: 'Creates environmental ambience, foley hits, impacts, and transitions matched to scene cues.',
    supportedTaskKinds: ['chat'],
    requiredFields: ['prompt'],
    outputFormat: 'media',
    minInputChars: 4,
    maxInputChars: 3000,
    failureHandling: 'Synthesize procedural Web Audio SFX WAV and store as versioned audio clip.',
  },
  {
    id: 'audio-visual-sync',
    name: 'Audio-Visual Synchronization',
    category: 'audio',
    description: 'Verifies alignment between scene video durations, voiceover timings, music cues, and SFX offsets.',
    supportedTaskKinds: ['reasoning', 'storyboard'],
    requiredFields: ['prompt'],
    outputFormat: 'report',
    minInputChars: 6,
    maxInputChars: 12000,
    failureHandling: 'Surface timing overrun deltas clearly in diagnostics.',
  },
  {
    id: 'prompt-validation',
    name: 'Prompt Validation',
    category: 'quality',
    description: 'Pre-flight validator checking required fields, contradictory tokens, missing refs, and model limits.',
    supportedTaskKinds: ['reasoning'],
    requiredFields: ['prompt'],
    outputFormat: 'report',
    minInputChars: 1,
    maxInputChars: 20000,
    failureHandling: 'Deterministic client-side rule engine always completes even offline.',
  },
  {
    id: 'prompt-auto-repair',
    name: 'Prompt Auto-Repair',
    category: 'quality',
    description: 'Diagnoses broken or contradictory prompts and proposes non-destructive before/after corrections.',
    supportedTaskKinds: ['reasoning', 'visual'],
    requiredFields: ['prompt'],
    outputFormat: 'json',
    minInputChars: 4,
    maxInputChars: 10000,
    failureHandling: 'Enforce MAX_REPAIR_ATTEMPTS = 3 cap and never auto-overwrite user text silently.',
  },
  {
    id: 'media-validation',
    name: 'Media Integrity Validation',
    category: 'quality',
    description: 'Verifies binary media presence, MIME validity, frame dimensions, and IndexedDB linkage.',
    supportedTaskKinds: ['reasoning'],
    requiredFields: ['prompt'],
    outputFormat: 'report',
    minInputChars: 2,
    maxInputChars: 8000,
    failureHandling: 'Block downstream export or approval when mandatory media is corrupt or missing.',
  },
  {
    id: 'project-organization',
    name: 'Project Structure Organizer',
    category: 'system',
    description: 'Organizes 8-folder project hierarchy, naming conventions, manifest checksums, and `.cxstudio` bundles.',
    supportedTaskKinds: ['reasoning', 'chat'],
    requiredFields: ['prompt'],
    outputFormat: 'json',
    minInputChars: 4,
    maxInputChars: 12000,
    failureHandling: 'Guarantee API keys are stripped before serialization.',
  },
  {
    id: 'production-quality-control',
    name: 'Production Quality Control',
    category: 'quality',
    description: 'Audits stage completeness, cross-stage consistency, and readiness for explicit user sign-off.',
    supportedTaskKinds: ['reasoning', 'storyboard'],
    requiredFields: ['prompt'],
    outputFormat: 'report',
    minInputChars: 8,
    maxInputChars: 20000,
    failureHandling: 'Never force GREEN when RED blockers exist.',
  },
  {
    id: 'problem-diagnosis',
    name: 'Root-Cause Problem Diagnosis',
    category: 'system',
    description: 'Inspects recurring generation failures, API rate limits, missing skills, or broken pipelines.',
    supportedTaskKinds: ['reasoning'],
    requiredFields: ['prompt'],
    outputFormat: 'json',
    minInputChars: 8,
    maxInputChars: 16000,
    failureHandling: 'Fallback to heuristic root-cause classifier if heavy reasoning API times out.',
  },
  {
    id: 'error-recovery',
    name: 'Automated Error Recovery',
    category: 'system',
    description: 'Routes failed tasks through safe retries, compatible fallback providers, or least-privilege specialist agents.',
    supportedTaskKinds: ['reasoning'],
    requiredFields: ['prompt'],
    outputFormat: 'json',
    minInputChars: 6,
    maxInputChars: 12000,
    failureHandling: 'Halt recovery loop safely after retry budget is exhausted and alert user.',
  },
  {
    id: 'model-selection',
    name: 'Capability-Aware Model Selection',
    category: 'system',
    description: 'Matches task requirements and power tier against verified provider capabilities (text/image/video/audio).',
    supportedTaskKinds: ['reasoning'],
    requiredFields: ['prompt'],
    outputFormat: 'json',
    minInputChars: 4,
    maxInputChars: 6000,
    failureHandling: 'Filter strictly by declared model capability; never route video to text-only models.',
  },
];

export const SKILL_ALIASES: Record<string, string> = {
  'brief-builder': 'creative-brief-builder',
  'story-arc': 'storytelling',
  'screenplay-writer': 'screenplay-writing',
  'expand-shorten': 'storytelling',
  'fast-chat': 'idea-development',
  'quick-rewrite': 'storytelling',
  'title-polish': 'idea-development',
  'json-pipeline': 'storyboard-planning',
  'health-check': 'problem-diagnosis',
  'visual-prompt': 'image-prompt-engineering',
  'motion-prompt': 'motion-prompt-engineering',
  'continuity-audit': 'production-quality-control',
};

export const SKILL_PRIMARY_AGENT: Record<string, StudioAgentId> = {
  'creative-brief-builder': 'master-creative-director',
  'idea-development': 'story-architect',
  storytelling: 'story-architect',
  'screenplay-writing': 'screenplay-writer',
  'scene-breakdown': 'director-shot',
  'storyboard-planning': 'director-shot',
  'shot-composition': 'director-shot',
  'character-bible': 'character-designer',
  'character-consistency': 'character-designer',
  'voice-profile-design': 'voice-identity-director',
  'image-prompt-engineering': 'visual-prompt',
  'negative-prompt-design': 'visual-prompt',
  'visual-style-consistency': 'visual-prompt',
  'image-quality-audit': 'image-quality-inspector',
  'motion-prompt-engineering': 'motion-audio',
  'video-continuity': 'av-continuity-inspector',
  'voiceover-direction': 'voiceover-specialist',
  'text-to-speech': 'voiceover-specialist',
  'music-direction': 'music-composer',
  'music-generation': 'music-composer',
  'sound-design': 'sfx-designer',
  'audio-visual-sync': 'av-continuity-inspector',
  'prompt-validation': 'prompt-doctor',
  'prompt-auto-repair': 'prompt-doctor',
  'media-validation': 'project-organizer',
  'project-organization': 'project-organizer',
  'production-quality-control': 'production-qa',
  'problem-diagnosis': 'master-problem-solver',
  'error-recovery': 'master-problem-solver',
  'model-selection': 'video-specialist',
};

export function resolveSkillId(skillId: string): string {
  const clean = String(skillId || '').trim();
  return SKILL_ALIASES[clean] ?? clean;
}

export function getSkillDefinition(skillId: string): StudioSkillDefinition | undefined {
  const canonical = resolveSkillId(skillId);
  return STUDIO_SKILLS.find((s) => s.id === canonical);
}

export function findAgentForSkill(skillId: string): StudioAgentId {
  const canonical = resolveSkillId(skillId);
  return SKILL_PRIMARY_AGENT[canonical] ?? 'master-creative-director';
}

export function buildSkillInstructionBlock(skillId: string): string {
  const sk = getSkillDefinition(skillId);
  if (!sk) return '';
  return `[ACTIVE SKILL: ${sk.name} (${sk.id}) | OUTPUT: ${sk.outputFormat.toUpperCase()} | OBJECTIVE: ${sk.description}]`;
}

export function validateSkillExecutionInput(
  skillId: string,
  payload: Record<string, unknown>
): SkillValidationResult {
  const skill = getSkillDefinition(skillId);
  if (!skill) {
    return {
      valid: false,
      errors: [`Unknown skill "${skillId}". Register it in skillRegistry.ts before invoking.`],
      warnings: [],
    };
  }
  const errors: string[] = [];
  const warnings: string[] = [];

  for (const field of skill.requiredFields) {
    const val = payload[field];
    if (typeof val !== 'string' || !val.trim()) {
      errors.push(`Skill "${skill.name}" requires non-empty field "${field}".`);
    }
  }

  const prompt = typeof payload.prompt === 'string' ? payload.prompt.trim() : '';
  if (prompt.length > 0 && prompt.length < skill.minInputChars) {
    warnings.push(
      `Prompt (${prompt.length} chars) is shorter than recommended minimum (${skill.minInputChars} chars) for ${skill.name}.`
    );
  }
  if (prompt.length > skill.maxInputChars) {
    errors.push(
      `Prompt (${prompt.length} chars) exceeds maximum input budget (${skill.maxInputChars} chars) for ${skill.name}.`
    );
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}
