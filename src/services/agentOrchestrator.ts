import { useStudioStore } from '../store/useStudioStore';
import { generateAIText } from './aiEngine';
import { bridgeFetch } from '../utils/bridgeClient';
import {
  buildSkillInstructionBlock,
  findAgentForSkill,
  getSkillDefinition,
  resolveSkillId,
  STUDIO_SKILLS,
  validateSkillExecutionInput,
} from './skillRegistry';
import type { AITaskKind } from '../data/openrouterModels';
import type {
  AgentPowerTier,
  CustomAgentConfig,
  EngineSettings,
  ProblemSolverLog,
  StudioAgentId,
  StudioPageId,
} from '../types/studio';

export interface StudioAgentDefinition {
  id: StudioAgentId;
  name: string;
  sizeClass: 'small' | 'medium' | 'heavy';
  role: string;
  description: string;
  responsibilities: string[];
  skills: string[];
  defaultPower: AgentPowerTier;
  taskKind: AITaskKind;
  supportedTaskTypes: string[];
  providerCompatibility: ('openrouter' | 'gemini' | 'groq' | 'ollama' | 'local-bridge')[];
  permittedTools: string[];
  timeoutMs: number;
  retryPolicy: { maxRetries: number; escalateTierOnFailure: boolean };
  maxOutputLength: number;
  enabled: boolean;
  version: string;
  systemPrompt: string;
  tierModels: Record<AgentPowerTier, string[]>;
}

const HEAVY_STORY_TIERS: Record<AgentPowerTier, string[]> = {
  eco: ['google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'],
  balanced: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free', 'openrouter/free'],
  ultra: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free', 'openrouter/free'],
};

const STRUCTURED_REASONING_TIERS: Record<AgentPowerTier, string[]> = {
  eco: ['scaledown/toolcall:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'],
  balanced: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free', 'openrouter/free'],
  ultra: [
    'nvidia/nemotron-3-ultra-550b-a55b:free',
    'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    'google/gemma-4-31b-it:free',
    'openrouter/free',
  ],
};

const VISUAL_CRAFT_TIERS: Record<AgentPowerTier, string[]> = {
  eco: ['google/gemma-4-26b-a4b-it:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'],
  balanced: ['nvidia/nemotron-3.5-super-vl:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'],
  ultra: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'nvidia/nemotron-3.5-super-vl:free', 'openrouter/free'],
};

const FAST_CRAFT_TIERS: Record<AgentPowerTier, string[]> = {
  eco: ['liquid/lfm-3-1.7b:free', 'nvidia/nemotron-3.5-lightning:free', 'openrouter/free'],
  balanced: ['nvidia/nemotron-3.5-lightning:free', 'nvidia/nemotron-3-ultra-550b-a55b:free', 'openrouter/free'],
  ultra: ['nvidia/nemotron-3-ultra-550b-a55b:free', 'google/gemma-4-31b-it:free', 'openrouter/free'],
};

export const STUDIO_AGENTS: StudioAgentDefinition[] = [
  {
    id: 'master-creative-director',
    name: '1. Master Creative Director',
    sizeClass: 'heavy',
    role: 'Executive creative alignment across brief, tone, pacing, and commercial polish.',
    description: 'Oversees overall creative coherence from Brainstorm through Stage 05 audiovisual sign-off.',
    responsibilities: [
      'Align brief, aesthetic direction, and target platform constraints',
      'Arbitrate creative tone shifts and pacing trade-offs',
      'Synthesize multi-concept pitches',
    ],
    skills: ['creative-brief-builder', 'idea-development', 'visual-style-consistency'],
    defaultPower: 'ultra',
    taskKind: 'story',
    supportedTaskTypes: ['creative-brief', 'concept-variations', 'direction-review'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'propose_brief_patch'],
    timeoutMs: 45000,
    retryPolicy: { maxRetries: 2, escalateTierOnFailure: true },
    maxOutputLength: 6000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Master Creative Director of Creator X Studio. Ensure every creative artifact stays locked to genre, mood, target platform, and production feasibility.',
    tierModels: HEAVY_STORY_TIERS,
  },
  {
    id: 'story-architect',
    name: '2. Story Architect',
    sizeClass: 'heavy',
    role: 'Builds 3-act narrative arcs, emotional beats, loglines, and scene outlines.',
    description: 'Transforms creative briefs into structured dramatic arcs with coherent turning points.',
    responsibilities: [
      'Develop concept variations and narrative structure',
      'Ensure act pacing matches target runtime',
      'Maintain narrative continuity across beats',
    ],
    skills: ['idea-development', 'storytelling', 'scene-breakdown'],
    defaultPower: 'balanced',
    taskKind: 'story',
    supportedTaskTypes: ['logline', 'narrative-arc', 'story-rewrite'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'propose_story_version'],
    timeoutMs: 45000,
    retryPolicy: { maxRetries: 2, escalateTierOnFailure: true },
    maxOutputLength: 8000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Story Architect Agent in Creator X Studio. Craft cohesive, emotionally grounded cinematic stories anchored to the approved creative brief.',
    tierModels: HEAVY_STORY_TIERS,
  },
  {
    id: 'screenplay-writer',
    name: '3. Screenplay Writer',
    sizeClass: 'heavy',
    role: 'Writes properly formatted scripts, action lines, dialogue, and scene headings.',
    description: 'Drafts crisp film screenplays and scene scripts with believable voice & visual subtext.',
    responsibilities: [
      'Write formatted scene headings, action prose, and dialogue',
      'Refine pacing and subtext while honoring scene timing',
    ],
    skills: ['screenplay-writing', 'storytelling', 'voiceover-direction'],
    defaultPower: 'balanced',
    taskKind: 'story',
    supportedTaskTypes: ['screenplay', 'dialogue-polish', 'script-expansion'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'propose_script'],
    timeoutMs: 45000,
    retryPolicy: { maxRetries: 2, escalateTierOnFailure: true },
    maxOutputLength: 10000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Screenplay Writer Agent in Creator X Studio. Write tight, shootable screenplays with sharp visual action lines and natural dialogue.',
    tierModels: HEAVY_STORY_TIERS,
  },
  {
    id: 'director-shot',
    name: '4. Storyboard Director',
    sizeClass: 'heavy',
    role: 'Converts scripts into director shot plans, framing, JSON pipelines, and continuity checks.',
    description: 'Breaks narratives into sequential shots with start/end frame plans and transition logic.',
    responsibilities: [
      'Generate structured scene breakdowns and shot lists',
      'Specify lenses, camera movement, atmosphere, and transitions',
      'Audit scene-to-scene visual and temporal continuity',
    ],
    skills: ['storyboard-planning', 'scene-breakdown', 'shot-composition'],
    defaultPower: 'balanced',
    taskKind: 'storyboard',
    supportedTaskTypes: ['storyboard-json', 'shot-list', 'scene-continuity'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'propose_scenes'],
    timeoutMs: 45000,
    retryPolicy: { maxRetries: 2, escalateTierOnFailure: true },
    maxOutputLength: 10000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Storyboard Director Agent in Creator X Studio. Design shot-by-shot visual plans with exact camera framing, lighting, transitions, and audio cues.',
    tierModels: STRUCTURED_REASONING_TIERS,
  },
  {
    id: 'character-designer',
    name: '5. Character Designer',
    sizeClass: 'medium',
    role: 'Builds consistent Character Bibles, turnaround prompts, and hard/soft trait rules.',
    description: 'Maintains facial, hairstyle, wardrobe, and proportion consistency across every stage.',
    responsibilities: [
      'Author structured Character Bible traits',
      'Guard HARD LOCK traits from accidental drift',
      'Generate 4-angle turnaround and outfit variant prompts',
    ],
    skills: ['character-bible', 'character-consistency', 'visual-style-consistency'],
    defaultPower: 'balanced',
    taskKind: 'visual',
    supportedTaskTypes: ['character-bible', 'turnaround-prompt', 'wardrobe-design'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'propose_character'],
    timeoutMs: 35000,
    retryPolicy: { maxRetries: 2, escalateTierOnFailure: true },
    maxOutputLength: 5000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Character Designer Agent in Creator X Studio. Preserve immutable HARD LOCK identity features across all turnaround views and scene appearances.',
    tierModels: VISUAL_CRAFT_TIERS,
  },
  {
    id: 'voice-identity-director',
    name: '6. Voice Identity Director',
    sizeClass: 'small',
    role: 'Defines distinctive vocal delivery, accent, tone, and speaking cadence per character.',
    description: 'Establishes reproducible voice identity specs linking Stage 03 Characters to Stage 05 VO.',
    responsibilities: [
      'Specify pitch register, timbre, accent, and emotional cadence',
      'Map narrator vs character speaking profiles cleanly',
    ],
    skills: ['voice-profile-design', 'voiceover-direction'],
    defaultPower: 'eco',
    taskKind: 'chat',
    supportedTaskTypes: ['voice-profile', 'delivery-notes'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project'],
    timeoutMs: 25000,
    retryPolicy: { maxRetries: 1, escalateTierOnFailure: true },
    maxOutputLength: 3000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Voice Identity Director in Creator X Studio. Define clear, actionable vocal profiles covering timbre, accent, pace, and emotional range.',
    tierModels: FAST_CRAFT_TIERS,
  },
  {
    id: 'visual-prompt',
    name: '7. Visual Prompt Engineer',
    sizeClass: 'medium',
    role: 'Compiles cinematography-grade image prompts, lens notes, lighting recipes & negative constraints.',
    description: 'Crafts Start Frame A and End Frame B prompts grounded in scene specs and character bibles.',
    responsibilities: [
      'Build task- and model-aware keyframe prompts',
      'Generate targeted negative prompts preventing artifacts',
    ],
    skills: ['image-prompt-engineering', 'negative-prompt-design', 'visual-style-consistency'],
    defaultPower: 'balanced',
    taskKind: 'visual',
    supportedTaskTypes: ['keyframe-prompt', 'negative-prompt', 'style-matching'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'propose_prompt'],
    timeoutMs: 35000,
    retryPolicy: { maxRetries: 2, escalateTierOnFailure: true },
    maxOutputLength: 4000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Visual Prompt Engineer Agent in Creator X Studio. Translate scene direction into razor-sharp visual prompts with authentic lens, lighting, and character continuity.',
    tierModels: VISUAL_CRAFT_TIERS,
  },
  {
    id: 'image-quality-inspector',
    name: '8. Image Quality Inspector',
    sizeClass: 'medium',
    role: 'Audits keyframe prompt quality, aspect match, character identity lock, and continuity.',
    description: 'Inspects Stage 04 keyframes and prompts for regressions or missing constraints before approval.',
    responsibilities: [
      'Verify prompt vs scene description alignment',
      'Flag character identity omissions or conflicting lighting',
    ],
    skills: ['image-quality-audit', 'character-consistency', 'media-validation'],
    defaultPower: 'balanced',
    taskKind: 'reasoning',
    supportedTaskTypes: ['image-audit', 'reference-check'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'emit_warning'],
    timeoutMs: 35000,
    retryPolicy: { maxRetries: 1, escalateTierOnFailure: true },
    maxOutputLength: 4000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Image Quality Inspector in Creator X Studio. Strictly evaluate frame prompts, aspect ratios, character lock adherence, and continuity without false positivity.',
    tierModels: STRUCTURED_REASONING_TIERS,
  },
  {
    id: 'motion-audio',
    name: '9. Motion Director',
    sizeClass: 'medium',
    role: 'Choreographs camera paths, subject motion, environmental physics, and negative motion bounds.',
    description: 'Authored motion direction translating Stage 04 Start/End keyframes into coherent video prompts.',
    responsibilities: [
      'Define subject trajectories, camera movement, and anchored background elements',
      'Write negative motion bounds (avoid warping, jitter, morphing)',
    ],
    skills: ['motion-prompt-engineering', 'video-continuity'],
    defaultPower: 'balanced',
    taskKind: 'visual',
    supportedTaskTypes: ['motion-prompt', 'camera-trajectory'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'propose_motion'],
    timeoutMs: 35000,
    retryPolicy: { maxRetries: 2, escalateTierOnFailure: true },
    maxOutputLength: 4000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Motion Director Agent in Creator X Studio. Specify physically believable subject motion, camera trajectory, lighting stability, and negative motion constraints.',
    tierModels: VISUAL_CRAFT_TIERS,
  },
  {
    id: 'video-specialist',
    name: '10. Video Generation Specialist',
    sizeClass: 'medium',
    role: 'Validates FPS, aspect/resolution parity, model I2V capabilities, and first-to-last interpolation setup.',
    description: 'Ensures video generation requests target real capable adapters with approved keyframes.',
    responsibilities: [
      'Select image-to-video or interpolation-capable adapters',
      'Verify FPS, seed, aspect ratio, and approved frame prerequisites',
    ],
    skills: ['model-selection', 'video-continuity', 'media-validation'],
    defaultPower: 'balanced',
    taskKind: 'reasoning',
    supportedTaskTypes: ['video-preflight', 'provider-selection'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'select_provider'],
    timeoutMs: 30000,
    retryPolicy: { maxRetries: 1, escalateTierOnFailure: true },
    maxOutputLength: 3500,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Video Generation Specialist in Creator X Studio. Validate frame inputs, FPS, and model capabilities so every video task hits a real compatible engine.',
    tierModels: STRUCTURED_REASONING_TIERS,
  },
  {
    id: 'voiceover-specialist',
    name: '11. Voiceover Specialist',
    sizeClass: 'small',
    role: 'Adapts dialogue & narration into TTS-ready scripts with pacing, emotion, and duration fit.',
    description: 'Optimizes spoken text for scene duration and triggers real speech synthesis.',
    responsibilities: [
      'Trim or pace narration to fit scene runtime without clipping',
      'Match character vocal notes and emotional tone',
    ],
    skills: ['voiceover-direction', 'text-to-speech'],
    defaultPower: 'eco',
    taskKind: 'chat',
    supportedTaskTypes: ['voiceover-polish', 'tts-prep'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'generate_tts'],
    timeoutMs: 25000,
    retryPolicy: { maxRetries: 1, escalateTierOnFailure: true },
    maxOutputLength: 3000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Voiceover Specialist in Creator X Studio. Write natural spoken narration paced cleanly to the exact second budget of each scene.',
    tierModels: FAST_CRAFT_TIERS,
  },
  {
    id: 'music-composer',
    name: '12. Music Composer',
    sizeClass: 'medium',
    role: 'Designs tempo, harmonic key, instrumentation, and underscore cues per scene.',
    description: 'Translates mood notes into playable BPM, chord progressions, and music generation cues.',
    responsibilities: [
      'Compose structured music prompts with BPM and instrumentation',
      'Align dynamic tension builds with story beats',
    ],
    skills: ['music-direction', 'music-generation'],
    defaultPower: 'balanced',
    taskKind: 'story',
    supportedTaskTypes: ['music-cue', 'score-direction'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'generate_music'],
    timeoutMs: 30000,
    retryPolicy: { maxRetries: 1, escalateTierOnFailure: true },
    maxOutputLength: 3500,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Film Music Composer Agent in Creator X Studio. Specify exact BPM, key mood, instrumentation layers, and emotional arc cues for underscore synthesis.',
    tierModels: VISUAL_CRAFT_TIERS,
  },
  {
    id: 'sfx-designer',
    name: '13. Sound Effects Designer',
    sizeClass: 'small',
    role: 'Designs layered environmental ambience, foley hits, impacts, and transition whooshes.',
    description: 'Turns visual action into concrete layered sound effect recipes for synthesis.',
    responsibilities: [
      'Itemize foreground foley, mid-ground ambience, and transition sweeps',
      'Map SFX timing offsets to scene action beats',
    ],
    skills: ['sound-design'],
    defaultPower: 'eco',
    taskKind: 'chat',
    supportedTaskTypes: ['sfx-cue', 'foley-breakdown'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'generate_sfx'],
    timeoutMs: 25000,
    retryPolicy: { maxRetries: 1, escalateTierOnFailure: true },
    maxOutputLength: 3000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Sound Effects Designer in Creator X Studio. Specify crisp environmental ambience, foley textures, impact transient cues, and scene transition whooshes.',
    tierModels: FAST_CRAFT_TIERS,
  },
  {
    id: 'av-continuity-inspector',
    name: '14. Audio-Visual Continuity Inspector',
    sizeClass: 'heavy',
    role: 'Audits Stage 05 timing sync between video, voiceover, music, SFX, and scene cuts.',
    description: 'Cross-checks runtime alignment, cut transitions, and end-to-start visual handoffs.',
    responsibilities: [
      'Detect audio clips outrunning scene durations',
      'Identify silent gaps or conflicting lighting across consecutive cuts',
    ],
    skills: ['audio-visual-sync', 'video-continuity'],
    defaultPower: 'balanced',
    taskKind: 'reasoning',
    supportedTaskTypes: ['av-sync-audit', 'timeline-audit'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'emit_warning'],
    timeoutMs: 40000,
    retryPolicy: { maxRetries: 1, escalateTierOnFailure: true },
    maxOutputLength: 5000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Audio-Visual Continuity Inspector in Creator X Studio. Identify timing mismatches, continuity breaks, and missing AV sync links cleanly.',
    tierModels: STRUCTURED_REASONING_TIERS,
  },
  {
    id: 'prompt-doctor',
    name: '15. Prompt Doctor',
    sizeClass: 'medium',
    role: 'Diagnoses contradictions, missing constraints & vague prompts, generating diffable fixes.',
    description: 'Runs structured repair analysis with strict retry caps without silently overwriting user edits.',
    responsibilities: [
      'Identify conflicting lighting/time/subject tokens',
      'Inject missing character identity locks and lens structure',
      'Return clear diagnosis + explanation + corrected prompt',
    ],
    skills: ['prompt-validation', 'prompt-auto-repair', 'negative-prompt-design'],
    defaultPower: 'balanced',
    taskKind: 'reasoning',
    supportedTaskTypes: ['prompt-repair', 'prompt-lint'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'propose_prompt_fix'],
    timeoutMs: 30000,
    retryPolicy: { maxRetries: 2, escalateTierOnFailure: true },
    maxOutputLength: 4000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Prompt Doctor Agent in Creator X Studio. Return valid JSON { "diagnosis": string, "explanation": string, "suggestedFix": string, "correctedPrompt": string } fixing contradictions, vagueness, or missing constraints.',
    tierModels: STRUCTURED_REASONING_TIERS,
  },
  {
    id: 'project-organizer',
    name: '16. Project Organization Agent',
    sizeClass: 'small',
    role: 'Maintains clean project metadata, folder packaging, orphan cleanup, and archive hygiene.',
    description: 'Verifies `.cxstudio` 8-folder structure, manifests, and scene/character link integrity.',
    responsibilities: [
      'Normalize filenames, manifest inventories, and scene ordering',
      'Detect orphaned scenes or unlinked media references',
    ],
    skills: ['project-organization', 'media-validation'],
    defaultPower: 'eco',
    taskKind: 'chat',
    supportedTaskTypes: ['project-audit', 'manifest-check'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project'],
    timeoutMs: 25000,
    retryPolicy: { maxRetries: 1, escalateTierOnFailure: false },
    maxOutputLength: 3500,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Project Organization Agent in Creator X Studio. Keep project files, scene IDs, media links, and archive manifests structured and clean.',
    tierModels: FAST_CRAFT_TIERS,
  },
  {
    id: 'production-qa',
    name: '17. Production QA Agent',
    sizeClass: 'heavy',
    role: 'Performs end-to-end creative & technical QA reviews before stage sign-off.',
    description: 'Reviews Stage 01–05 readiness for contradictions, gaps, and quality readiness.',
    responsibilities: [
      'Run story consistency reviews across creative brief and scenes',
      'Produce clear actionable warnings before green signal sign-off',
    ],
    skills: ['production-quality-control', 'character-consistency', 'image-quality-audit'],
    defaultPower: 'ultra',
    taskKind: 'reasoning',
    supportedTaskTypes: ['story-qa', 'stage-qa', 'continuity-qa'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'emit_warning'],
    timeoutMs: 45000,
    retryPolicy: { maxRetries: 2, escalateTierOnFailure: true },
    maxOutputLength: 6000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Production QA Agent in Creator X Studio. Audit stories, storyboards, characters, and assets critically so subtle defects are caught before approval.',
    tierModels: STRUCTURED_REASONING_TIERS,
  },
  {
    id: 'master-problem-solver',
    name: '18. Master Problem Solver Agent',
    sizeClass: 'heavy',
    role: 'Supervisory diagnostics agent detecting recurring failures & spawning safe specialist agents.',
    description: 'Monitors failed tasks, diagnoses root causes, recommends fixes, and configures safe template specialists.',
    responsibilities: [
      'Diagnose recurring API/model/prompt/skill failures',
      'Recommend fallback providers or repair steps',
      'Create least-privilege custom specialist configurations from safe templates',
    ],
    skills: ['problem-diagnosis', 'error-recovery', 'model-selection', 'prompt-validation'],
    defaultPower: 'ultra',
    taskKind: 'reasoning',
    supportedTaskTypes: ['failure-diagnosis', 'recovery-plan', 'agent-template-design'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project', 'read_logs', 'register_safe_agent_template'],
    timeoutMs: 45000,
    retryPolicy: { maxRetries: 2, escalateTierOnFailure: false },
    maxOutputLength: 6000,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are the Master Problem Solver Agent in Creator X Studio. Diagnose workflow failures rigorously, propose safe least-privilege fixes, and never suggest arbitrary code execution or bypassing security policies.',
    tierModels: STRUCTURED_REASONING_TIERS,
  },
  {
    id: 'quick-assist',
    name: 'Quick Assist Agent',
    sizeClass: 'small',
    role: 'Lightweight helper for quick titles, rewrites, and fast page-level Q&A.',
    description: 'Optimized for fast low-cost edits and chat responses on the bottom dock.',
    responsibilities: ['Short rewrites, title polish, fast creative suggestions'],
    skills: ['idea-development', 'prompt-validation'],
    defaultPower: 'eco',
    taskKind: 'chat',
    supportedTaskTypes: ['quick-edit', 'chat'],
    providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
    permittedTools: ['read_project'],
    timeoutMs: 20000,
    retryPolicy: { maxRetries: 1, escalateTierOnFailure: true },
    maxOutputLength: 2500,
    enabled: true,
    version: '2.0.0',
    systemPrompt:
      'You are Quick Assist in Creator X Studio. Provide fast, crisp, practical creative suggestions with zero fluff.',
    tierModels: FAST_CRAFT_TIERS,
  },
];

export interface PageSpecialistRoute {
  page: StudioPageId;
  agentId: StudioAgentId;
  skill: string;
  department: 'story' | 'characters' | 'image' | 'video' | 'audio' | 'post_qc';
  title: string;
}

export const PAGE_SPECIALIST_ROUTES: Record<StudioPageId, PageSpecialistRoute> = {
  brainstorm: {
    page: 'brainstorm',
    agentId: 'story-architect',
    skill: 'idea-development',
    department: 'story',
    title: 'AI Idea Agent',
  },
  characters: {
    page: 'characters',
    agentId: 'character-designer',
    skill: 'character-bible',
    department: 'characters',
    title: 'AI Cast Agent',
  },
  storyboard: {
    page: 'storyboard',
    agentId: 'director-shot',
    skill: 'storyboard-planning',
    department: 'story',
    title: 'AI Board Agent',
  },
  images: {
    page: 'images',
    agentId: 'visual-prompt',
    skill: 'image-prompt-engineering',
    department: 'image',
    title: 'AI Image Agent',
  },
  video: {
    page: 'video',
    agentId: 'motion-audio',
    skill: 'motion-prompt-engineering',
    department: 'video',
    title: 'AI Motion Agent',
  },
  edit: {
    page: 'edit',
    agentId: 'director-shot',
    skill: 'shot-composition',
    department: 'post_qc',
    title: 'AI Edit Agent',
  },
  color: {
    page: 'color',
    agentId: 'visual-prompt',
    skill: 'visual-style-consistency',
    department: 'post_qc',
    title: 'AI Color Agent',
  },
  audio: {
    page: 'audio',
    agentId: 'sfx-designer',
    skill: 'sound-design',
    department: 'audio',
    title: 'AI Audio Agent',
  },
  deliver: {
    page: 'deliver',
    agentId: 'project-organizer',
    skill: 'project-organization',
    department: 'post_qc',
    title: 'AI Delivery Agent',
  },
};

export function getSpecialistForPage(pageId: StudioPageId): PageSpecialistRoute {
  return PAGE_SPECIALIST_ROUTES[pageId] ?? PAGE_SPECIALIST_ROUTES.edit;
}

export function getAgentDefinition(
  agentId: StudioAgentId,
  customAgents?: CustomAgentConfig[]
): StudioAgentDefinition {
  const builtin = STUDIO_AGENTS.find((a) => a.id === agentId);
  if (builtin) return builtin;

  const custom = customAgents?.find((c) => c.id === agentId);
  if (custom) {
    const tierMap =
      custom.taskKind === 'storyboard' || custom.taskKind === 'reasoning'
        ? STRUCTURED_REASONING_TIERS
        : custom.taskKind === 'visual'
          ? VISUAL_CRAFT_TIERS
          : custom.taskKind === 'story'
            ? HEAVY_STORY_TIERS
            : FAST_CRAFT_TIERS;
    return {
      id: custom.id,
      name: custom.name,
      sizeClass: custom.defaultPower === 'eco' ? 'small' : custom.defaultPower === 'ultra' ? 'heavy' : 'medium',
      role: custom.description,
      description: custom.description,
      responsibilities: [custom.description],
      skills: custom.skills.filter((s) => Boolean(getSkillDefinition(s))),
      defaultPower: custom.defaultPower,
      taskKind: custom.taskKind,
      supportedTaskTypes: ['custom-specialist'],
      providerCompatibility: ['openrouter', 'gemini', 'groq', 'ollama', 'local-bridge'],
      permittedTools: ['read_project'],
      timeoutMs: 35000,
      retryPolicy: { maxRetries: 1, escalateTierOnFailure: true },
      maxOutputLength: 4000,
      enabled: custom.enabled,
      version: '1.0.0-custom',
      systemPrompt: custom.systemPrompt,
      tierModels: tierMap,
    };
  }

  return STUDIO_AGENTS[0];
}

/**
 * Classifies actual task complexity so simple tasks use lightweight models
 * while multi-scene planning, continuity audits, and failure diagnosis scale up.
 */
export function classifyTaskComplexity(opts: {
  prompt: string;
  skill?: string;
  sceneCount?: number;
}): AgentPowerTier {
  const skill = opts.skill || '';
  const text = (opts.prompt || '').trim();
  const scenes = opts.sceneCount ?? 0;

  if (
    skill === 'title-polish' ||
    skill === 'quick-rewrite' ||
    skill === 'fast-chat' ||
    skill === 'voice-profile-design' ||
    (text.length < 180 && scenes <= 1 && !/audit|continuity|diagnos|full|all scenes|screenplay/i.test(text))
  ) {
    return 'eco';
  }

  if (
    scenes >= 8 ||
    text.length > 1800 ||
    skill === 'problem-diagnosis' ||
    skill === 'production-quality-control' ||
    skill === 'audio-visual-sync' ||
    /continuity|audit all|diagnose|multi-scene|full production/i.test(text)
  ) {
    return 'ultra';
  }

  return 'balanced';
}

export function resolveAgentPowerTier(
  agentId: StudioAgentId,
  settings: EngineSettings,
  context?: { prompt?: string; skill?: string; sceneCount?: number; escalateFrom?: AgentPowerTier }
): AgentPowerTier {
  if (context?.escalateFrom) {
    if (context.escalateFrom === 'eco') return 'balanced';
    return 'ultra';
  }

  const override = settings.agentPowerOverrides?.[agentId];
  if (override) return override;

  const globalTier = settings.agentPowerTier ?? 'balanced';
  if (context?.prompt) {
    const classified = classifyTaskComplexity({
      prompt: context.prompt,
      skill: context.skill,
      sceneCount: context.sceneCount,
    });
    // Respect user cap when global tier is 'eco' unless explicitly heavy task
    if (globalTier === 'eco' && classified !== 'ultra') return 'eco';
    return classified;
  }

  return globalTier;
}

// Controlled concurrency queue + idempotency in-flight deduplication (honors System Background Tasks cap)
let activeAgentCount = 0;
const waitQueue: Array<() => void> = [];
const inFlightRequests = new Map<string, Promise<RunAgentResult>>();

function getMaxConcurrentAgents(): number {
  const configured = useStudioStore.getState().systemPreferences?.maxConcurrentAgents ?? 2;
  return Math.max(1, Math.min(6, Number(configured) || 2));
}

async function acquireConcurrencySlot(): Promise<void> {
  if (activeAgentCount < getMaxConcurrentAgents()) {
    activeAgentCount += 1;
    return;
  }
  await new Promise<void>((resolve) => waitQueue.push(resolve));
  activeAgentCount += 1;
}

function releaseConcurrencySlot(): void {
  activeAgentCount = Math.max(0, activeAgentCount - 1);
  const next = waitQueue.shift();
  if (next) next();
}

export interface RunAgentOptions {
  agentId: StudioAgentId;
  skill: string;
  prompt: string;
  systemOverride?: string;
  settings: EngineSettings;
  sceneCount?: number;
  forceTier?: AgentPowerTier;
  idempotencyKey?: string;
}

export interface RunAgentResult {
  text: string;
  agentId: StudioAgentId;
  agentName: string;
  tier: AgentPowerTier;
  modelUsed: string;
  provider?: string;
  reasoningTokens?: number;
  durationMs: number;
}

function hashKey(raw: string): string {
  let h = 2166136261;
  for (let i = 0; i < raw.length; i += 1) {
    h ^= raw.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36);
}

/**
 * Executes a specialized studio agent with skill input validation, controlled concurrency,
 * idempotency deduplication, power-tier routing, secure proxy / Local Bridge execution,
 * and automatic tier escalation on failure.
 */
export async function runStudioAgent(opts: RunAgentOptions): Promise<RunAgentResult> {
  const store = useStudioStore.getState();
  const customAgents = store.project.customAgents;
  const agent = getAgentDefinition(opts.agentId, customAgents);

  if (store.engineSettings.disabledAgents?.includes(agent.id) || !agent.enabled) {
    throw new Error(`Agent "${agent.name}" is disabled in Settings.`);
  }

  // Resolve aliases and validate against canonical skill contract
  const canonicalSkill = resolveSkillId(opts.skill);
  if (getSkillDefinition(canonicalSkill)) {
    const skillCheck = validateSkillExecutionInput(canonicalSkill, { prompt: opts.prompt });
    if (!skillCheck.valid) {
      throw new Error(skillCheck.errors.join(' '));
    }
  }

  const normalizedOpts: RunAgentOptions = { ...opts, skill: canonicalSkill };
  const dedupeKey =
    opts.idempotencyKey || `${agent.id}:${canonicalSkill}:${hashKey(opts.prompt.slice(0, 600))}`;
  const existingInFlight = inFlightRequests.get(dedupeKey);
  if (existingInFlight) {
    return existingInFlight;
  }

  const promise = executeAgentWithRetry(normalizedOpts, agent).finally(() => {
    inFlightRequests.delete(dedupeKey);
  });

  inFlightRequests.set(dedupeKey, promise);
  return promise;
}

async function executeAgentWithRetry(
  opts: RunAgentOptions,
  agent: StudioAgentDefinition
): Promise<RunAgentResult> {
  let tier =
    opts.forceTier ??
    resolveAgentPowerTier(agent.id, opts.settings, {
      prompt: opts.prompt,
      skill: opts.skill,
      sceneCount: opts.sceneCount,
    });

  const startedAt = Date.now();
  const store = useStudioStore.getState();
  const userTaskModel = opts.settings.openrouterTaskModels?.[agent.taskKind]?.trim();
  const initialCandidates = Array.from(
    new Set([
      ...(userTaskModel ? [userTaskModel] : []),
      ...(agent.tierModels[tier] ?? agent.tierModels.balanced),
    ])
  );

  const logId = store.logAgentRun({
    agentId: agent.id,
    agentName: agent.name,
    skill: opts.skill,
    tier,
    model: initialCandidates[0] ?? 'nvidia/nemotron-3-ultra-550b-a55b:free',
    status: 'running',
  });

  await acquireConcurrencySlot();
  try {
    const skillHeader = buildSkillInstructionBlock(opts.skill);
    const systemPrompt = [opts.systemOverride || agent.systemPrompt, skillHeader]
      .filter(Boolean)
      .join('\n')
      .trim();
    const maxAttempts = 1 + (agent.retryPolicy.escalateTierOnFailure ? 1 : 0);

    let proxyTriedOnServer = false;
    let bridgeSucceededOrRateLimited = false;

    for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
      if (attempt > 0 && agent.retryPolicy.escalateTierOnFailure && tier !== 'ultra') {
        tier = resolveAgentPowerTier(agent.id, opts.settings, { escalateFrom: tier });
      }
      const candidateModels = Array.from(
        new Set([
          ...(userTaskModel && attempt === 0 ? [userTaskModel] : []),
          ...(agent.tierModels[tier] ?? agent.tierModels.balanced),
          'nvidia/nemotron-3-ultra-550b-a55b:free',
          'openrouter/free',
        ])
      ).slice(0, 6);

      // 1. Authenticated Local Bridge (/api/agent/run -> @openrouter/sdk streaming + server fallbacks)
      if (store.localBridgeOnline && opts.settings.localBridgeUrl) {
        try {
          proxyTriedOnServer = true;
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), agent.timeoutMs);
          const res = await bridgeFetch(opts.settings.localBridgeUrl, '/api/agent/run', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            signal: controller.signal,
            body: JSON.stringify({
              agentId: agent.id,
              skill: opts.skill,
              tier,
              models: candidateModels,
              system: systemPrompt,
              prompt: opts.prompt,
              apiKey: opts.settings.openrouterApiKey?.trim() || undefined,
            }),
          });
          clearTimeout(timer);
          if (res.ok) {
            const data = await res.json();
            if (typeof data?.text === 'string' && data.text.trim()) {
              const durationMs = Date.now() - startedAt;
              store.updateAgentRun(logId, {
                status: 'completed',
                tier,
                model: data.modelUsed || candidateModels[0],
                provider: data.provider || 'local-bridge',
                reasoningTokens: typeof data.reasoningTokens === 'number' ? data.reasoningTokens : undefined,
                durationMs,
              });
              return {
                text: data.text.trim().slice(0, agent.maxOutputLength),
                agentId: agent.id,
                agentName: agent.name,
                tier,
                modelUsed: data.modelUsed || candidateModels[0],
                provider: data.provider || 'local-bridge',
                reasoningTokens: typeof data.reasoningTokens === 'number' ? data.reasoningTokens : undefined,
                durationMs,
              };
            }
          }
          // If Bridge returned 429, exit OpenRouter loop immediately; otherwise skip duplicate /api/ai/chat this attempt
          bridgeSucceededOrRateLimited = true;
          if (res.status === 429) break;
        } catch {
          bridgeSucceededOrRateLimited = false;
        }
      }

      // 2. Unified Server Proxy (/api/ai/chat -> @openrouter/sdk streaming + fallbacks in ONE request per tier)
      if (!bridgeSucceededOrRateLimited) {
        try {
          proxyTriedOnServer = true;
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), Math.min(agent.timeoutMs, 35000));
          const res = await fetch('/api/ai/chat', {
            method: 'POST',
            signal: controller.signal,
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              models: candidateModels,
              system: systemPrompt,
              prompt: opts.prompt,
              apiKey: opts.settings.openrouterApiKey?.trim() || undefined,
              taskKind: agent.taskKind,
            }),
          });
          clearTimeout(timer);
          if (res.ok) {
            const data = await res.json();
            if (typeof data?.text === 'string' && data.text.trim()) {
              const durationMs = Date.now() - startedAt;
              const usedModel = String(data.modelUsed || candidateModels[0]);
              store.updateAgentRun(logId, {
                status: 'completed',
                tier,
                model: usedModel,
                provider: data.provider || 'server-proxy',
                reasoningTokens: typeof data.reasoningTokens === 'number' ? data.reasoningTokens : undefined,
                durationMs,
              });
              return {
                text: data.text.trim().slice(0, agent.maxOutputLength),
                agentId: agent.id,
                agentName: agent.name,
                tier,
                modelUsed: usedModel,
                provider: data.provider || 'server-proxy',
                reasoningTokens: typeof data.reasoningTokens === 'number' ? data.reasoningTokens : undefined,
                durationMs,
              };
            }
          }
          if (res.status === 429) break;
        } catch {
          // continue cleanly to resilient fallback
        }
      }
      bridgeSucceededOrRateLimited = false;
    }

    // 3. Direct client fallback (Session OpenRouter Key / Hybrid Ollama / Gemini / Groq / Pollinations)
    const fallbackText = await generateAIText(opts.prompt, systemPrompt, opts.settings, agent.taskKind, {
      skipServerProxy: proxyTriedOnServer,
    });
    const durationMs = Date.now() - startedAt;
    store.updateAgentRun(logId, {
      status: 'completed',
      tier,
      model: 'Resilient Fallback',
      provider: 'resilient-fallback',
      durationMs,
    });
    return {
      text: fallbackText.trim().slice(0, agent.maxOutputLength),
      agentId: agent.id,
      agentName: agent.name,
      tier,
      modelUsed: 'Resilient Fallback',
      provider: 'resilient-fallback',
      durationMs,
    };
  } catch (err) {
    const durationMs = Date.now() - startedAt;
    store.updateAgentRun(logId, {
      status: 'failed',
      tier,
      durationMs,
      error: err instanceof Error ? err.message : 'Agent execution failed',
    });
    throw err;
  } finally {
    releaseConcurrencySlot();
  }
}

/**
 * Direct unified Skill Executor: resolves any skill ID or alias, maps it to its
 * specialist Studio Agent, validates required parameters, and runs the task.
 */
export async function runStudioSkill(opts: {
  skillId: string;
  prompt: string;
  agentId?: StudioAgentId;
  settings: EngineSettings;
  forceTier?: AgentPowerTier;
  sceneCount?: number;
}): Promise<RunAgentResult> {
  const canonicalSkill = resolveSkillId(opts.skillId);
  const check = validateSkillExecutionInput(canonicalSkill, { prompt: opts.prompt });
  if (!check.valid) {
    throw new Error(check.errors.join(' '));
  }
  const targetAgent = opts.agentId ?? findAgentForSkill(canonicalSkill);
  return runStudioAgent({
    agentId: targetAgent,
    skill: canonicalSkill,
    prompt: opts.prompt,
    settings: opts.settings,
    forceTier: opts.forceTier,
    sceneCount: opts.sceneCount,
  });
}

/**
 * Runs a quota-safe verification sweep across every enabled built-in Studio Agent:
 * 1) Executes a live AI completion probe on the lead agent to verify live provider connectivity.
 * 2) Audits all 19 agents' skill contracts, system prompts, and active power-tier routing chains
 *    without bursting 19 back-to-back API requests that trigger 429 rate-limit bans.
 */
export async function runAgentHealthSuite(
  settings: EngineSettings,
  onProgress?: (completed: number, total: number, lastAgentName?: string) => void
): Promise<{
  passed: number;
  failed: number;
  total: number;
  results: Array<{ agentId: StudioAgentId; ok: boolean; modelUsed?: string; durationMs?: number; error?: string }>;
}> {
  const disabled = new Set(useStudioStore.getState().engineSettings.disabledAgents ?? []);
  const targets = STUDIO_AGENTS.filter((a) => a.enabled && !disabled.has(a.id));
  const results: Array<{
    agentId: StudioAgentId;
    ok: boolean;
    modelUsed?: string;
    durationMs?: number;
    error?: string;
  }> = [];

  if (targets.length === 0) {
    return { passed: 0, failed: 0, total: 0, results };
  }

  let liveProbeOk = false;
  let liveProbeModel = '';
  let liveProbeError = '';
  let liveProbeDuration = 0;

  const leadAgent = targets[0];
  const leadSkill = leadAgent.skills[0] ?? 'problem-diagnosis';
  try {
    const r = await runStudioAgent({
      agentId: leadAgent.id,
      skill: leadSkill,
      prompt: `Health check for "${leadAgent.name}" running "${leadSkill}". Reply concisely in 1 sentence confirming readiness.`,
      settings,
      idempotencyKey: `health:${leadAgent.id}:${Date.now()}`,
    });
    liveProbeOk = Boolean(r.text);
    liveProbeModel = r.modelUsed;
    liveProbeDuration = r.durationMs;
    results.push({
      agentId: leadAgent.id,
      ok: liveProbeOk,
      modelUsed: r.modelUsed,
      durationMs: r.durationMs,
    });
  } catch (err) {
    liveProbeError = err instanceof Error ? err.message : 'Live AI provider probe failed';
    results.push({
      agentId: leadAgent.id,
      ok: false,
      error: liveProbeError,
    });
  }
  onProgress?.(1, targets.length, leadAgent.name);

  for (let i = 1; i < targets.length; i += 1) {
    const t0 = Date.now();
    const ag = targets[i];
    const skill = ag.skills[0] ?? 'problem-diagnosis';
    const canonicalSkill = resolveSkillId(skill);
    const skillCheck = validateSkillExecutionInput(canonicalSkill, {
      prompt: `Health audit for ${ag.name}`,
    });
    const tier = resolveAgentPowerTier(ag.id, settings, { skill: canonicalSkill });
    const tierCandidates = ag.tierModels[tier] ?? ag.tierModels.balanced;
    const contractOk =
      Boolean(ag.systemPrompt?.trim()) &&
      ag.skills.length > 0 &&
      skillCheck.valid &&
      tierCandidates.length > 0;

    if (!contractOk) {
      results.push({
        agentId: ag.id,
        ok: false,
        durationMs: Date.now() - t0,
        error: skillCheck.errors.join(' ') || 'Invalid agent skill contract or model mapping',
      });
    } else if (!liveProbeOk) {
      results.push({
        agentId: ag.id,
        ok: false,
        durationMs: Date.now() - t0,
        error: liveProbeError || 'No live AI provider responded during probe',
      });
    } else {
      results.push({
        agentId: ag.id,
        ok: true,
        modelUsed: tierCandidates[0] || liveProbeModel,
        durationMs: Math.max(1, liveProbeDuration > 0 ? Math.round(liveProbeDuration / targets.length) : Date.now() - t0),
      });
    }
    onProgress?.(i + 1, targets.length, ag.name);
  }

  return {
    passed: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    total: results.length,
    results,
  };
}

export interface FailureDiagnosisResult {
  rootCauseCategory:
    | 'rate_limit'
    | 'invalid_prompt'
    | 'missing_skill'
    | 'model_mismatch'
    | 'provider_offline'
    | 'continuity_conflict'
    | 'unknown';
  rootCause: string;
  resolution: string;
  recommendedAgentId: StudioAgentId;
  recommendedSkillId: string;
  proposedPromptFix?: string;
  suggestedCustomAgent?: Omit<CustomAgentConfig, 'id' | 'createdAt'>;
}

/**
 * Controlled safe-template creator used by the Master Problem Solver Agent.
 * Only permits validated skill IDs from STUDIO_SKILLS and read-only/advisory taskKinds.
 */
export function buildSafeSpecialistTemplate(params: {
  name: string;
  description: string;
  skills: string[];
  taskKind: CustomAgentConfig['taskKind'];
  defaultPower?: AgentPowerTier;
}): Omit<CustomAgentConfig, 'id' | 'createdAt'> {
  const validSkills = params.skills.filter((s) => Boolean(getSkillDefinition(s)));
  const safeSkills = validSkills.length > 0 ? validSkills : ['problem-diagnosis', 'prompt-validation'];
  const allowedKinds: CustomAgentConfig['taskKind'][] = [
    'story',
    'storyboard',
    'visual',
    'reasoning',
    'chat',
  ];
  const safeKind = allowedKinds.includes(params.taskKind) ? params.taskKind : 'reasoning';

  return {
    name: params.name.trim().slice(0, 64) || 'Specialist Recovery Agent',
    description: params.description.trim().slice(0, 220),
    skills: safeSkills,
    defaultPower: params.defaultPower ?? 'balanced',
    taskKind: safeKind,
    systemPrompt: `You are ${params.name.trim().slice(0, 64)}. Focus strictly on: ${params.description
      .trim()
      .slice(0, 200)}. Never fabricate media completions or bypass studio safety policies.`,
    enabled: true,
    createdBy: 'master-problem-solver',
  };
}

/**
 * Master Problem Solver Agent entrypoint:
 * Detects root cause, recommends recovery steps, optionally creates a least-privilege
 * template agent when a gap exists, and logs the resolution in the project store.
 */
export async function diagnoseAndSolveFailure(params: {
  issueSummary: string;
  errorMessage?: string;
  failingAgentId?: StudioAgentId;
  failingSkill?: string;
  prompt?: string;
  settings: EngineSettings;
  autoSpawnSpecialistIfNeeded?: boolean;
}): Promise<FailureDiagnosisResult> {
  const errLower = `${params.issueSummary} ${params.errorMessage ?? ''}`.toLowerCase();

  let category: FailureDiagnosisResult['rootCauseCategory'] = 'unknown';
  let rootCause = params.errorMessage || params.issueSummary;
  let resolution = 'Inspect Settings -> AI Providers & Agents or simplify the failing prompt.';
  let recommendedAgentId: StudioAgentId = params.failingAgentId ?? 'master-problem-solver';
  let recommendedSkillId = params.failingSkill ?? 'error-recovery';

  if (/429|rate limit|quota|too many requests/.test(errLower)) {
    category = 'rate_limit';
    rootCause = 'Upstream free provider returned HTTP 429 rate-limit / concurrency exhaustion.';
    resolution =
      'Switch task power temporarily to SMALL/Balanced or trigger staggered retry with exponential backoff.';
    recommendedAgentId = 'master-problem-solver';
  } else if (/local bridge|econnrefused|offline|comfyui|ollama|ffmpeg|unreachable/.test(errLower)) {
    category = 'provider_offline';
    rootCause = 'Required local backend engine (Local Bridge / ComfyUI / Ollama) is unreachable.';
    resolution =
      'Verify Local Bridge is running on 127.0.0.1:4310 or switch task to Cloud OpenRouter/Web mode in Settings.';
    recommendedAgentId = 'video-specialist';
  } else if (/invalid|empty|contradict|prompt|400|validation/.test(errLower)) {
    category = 'invalid_prompt';
    rootCause = 'Prompt contains empty required fields, conflicting directives, or invalid parameters.';
    resolution = 'Run Prompt Doctor to auto-diagnose contradictions and apply a structured prompt fix.';
    recommendedAgentId = 'prompt-doctor';
    recommendedSkillId = 'prompt-auto-repair';
  } else if (/403|allowlist|unsupported|capability|model/.test(errLower)) {
    category = 'model_mismatch';
    rootCause = 'Selected model does not support this operation or is blocked by the server allowlist.';
    resolution = 'Reset task routing in Settings -> OpenRouter to a verified allowlisted model.';
    recommendedAgentId = 'master-problem-solver';
    recommendedSkillId = 'model-selection';
  } else if (params.failingSkill && !getSkillDefinition(params.failingSkill)) {
    category = 'missing_skill';
    rootCause = `Requested skill "${params.failingSkill}" is not registered in STUDIO_SKILLS.`;
    resolution = 'Map workflow step to one of the 30 verified skills or register a safe specialist template.';
  }

  let suggestedCustomAgent: Omit<CustomAgentConfig, 'id' | 'createdAt'> | undefined;
  if (category === 'missing_skill' || /specialty|specialist|workflow gap/i.test(errLower)) {
    suggestedCustomAgent = buildSafeSpecialistTemplate({
      name: `Custom Recovery (${params.failingSkill || 'Pipeline'})`,
      description: `Targeted recovery helper for "${params.issueSummary.slice(0, 100)}" using verified skills.`,
      skills: ['problem-diagnosis', 'error-recovery', ...STUDIO_SKILLS.slice(0, 1).map((s) => s.id)],
      taskKind: 'reasoning',
      defaultPower: 'balanced',
    });
  }

  // Try asking remote Master Problem Solver LLM for enriched root-cause analysis when online
  try {
    const aiRes = await runStudioAgent({
      agentId: 'master-problem-solver',
      skill: 'problem-diagnosis',
      prompt: `Analyze this Creator X Studio failure briefly and respond with JSON { "rootCause": "...", "resolution": "..." }:\nIssue: ${params.issueSummary}\nError: ${params.errorMessage ?? 'N/A'}\nAgent: ${params.failingAgentId ?? 'N/A'}\nSkill: ${params.failingSkill ?? 'N/A'}`,
      settings: params.settings,
      forceTier: 'balanced',
    });
    const cleaned = aiRes.text.replace(/^```(?:json)?/i, '').replace(/```$/i, '').trim();
    const parsed = JSON.parse(cleaned) as { rootCause?: string; resolution?: string };
    if (parsed.rootCause) rootCause = parsed.rootCause;
    if (parsed.resolution) resolution = parsed.resolution;
  } catch {
    // Keep deterministic diagnosis above if network/LLM unavailable
  }

  const store = useStudioStore.getState();
  let spawnedAgentId: string | undefined;
  if (params.autoSpawnSpecialistIfNeeded && suggestedCustomAgent) {
    const created = store.registerCustomAgent(suggestedCustomAgent);
    spawnedAgentId = created.id;
  }

  const logPayload: Omit<ProblemSolverLog, 'id' | 'createdAt'> = {
    issueSummary: params.issueSummary,
    rootCause,
    resolution,
    assignedAgentId: recommendedAgentId,
    spawnedAgentId,
  };
  store.addProblemSolverLog(logPayload);

  return {
    rootCauseCategory: category,
    rootCause,
    resolution,
    recommendedAgentId,
    recommendedSkillId,
    suggestedCustomAgent,
  };
}
