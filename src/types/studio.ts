export type StudioPageId =
  | 'brainstorm'
  | 'storyboard'
  | 'characters'
  | 'images'
  | 'video'
  | 'edit'
  | 'color'
  | 'audio'
  | 'deliver';

export type EngineMode = 'web-free' | 'local' | 'hybrid';

export type PreProdStageId = 'brainstorm' | 'storyboard' | 'characters' | 'images' | 'video';

export type AgentPowerTier = 'eco' | 'balanced' | 'ultra';

export type StageLifecycleState =
  | 'LOCKED'
  | 'READY'
  | 'QUEUED'
  | 'GENERATING'
  | 'VALIDATING'
  | 'BLOCKED'
  | 'NEEDS_REVIEW'
  | 'READY_FOR_APPROVAL'
  | 'APPROVED'
  | 'REJECTED'
  | 'FAILED';

export type SignalColor = 'RED' | 'AMBER' | 'GREEN' | 'APPROVED';

export type BuiltinStudioAgentId =
  | 'master-creative-director'
  | 'story-architect'
  | 'screenplay-writer'
  | 'director-shot'
  | 'character-designer'
  | 'voice-identity-director'
  | 'visual-prompt'
  | 'image-quality-inspector'
  | 'motion-audio'
  | 'video-specialist'
  | 'voiceover-specialist'
  | 'music-composer'
  | 'sfx-designer'
  | 'av-continuity-inspector'
  | 'prompt-doctor'
  | 'project-organizer'
  | 'production-qa'
  | 'master-problem-solver'
  | 'quick-assist';

export type StudioAgentId = BuiltinStudioAgentId | `custom-${string}`;

export interface StageApprovalRecord {
  approved: boolean;
  status?: 'approved' | 'rejected' | 'stale';
  approvedAt?: string;
  versionSnapshot?: string;
  stale?: boolean;
  staleReason?: string;
  note?: string;
  affectedItemIds?: string[];
}

export interface ProductionWarning {
  id: string;
  severity: 'critical' | 'warning' | 'info';
  projectId: string;
  stageId: PreProdStageId;
  sceneId?: string;
  assetId?: string;
  title: string;
  description: string;
  possibleCause: string;
  recommendedAction: string;
  targetPage?: StudioPageId;
  status: 'open' | 'resolved' | 'ignored';
}

export interface StageValidationReport {
  stageId: PreProdStageId;
  state: StageLifecycleState;
  signal: SignalColor;
  score: number;
  blockers: ProductionWarning[];
  warnings: ProductionWarning[];
  passedChecks: string[];
  evaluatedAt: string;
}

export interface OptionalAssetSkipRecord {
  assetKind: 'voiceover' | 'music' | 'sfx' | 'endFrame';
  skipped: boolean;
  reason: string;
  updatedAt: string;
}

export interface CustomAgentConfig {
  id: `custom-${string}`;
  name: string;
  description: string;
  skills: string[];
  defaultPower: AgentPowerTier;
  taskKind: 'story' | 'storyboard' | 'visual' | 'reasoning' | 'chat';
  systemPrompt: string;
  enabled: boolean;
  createdBy: 'master-problem-solver' | 'user';
  createdAt: string;
}

export interface ProblemSolverLog {
  id: string;
  issueSummary: string;
  rootCause: string;
  resolution: string;
  assignedAgentId: StudioAgentId;
  spawnedAgentId?: string;
  createdAt: string;
}

export interface AudioVersionItem {
  id: string;
  url?: string;
  mediaId?: string;
  promptOrText: string;
  model: string;
  durationSec: number;
  createdAt: string;
  approved?: boolean;
}

export interface AgentRunLog {
  id: string;
  agentId: StudioAgentId;
  agentName: string;
  skill: string;
  tier: AgentPowerTier;
  model: string;
  provider?: string;
  reasoningTokens?: number;
  status: 'running' | 'completed' | 'failed';
  durationMs?: number;
  createdAt: string;
  error?: string;
}

export type ClipColorTag = 'default' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  linkedAction?: 'generated-storyboard' | 'generated-characters' | 'prompt-pack';
}

export interface CharacterTurnaround {
  fullBody?: string;
  fullBodyMediaId?: string;
  front?: string;
  frontMediaId?: string;
  side?: string;
  sideMediaId?: string;
  threeQuarter?: string;
  threeQuarterMediaId?: string;
  back?: string;
  backMediaId?: string;
  expressions?: string;
  expressionsMediaId?: string;
}

export interface CharacterTraitLocks {
  faceLock: boolean;
  hairLock: boolean;
  wardrobeLock: boolean;
  paletteLock: boolean;
  proportionLock: boolean;
  accessoriesLock: boolean;
  featureLock: boolean;
}

export interface CharacterReferenceVersionItem {
  id: string;
  slot: 'primary' | 'fullBody' | 'front' | 'side' | 'threeQuarter' | 'back' | 'expressions';
  url?: string;
  mediaId?: string;
  prompt: string;
  seed: number;
  model: string;
  createdAt: string;
  approved?: boolean;
  source?: 'generated' | 'uploaded' | 'upscaled';
}

export interface CharacterOutfitVariant {
  id: string;
  name: string;
  description: string;
  imageUrl?: string;
  mediaId?: string;
  sceneIds?: string[];
  colorsAndMaterials?: string;
  accessories?: string;
}

export interface CharacterProfile {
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
  /** Look/identity version (CHAR-01 v1 -> v2). Bumped whenever identity fields change. */
  version?: number;
  /** Immutable snapshots of previous looks so any page can pin or roll back to them. */
  lookHistory?: CharacterLookSnapshot[];
  updatedAt: string;
}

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

export interface IdeaCorrectionReport {
  detectedCorrections: string[];
  suggestedImprovements: string[];
  ambiguities: string[];
}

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

export interface SceneAppearancePlan {
  id: string;
  sceneId: string;
  shotId?: string;
  characterId: string;
  outfit: string;
  clothingColorsAndMaterials: string;
  accessories: string;
  hairState: string;
  makeupDetails: string;
  weatherOrDamageState: string;
  emotionalExpression: string;
  bodyPosture: string;
  props: string;
  characterPosition: string;
  environmentInteraction: string;
  continuityCarryOverNote?: string;
  previewUrl?: string;
  previewMediaId?: string;
  approvalStatus?: 'draft' | 'approved';
  stale?: boolean;
  staleReason?: string;
}

export interface BlueprintChangeRequest {
  id: string;
  fromStage: 'characters' | 'storyboard';
  sceneId?: string;
  shotId?: string;
  targetField: string;
  requestedValue: string;
  reason: string;
  status: 'pending' | 'accepted' | 'dismissed';
  createdAt: string;
}

export interface IdeaReferenceAttachment {
  id: string;
  name: string;
  kind: 'image' | 'video' | 'audio' | 'document' | 'note';
  url?: string;
  mediaId?: string;
  thumbnailUrl?: string;
  note?: string;
  textContent?: string;
  durationSec?: number;
  dimensions?: string;
  palette?: string[];
  lightingHint?: string;
}

export interface CreativeBrief {
  goal: string;
  subgenre?: string;
  secondaryGenres?: string[];
  pace?: 'Slow' | 'Moderate' | 'Fast-paced' | 'Dynamic' | 'Mixed';
  visualStyle?: string;
  dialogueStyle?: 'Natural' | 'Cinematic' | 'Minimal' | 'Emotional' | 'Realistic' | 'Dialogue-Heavy';
  narrationStyle?: 'No Narration' | 'First Person' | 'Third Person' | 'Voiceover' | 'Custom';
  storyComplexity?: 'simple' | 'balanced' | 'detailed';
  sceneDensity?: 'fewer' | 'balanced' | 'dense';
  cameraStyle?: 'Static' | 'Handheld' | 'Tracking' | 'Cinematic Crane' | 'Drone' | 'Mixed';
  dialogueLanguage?: string;
  productionType?: string;
  realismLevel?: string;
  endingPreference?: string;
  audience: string;
  platform: string;
  language: string;
  toneTags: string[];
  targetDurationSec: number;
  styleRef: string;
  cinematicRefs?: string;
  narrationDirection?: string;
  musicDirection?: string;
  soundDesignDirection?: string;
  narrativeStructure?: 'three-act' | 'heros-journey' | 'commercial-hook' | 'documentary-arc';
  creativity: 'low' | 'balanced' | 'experimental';
}

export interface StoryVersionItem {
  id: string;
  versionNo: number;
  label: string;
  ideaNotes: string;
  logline: string;
  storyScript: string;
  creativeBrief?: CreativeBrief;
  blueprintSnapshot?: ProductionBlueprint;
  createdAt: string;
  status: 'draft' | 'approved';
}

export interface FrameVersionItem {
  id: string;
  slot: 'startFrame' | 'endFrame';
  url: string;
  mediaId?: string;
  prompt: string;
  model: string;
  seed?: number;
  createdAt: string;
  approved?: boolean;
  source?: 'generated' | 'uploaded' | 'upscaled';
}

export interface VideoVersionItem {
  id: string;
  url?: string;
  mediaId?: string;
  prompt: string;
  model: string;
  durationSec: number;
  fps?: number;
  seed?: number;
  generationKind?: 'ai' | 'animatic';
  createdAt: string;
  approved?: boolean;
  sourceStartUrl?: string;
  sourceStartMediaId?: string;
  sourceEndUrl?: string;
  sourceEndMediaId?: string;
}

export interface GenerationTaskItem {
  id: string;
  workspace: 'brainstorm' | 'storyboard' | 'characters' | 'images' | 'video';
  label: string;
  status: 'queued' | 'processing' | 'completed' | 'failed' | 'cancelled';
  model: string;
  promptSnapshot: string;
  createdAt: string;
  error?: string;
}

export interface ClipKeyframe {
  id: string;
  timeSec: number;
  zoom?: number;
  posX?: number;
  posY?: number;
  rotation?: number;
  opacity?: number;
}

export interface VolumeKeyframe {
  timeSec: number;
  value: number; // 0..100
}

export interface SubtitleCue {
  id: string;
  startTimeSec: number;
  durationSec: number;
  text: string;
  speaker?: string;
}

export interface SubtitleStyle {
  preset: 'cinema' | 'reels-pop' | 'netflix-bold' | 'cyber-glow';
  fontSize: number;
  color: string;
  accentColor: string;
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

export interface SceneItem {
  id: string;
  order: number;
  title: string;
  description: string;
  visualPrompt: string;
  cameraMove: string;
  lighting: string;
  environmentNote?: string;
  lens?: string;
  negativePrompt?: string;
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
  productionDNA?: ProductionDNA;
  sceneBeats?: SceneBeat[];
  worldLocations?: WorldLocation[];
  heroProps?: HeroProp[];
  castMembers?: CastMember[];
  ideaApprovals?: {
    story: 'draft' | 'pending' | 'approved' | 'revision';
    script: 'draft' | 'pending' | 'approved' | 'revision';
    characters: 'draft' | 'pending' | 'approved' | 'revision';
    scenes: 'draft' | 'pending' | 'approved' | 'revision';
    shots: 'draft' | 'pending' | 'approved' | 'revision';
  };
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

export interface ProductionDNA {
  format: 'short_film' | 'feature' | 'commercial' | 'reel';
  aspectRatio: '2.39:1' | '16:9' | '9:16' | '4:3';
  visualStyle: string;
  genre: string;
  toneArc: string;
  targetRuntimeSec: number;
}

export interface SceneBeat {
  id: string;
  order: number;
  slugline: string;
  summary: string;
  emotionalShift: string;
  characterIds: string[];
  locationId: string;
  propIds: string[];
  estimatedShots: number;
}

export interface WorldLocation {
  id: string;
  name: string;
  intExt: 'INT' | 'EXT' | 'INT/EXT';
  lighting: string;
  atmosphere: string;
  sceneIds: string[];
}

export interface HeroProp {
  id: string;
  name: string;
  linkedCharacterId?: string;
  significance: string;
  sceneIds: string[];
}

export interface ContinuityState {
  id: string;
  label: string;
  visualNotes: string;
  wardrobe: string;
  linkedSceneIds: string[];
  heroImageUrl?: string;
  turnaroundUrls?: {
    front?: string;
    threeQuarter?: string;
    side?: string;
    fullBody?: string;
    back?: string;
    expressions?: string;
  };
}

export interface CastMember {
  id: string;
  name: string;
  age: string;
  role: 'lead' | 'supporting' | 'minor';
  archetype: string;
  physicalDNA: string;
  heightCm?: number;
  linkedPropIds: string[];
  continuityStates: ContinuityState[];
  activeStateId: string;
  voiceProfile: {
    tone: string;
    accent: string;
    pacing: string;
    sampleLine: string;
  };
  isLocked: boolean;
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
  | 'scene_heading'
  | 'action'
  | 'character'
  | 'dialogue'
  | 'parenthetical'
  | 'transition'
  | 'shot'
  | 'note';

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

export interface BreakdownCategoryConfig {
  id: string;
  name: string;
  enabled: boolean;
  order: number;
  custom?: boolean;
}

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

export interface IdeaRequirementField {
  id: string;
  key: string;
  label: string;
  value: string;
  category: IdeaOutputCategory;
  aiSuggested?: boolean;
  provenance?: ValueProvenance;
}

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

export interface AiControlStep {
  id: string;
  label: string;
  status: 'pending' | 'running' | 'done' | 'error';
  detail?: string;
}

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

export type LookbookCategory =
  | 'lighting'
  | 'framing'
  | 'palette'
  | 'texture'
  | 'reference'
  | 'wardrobe';

export interface ColorSwatch {
  id: string;
  name: string;
  hex: string;
  role: string;
}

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

export interface SceneDirectionNote {
  scenePlanId: string;
  blockingNotes: string;
  cameraIntent: string;
  screenDirection: string;
  pacingNotes: string;
  continuityChecklist: string[];
  updatedAt: string;
}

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

export interface ShotCoverageGap {
  scenePlanId: string;
  sceneTitle: string;
  sceneOrder: number;
  kind: 'no_shots' | 'missing_establishing' | 'missing_closeup' | 'missing_continuity';
  severity: 'critical' | 'warning' | 'info';
  message: string;
}

export interface ShotCoverageReport {
  totalScenes: number;
  coveredScenes: number;
  totalShots: number;
  totalDurationSec: number;
  targetDurationSec: number;
  runtimeDriftSec: number;
  gaps: ShotCoverageGap[];
}
