/**
 * Creator X Studio — AI Agent Workforce Registry & 42-Skill Catalogue
 * Implements the exact hierarchy, role contracts, and 42 reusable skills
 * specified in the Creator X Studio AI Agent Workforce Master Plan.
 */

export type WorkforceDepartment =
  | 'executive'
  | 'story'
  | 'image'
  | 'video'
  | 'characters'
  | 'audio'
  | 'post_qc'
  | 'shared';

export type AgentHierarchyTier =
  | 'team_head'
  | 'orchestrator'
  | 'manager'
  | 'lead'
  | 'worker'
  | 'shared';

export type AutonomyMode = 'auto-pilot' | 'guided' | 'manual';

export type SkillScope = 'project' | 'team' | 'studio' | 'private';

export type SkillLifecycleStatus = 'draft' | 'tested' | 'approved' | 'active' | 'archived';

export type SkillProviderStatus = 'ready' | 'bridge_optional' | 'config_required';

export interface WorkforceSkill {
  id: string;
  catalogueIndex: number | null; // 1..42 for the 42-tool catalogue, null for cross-department/custom
  name: string;
  department: Exclude<WorkforceDepartment, 'executive' | 'shared'>;
  description: string;
  whenToUse: string;
  whenNotToUse: string;
  version: string;
  previousVersions?: { version: string; instructions: string; savedAt: string }[];
  scope: SkillScope;
  owner: string;
  status: SkillLifecycleStatus;
  enabled: boolean;
  providerStatus: SkillProviderStatus;
  permissions: string[];
  inputSchema: string;
  outputSchema: string;
  instructions: string;
  usageCount: number;
  evalScore?: number;
  createdBy: 'catalogue' | 'agent' | 'user';
  updatedAt: string;
}

export interface WorkforceAgentProfile {
  id: string;
  name: string;
  role: string;
  tier: AgentHierarchyTier;
  department: WorkforceDepartment;
  managerId: string | null;
  mission: string;
  allowedSkills: string[];
  allowedTools: string[];
  permissionScope: string[];
  modelPolicy: string;
  fallbackPolicy: string;
  memoryScope: 'project-only' | 'team' | 'global-approved';
  budgetLimitUsd: number;
  retryLimit: number;
  version: string;
}

const NOW_ISO = '2026-12-06T00:00:00.000Z';

function makeCatalogueSkill(
  catalogueIndex: number | null,
  id: string,
  name: string,
  department: WorkforceSkill['department'],
  description: string,
  providerStatus: SkillProviderStatus = 'ready',
  permissions: string[] = ['project:read', 'artifact:create']
): WorkforceSkill {
  return {
    id,
    catalogueIndex,
    name,
    department,
    description,
    whenToUse: `Use when the brief requires ${name.toLowerCase()} deliverables.`,
    whenNotToUse: `Skip when the user explicitly excludes ${department} deliverables.`,
    version: '1.0.0',
    scope: 'studio',
    owner: `${department}_manager`,
    status: 'active',
    enabled: true,
    providerStatus,
    permissions,
    inputSchema: `{ "prompt": "string", "projectId": "string", "constraints": "object" }`,
    outputSchema: `{ "status": "ok", "artifactRefs": "string[]", "summary": "string" }`,
    instructions: `Execute ${name} following the active Project Bible, aspect ratio, and continuity constraints.`,
    usageCount: 0,
    evalScore: 96,
    createdBy: 'catalogue',
    updatedAt: NOW_ISO,
  };
}

/**
 * Exact 42-Skill Catalogue from the Master Plan (Image 14, Video 11, Story 5, Characters 7, Audio 5)
 * + Cross-Department Post-Production & QC capability (clearly marked catalogueIndex: null).
 */
export const WORKFORCE_42_SKILLS: WorkforceSkill[] = [
  // IMAGE DEPARTMENT — 14 Skills (#01–#14)
  makeCatalogueSkill(1, 'image-generator', 'Image Generator', 'image', 'Generate new visual images from structured prompts.'),
  makeCatalogueSkill(2, 'thumbnail-maker', 'Thumbnail Maker', 'image', 'Compose high-CTR YouTube and social video thumbnails.'),
  makeCatalogueSkill(3, 'background-remover', 'Background Remover', 'image', 'Isolate subjects with clean alpha mask and background removal.', 'bridge_optional'),
  makeCatalogueSkill(4, 'image-upscaler', 'Image Upscaler', 'image', 'Enhance resolution and micro-detail via Upscayl-NCNN Vulkan or crisp fallback.', 'ready'),
  makeCatalogueSkill(5, 'image-enhancer', 'Image Enhancer', 'image', 'Improve lighting, color balance, sharpness, and noise reduction.'),
  makeCatalogueSkill(6, 'background-generator', 'Background Generator', 'image', 'Generate matching scene environments and backdrops.'),
  makeCatalogueSkill(7, 'text-to-image', 'Text to Image', 'image', 'Create concept visuals and keyframes directly from text prompts.'),
  makeCatalogueSkill(8, 'image-to-image', 'Image to Image', 'image', 'Transform or create controlled variations from a reference image.'),
  makeCatalogueSkill(9, 'image-animator', 'Image Animator', 'image', 'Add subtle motion and camera animation to still frames.'),
  makeCatalogueSkill(10, 'image-editor', 'Image Editor', 'image', 'Object retouching, removal, and targeted visual edits.', 'bridge_optional'),
  makeCatalogueSkill(11, 'consistent-image-generator', 'Consistent Image Generator', 'image', 'Maintain character identity, outfit, and style consistency across frames.'),
  makeCatalogueSkill(12, 'scene-generator', 'Scene Generator', 'image', 'Design cohesive location and environment scene plates.'),
  makeCatalogueSkill(13, 'product-photography', 'Product Photography', 'image', 'Produce studio-lit commercial product shots.'),
  makeCatalogueSkill(14, 'style-transfer', 'Style Transfer', 'image', 'Transfer visual palette and aesthetic style from reference imagery.'),

  // VIDEO DEPARTMENT — 11 Skills (#15–#25)
  makeCatalogueSkill(15, 'video-generator', 'Video Generator', 'video', 'Generate motion video clips from prompts, scripts, or frames.', 'bridge_optional'),
  makeCatalogueSkill(16, 'camera-movement', 'Camera Movement', 'video', 'Apply cinematic dolly, orbit, pan, tilt, and tracking camera direction.'),
  makeCatalogueSkill(17, 'video-extender', 'Video Extender', 'video', 'Extend existing video clips seamlessly while preserving motion continuity.', 'bridge_optional'),
  makeCatalogueSkill(18, 'video-upscaler', 'Video Upscaler', 'video', 'Upscale video resolution and restore crisp motion detail.', 'bridge_optional'),
  makeCatalogueSkill(19, 'video-translator', 'Video Translator', 'video', 'Translate spoken dialogue and captions across global languages.'),
  makeCatalogueSkill(20, 'slow-motion-video', 'Slow Motion Video', 'video', 'Generate smooth slow-motion timing and optical frame interpolation.'),
  makeCatalogueSkill(21, 'video-loop', 'Video Loop', 'video', 'Create seamless looping video segments for backgrounds and reels.'),
  makeCatalogueSkill(22, 'image-to-video', 'Image to Video', 'video', 'Animate approved start/end keyframes into motion shots.', 'bridge_optional'),
  makeCatalogueSkill(23, 'text-to-video', 'Text to Video', 'video', 'Generate motion video directly from descriptive scene prompts.', 'bridge_optional'),
  makeCatalogueSkill(24, 'short-film-maker', 'Short Film Maker', 'video', 'Coordinate multi-scene short film pacing, continuity, and assembly.'),
  makeCatalogueSkill(25, 'video-style-transfer', 'Video Style Transfer', 'video', 'Apply consistent cinematic visual styling across video sequences.', 'bridge_optional'),

  // STORY DEPARTMENT — 5 Skills (#26–#30)
  makeCatalogueSkill(26, 'movie-poster-generator', 'Movie Poster Generator', 'story', 'Compose key art and theatrical poster concepts for the project.'),
  makeCatalogueSkill(27, 'screenwriting', 'Screenwriting', 'story', 'Write structured screenplays, dialogue, and beat sheets from raw ideas.'),
  makeCatalogueSkill(28, 'storyboard-generator', 'Storyboard Generator', 'story', 'Break scripts into ordered scenes, shots, framing, and durations.'),
  makeCatalogueSkill(29, 'movie-idea-generator', 'Movie Idea Generator', 'story', 'Generate premises, loglines, hooks, and creative directions.'),
  makeCatalogueSkill(30, 'screenplay-to-storyboard', 'Screenplay to Storyboard', 'story', 'Convert existing screenplay pages directly into visual shot plans.'),

  // CHARACTERS DEPARTMENT — 7 Skills (#31–#37)
  makeCatalogueSkill(31, 'influencer-generator', 'Influencer Generator', 'characters', 'Design recurring digital creator personas and visual brand guides.'),
  makeCatalogueSkill(32, 'character-creator', 'Character Creator', 'characters', 'Build character bibles with appearance, wardrobe, personality, and voice.'),
  makeCatalogueSkill(33, 'character-sheet-generator', 'Character Sheet Generator', 'characters', 'Create turnaround, expression, and pose consistency reference sheets.'),
  makeCatalogueSkill(34, 'avatar-generator', 'Avatar Generator', 'characters', 'Generate studio portraits and stylized character avatars.'),
  makeCatalogueSkill(35, 'talking-head-generator', 'Talking Head Generator', 'characters', 'Animate portrait subjects for presenter and dialogue delivery.', 'bridge_optional'),
  makeCatalogueSkill(36, 'character-video-generator', 'Character Video Generator', 'characters', 'Produce character-led action and dialogue video shots.', 'bridge_optional'),
  makeCatalogueSkill(37, 'ugc-creator', 'UGC Creator', 'characters', 'Create authentic creator-style product and social video concepts.'),

  // AUDIO DEPARTMENT — 5 Skills (#38–#42)
  makeCatalogueSkill(38, 'voiceover-generator', 'Voiceover Generator', 'audio', 'Voice casting, narration scripts, and downloadable WAV voice synthesis.'),
  makeCatalogueSkill(39, 'music-generator', 'Music Generator', 'audio', 'Compose mood-matched music beds, cues, and soundtrack stems.'),
  makeCatalogueSkill(40, 'subtitle-generator', 'Subtitle Generator', 'audio', 'Generate timed ST1 captions, translations, and SRT/burn-in subtitles.'),
  makeCatalogueSkill(41, 'sound-effects-generator', 'Sound Effects Generator', 'audio', 'Design foley, risers, ambience, and scene-synced SFX cues.'),
  makeCatalogueSkill(42, 'lip-sync', 'Lip Sync', 'audio', 'Align character mouth performance with spoken voiceover audio.', 'bridge_optional'),

  // CROSS-DEPARTMENT POST-PRODUCTION & QC (explicitly not counted in the 42-tool catalogue)
  makeCatalogueSkill(
    null,
    'post-production-qc-suite',
    'Post-Production & QC Validator',
    'post_qc',
    'Cross-department timeline assembly, continuity audit, loudness check, subtitle timing, and delivery verification.',
    'ready',
    ['project:read', 'timeline:edit', 'qc:report']
  ),
];

export const WORKFORCE_AGENTS: WorkforceAgentProfile[] = [
  // TEAM HEAD
  {
    id: 'wf_director',
    name: 'Studio Director',
    role: 'Executive Producer (Team Head)',
    tier: 'team_head',
    department: 'executive',
    managerId: null,
    mission:
      'Convert raw user intent into a clear production objective, select only required departments, enforce budget & autonomy policy, and oversee final delivery.',
    allowedSkills: ['movie-idea-generator', 'short-film-maker', 'post-production-qc-suite'],
    allowedTools: ['plan:create', 'manager:assign', 'approval:request'],
    permissionScope: ['project:read', 'plan:write', 'approval:request'],
    modelPolicy: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    fallbackPolicy: 'google/gemma-4-31b-it:free',
    memoryScope: 'project-only',
    budgetLimitUsd: 10,
    retryLimit: 2,
    version: '2.0.0',
  },
  // PRODUCTION MANAGER / ORCHESTRATOR
  {
    id: 'wf_orchestrator',
    name: 'Project Orchestrator',
    role: 'Production Manager',
    tier: 'orchestrator',
    department: 'executive',
    managerId: 'wf_director',
    mission:
      'Own the dependency-aware task graph, parallel scheduling, bounded retries, idempotency, pause/resume durability, and cross-team handoffs.',
    allowedSkills: ['post-production-qc-suite'],
    allowedTools: ['queue:dispatch', 'handoff:route', 'state:checkpoint'],
    permissionScope: ['project:read', 'task:schedule', 'message:send'],
    modelPolicy: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    fallbackPolicy: 'openrouter/free',
    memoryScope: 'project-only',
    budgetLimitUsd: 5,
    retryLimit: 3,
    version: '2.0.0',
  },
  // 6 DEPARTMENT MANAGERS
  {
    id: 'wf_mgr_story',
    name: 'Story & Pre-Prod Manager',
    role: 'Department Manager',
    tier: 'manager',
    department: 'story',
    managerId: 'wf_director',
    mission: 'Lead premise refinement, screenplay writing, scene breakdown, and storyboard shot planning.',
    allowedSkills: [
      'movie-idea-generator',
      'screenwriting',
      'storyboard-generator',
      'screenplay-to-storyboard',
      'movie-poster-generator',
    ],
    allowedTools: ['story:write', 'storyboard:write'],
    permissionScope: ['project:read', 'story:write', 'artifact:create'],
    modelPolicy: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    fallbackPolicy: 'google/gemma-4-31b-it:free',
    memoryScope: 'project-only',
    budgetLimitUsd: 3,
    retryLimit: 2,
    version: '2.0.0',
  },
  {
    id: 'wf_mgr_character',
    name: 'Character & Cast Manager',
    role: 'Department Manager',
    tier: 'manager',
    department: 'characters',
    managerId: 'wf_director',
    mission: 'Own character bible consistency, wardrobe, turnaround reference sheets, avatars, and UGC personas.',
    allowedSkills: [
      'character-creator',
      'character-sheet-generator',
      'avatar-generator',
      'influencer-generator',
      'talking-head-generator',
      'character-video-generator',
      'ugc-creator',
    ],
    allowedTools: ['character:write', 'image:generate'],
    permissionScope: ['project:read', 'character:write', 'artifact:create'],
    modelPolicy: 'nvidia/nemotron-3.5-super-vl:free',
    fallbackPolicy: 'google/gemma-4-31b-it:free',
    memoryScope: 'project-only',
    budgetLimitUsd: 4,
    retryLimit: 2,
    version: '2.0.0',
  },
  {
    id: 'wf_mgr_image',
    name: 'Image & Art Manager',
    role: 'Department Manager',
    tier: 'manager',
    department: 'image',
    managerId: 'wf_director',
    mission: 'Direct keyframes, scene plates, consistent image generation, Upscayl 4x enhancement, and thumbnails.',
    allowedSkills: [
      'image-generator',
      'text-to-image',
      'image-to-image',
      'consistent-image-generator',
      'scene-generator',
      'image-upscaler',
      'image-enhancer',
      'thumbnail-maker',
      'background-generator',
      'background-remover',
      'image-animator',
      'image-editor',
      'product-photography',
      'style-transfer',
    ],
    allowedTools: ['image:generate', 'upscayl:run'],
    permissionScope: ['project:read', 'image:write', 'artifact:create'],
    modelPolicy: 'nvidia/nemotron-3.5-super-vl:free',
    fallbackPolicy: 'google/gemma-4-26b-a4b-it:free',
    memoryScope: 'project-only',
    budgetLimitUsd: 5,
    retryLimit: 2,
    version: '2.0.0',
  },
  {
    id: 'wf_mgr_video',
    name: 'Video & Motion Manager',
    role: 'Department Manager',
    tier: 'manager',
    department: 'video',
    managerId: 'wf_director',
    mission: 'Direct image-to-video motion, camera movement, extensions, loops, slow motion, and short film pacing.',
    allowedSkills: [
      'video-generator',
      'image-to-video',
      'text-to-video',
      'camera-movement',
      'video-extender',
      'video-upscaler',
      'video-translator',
      'slow-motion-video',
      'video-loop',
      'short-film-maker',
      'video-style-transfer',
    ],
    allowedTools: ['video:generate', 'timeline:edit'],
    permissionScope: ['project:read', 'video:write', 'artifact:create'],
    modelPolicy: 'nvidia/nemotron-3.5-super-vl:free',
    fallbackPolicy: 'openrouter/free',
    memoryScope: 'project-only',
    budgetLimitUsd: 6,
    retryLimit: 2,
    version: '2.0.0',
  },
  {
    id: 'wf_mgr_audio',
    name: 'Audio & Voice Manager',
    role: 'Department Manager',
    tier: 'manager',
    department: 'audio',
    managerId: 'wf_director',
    mission: 'Produce voiceover narration, music score, SFX cues, timed ST1 subtitles, and lip-sync alignment.',
    allowedSkills: [
      'voiceover-generator',
      'music-generator',
      'sound-effects-generator',
      'subtitle-generator',
      'lip-sync',
    ],
    allowedTools: ['audio:tts', 'audio:synth', 'subtitles:write'],
    permissionScope: ['project:read', 'audio:write', 'artifact:create'],
    modelPolicy: 'google/gemma-4-31b-it:free',
    fallbackPolicy: 'openrouter/free',
    memoryScope: 'project-only',
    budgetLimitUsd: 3,
    retryLimit: 2,
    version: '2.0.0',
  },
  {
    id: 'wf_mgr_post_qc',
    name: 'Post-Production & QC Manager',
    role: 'Department Manager',
    tier: 'manager',
    department: 'post_qc',
    managerId: 'wf_director',
    mission: 'Assemble timeline edits, audit continuity, audio loudness, subtitle timing, and prepare final delivery.',
    allowedSkills: ['post-production-qc-suite', 'subtitle-generator', 'short-film-maker'],
    allowedTools: ['qc:validate', 'timeline:edit', 'export:package'],
    permissionScope: ['project:read', 'qc:report', 'export:prepare'],
    modelPolicy: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    fallbackPolicy: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    memoryScope: 'project-only',
    budgetLimitUsd: 2,
    retryLimit: 2,
    version: '2.0.0',
  },
  // 6 SHARED SPECIALISTS
  {
    id: 'wf_shared_research',
    name: 'Creative Research Agent',
    role: 'Shared Specialist',
    tier: 'shared',
    department: 'shared',
    managerId: 'wf_orchestrator',
    mission: 'Audience/platform context, visual references, and factual brief grounding.',
    allowedSkills: ['movie-idea-generator'],
    allowedTools: ['brief:analyze'],
    permissionScope: ['project:read'],
    modelPolicy: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    fallbackPolicy: 'openrouter/free',
    memoryScope: 'team',
    budgetLimitUsd: 1.5,
    retryLimit: 2,
    version: '2.0.0',
  },
  {
    id: 'wf_shared_router',
    name: 'Prompt & Model Router',
    role: 'Shared Specialist',
    tier: 'shared',
    department: 'shared',
    managerId: 'wf_orchestrator',
    mission: 'Select optimal model/provider and repair prompt contradictions before generation.',
    allowedSkills: ['text-to-image', 'consistent-image-generator'],
    allowedTools: ['prompt:validate', 'model:route'],
    permissionScope: ['project:read'],
    modelPolicy: 'google/gemma-4-31b-it:free',
    fallbackPolicy: 'openrouter/free',
    memoryScope: 'global-approved',
    budgetLimitUsd: 1,
    retryLimit: 2,
    version: '2.0.0',
  },
  {
    id: 'wf_shared_skill_arch',
    name: 'Skill Architect Agent',
    role: 'Shared Specialist',
    tier: 'shared',
    department: 'shared',
    managerId: 'wf_director',
    mission: 'Detect skill gaps, draft versioned skill packages, run sandbox evaluations, and submit for approval.',
    allowedSkills: ['post-production-qc-suite'],
    allowedTools: ['skill:draft', 'skill:eval'],
    permissionScope: ['skill:draft', 'skill:test'],
    modelPolicy: 'nvidia/nemotron-3-ultra-550b-a55b:free',
    fallbackPolicy: 'google/gemma-4-31b-it:free',
    memoryScope: 'global-approved',
    budgetLimitUsd: 2,
    retryLimit: 2,
    version: '2.0.0',
  },
  {
    id: 'wf_shared_librarian',
    name: 'Asset Librarian Agent',
    role: 'Shared Specialist',
    tier: 'shared',
    department: 'shared',
    managerId: 'wf_orchestrator',
    mission: 'Maintain the versioned Project Bible, approved references, and provenance metadata.',
    allowedSkills: ['consistent-image-generator'],
    allowedTools: ['artifact:register', 'bible:version'],
    permissionScope: ['project:read', 'artifact:tag'],
    modelPolicy: 'google/gemma-4-26b-a4b-it:free',
    fallbackPolicy: 'openrouter/free',
    memoryScope: 'project-only',
    budgetLimitUsd: 1,
    retryLimit: 2,
    version: '2.0.0',
  },
  {
    id: 'wf_shared_qa',
    name: 'QA & Safety Agent',
    role: 'Shared Specialist',
    tier: 'shared',
    department: 'shared',
    managerId: 'wf_director',
    mission: 'Enforce least-privilege permissions, prompt-injection defense, and output quality rubrics.',
    allowedSkills: ['post-production-qc-suite'],
    allowedTools: ['qa:audit', 'policy:check'],
    permissionScope: ['project:read', 'audit:write'],
    modelPolicy: 'nvidia/nemotron-3-nano-omni-30b-a3b-reasoning:free',
    fallbackPolicy: 'google/gemma-4-31b-it:free',
    memoryScope: 'global-approved',
    budgetLimitUsd: 1.5,
    retryLimit: 2,
    version: '2.0.0',
  },
  {
    id: 'wf_shared_finops',
    name: 'FinOps Agent',
    role: 'Shared Specialist',
    tier: 'shared',
    department: 'shared',
    managerId: 'wf_director',
    mission: 'Track token & media spend, enforce per-run/project budget caps, and prevent retry waste.',
    allowedSkills: ['post-production-qc-suite'],
    allowedTools: ['budget:check', 'cost:record'],
    permissionScope: ['project:read', 'budget:guard'],
    modelPolicy: 'google/gemma-4-26b-a4b-it:free',
    fallbackPolicy: 'openrouter/free',
    memoryScope: 'project-only',
    budgetLimitUsd: 0.5,
    retryLimit: 1,
    version: '2.0.0',
  },
];

/**
 * Evaluates a proposed custom skill package inside a strict, read-only sandbox rubric.
 * Rejects dangerous permissions (unrestricted shell, secret access, auto-escalation to Team Head).
 */
export function evaluateSkillProposalInSandbox(proposal: {
  name: string;
  description: string;
  instructions: string;
  permissions: string[];
  inputSchema: string;
  outputSchema: string;
}): {
  passed: boolean;
  score: number;
  requiresExplicitApproval: boolean;
  issues: string[];
} {
  const issues: string[] = [];
  let score = 100;

  if (!proposal.name.trim() || proposal.name.trim().length < 3) {
    issues.push('Skill name must be at least 3 characters.');
    score -= 25;
  }
  if (!proposal.instructions.trim() || proposal.instructions.trim().length < 20) {
    issues.push('Workflow instructions must be at least 20 characters.');
    score -= 25;
  }

  const forbidden = /(rm\s+-rf|shell:exec|secret:read|api_key|promote:team_head|eval\()/i;
  const combined = `${proposal.instructions} ${proposal.permissions.join(' ')}`;
  if (forbidden.test(combined)) {
    issues.push('Blocked by Safety Policy: restricted shell, secret access, or privilege escalation detected.');
    score -= 60;
  }

  const elevatedPerms = proposal.permissions.filter((p) =>
    /external|network|code:exec|publish|delete/i.test(p)
  );
  const requiresExplicitApproval = elevatedPerms.length > 0;

  return {
    passed: issues.length === 0 && score >= 70,
    score: Math.max(0, score),
    requiresExplicitApproval,
    issues,
  };
}
