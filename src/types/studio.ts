export type StudioPageId =
/** ID for the video production studio pages/sections. */
| 'brainstorm'
/** Pre-production idea generation page. */
| 'storyboard'
/** Character design and development page. */
| 'characters'
/** Image generation gallery page. */
| 'images'
/** AI video generation page. */
| 'video'
/** Non-linear editing workspace. */
| 'edit'
/** Color grading studio. */
| 'color'
/** Audio mixing and sound design page. */
| 'audio'
/** Final review and delivery page. */
| 'deliver';

/**
 * Defines the computational execution mode for the studio.
 * - web-free: Cloud-only execution without local GPU usage
 * - local: Uses local GPU/TPU resources when available
 * - hybrid: Dynamic routing between cloud and local resources
 */
export type EngineMode = 'web-free' | 'local' | 'hybrid';

/**
 * Represents stages in the pre-production phase of video creation.
 * These stages must be completed before moving to production and post-production.
 */
export type PreProdStageId = 'brainstorm' | 'storyboard' | 'characters' | 'images' | 'video';

/**
 * Defines the computational power tier for agents.
 * - eco: Basic performance with limited resources
 * - balanced: Standard performance for most tasks
 * - ultra: Maximum performance for complex operations
 */
export type AgentPowerTier = 'eco' | 'balanced' | 'ultra';

/**
 * Represents the lifecycle state of a production stage.
 * States flow naturally through the production pipeline with optional human review points.
 */
export type StageLifecycleState =
/** Locked: User cannot proceed until unlocked */
| 'LOCKED'
/** Ready to start or receive content */
| 'READY'
/** Queued for processing by agents */
| 'QUEUED'
/** Currently being generated/processed */
| 'GENERATING'
/** Validating quality and correctness */
| 'VALIDATING'
/** Blocked due to errors or missing dependencies */
| 'BLOCKED'
/** Needs human review before proceeding */
| 'NEEDS_REVIEW'
/** Ready for approval/sign-off */
| 'READY_FOR_APPROVAL'
/** Approved and can proceed */
| 'APPROVED'
/** Rejected - needs fixes */
| 'REJECTED'
/** Failed due to error */
| 'FAILED';

/**
 * Color-coded status indicators for pipeline health.
 * - RED: Critical issues, blockers present
 * - AMBER: Warnings, potential issues
 * - GREEN: Operating normally
 * - APPROVED: Explicitly approved by workflow (highest success state)
 */
export type SignalColor = 'RED' | 'AMBER' | 'GREEN' | 'APPROVED';

/**
 * Signal color constants for readability.
 */
export const SIGNAL_COLORS = {
  RED: 'RED',
  AMBER: 'AMBER',
  GREEN: 'GREEN',
  APPROVED: 'APPROVED',
} as const;

/**
 * Built-in studio agents with specific roles in the production pipeline.
 * Each agent handles distinct AI-assisted tasks from creative direction to quality assurance.
 */
export type BuiltinStudioAgentId =
/** Overseeing creative vision, setting tone and style */
| 'master-creative-director'
/** Defining story structure and narrative arc */
| 'story-architect'
/** Writing scripts and dialogues */
| 'screenplay-writer'
/** Directing shot composition and camera work */
| 'director-shot'
/** Designing character appearances and personalities */
| 'character-designer'
/** Establishing voice profiles and characteristics */
| 'voice-identity-director'
/** Generating visual prompt text for AI image models */
| 'visual-prompt'
/** Inspecting and validating image quality */
| 'image-quality-inspector'
/** Producing motion graphics and background audio */
| 'motion-audio'
/** Creating and editing video clips */
| 'video-specialist'
/** Recording and processing voiceover content */
| 'voiceover-specialist'
/** Composing original music tracks */
| 'music-composer'
/** Designing SFX and ambient soundscapes */
| 'sfx-designer'
/** Ensuring visual continuity across shots/scenes */
| 'av-continuity-inspector'
/** Improving and validating prompt quality */
| 'prompt-doctor'
/** Organizing project assets and metadata */
| 'project-organizer'
/** Running automated QA checks */
| 'production-qa'
/** Resolving blockers and complex issues */
| 'master-problem-solver'
/** Providing quick suggestions and assists */
| 'quick-assist';

/** Union of built-in agent IDs with custom agents. */
export type StudioAgentId = BuiltinStudioAgentId | `custom-${string}`;

/**
 * Record of approval/rejection for a single stage in the production pipeline.
 * Used to track which stages have been reviewed and can proceed, or need fixes.
 */
export interface StageApprovalRecord {
  /** Whether this record represents an approved state */
  approved: boolean;

  /** The current status value (approved, rejected, stale). May be omitted for historical records. */
  status?: 'approved' | 'rejected' | 'stale';

  /** Timestamp when approval was given/rejected. Omitted for historical or pending records. */
  approvedAt?: string;

  /** Snapshot of the content version when this approval record was created. */
  versionSnapshot?: string;

  /** Flag for stale approvals that may need re-approval */
  stale?: boolean;

  /** Reason why approval is considered stale. Omitted if not stale. */
  staleReason?: string;

  /** Optional note from the reviewer explaining their decision. */
  note?: string;

  /** IDs of items affected by this approval/rejection decision. */
  affectedItemIds?: string[];
}

/**
 * Represents a warning or error detected during production validation.
 * Severity levels range from critical (must fix) to info (general guidance).
 */
export interface ProductionWarning {
  /** Unique identifier for this warning/error */
  id: string;

  /** One of: 'critical' (must fix), 'warning' (should address), 'info' (general note) */
  severity: 'critical' | 'warning' | 'info';

  /** The project this warning is associated with */
  projectId: string;

  /** The stage where the issue was detected, if applicable */
  stageId: PreProdStageId;

  /** Scene identifier, if the issue is scene-specific */
  sceneId?: string;

  /** Asset identifier, if the issue is asset-specific */
  assetId?: string;

  /** Human-readable title for the warning */
  title: string;

  /** Detailed description of the issue */
  description: string;

  /** Suggested reason why this occurred (if known) */
  possibleCause: string;

  /** Recommended steps to resolve the issue */
  recommendedAction: string;

  /** Which page should be targeted for resolution, if known */
  targetPage?: StudioPageId;

  /** Current status of the warning */
  status: 'open' | 'resolved' | 'ignored';
}

/**
 * Report containing validation results for a production stage.
 * Includes lifecycle state, quality score, and lists of any blockers or warnings.
 */
export interface StageValidationReport {
  /** ID of the validated stage */
  stageId: PreProdStageId;

  /** Current lifecycle state from StageLifecycleState union */
  state: StageLifecycleState;

  /** Signal color indicator (see SignalColor type) */
  signal: SignalColor;

  /** Quality score between 0 and 1 (1 being perfect) */
  score: number;

  /** Critical blockers that prevent progression */
  blockers: ProductionWarning[];

  /** Non-blocking warnings or info messages */
  warnings: ProductionWarning[];

  /** List of checks that passed without issues */
  passedChecks: string[];

  /** Timestamp when validation was completed */
  evaluatedAt: string;
}

/**
 * Record tracking when an optional audio/visual asset was skipped from generation.
 * Used for assets that can be omitted or added later (music, SFX, voiceover, end frames).
 */
export interface OptionalAssetSkipRecord {
  /** Type of asset being skipped (voiceover, music, sfx, or video end frame) */
  assetKind: 'voiceover' | 'music' | 'sfx' | 'endFrame';

  /** Whether this optional asset was actually skipped */
  skipped: boolean;

  /** Reason for skipping the asset (e.g., user choice, budget constraint, etc.) */
  reason: string;

  /** Timestamp when the skip decision was recorded */
  updatedAt: string;
}

/**
 * Configuration for a custom studio agent that extends built-in functionality.
 * Custom agents are created by the master problem solver or advanced users.
 */
export interface CustomAgentConfig {
  /** Unique identifier for the custom agent (must start with 'custom-') */
  id: `custom-${string}`;

  /** Display name of the custom agent */
  name: string;

  /** Description of what this custom agent does */
  description: string;

  /** List of task capabilities/skills this agent possesses */
  skills: string[];

  /** Default computational tier to use (eco, balanced, or ultra) */
  defaultPower: AgentPowerTier;

  /** Primary category of tasks this agent handles */
  taskKind: 'story' | 'storyboard' | 'visual' | 'reasoning' | 'chat';

  /** System prompt that defines the agent's behavior and style */
  systemPrompt: string;

  /** Whether this custom agent is currently active/enabled */
  enabled: boolean;

  /** Who created this custom agent (either master-problem-solver admin or regular user) */
  createdBy: 'master-problem-solver' | 'user';

  /** Unix timestamp when this custom agent was created */
  createdAt: string;
}

/**
 * Log entry for an issue resolved by the master problem solver agent.
 * Tracks problems, root causes, resolution steps, and which agents handled them.
 */
export interface ProblemSolverLog {
  /** Unique identifier for this problem-solving session */
  id: string;

  /** Brief summary of the issue that was detected */
  issueSummary: string;

  /** Analysis of why this issue occurred (root cause) */
  rootCause: string;

  /** Steps taken to resolve the issue */
  resolution: string;

  /** ID of the agent that handled this problem (see StudioAgentId) */
  assignedAgentId: StudioAgentId;

  /** ID of any additional agent spawned to help with resolution, if applicable */
  spawnedAgentId?: string;

  /** Unix timestamp when this issue was logged for resolution */
  createdAt: string;
}

/**
 * Represents a single version/item in an audio asset collection.
 * Contains metadata about AI-generated or uploaded audio content.
 */
export interface AudioVersionItem {
  /** Unique identifier for this audio version/variation */
  id: string;

  /** URL to the audio file (if hosted externally) */
  url?: string;

  /** Media provider asset ID (if applicable) */
  mediaId?: string;

  /** Prompt or text that generated/transcribed this audio content */
  promptOrText: string;

  /** Name of the AI model used for generation */
  model: string;

  /** Duration of the audio in seconds */
  durationSec: number;

  /** Unix timestamp when this audio version was created */
  createdAt: string;

  /** Whether human or automated review approved this version (optional) */
  approved?: boolean;
}

/**
 * Log entry tracking an agent's execution run.
 * Records performance metrics, status, and any errors encountered.
 */
export interface AgentRunLog {
  /** Unique identifier for this agent run */
  id: string;

  /** ID of the agent that executed (see StudioAgentId) */
  agentId: StudioAgentId;

  /** Display name of the executing agent */
  agentName: string;

  /** Skill or task performed during this run */
  skill: string;

  /** Computational tier used (eco, balanced, ultra) */
  tier: AgentPowerTier;

  /** Name of the AI model that powered this execution */
  model: string;

  /** Cloud provider used, if not local execution */
  provider?: string;

  /** Number of tokens consumed for reasoning, if applicable */
  reasoningTokens?: number;

  /** Current status of the agent run */
  status: 'running' | 'completed' | 'failed';

  /** Duration in milliseconds (populated on completion or failure) */
  durationMs?: number;

  /** Unix timestamp when this agent run started */
  createdAt: string;

  /** Error message if the run failed, omitted on success */
  error?: string;
}

/**
 * Juggernaut's visual classification tags for video clips. Clips receive a single color to rapidly organize and categorize content during edit assembly (e.g., B-roll, performance, interview).
 */
export type ClipColorTag = 
  /** Default: standard B-roll or ambient shots with no special tag */
  'default' | 
  /** Cyan: primary action or hero sequences */
  'cyan' | 
  /** Emerald: lush environment or nature footage */
  'emerald' | 
  /** Amber: transitional or atmospheric filler material */
  'amber' | 
  /** Rose: interview, testimonial, or character close-up shots */
  'rose' | 
  /** Violet: stylized or artistic experimental content */
  'violet';

/** Chat message from the agent system, user, or workflow automation. The `content` field may contain plain text, markdown, embedded media references, or structured payloads for action events. */
export interface ChatMessage {
  /** Unique identifier for this chat message instance */
  id: string;
  /** Role defining who sent this message (user input or agent/System response) */
  role: 'user' | 'assistant' | 'system';
  /** Message body, may include text, markdown, or structured operation payloads */
  content: string;
  /** ISO timestamp when message was created in the conversation */
  timestamp: string;
  /** Optional action triggered by this message (e.g., storyboard generation that linked back to the prompt). */
  linkedAction?: 'generated-storyboard' | 'generated-characters' | 'prompt-pack';
}

/** Turnaround views of a character model from different camera angles for quick visual comparison and selection. */
export interface CharacterTurnaround {
  /** Frontal view image URL (primary pose) */
  fullBody?: string;
  /** Internal media catalog ID for the full-body frontal view */
  fullBodyMediaId?: string;
  /* Front-facing view (slight angle, not head-on) */
  front?: string;
  /** Media catalog reference for front-facing view */
  frontMediaId?: string;
  /* Profile/side view image showing lateral silhouette */
  side?: string;
  /* Camera reference ID for the side perspective */
  sideMediaId?: string;
  /* Three-quarter view (approx. 45 degrees from frontal) */
  threeQuarter?: string;
  /** Media catalog reference for three-quarter view */
  threeQuarterMediaId?: string;
  /* Back-facing view image showing character's rear profile */
  back?: string;
  /** Media catalog reference for back view */
  backMediaId?: string;
  /* Close-up facial expressions (smile, frown, shocked) */
  expressions?: string;
  /** Media catalog reference for expression shots */
  expressionsMediaId?: string;
}

/** Lock configuration for preserving character generation parameters during variations (e.g., keep face but change hair). */
export interface CharacterTraitLocks {
  /** Whether the character's facial features remain fixed across generations */
  faceLock: boolean;
  /** Whether hairstyle stays consistent when regenerating */
  hairLock: boolean;
  /** Wardrobe selection preserved or regenerated each time */
  wardrobeLock: boolean;
  /** Color palette (e.g. monochrome, pastel) locked during variations */
  paletteLock: boolean;
  /** Body proportions (height/build ratio) fixed or variable */
  proportionLock: boolean;
  /* Whether accessories remain the same when regenerating character */
  accessoriesLock: boolean;
  /** Overall facial feature shape and identity consistency flag */
  featureLock: boolean;
}

/** A specific version of a character's reference image used in their generation pipeline. Each view (full body, face, etc.) has its own version tracking. */
export interface CharacterReferenceVersionItem {
  /** Unique identifier for this version instance */
  id: string;
  /* Slot corresponding to turnaround position or primary ref slot */
  slot: 'primary' | 'fullBody' | 'front' | 'side' | 'threeQuarter' | 'back' | 'expressions';
  /** Image URL (publicly accessible) for this version */
  url?: string;
  /** Internal media catalog reference ID for asset management */
  mediaId?: string;
  /* Prompt used to generate this specific reference variation */
  prompt: string;
  seed: number;
  model: string;
  createdAt: string;
  approved?: boolean;
  source?: 'generated' | 'uploaded' | 'upscaled';
}

/** Alternative clothing and styling options for a character, linked to specific scenes where they appear. */
/** Alternative clothing and styling options for a character, linked to specific scenes where they appear. */
export interface CharacterOutfitVariant {
  /** Unique identifier for this outfit variant */
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  mediaId?: string;
  sceneIds?: string[];
  colorsAndMaterials?: string;
  accessories?: string;
}

/** Complete character profile including visual attributes, personality, voice style, and reference materials. Supports versioning through look snapshots for identity continuity across production changes. */
export interface CharacterProfile {
  /** Unique identifier for this character profile instance */
  id: string;
  name: string;
  role: string;
  age: string;
  appearance: string;
  outfit: string;
  personality: string;
  voiceStyle: string;
  visualPrompt: string;
  seed: number;
  referenceImageUrl?: string;
  referenceMediaId?: string;
  upscaledImageUrl?: string;
  upscaledMediaId?: string;
  turnaround?: CharacterTurnaround;
  referenceVersions?: CharacterReferenceVersionItem[];
  /** Lock level determines flexibility of regenerating character features */
  lockLevel?: 'unlocked' | 'soft' | 'hard';
  traitLocks?: CharacterTraitLocks;
  continuityRules?: string;
  facialTraits?: string;
  hairstyle?: string;
  skinTone?: string;
  bodyProportions?: string;
  expressionGuidelines?: string;
  approvalStatus?: 'draft' | 'approved';
  outfitVariants?: CharacterOutfitVariant[];
  stale?: boolean;
  staleReason?: string;
  /* Look/identity version (CHAR-01 v1 -> v2). Bumped whenever identity fields change. */
  version?: number;
  /** Immutable snapshots of previous looks so any page can pin or roll back to them. */
  lookHistory?: CharacterLookSnapshot[];
  updatedAt: string;
}

/** Immutabe snapshot capturing a specific look/identity state for later reference or rollback when appearance fields change. */
export interface CharacterLookSnapshot {
  version: number;
  appearance: string;
  outfit: string;
  visualPrompt: string;
  facialTraits?: string;
  hairstyle?: string;
  referenceImageUrl?: string;
  referenceMediaId?: string;
  createdAt: string;
}

/** Correction report identifying detected errors, suggested improvements, and ambiguities in an idea or prompt. */
export interface IdeaCorrectionReport {
  /** List of corrections or issues automatically detected */
  detectedCorrections: string[];
  /* Suggested improvements to prompt or idea */
  suggestedImprovements: string[];
  /* Ambiguous phrases or terms that need clarification */
  ambiguities: string[];
}

/** Character requirements extracted from a production blueprint, defining the role, appearance summary, and scene needs. */
export interface BlueprintCharacterRequirement {
  id: string;
  name: string;
  role: string;
  age: string;
  appearanceSummary: string;
  physicalCharacteristics: string;
  personality: string;
  wardrobeSummary: string;
  voiceDirection: string;
  sceneIds: string[];
}

/** Production plan for individual shots within a scene. Defines camera angles, character blocking, dialogue timing, and transition details for each shot in the sequence. */
export interface BlueprintShotPlan {
  id: string;
  scenePlanId: string;
  shotOrder: number;
  shotType: string;
  cameraAngle: string;
  lens: string;
  focalPerspective: string;
  cameraMovement: string;
  characterBlocking: string;
  subjectAction: string;
  composition: string;
  durationSec: number;
  transition: SceneItem['transition'];
  plannedCutType: 'Hard Cut' | 'Match Cut' | 'J-Cut / L-Cut' | 'Dissolve' | 'Smash Cut';
  dialogue: string;
  voiceoverCue: string;
  musicCue: string;
  sfxCue: string;
  visualContinuityRefs: string[];
  characterIds: string[];
  visualPrompt?: string;
  shotCode?: string;
  framingSize?: string;
  continuityRequirements?: string;
  coverageStatus?: 'planned' | 'covered' | 'missing';
  priority?: 'essential' | 'coverage' | 'insert';
}

export interface BlueprintScenePlan {
  id: string;
  order: number;
  title: string;
  narrativePurpose: string;
  description: string;
  location: string;
  timeOfDay: string;
  durationSec: number;
  requiredCharacterIds: string[];
  environment: string;
  props: string[];
  lighting: string;
  narrativeBeat: string;
  continuityRequirements: string;
  transition: SceneItem['transition'];
  shotIds: string[];
}

export interface BlueprintEnvironmentPlan {
  id: string;
  name: string;
  description: string;
  stylingDetails: string;
  backgroundDetails: string;
  environmentalObjects: string[];
  foregroundMidBackground: string;
  lightingSetup: string;
  timeOfDay: string;
  sceneIds: string[];
}

export type BlueprintSectionKey =
  | 'overview'
  | 'refinedIdea'
  | 'story'
  | 'creativeDirection'
  | 'scenePlans'
  | 'shotPlans'
  | 'characterRequirements'
  | 'environmentPlan'
  | 'wardrobeDirection'
  | 'audioPlan'
  | 'technicalSettings'
  | 'productionNotes';

export interface ProductionBlueprint {
  id: string;
  version: number;
  label: string;
  createdAt: string;
  updatedAt: string;
  originalIdea: string;
  refinedIdea: string;
  refinedMode: 'original-kept' | 'refined' | 'manual';
  languageDetected: string;
  corrections: IdeaCorrectionReport;
  assumptions: string[];
  overview: {
    title: string;
    logline: string;
    genre: string;
    subgenre: string;
    coreMessage: string;
  };
  creativeDirection: {
    tone: string;
    narrativeStructure: NonNullable<CreativeBrief['narrativeStructure']>;
    visualStyle: string;
    cinematicRefs: string;
    colorMood: string;
    aspectRatio: StudioProject['aspectRatio'];
    targetDurationSec: number;
    audience: string;
    platform: string;
    language: string;
  };
  story: {
    completeStory: string;
    screenplay: string;
    dialogueSummary: string;
    narrationPlan: string;
  };
  characterRequirements: BlueprintCharacterRequirement[];
  scenePlans: BlueprintScenePlan[];
  shotPlans: BlueprintShotPlan[];
  environmentPlan: BlueprintEnvironmentPlan[];
  wardrobeDirection: {
    overview: string;
    continuityRules: string;
  };
  audioPlan: {
    voiceDirection: string;
    musicDirection: string;
    soundEffectDirection: string;
    dialoguePacing: string;
  };
  technicalSettings: {
    aspectRatio: StudioProject['aspectRatio'];
    fps: StudioProject['fps'];
    resolution: string;
    pacingNotes: string;
    expectedEditorialCuts: number;
    totalRuntimeSec: number;
    shotDurationSumSec: number;
  };
  productionNotes: {
    complexity: 'Low' | 'Moderate' | 'High Cinema';
    productionRisks: string[];
    continuityNotes: string[];
  };
  approvalMetadata: {
    status: 'draft' | 'approved' | 'stale';
    approvedAt?: string;
    approvedVersion?: number;
    staleFields?: string[];
    dependentImpacts?: string[];
  };
}

/** Appearance appearance specification for a scene shot in production. Links character state to a specific shot */
export interface SceneAppearancePlan {
  /** Unique identifier for this appearance plan instance */
  id: string;
  /** Parent scene identifier to maintain linkage */
  sceneId: string;
  /** Optional shot identifier for finer-grained control */
  shotId?: string;
  /** Character entity applying this appearance */
  characterId: string;
  /** Text description of the outfit/clothes being worn */
  outfit: string;
  /** Materials, textures, and fabric descriptions (e.g., 'silk gown with gold embroidery') */
  clothingColorsAndMaterials: string;
  /** Accessories like jewelry, weapons, or wearable items */
  accessories: string;
  /** Current state of hair */
  hairState: string;
  /** Makeup details including face paint, lipstick, etc. */
  makeupDetails: string;
  /** Weather effects (rain-slicked) or character damage states (bruised) */
  weatherOrDamageState: string;
  /** Emotional facial expression and mood conveyed */
  emotionalExpression: string;
  /** Character body posture/stance */
  bodyPosture: string;
  /** Props the character is holding or interacting with */
  props: string;
  /** Where in the shot frame the character appears */
  characterPosition: string;
  /** How the character interacts with their environment */
  environmentInteraction: string;
  /** Notes for carry-over continuity between shots */
  continuityCarryOverNote?: string;
  /** URL preview of this appearance */
  previewUrl?: string;
  /** Media ID for preview image if stored separately */
  previewMediaId?: string;
  /** Current approval status in production pipeline */
  approvalStatus?: 'draft' | 'approved';
  /** Flag to indicate the scene item is outdated and needs re-evaluation */
  stale?: boolean;
  /** Note explaining why this appearance plan is stale if flagged */
  staleReason?: string;
}

/** Request to modify an approved blueprint element (character, shot, etc.). Tracks approval workflow and maintains audit trail. */
export interface BlueprintChangeRequest {
  /** Unique request identifier */
  id: string;
  /** Stage where the change originates (characters page or storyboard page) */
  fromStage: 'characters' | 'storyboard';
  /* Optional scene ID if modifying scene-level data */
  sceneId?: string;
  /* Optional shot ID if modifying shot-level data */
  shotId?: string;
  /** Field path to modify with dot notation (e.g., characterOutfit.color) */
  targetField: string;
  /** New value proposed for approval review */
  requestedValue: string;
  /** Reason/justification for the requested change */
  reason: string;
  /** Current request status in approval workflow */
  status: 'pending' | 'accepted' | 'dismissed';
  /** Timestamp when the change request was created */
  createdAt: string;
}

/** Media attachments to support an idea. Can be images, videos, audio files, documents, or handwritten notes uploaded for reference. */
export interface IdeaReferenceAttachment {
  /** Unique identifier for this attachment */
  id: string;
  /** Human-readable name of the file/attachment */
  name: string;
  /** Type of media being attached */
  kind: 'image' | 'video' | 'audio' | 'document' | 'note';
  /** URL to access the original file */
  url?: string;
  /** Internal media ID for storage/retrieval in asset system */
  mediaId?: string;
  /** Optional thumbnail URL for quick preview */
  thumbnailUrl?: string;
  /** User note/comment about this attachment if needed */
  note?: string;
  /** Extracted text content from document/note attachments (if applicable) */
  textContent?: string;
  /** Duration in seconds for video/audio files */
  durationSec?: number;
  /** Image dimensions (e.g., '1920x1080') */
  dimensions?: string;
  /** Dominant color palette extracted from the media */
  palette?: string[];
  /** Lighting hints or notes about lighting conditions */
  lightingHint?: string;
}

/** Comprehensive brief defining video project goals, constraints, and creative direction. */
export interface CreativeBrief {
  /** Project goal or objective (e.g., 'educational series on renewable energy') */
  goal: string;
  /* Subgenre to provide more specific classification */
  subgenre?: string;
  /** Target audience demographic (e.g., teens, professionals) */
  audience: string;
  /** Distribution platform target (e.g., YouTube, Netflix, TikTok) */
  platform: string;
  /* Primary language for the project content */
  language: string;
  /** Tone tags describing desired mood (e.g., ['inspirational', 'dark']) */
  toneTags: string[];
  /** Desired final video length in seconds */
  targetDurationSec: number;
  /** Style reference (directors, film references, aesthetic inspirations) */
  styleRef: string;
  /* Additional cinematic references if applicable */
  cinematicRefs?: string;
  /** Guidelines for voiceover narrator tone and cadence */
  narrationDirection?: string;
  /** Direction notes for music selection or original score */
  musicDirection?: string;
  /** Notes about sound effects design and audio landscape */
  soundDesignDirection?: string;
  /* Expected narrative structure approach */
  narrativeStructure?: 'three-act' | 'heros-journey' | 'commercial-hook' | 'documentary-arc';
  /* Creativity level: constrained (low), balanced, or experimental */
  creativity: 'low' | 'balanced' | 'experimental';
}

/** A specific version of a story item as it exists at a point in production workflow. */
export interface StoryVersionItem {
  /** Unique identifier for this story version */
  id: string;
  /** Version number (incremented immutably with each change) */
  versionNo: number;
  /** Human-readable label like 'v1 initial idea' or 'v2 refined concept' */
  label: string;
  /* Notes and brainstorming ideas for this version */
  ideaNotes: string;
  /* The logline or one-sentence premise for this story version */
  logline: string;
  /** Full story script or treatment text */
  storyScript: string;
  /** Brief defining project goals, audience, creativity level when relevant */
  creativeBrief?: CreativeBrief;
  /** Point-in-time snapshot of the complete production blueprint if available */
  blueprintSnapshot?: ProductionBlueprint;
  /** Timestamp when this story version was created */
  createdAt: string;
  /** Current status of this story version in production pipeline */
  status: 'draft' | 'approved';
}

/** A versioned frame with generation metadata for production assets. Tracks which AI model generated this version and its parameters. */
export interface FrameVersionItem {
  /** Unique identifier for this frame version */
  id: string;
  /** Which end-frame slot does this occupy (start or end of shot) */
  slot: 'startFrame' | 'endFrame';
  /* URL to access the generated/processed image file */
  url: string;
  /** Internal media ID if the frame is stored in asset catalog */
  mediaId?: string;
  /** Text prompt used to generate or reference this frame */
  prompt: string;
  /* AI model name/version used for generation (e.g., 'diffusion-v5') */
  model: string;
  /** Random seed for reproducibility if applicable */
  seed?: number;
  /** Timestamp when this frame version was created */
  createdAt: string;
  /** Whether this frame version has been approved for production use */
  approved?: boolean;
  /** Source of frame: AI-generated, user-uploaded, or upscaled from lower res */
  source?: 'generated' | 'uploaded' | 'upscaled';
}

/** A versioned video asset with generation metadata for production tracking. */
export interface VideoVersionItem {
  /** Unique identifier for this video version */
  id: string;
  /* URL stream for the video file or preview */
  url?: string;
  /** Internal media ID if stored in asset catalog */
  mediaId?: string;
  /** Text prompt used to generate or create this video */
  prompt: string;
  /** AI model name/version used for generation */
  model: string;
  /* Video duration in seconds */
  durationSec: number;
  /** Frames per second if applicable (optional, often inherited from project settings) */
  fps?: number;
  /** Random seed for reproducibility if the video is AI-generated */
  seed?: number;
  /** How this video version was created: AI generation or animatic assembly */
  generationKind?: 'ai' | 'animatic';
  /** Timestamp when this video version was created */
  createdAt: string;
  /** Whether this version has been approved for production use */
  approved?: boolean;
  /* Source URL for the beginning of the clip (trim point) */
  sourceStartUrl?: string;
  /** Internal media ID for the start trim point */
  sourceStartMediaId?: string;
  /** Source URL for the ending of the clip (end trim point) */
  sourceEndUrl?: string;
  /** Internal media ID for the end trim point */
  sourceEndMediaId?: string;
}

/** Represents an AI generation task being executed for any production workspace (brainstorm, storyboard, characters, images, video). */
export interface GenerationTaskItem {
  /** Unique identifier for this generation task */
  id: string;
  /** Which production workspace this task belongs to */
  workspace: 'brainstorm' | 'storyboard' | 'characters' | 'images' | 'video';
  /** Human-readable label for easy identification (e.g., 'hero character design v1') */
  label: string;
  /** Current status of the generation task in its execution queue */
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  /** AI model used for this generation task */
  model: string;
  /* Snapshot of the prompt/parameters at time of submission (for reproducibility) */
  promptSnapshot: string;
  /** Timestamp when the generation task was submitted to queue */
  createdAt: string;
  /** Error message if generation failed and status is 'failed' */
  error?: string;
}

/** Keyframe on a video clip for visual transformation tracking (zoom, pan, rotation). */
export interface ClipKeyframe {
  /** Unique identifier for this keyframe */
  id: string;
  /** Time position in seconds where this keyframe applies */
  timeSec: number;
  /* Zoom scale factor (1.0 = normal, >1 = zoom in) */
  zoom?: number;
  /** Horizontal camera position (-1 to 1 offset from center) */
  posX?: number;
  /** Vertical camera position (-1 to 1 offset from center) */
  posY?: number;
  /** Camera rotation angle in degrees when applicable */
  rotation?: number;
  /** Visual opacity (useful for fade-ins/outs or layer blends) */
  opacity?: number;
}

/** Keyframe for volume control on audio tracks or ambient levels. */
export interface VolumeKeyframe {
  /** Time position in seconds where this volume change applies */
  timeSec: number;
  /** Absolute volume level at this frame (0 = silent, 100 = full volume) */
  value: number; // 0..100
}

/** A timed subtitle or caption cue for video output. */
export interface SubtitleCue {
  /** Unique identifier for this subtitle cue */
  id: string;
  /* When this subtitle text appears in the video timeline (seconds) */
  startTimeSec: number;
  /** How long this subtitle is displayed */
  durationSec: number;
  /** The actual text displayed on screen */
  text: string;
  /** Speaker name or identifier if attribution needed */
  speaker?: string;
}

/** Visual style configuration for subtitle rendering in video output. */
export interface SubtitleStyle {
  /** Preset name determining overall aesthetic and font choice */
  preset: 'cinema' | 'reels-pop' | 'netflix-bold' | 'cyber-glow';
  /** Font size for displayed subtitles (pixel scale) */
  fontSize: number;
  /* Primary text color as CSS hex or named */
  color: string;
  /** Accent/outline color for readability against complex backgrounds */
  accentColor: string;
  /** Vertical position on screen as percentage from bottom edge (5% to 45%) */
  posY: number; // percentage from bottom (5..45)
}

export interface CustomLutItem {
  id: string;
  name: string;
  size: number;
  patch: Partial<ColorGradeSettings>;
  createdAt: string;
}

export interface SceneFrameAsset {
  prompt: string;
  imageUrl?: string;
  mediaId?: string;
  upscaledUrl?: string;
  upscaledMediaId?: string;
  status: 'idle' | 'generating' | 'ready' | 'error';
}

export interface ClipEffectItem {
  id: string;
  fxId: string;
  name: string;
  category: 'fusion' | 'openfx' | 'audio';
  enabled: boolean;
  params: Record<string, number | string | boolean>;
}

export interface SceneAudioFxSettings {
  volumeEnabled?: boolean;
  volumeDb?: number; // -60 to +12
  panEnabled?: boolean;
  pan?: number; // -100 to +100
  voiceIsolation?: boolean;
  voiceIsolationAmt?: number; // 0 to 100
  dialogueLeveler?: boolean;
  dialogueTarget?: number;
  musicRemixer?: boolean;
  remixVoice?: number;
  remixDrums?: number;
  remixBass?: number;
  remixOther?: number;
  pitchEnabled?: boolean;
  semitones?: number; // -12 to +12
  cents?: number; // -100 to +100
  speedEnabled?: boolean;
  eqEnabled?: boolean;
  eqBands?: [number, number, number, number]; // 62Hz, 250Hz, 1K, 4K (-24 to +24 dB)
}

/**
 * Represents a scene item in the production timeline with comprehensive metadata.
 * Each scene contains visual prompts, camera instructions, dialogue, and media assets.
 */
export interface SceneItem {
/** 
 * Unique identifier for this scene item within the project database
 */
  id: string;
  order: number;
  title: string;
  description: string;
  visualPrompt: string;
  cameraMove: string;
  lighting: string;
  durationSec: number;
  characterIds: string[];
  dialogue: string;
  voiceoverText: string;
  sfxCues: string;
  musicMood: string;
  startFrame: SceneFrameAsset;
  endFrame: SceneFrameAsset;
  videoUrl?: string;
  videoMediaId?: string;
  videoGenerationKind?: 'ai' | 'animatic';
  videoStatus: 'idle' | 'generating' | 'ready' | 'error';
  transition: 'cut' | 'crossfade' | 'fade-black' | 'whip-pan';
  trimStartSec: number;
  trimEndSec: number;
  colorTag?: ClipColorTag;
  flagged?: boolean;
  transform?: {
    enabled?: boolean;
    zoom: number;
    zoomY?: number;
    linkZoom?: boolean;
    posX?: number;
    posY?: number;
    rotation: number;
    anchorX?: number;
    anchorY?: number;
    pitch?: number;
    yaw?: number;
    flipH?: boolean;
    flipV?: boolean;
    opacity: number;
    smartReframe?: 'auto' | 'center' | '9:16' | '1:1';
  };
  crop?: {
    enabled?: boolean;
    left: number;
    right: number;
    top: number;
    bottom: number;
    softness?: number;
    retainPosition?: boolean;
  };
  dynamicZoom?: {
    enabled: boolean;
    ease: 'linear' | 'ease-in' | 'ease-out' | 'ease-in-out';
    swap: boolean;
  };
  compositeEnabled?: boolean;
  compositeMode?:
    | 'normal'
    | 'screen'
    | 'multiply'
    | 'overlay'
    | 'lighten'
    | 'darken'
    | 'color-dodge'
    | 'difference'
    | 'soft-light'
    | 'hard-light';
  speed?: number;
  speedEnabled?: boolean;
  speedPitchCorrection?: boolean;
  speedRipple?: boolean;
  clipAttributes?: {
    fps: 24 | 30 | 60;
    pixelAspect: 'Square' | 'Cinemascope';
    audioChannels: 'Mono' | 'Stereo' | '5.1';
  };
  stabilization?: {
    enabled: boolean;
    mode: 'perspective' | 'similarity' | 'translation';
    smooth: number;
    strength: number;
    zoomLock: boolean;
  };
  lensCorrection?: {
    enabled: boolean;
    distortion: number; // -1 to 1
  };
  retimeScaling?: {
    enabled: boolean;
    retimeProcess: 'project' | 'nearest' | 'frame-blend' | 'optical-flow';
    scaling: 'project' | 'crop' | 'fit' | 'fill' | 'stretch';
  };
  superScale?: {
    enabled: boolean;
    multiplier: 2 | 3 | 4;
    sharpness: number;
    noiseReduction: number;
  };
  audioFx?: SceneAudioFxSettings;
  effects?: ClipEffectItem[];
  keyframes?: ClipKeyframe[];
  colorGrade?: ColorGradeSettings;
  shotType?: string;
  cameraAngle?: string;
  lensComposition?: string;
  atmosphere?: string;
  narrativePurpose?: string;
  location?: string;
  timeOfDay?: string;
  environmentRefUrl?: string;
  environmentRefMediaId?: string;
  environmentDetails?: string;
  props?: string;
  characterBlocking?: string;
  subjectAction?: string;
  focalPerspective?: string;
  sourceScenePlanId?: string;
  sourceShotPlanId?: string;
  continuityNotes?: string;
  approvalStatus?: 'draft' | 'in_review' | 'approved';
  stale?: boolean;
  staleReason?: string;
  frameVersions?: FrameVersionItem[];
  videoVersions?: VideoVersionItem[];
  keyframesSignedOff?: boolean;
  /** characterId -> character version this shot's frames/clip were rendered with. */
  characterVersionsUsed?: Record<string, number>;
  /** characterId -> version intentionally locked for this shot (ignores newer looks). */
  pinnedCharacterVersions?: Record<string, number>;
  /** Non-destructive prompt revision snapshots for Board shot prompts. */
  promptRevisions?: ShotPromptRevision[];
}

export interface ShotPromptRevision {
  id: string;
  prompt: string;
  label?: string;
  approvedAtApproval?: boolean;
  createdAt: string;
}

export interface OverlayClipItem {
  id: string;
  name: string;
  kind: 'title' | 'lower-third' | 'solid' | 'gradient';
  trackIndex?: number; // 2 = V2, 3 = V3, etc.
  startTimeSec: number;
  durationSec: number;
  text?: string;
  subtext?: string;
  color: string;
  bgColor: string;
  fontSize: number;
  fontFamily?: string;
  fontWeight?: string;
  align?: 'left' | 'center' | 'right' | 'justify';
  anchor?: 'top' | 'middle' | 'bottom';
  posX: number;
  posY: number;
  zoom?: number;
  rotation?: number;
  opacity: number;
  compositeMode: 'normal' | 'screen' | 'multiply' | 'overlay' | 'lighten';
  dropShadow?: {
    enabled: boolean;
    color: string;
    offsetX: number;
    offsetY: number;
    blur: number;
    opacity: number;
  };
  background?: {
    enabled: boolean;
    color: string;
    outlineColor: string;
    outlineWidth: number;
    width: number;
    height: number;
    cornerRadius: number;
    centerX: number;
    centerY: number;
    opacity: number;
  };
}

export type TrackId = 'ST1' | `V${number}` | `A${number}`;

export interface TrackStateItem {
  locked: boolean;
  visible: boolean;
  muted: boolean;
  solo: boolean;
  autoSelect?: boolean;
}

export type TrackStateMap = Record<TrackId, TrackStateItem>;

export interface ColorNodeItem {
  id: string;
  num: string;
  label: string;
  kind: 'serial' | 'parallel' | 'layer' | 'outside';
  enabled: boolean;
  exposure?: number;
  contrast?: number;
  saturation?: number;
  temperature?: number;
  tint?: number;
}

export interface PowerWindowSettings {
  enabled: boolean;
  shape: 'circle' | 'rectangle' | 'gradient';
  x: number;        // 10..90%
  y: number;        // 10..90%
  size: number;     // 15..90%
  softness: number; // 0..60
  invert: boolean;
  tracking?: {
    pan: boolean;
    tilt: boolean;
    zoom: boolean;
    rotate: boolean;
    mode3d: boolean;
    trackedFrames?: number;
  };
}

export interface DataBurnInSettings {
  enabled: boolean;
  showTimecode: boolean;
  showFrameNumber: boolean;
  showClipName: boolean;
  showProjectTitle: boolean;
  watermarkText: string;
}

export interface ColorGradeSettings {
  preset: 'Neutral' | 'Teal & Orange' | 'Cyberpunk Neon' | 'Film Kodak 2383' | 'Noir B&W' | 'Warm Sunset';
  exposure: number;    // -100 to 100
  contrast: number;    // -100 to 100
  saturation: number;  // -100 to 100
  temperature: number; // -100 to 100
  tint: number;        // -100 to 100
  vignette: number;    // 0 to 100
  lift: { r: number; g: number; b: number };
  gamma: { r: number; g: number; b: number };
  gain: { r: number; g: number; b: number };
  offset?: { r: number; g: number; b: number };
  wheelMode?: 'primary' | 'log';
  wheelMaster?: { lift: number; gamma: number; gain: number; offset: number };
  logRange?: { low: number; high: number };
  hslHue?: number;
  hslSat?: number;
  hslLum?: number;
  qualifierClean?: { cleanBlack: number; cleanWhite: number; blurRadius: number };
  hueCurves?: {
    hueVsHue: number;
    hueVsSat: number;
    hueVsLum: number;
    lumVsSat: number;
    satVsSat: number;
  };
  powerWindow?: PowerWindowSettings;
  nodeGraph?: ColorNodeItem[];
  bypass?: boolean;
  curves?: {
    shadow: number;    // -40 to 40
    midtone: number;   // -40 to 40
    highlight: number; // -40 to 40
  };
  customLutName?: string;
  nodes?: {
    primary: boolean;
    lut: boolean;
    vignette: boolean;
  };
}

export interface ColorStillItem {
  id: string;
  name: string;
  grade: ColorGradeSettings;
  previewUrl?: string;
  previewMediaId?: string;
  createdAt: string;
}

export interface TimelineMarker {
  id: string;
  sec: number;
  label: string;
  color: 'cyan' | 'rose' | 'amber' | 'emerald';
}

export interface MediaAssetItem {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio';
  url: string;
  mediaId?: string;
  bin: 'Master' | 'Uploaded' | 'Generated';
  createdAt: string;
  projectId?: string;
  sceneId?: string;
  sceneOrder?: number;
  shotLabel?: string;
  characterId?: string;
  frameType?: 'first' | 'last' | 'video' | 'cast' | 'audio';
  upscaleStatus?: 'none' | '2x' | '4x';
  versionNo?: number;
  promptMetadata?: string;
  vaultFolder?: string;
  customFolderId?: string;
  sizeBytes?: number;
  width?: number;
  height?: number;
  durationSec?: number;
  format?: string;
  status?: 'draft' | 'approved' | 'rejected' | 'outdated';
  missingBinary?: boolean;
}

export interface VaultFolderItem {
  id: string;
  name: string;
  parentPath: string;
  createdAt: string;
}

export interface CustomExportPreset {
  id: string;
  name: string;
  format: string;
  codec: string;
  resolution: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '2.39:1';
  fps: number;
  exportVideo: boolean;
  exportAudio: boolean;
  audioCodec: 'AAC' | 'Linear PCM (WAV)' | 'Opus';
  audioBitrate: '192' | '320';
  createdAt: string;
}

export interface PersistedRenderJob {
  id: string;
  fileName: string;
  preset: string;
  format: string;
  codec: string;
  resolution: string;
  fps: number;
  mode: 'single' | 'individual';
  exportVideo: boolean;
  exportAudio: boolean;
  status: 'queued' | 'rendering' | 'paused' | 'done' | 'failed' | 'cancelled';
  progress: number;
  etaSec?: number;
  error?: string;
  logs?: string[];
  createdAt: string;
}

export interface ExportAssetItem {
  id: string;
  fileName: string;
  preset: string;
  format: string;
  codec: string;
  resolution: string;
  fps: number;
  folderBucket: 'Drafts' | 'Approved' | 'Final';
  sizeBytes?: number;
  durationSec?: number;
  sourceSequenceVersion?: string;
  colorVersion?: string;
  audioVersion?: string;
  renderDurationMs?: number;
  status: 'completed' | 'failed';
  errorLog?: string;
  mediaId?: string;
  url?: string;
  createdAt: string;
}

export interface AudioClipItem {
  id: string;
  name: string;
  type: 'voiceover' | 'music' | 'sfx';
  category?: 'dialogue' | 'adr' | 'foley' | 'ambience' | 'music' | 'voiceover' | 'sfx';
  trackIndex?: number; // 1 = A1, 2 = A2, 3 = A3, 4 = A4, ...
  sceneId?: string;
  promptOrText: string;
  audioUrl?: string;
  audioMediaId?: string;
  versions?: AudioVersionItem[];
  loop?: boolean;
  crossfadeSec?: number;
  voiceProfile?: string;
  languageAccent?: string;
  speakingRate?: number;
  emotion?: string;
  tempoBpm?: number;
  waveformPeaks?: number[];
  volumeKeyframes?: VolumeKeyframe[];
  startTimeSec: number;
  durationSec: number;
  volume: number; // 0 to 100
  muted: boolean;
  solo: boolean;
  channels?: 'Mono' | 'Stereo' | '5.1' | '7.1';
  bus?: 'Bus 1 (Main)' | 'Sub 1 (VO)' | 'Sub 2 (Music)';
  fadeInSec?: number;
  fadeOutSec?: number;
  eq?: {
    enabled: boolean;
    hpfEnabled: boolean;
    hpfHz: number;       // 60..160 Hz
    lowMidDb: number;    // 250-400Hz (-12..+12)
    presenceDb: number;  // 2-5kHz (-12..+12)
    highShelfDb: number; // 8kHz+ (-12..+12)
  };
  dynamics?: {
    compEnabled: boolean;
    thresholdDb: number; // -40..0
    ratio: number;       // 1..12
    attackMs: number;    // 1..100
    releaseMs: number;   // 20..500
    gateEnabled: boolean;
    gateThresholdDb: number;
    limiterEnabled: boolean;
    limiterCeilingDb: number; // -6..0 (default -1.0 dBTP)
  };
  fairlightFx?: {
    dialogueLeveler: boolean;
    voiceIsolation: boolean;
    noiseReduction: number; // 0..100
    reverbMix: number;      // 0..100
  };
}

/**
 * System-level settings for hardware resources, storage, I/O, plugins, and panel configuration
 */
export interface SystemPreferences {
  // Memory and GPU (Screenshot 1)
  systemMemoryGb: number;
  limitMemoryPct: number;
  limitFusionCachePct: number;
  gpuProcessingAuto: boolean;
  gpuProcessingMode: 'OpenCL' | 'CUDA' | 'Vulkan' | 'Metal' | 'WebGL2';
  useNeuralEngine: boolean;
  gpuSelectionAuto: boolean;
  selectedGpuIndices: number[];
  // Media Storage
  mediaStoragePath: string;
  autoCleanCache: boolean;
  // Decode Options
  hardwareDecode: boolean;
  gpuDecodeH264Hevc: boolean;
  preserve10BitPipeline: boolean;
  proxyResolution: 'full' | 'half' | 'quarter';
  // Video & Audio I/O
  audioSampleRate: 44100 | 48000 | 96000;
  audioBufferSize: 256 | 512 | 1024 | 2048;
  audioOutputDevice: string;
  videoMonitorBitDepth: '8-bit' | '10-bit';
  // Video & Audio Plugins
  enabledVideoPlugins: string[];
  enabledAudioPlugins: string[];
  // Control Panels
  controlPanelProfile: 'Standard' | 'Speed Editor' | 'Micro Panel' | 'Custom MIDI';
  jogWheelSensitivity: number;
  // General
  artistName: string;
  autoSaveIntervalMin: 0 | 1 | 3 | 5 | 10;
  createBackupSnapshots: boolean;
  defaultProjectFps: 24 | 30 | 60;
  // Background Tasks
  maxConcurrentAgents: number;
  renderPriority: 'low' | 'normal' | 'high';
  autoRetryFailedJobs: boolean;
  bridgePollSec: 0 | 5 | 15 | 30;
  // Internet Accounts (non-secret metadata handles)
  youtubeHandle: string;
  vimeoHandle: string;
  frameIoWorkspace: string;
  // Advanced
  enableExperimentalShaders: boolean;
  strictLoopbackBridge: boolean;
}

/**
 * User interface and workspace customization preferences including layout, fonts, colors, scaling, and view settings
 */
export interface UIPreferences {
  // Workspace UI Settings (Screenshot 2)
  language: 'English' | 'Bengali' | 'Banglish';
  reloadLastProjectOnStartup: boolean;
  optimizeVerticalLayout: boolean;
  showFocusIndicators: boolean;
  showFontPreviews: boolean;
  grayUiBackground: boolean;
  grayViewerBackground: boolean;
  resizeToSquarePixels: boolean;
  showOriginalMediaAspect: boolean;
  delayViewerDisplay: boolean;
  viewerDelayFrames: number;
  singleFieldWhenPaused: boolean;
  stopOnDroppedFrame: boolean;
  stopRenderOnError: boolean;
  showPlayheadShadow: boolean;
  twoDTimelineScrolling: boolean;
  timelineSortOrder: 'recentlyUsed' | 'alphabetical' | 'duration' | 'order';
  uiScale: 'compact' | 'auto' | 'comfortable';
  // Studio Guides & AI Bar
  showSafeAreaGuides: boolean;
  alwaysShowAiBar: boolean;
  showSubtitleRegions: boolean;
  // Language and Spelling
  spellingDictionary: 'en-US' | 'en-GB' | 'bn-BD';
  autoSpellCheck: boolean;
  // Project Save and Load
  liveSave: boolean;
  backupRevisionsLimit: number;
  // Cache Management
  renderCacheMode: 'none' | 'smart' | 'user';
  backgroundCacheRender: boolean;
  // Editing
  defaultSceneDurationSec: number;
  defaultTransition: 'cut' | 'crossfade' | 'fade-black' | 'whip-pan';
  rippleEditDefault: boolean;
  // Color
  colorScience: 'DaVinci YRGB' | 'DaVinci YRGB Color Managed' | 'ACEScct';
  timelineColorSpace: 'Rec.709' | 'sRGB' | 'DCI-P3';
  colorWheelSensitivity: number;
  // Fairlight
  defaultAudioFormat: 'stereo' | 'mono' | '5.1';
  defaultCrossfadeMs: number;
  defaultLoudnessLufs: -14 | -16 | -23;
  autoDuckMusicOnVo: boolean;
  // Playback Settings
  showAllFramesScrub: boolean;
  audioScrubbing: boolean;
  // Control Panels (User)
  mouseWheelZoomsTimeline: boolean;
  // Metadata
  metadataAuthor: string;
  metadataCopyright: string;
  metadataCameraPreset: string;
}

/**
 * AI/ML engine configuration for local and remote model endpoints, API keys, and override settings
 */
export interface EngineSettings {
  mode: EngineMode;
  localBridgeUrl: string;
  ollamaUrl: string;
  ollamaModel: string;
  comfyUiUrl: string;
  comfyUiDir?: string;
  preferredComfyCheckpoint?: string;
  autoUpdateLocalEngines?: boolean;
  backgroundDownloadsEnabled?: boolean;
  cpuTextEncoderSafeguard?: boolean;
  localAudioUrl: string;
  upscaylBinaryPath: string;
  upscaylModel: string;
  upscaylModelsPath?: string;
  upscaylScale?: 2 | 3 | 4;
  upscaylFormat?: 'png' | 'jpg' | 'webp';
  upscaylTileSize?: number;
  upscaylTta?: boolean;
  upscaylGpuId?: string;
  upscaylCompression?: number;
  openrouterApiKey?: string;
  openrouterTaskModels?: {
    story?: string;
    storyboard?: string;
    visual?: string;
    reasoning?: string;
    chat?: string;
  };
  agentPowerTier?: AgentPowerTier;
  agentPowerOverrides?: Partial<Record<StudioAgentId, AgentPowerTier>>;
  disabledAgents?: StudioAgentId[];
  geminiApiKey: string;
  groqApiKey: string;
  huggingfaceToken: string;
}

/**
 * Single concept/idea submitted to the studio, typically as a Spark document with development status tracking
 */
export interface IdeaBoardItem {
  id: string;
  title: string;
  format: string;
  logline: string;
  ideaNotes: string;
  storyScript?: string;
  targetDurationSec?: number;
  estimatedScenes?: number;
  status: 'spark' | 'developing' | 'active' | 'archived';
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

/**
 * Complete creative project containing all screenplay, production, and post-production elements organized for Director's workflow
 */
export interface StudioProject {
  id: string;
  pipelineSchemaVersion?: number;
  title: string;
  logline: string;
  genre: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '2.39:1';
  fps: 24 | 30 | 60;
  originalIdea?: string;
  ideaNotes: string;
  ideaBoard?: IdeaBoardItem[];
  ideaReferenceAttachments?: IdeaReferenceAttachment[];
  projectNotes?: string;
  timelineResolution?: string;
  pixelAspectRatio?: 'Square' | 'Cinemascope';
  storyScript: string;
  chatHistory: ChatMessage[];
  characters: CharacterProfile[];
  scenes: SceneItem[];
  overlayClips?: OverlayClipItem[];
  subtitles?: SubtitleCue[];
  subtitleStyle?: SubtitleStyle;
  trackStates?: Partial<TrackStateMap>;
  videoTrackCount?: number;
  audioTrackCount?: number;
  colorGrade: ColorGradeSettings;
  colorStills?: ColorStillItem[];
  customLuts?: CustomLutItem[];
  markers?: TimelineMarker[];
  mediaLibrary?: MediaAssetItem[];
  markInSec?: number | null;
  markOutSec?: number | null;
  audioClips: AudioClipItem[];
  creativeBrief?: CreativeBrief;
  productionBlueprint?: ProductionBlueprint;
  blueprintVersions?: ProductionBlueprint[];
  sceneAppearances?: SceneAppearancePlan[];
  blueprintChangeRequests?: BlueprintChangeRequest[];
  conceptVariations?: { id: string; title: string; logline: string; pitch: string }[];
  storyVersions?: StoryVersionItem[];
  stageApprovals?: Partial<Record<PreProdStageId, StageApprovalRecord>>;
  optionalSkips?: Partial<Record<'voiceover' | 'music' | 'sfx' | 'endFrame', OptionalAssetSkipRecord>>;
  customAgents?: CustomAgentConfig[];
  problemSolverLogs?: ProblemSolverLog[];
  syncMeta?: ProjectSyncMeta;
  pipelineSnapshots?: PipelineSnapshot[];
  productionMode?: ProductionMode;
  scriptDraftStatus?: ScriptDraftStatus;
  scriptLocked?: boolean;
  scriptRevisionLabel?: string;
  scriptRevisionColor?: string;
  breakdownCategories?: BreakdownCategoryConfig[];
  productionElements?: ProductionElementItem[];
  ideaLab?: IdeaLabWorkspaceState;
  ideaAssetFolders?: IdeaAssetFolder[];
  ideaAssetDocuments?: IdeaAssetDocument[];
  vaultFolders?: VaultFolderItem[];
  renderQueue?: PersistedRenderJob[];
  exportHistory?: ExportAssetItem[];
  customExportPresets?: CustomExportPreset[];
  archived?: boolean;
  updatedAt: string;

  // Screenplay system
  screenplayDocuments?: ScreenplayDocument[];
  activeScreenplayId?: string;
  scriptRevisions?: ScriptRevision[];

  // Director's Vision / Lookbook
  directorsVision?: DirectorsVisionState;
}

export type ProductionMode = 'ai' | 'live-action' | 'hybrid';

export type ValueProvenance =
  | 'user_provided'
  | 'ai_suggested'
  | 'inherited'
  | 'derived'
  | 'estimated'
  | 'unknown';

export type ScriptDraftStatus =
  | 'concept_draft'
  | 'treatment_outline'
  | 'first_draft'
  | 'revision_polish'
  | 'director_notes'
  | 'shooting_draft'
  | 'locked_production';

export type ScreenplayElementType =
  | 'scene_heading' // Standard screenplay heading (e.g., INT. COFFEE SHOP - DAY)
  | 'action' // Action lines describing setting and movement
  | 'character' // Character name preceding dialogue or VO
  | 'dialogue' // Spoken lines
  | 'parenthetical' // Direction in parentheses within character speech
  | 'transition' // Scene transition (CUT TO:, FADE IN:, etc.)
  | 'shot' // Shot callouts/references in production mode
  | 'note' // Director notes or meta-information; not part of screenplay output

export interface ScreenplayElement {
  id: string;
  type: ScreenplayElementType;
  content: string;
  metadata?: {
    sceneNumber?: number;
    sceneHeading?: string;
    characterName?: string;
    timeOfDay?: string;
    location?: string;
    isVO?: boolean;
    isOS?: boolean;
    isCONT?: boolean;
  };
  order: number;
  provenance: ValueProvenance;
  createdAt: string;
  updatedAt: string;
}

/**
 * Dynamic screenplay document built from AI suggestions, tracking revision history and approval states
 */
export interface ScreenplayDocument {
  id: string;
  projectId: string;
  title: string;
  draftStatus: ScriptDraftStatus;
  revisionLabel?: string;
  revisionColor?: string;
  elements: ScreenplayElement[];
  sceneMap: Record<string, { elementIds: string[]; pageStart?: number; pageEnd?: number }>;
  locked: boolean;
  lockedAt?: string;
  lockedBy?: string;
  version: number;
  createdAt: string;
  updatedAt: string;
}

/**
 * Snapshot of screenplay elements at a particular version, with AI attribution for change tracking
 */
export interface ScriptRevision {
  id: string;
  screenplayId: string;
  version: number;
  label: string;
  color?: string;
  elementsSnapshot: ScreenplayElement[];
  changeSummary: string;
  author: 'user' | 'agent';
  createdAt: string;
}

/**
 * Configurable category for production element breakdowns (e.g., actors, props, vehicles)
 */
export interface BreakdownCategoryConfig {
  id: string;
  name: string;
  enabled: boolean;
  order: number;
  custom?: boolean;
}

/**
 * Individual production element (actor, prop, location, etc.) with status tracking and scene associations
 */
export interface ProductionElementItem {
  id: string;
  categoryId: string;
  name: string;
  quantity: number;
  department: string;
  status: 'planned' | 'ready' | 'missing';
  notes?: string;
  sceneIds: string[];
  provenance: ValueProvenance;
}

export type IdeaOutputCategory = 'video' | 'image' | 'audio';

/**
 * Field capturing requirement information categorized by output modality (video/image/audio)
 */

/**
 * Captured requirement field with provenance tracking for structured creative briefs and prompts
 */
export interface IdeaRequirementField {
  id: string;
  key: string;
  label: string;
  value: string;
  category: IdeaOutputCategory;
  aiSuggested?: boolean;
  provenance?: ValueProvenance;
}

/**
 * AI-refined creative concept with structured requirements and directional guidance for production
 */
export interface RefinedIdeaDraft {
  projectTitle: string;
  creativeConcept: string;
  mainObjective: string;
  storyOrSubject: string;
  targetAudience: string;
  creativeDirection: string;
  moodAndAtmosphere: string;
  style: string;
  importantRequirements: string;
}

/**
 * Structured sections of master prompts for generating coherent, well-formed outputs across media types
 */
export interface MasterPromptSections {
  mainObjective: string;
  creativeContext: string;
  subjectDescription: string;
  detailedRequirements: string;
  technicalSpecs: string;
  creativeDirection: string;
  styleInstructions: string;
  qualityRequirements: string;
  negativeRestrictions: string;
  outputExpectations: string;
}

/**
 * Versioned prompt in IdeaLab workspace with categorized sections and iteration tracking
 */
export interface IdeaPromptVersion {
  id: string;
  versionLabel: string;
  category: IdeaOutputCategory;
  title: string;
  fullPrompt: string;
  sections: MasterPromptSections;
  createdAt: string;
  note?: string;
}

/**
 * Analysis results identifying language, requirements, gaps for idea refinement and brief generation
 */
export interface IdeaAnalysisSummary {
  languageDetected: string;
  creativeObjective: string;
  intendedCategory: IdeaOutputCategory;
  explicitRequirements: string[];
  missingInformation: string[];
  ambiguities: string[];
  clarityImprovements: string[];
  analyzedAt: string;
}

/**
 * Organized folder within IdeaLab for prompts, ideas, or references with system-based categorization
 */
export interface IdeaAssetFolder {
  id: string;
  name: string;
  parentId?: string | null;
  systemKey?:
    | 'ideas'
    | 'briefs'
    | 'master_prompts'
    | 'video_prompts'
    | 'image_prompts'
    | 'audio_prompts'
    | 'references'
    | 'uploads'
    | 'archived';
  createdAt: string;
}

/**
 * Document within an IdeaLab folder, containing actual prompt/idea text or references to attached media assets
 */
export interface IdeaAssetDocument {
  id: string;
  folderId: string;
  title: string;
  docType: 'idea' | 'brief' | 'master_prompt' | 'category_prompt' | 'reference' | 'upload';
  category?: IdeaOutputCategory;
  content: string;
  payload?: string;
  archived?: boolean;
  mediaId?: string;
  createdAt: string;
  updatedAt: string;
}

/**
 * Current state snapshot of an active IdeaLab session, capturing the refined idea and prompt iteration history
 */
export interface IdeaLabWorkspaceState {
  selectedOutputType: IdeaOutputCategory;
  originalIdea: string;
  analysis?: IdeaAnalysisSummary;
  refinedIdea: RefinedIdeaDraft;
  productionRequirements: IdeaRequirementField[];
  masterPrompt: string;
  masterPromptSections: MasterPromptSections;
  promptVersions: IdeaPromptVersion[];
  activeDocumentId?: string | null;
  activeAgentId?: string;
  updatedAt: string;
}

/**
 * Snapshot of data at a specific project state for syncing between Director and Producer workspaces, identifying outdated stages
 */
export interface ProjectSyncMeta {
  ideaVersion: number;
  castVersion: number;
  storyboardVersion: number;
  imageVersion: number;
  videoVersion: number;
  outdatedStages: StudioPageId[];
  lastSyncedAt: string;
  lastChangeNote?: string;
}

/**
 * Point-in-time snapshot capturing project data at a particular stage of the creative pipeline for version control and comparison
 */
export interface PipelineSnapshot {
  id: string;
  versionLabel: string;
  stage: StudioPageId;
  label: string;
  createdAt: string;
  characterCount: number;
  sceneCount: number;
  mediaCount: number;
  data: {
    title: string;
    logline: string;
    genre: string;
    aspectRatio: StudioProject['aspectRatio'];
    ideaNotes: string;
    storyScript: string;
    characters: CharacterProfile[];
    scenes: SceneItem[];
  };
}

/**
 * Represents an individual step in AI orchestration, tracking status and detailed operation messages
 */
export interface AiControlStep {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'done' | 'error';
  detail?: string;
}

/**
 * Current state of AI orchestration system including active task, running agent, progress metrics, and executed actions history
 */
export interface AiControlStatus {
  busy: boolean;
  activeTask: string | null;
  activeAgent: string | null;
  currentStep: string | null;
  lastCommand: string | null;
  lastSummary: string | null;
  executedActions: string[];
  progressPercent?: number;
  steps?: AiControlStep[];
  canUndo: boolean;
  updatedAt: number;
}

/**
 * Visual reference collection categories for mood boards, style guides, or cinematic inspiration organized by production domain
 */
export type LookbookCategory =
  | 'lighting' // Lighting setup and techniques from scene references
  | 'framing' // Composition and camera angles
  | 'palette' // Dominant colors and color scheme examples
  | 'texture' // Surface details and material appearance
  | 'reference' // General visual references (IMDB, Pinterest sources)
  | 'wardrobe' // Character clothing and costume styles;

/**
 * Single color sample with semantic role in the visual language (primary, secondary, accent, etc.)
 */
export interface ColorSwatch {
  id: string;
  name: string;
  hex: string;
  role: string;
}

/**
 * Curated collection of visual references (e.g., from IMDB or Pinterest) organized by cinematography/production category
 */
export interface LookbookItem {
  id: string;
  title: string;
  category: LookbookCategory;
  description: string;
  moodKeywords: string[];
  filmReference?: string;
  imageUrl?: string;
  mediaId?: string;
  linkedSceneIds: string[];
  provenance: ValueProvenance;
  createdAt: string;
  updatedAt: string;
}

/**
 * Scene-level direction information capturing blocking, camera intent, pacing guidance, and continuity checks for Director's workflow
 */
export interface SceneDirectionNote {
  scenePlanId: string;
  blockingNotes: string;
  cameraIntent: string;
  screenDirection: string;
  pacingNotes: string;
  continuityChecklist: string[];
  updatedAt: string;
}

/**
 * Director's vision compilation combining treatment, visual approach, lighting philosophy, color palette, lookbook references, and scene-specific directions with provenance tracking
 */
export interface DirectorsVisionState {
  treatment: string;
  visualApproach: string;
  lightingPhilosophy: string;
  colorPalette: ColorSwatch[];
  lookbookItems: LookbookItem[];
  sceneDirections: Record<string, SceneDirectionNote>;
  provenance: ValueProvenance;
  updatedAt: string;
}

/**
 * Missing shot/coverage alert for a scene, classified by type (no shots at all, missing establishing/closeup/continuity) with severity level and diagnostic message
 */
export interface ShotCoverageGap {
  scenePlanId: string;
  sceneTitle: string;
  sceneOrder: number;
  kind: 'no_shots' | 'missing_establishing' | 'missing_closeup' | 'missing_continuity';
  severity: 'critical' | 'warning' | 'info';
  message: string;
}

/**
 * Summary of coverage analysis across all scenes, identifying gaps and tracking overall production metrics like runtime and shot count vs. targets
 */
export interface ShotCoverageReport {
  totalScenes: number;
  coveredScenes: number;
  totalShots: number;
  totalDurationSec: number;
  targetDurationSec: number;
  runtimeDriftSec: number;
  gaps: ShotCoverageGap[];
}
