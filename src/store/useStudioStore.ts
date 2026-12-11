import { create } from 'zustand';
import { createJSONStorage, persist, type StateStorage } from 'zustand/middleware';
import { DEFAULT_OPENROUTER_TASK_MODELS } from '../data/openrouterModels';
import { persistImageSourceToVault } from '../utils/mediaDb';
import { characterVersionStamp } from '../services/projectGraph';
import {
  CURRENT_PIPELINE_SCHEMA_VERSION,
  migrateProjectToV42Pipeline,
} from '../services/approvalEngine';
import {
  DEFAULT_IDEA_FOLDERS,
  createDefaultIdeaLabState,
} from '../services/ideaLabEngine';
import type {
  AgentPowerTier,
  AgentRunLog,
  AiControlStatus,
  AudioClipItem,
  AudioVersionItem,
  BlueprintChangeRequest,
  BlueprintScenePlan,
  BlueprintShotPlan,
  BreakdownCategoryConfig,
  CharacterProfile,
  CharacterLookSnapshot,
  CharacterReferenceVersionItem,
  ChatMessage,
  ColorGradeSettings,
  ColorStillItem,
  CustomAgentConfig,
  CustomExportPreset,
  CustomLutItem,
  DirectorsVisionState,
  EngineSettings,
  ExportAssetItem,
  FrameVersionItem,
  GenerationTaskItem,
  IdeaAssetDocument,
  IdeaAssetFolder,
  IdeaLabWorkspaceState,
  IdeaPromptVersion,
  LookbookItem,
  MediaAssetItem,
  PersistedRenderJob,
  VaultFolderItem,
  OptionalAssetSkipRecord,
  OverlayClipItem,
  PipelineSnapshot,
  PreProdStageId,
  ProblemSolverLog,
  ProductionBlueprint,
  ProductionElementItem,
  ProductionMode,
  ProjectSyncMeta,
  SceneAppearancePlan,
  SceneDirectionNote,
  SceneItem,
  ScriptDraftStatus,
  ScriptRevision,
  ScreenplayDocument,
  ShotPromptRevision,
  StageApprovalRecord,
  StoryVersionItem,
  StudioAgentId,
  StudioPageId,
  StudioProject,
  SubtitleCue,
  SubtitleStyle,
  SystemPreferences,
  TimelineMarker,
  TrackId,
  TrackStateItem,
  UIPreferences,
  VideoVersionItem,
} from '../types/studio';

const nowIso = () => new Date().toISOString();
const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;

function createEmptyScreenplay(projectId: string, title: string): ScreenplayDocument {
  return {
    id: uid('scr'),
    projectId,
    title,
    draftStatus: 'concept_draft',
    elements: [
      { id: uid('el'), type: 'scene_heading', content: 'INT. OPENING LOCATION - DAY', order: 0, provenance: 'user_provided', createdAt: nowIso(), updatedAt: nowIso() },
      { id: uid('el'), type: 'action', content: 'Write your opening action here...', order: 1, provenance: 'user_provided', createdAt: nowIso(), updatedAt: nowIso() },
    ],
    sceneMap: {},
    locked: false,
    version: 1,
    createdAt: nowIso(),
    updatedAt: nowIso(),
  };
}

function ensureDirectorsVisionState(project: StudioProject): DirectorsVisionState {
  if (project.directorsVision) return project.directorsVision;
  const bp = project.productionBlueprint;
  return {
    treatment: bp?.creativeDirection.visualStyle || project.creativeBrief?.styleRef || '',
    visualApproach: bp
      ? `${bp.creativeDirection.aspectRatio} framing · ${bp.creativeDirection.tone} tone`
      : `${project.aspectRatio} cinematic visual discipline`,
    lightingPhilosophy:
      bp?.creativeDirection.colorMood || 'Motivated practical key light with controlled shadow separation',
    colorPalette: [
      { id: 'sw_shadow', name: 'Key Shadow', hex: '#141821', role: 'Deep ambient base' },
      { id: 'sw_warm', name: 'Practical Tungsten', hex: '#E89B4B', role: 'Motivated warm key' },
      { id: 'sw_accent', name: 'Hero Accent', hex: '#F04B5B', role: 'Dramatic focal highlight' },
      { id: 'sw_neutral', name: 'Atmosphere Mid', hex: '#64748B', role: 'Cool fill / haze' },
    ],
    lookbookItems: [],
    sceneDirections: {},
    provenance: 'derived',
    updatedAt: nowIso(),
  };
}

function computeStoreShotCode(sceneOrder: number, idxInScene: number): string {
  const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  const suffix =
    idxInScene < letters.length
      ? letters[idxInScene]
      : `${letters[Math.floor(idxInScene / letters.length) - 1] ?? 'A'}${letters[idxInScene % letters.length]}`;
  return `${Math.max(1, sceneOrder)}${suffix}`;
}

function normalizeBlueprintShots(
  scenePlans: BlueprintScenePlan[],
  shotPlans: BlueprintShotPlan[]
): { scenePlans: BlueprintScenePlan[]; shotPlans: BlueprintShotPlan[] } {
  const sceneOrderById = new Map(scenePlans.map((sp) => [sp.id, sp.order]));
  const perSceneCount = new Map<string, number>();

  const nextShots = shotPlans.map((sh, idx) => {
    const spOrder = sceneOrderById.get(sh.scenePlanId) ?? 1;
    const withinIdx = perSceneCount.get(sh.scenePlanId) ?? 0;
    perSceneCount.set(sh.scenePlanId, withinIdx + 1);
    return {
      ...sh,
      shotOrder: idx + 1,
      shotCode: sh.shotCode?.trim() || computeStoreShotCode(spOrder, withinIdx),
    };
  });

  const nextScenes = scenePlans.map((sp) => ({
    ...sp,
    shotIds: nextShots.filter((sh) => sh.scenePlanId === sp.id).map((sh) => sh.id),
    durationSec:
      nextShots
        .filter((sh) => sh.scenePlanId === sp.id)
        .reduce((acc, sh) => acc + Math.max(1, sh.durationSec), 0) || sp.durationSec,
  }));

  return { scenePlans: nextScenes, shotPlans: nextShots };
}

export const defaultColorGrade: ColorGradeSettings = {
  preset: 'Neutral',
  exposure: 0,
  contrast: 8,
  saturation: 5,
  temperature: 0,
  tint: 0,
  vignette: 12,
  lift: { r: 0, g: 0, b: 0 },
  gamma: { r: 0, g: 0, b: 0 },
  gain: { r: 0, g: 0, b: 0 },
  offset: { r: 0, g: 0, b: 0 },
  hslHue: 0,
  hslSat: 50,
  hslLum: 50,
  bypass: false,
  curves: { shadow: 0, midtone: 0, highlight: 0 },
  nodes: { primary: true, lut: true, vignette: true },
};

export const defaultSubtitleStyle: SubtitleStyle = {
  preset: 'cinema',
  fontSize: 24,
  color: '#ffffff',
  accentColor: '#facc15',
  posY: 10,
};

function resolutionForAspect(aspectRatio: StudioProject['aspectRatio']): string {
  switch (aspectRatio) {
    case '9:16':
      return '1080 x 1920 Vertical';
    case '2.39:1':
      return '2560 x 1080 Cinemascope';
    case '1:1':
      return '1080 x 1080 Square';
    default:
      return '1920 x 1080 HD';
  }
}

function createBlankProject(
  title: string,
  genre = '',
  aspectRatio: StudioProject['aspectRatio'] = '16:9',
  fps: StudioProject['fps'] = 24,
  idea = ''
): StudioProject {
  const cleanIdea = idea.trim();
  return {
    id: uid('proj'),
    pipelineSchemaVersion: CURRENT_PIPELINE_SCHEMA_VERSION,
    title,
    logline: cleanIdea,
    genre,
    aspectRatio,
    fps,
    timelineResolution: resolutionForAspect(aspectRatio),
    pixelAspectRatio: aspectRatio === '2.39:1' ? 'Cinemascope' : 'Square',
    originalIdea: cleanIdea,
    ideaNotes: cleanIdea,
    ideaBoard: [],
    projectNotes: '',
    storyScript: '',
    chatHistory: [],
    characters: [],
    scenes: [],
    overlayClips: [],
    subtitles: [],
    colorGrade: { ...defaultColorGrade },
    colorStills: [],
    markers: [],
    mediaLibrary: [],
    markInSec: null,
    markOutSec: null,
    audioClips: [],
    updatedAt: nowIso(),
  };
}

const starterProject: StudioProject = {
  id: 'proj_starter',
  title: 'Neon Monsoon — Short Film',
  logline:
    'A lone courier in rain-soaked future Dhaka races across rooftops to deliver an analog memory drive before midnight.',
  genre: 'Sci-Fi Noir',
  aspectRatio: '16:9',
  fps: 24,
  ideaNotes:
    'Cyberpunk South Asian aesthetic, moody cyan & amber rain reflections, atmospheric synth score, tight 3-scene teaser.',
  storyScript:
    'EXT. ROOFTOP - NIGHT. Rain pours over glowing Bangla neon signs. ARIF checks the glowing drive...',
  chatHistory: [
    {
      id: 'msg_welcome',
      role: 'assistant',
      content:
        'Welcome to **Creator X Studio**! Every change you make on any page—scenes, frames, characters, color nodes, markers, In/Out points, or audio—syncs across the entire studio automatically, just like DaVinci Resolve.',
      timestamp: nowIso(),
    },
  ],
  characters: [
    {
      id: 'char_arif',
      name: 'Arif',
      role: 'Protagonist / Courier',
      age: '26',
      appearance: 'Sharp jawline, wet dark hair, focused eyes, subtle scar on left brow',
      outfit:
        'Matte black waterproof techwear trench coat, glowing cyan collar tag, leather sling pack',
      personality: 'Calm under pressure, resourceful, few words',
      voiceStyle: 'Deep, steady baritone, slight breathy intensity',
      visualPrompt:
        'Cinematic portrait of Arif, 26yo South Asian male courier in matte black waterproof techwear trench coat with subtle cyan collar accent, rain droplets on face, cyberpunk Dhaka rooftop bokeh, 85mm anamorphic lens, ultra detailed',
      seed: 482910,
      updatedAt: nowIso(),
    },
  ],
  scenes: [
    {
      id: 'scene_1',
      order: 1,
      title: 'Rooftop Rain Signal',
      description:
        'Wide establishing shot of Arif standing on a rain-drenched rooftop overlooking neon-lit skyscrapers.',
      visualPrompt:
        'Wide cinematic establishing shot, cyberpunk rooftop in heavy monsoon rain, glowing cyan and amber neon signs reflecting on wet concrete, lone courier in black trench coat silhouetted against skyline, 24mm anamorphic',
      cameraMove: 'Slow dolly-in + subtle crane down',
      lighting: 'High-contrast cyan rim light + warm amber street glow',
      durationSec: 5,
      characterIds: ['char_arif'],
      dialogue: '',
      voiceoverText:
        'In a city where every memory is rented, the real ones never touch the cloud.',
      sfxCues: 'Heavy monsoon rain, distant thunder roll, low city hum',
      musicMood: 'Atmospheric dark synth pad, slow pulse',
      startFrame: {
        prompt:
          'Start frame: Wide shot from behind Arif on wet rooftop overlooking glowing neon skyline in heavy rain',
        status: 'idle',
      },
      endFrame: {
        prompt:
          'End frame: Medium close-up of Arif turning slightly as his collar indicator blinks cyan in the rain',
        status: 'idle',
      },
      videoStatus: 'idle',
      transition: 'crossfade',
      trimStartSec: 0,
      trimEndSec: 5,
      colorTag: 'cyan',
    },
    {
      id: 'scene_2',
      order: 2,
      title: 'The Analog Drive',
      description:
        'Extreme close-up of gloved fingers sliding a weathered brass-and-glass memory cartridge into a handheld scanner.',
      visualPrompt:
        'Macro cinematic close-up, wet tactical gloves holding a glowing amber-and-brass analog memory drive, rain droplets splashing in slow motion, shallow depth of field, moody noir lighting',
      cameraMove: 'Locked macro with micro handheld drift',
      lighting: 'Warm amber core glow from device against cold blue shadows',
      durationSec: 4,
      characterIds: ['char_arif'],
      dialogue: '',
      voiceoverText: 'Twelve minutes to midnight. One chance to deliver it.',
      sfxCues: 'Crisp mechanical click, electronic boot chime, rain patter',
      musicMood: 'Rising arpeggiated synth tension',
      startFrame: {
        prompt: 'Start frame: Wet gloved hand pulling brass memory cartridge from waterproof pouch',
        status: 'idle',
      },
      endFrame: {
        prompt:
          'End frame: Cartridge locked into glowing amber holographic reader showing 12:00 countdown',
        status: 'idle',
      },
      videoStatus: 'idle',
      transition: 'whip-pan',
      trimStartSec: 0,
      trimEndSec: 4,
      colorTag: 'amber',
    },
    {
      id: 'scene_3',
      order: 3,
      title: 'Leap Across the Neon Alley',
      description:
        'Dynamic tracking shot as Arif sprints across puddles and leaps between two rooftop ledges over glowing traffic.',
      visualPrompt:
        'Dynamic low-angle action tracking shot, courier sprinting across rain puddles spraying water, leaping over glowing neon chasm between buildings, cinematic motion blur, volumetric fog',
      cameraMove: 'Fast lateral tracking shot with dramatic tilt',
      lighting: 'Explosive magenta and cyan neon shafts cutting through mist',
      durationSec: 6,
      characterIds: ['char_arif'],
      dialogue: '',
      voiceoverText: '',
      sfxCues: 'Splash footsteps, wind whoosh, distant siren, bass drop',
      musicMood: 'Driving cyberpunk percussion & sub-bass hit',
      startFrame: {
        prompt:
          'Start frame: Low angle of Arif sprinting across wet rooftop ledge, water splashing behind boots',
        status: 'idle',
      },
      endFrame: {
        prompt:
          'End frame: Mid-air silhouette of Arif clearing the neon canyon with skyscrapers below',
        status: 'idle',
      },
      videoStatus: 'idle',
      transition: 'fade-black',
      trimStartSec: 0,
      trimEndSec: 6,
      colorTag: 'violet',
    },
  ],
  colorGrade: defaultColorGrade,
  colorStills: [],
  markers: [
    { id: 'mk_init_1', sec: 5, label: 'Act 2 Beat', color: 'cyan' },
  ],
  mediaLibrary: [],
  markInSec: null,
  markOutSec: null,
  audioClips: [
    {
      id: 'aud_vo_1',
      name: 'VO — Opening Narration',
      type: 'voiceover',
      sceneId: 'scene_1',
      promptOrText:
        'In a city where every memory is rented, the real ones never touch the cloud.',
      startTimeSec: 0.4,
      durationSec: 4.5,
      volume: 92,
      muted: false,
      solo: false,
    },
    {
      id: 'aud_sfx_1',
      name: 'SFX — Monsoon Rain Ambience',
      type: 'sfx',
      sceneId: 'scene_1',
      promptOrText: 'Heavy tropical monsoon rain on concrete rooftop with distant thunder',
      startTimeSec: 0,
      durationSec: 15,
      volume: 60,
      muted: false,
      solo: false,
    },
    {
      id: 'aud_mus_1',
      name: 'Music — Cyberpunk Noir Pulse',
      type: 'music',
      promptOrText: 'Dark atmospheric synthwave pulse, deep sub-bass, Blade Runner mood, 95 BPM',
      startTimeSec: 0,
      durationSec: 15,
      volume: 72,
      muted: false,
      solo: false,
    },
  ],
  updatedAt: nowIso(),
};

const demoProject2 = createBlankProject(
  'Dhaka Street Food 2099',
  'Documentary / Cyberpunk',
  '16:9',
  24,
  'A futuristic culinary mini-documentary exploring glowing rooftop night markets in 2099.'
);

const demoProject3 = createBlankProject(
  'Chrono Watch — Viral Reel',
  'Commercial Ad',
  '9:16',
  30,
  'High-energy luxury watch product commercial with macro water splashes and dramatic lighting.'
);

const initialProjects: StudioProject[] = [starterProject, demoProject2, demoProject3];

const defaultEngineSettings: EngineSettings = {
  mode: 'hybrid',
  localBridgeUrl: 'http://localhost:4310',
  ollamaUrl: 'http://localhost:11434',
  ollamaModel: 'qwen2.5:7b',
  comfyUiUrl: 'http://localhost:8188',
  comfyUiDir: 'F:\\ComfyUI',
  preferredComfyCheckpoint: '',
  autoUpdateLocalEngines: true,
  backgroundDownloadsEnabled: true,
  cpuTextEncoderSafeguard: true,
  localAudioUrl: 'http://localhost:8000',
  upscaylBinaryPath: 'upscayl-bin',
  upscaylModel: 'upscayl-standard-4x',
  upscaylModelsPath: '',
  upscaylScale: 4,
  upscaylFormat: 'png',
  upscaylTileSize: 0,
  upscaylTta: false,
  upscaylGpuId: 'auto',
  upscaylCompression: 0,
  openrouterApiKey: '',
  openrouterTaskModels: { ...DEFAULT_OPENROUTER_TASK_MODELS },
  agentPowerTier: 'balanced',
  agentPowerOverrides: {},
  geminiApiKey: '',
  groqApiKey: '',
  huggingfaceToken: '',
};

export const defaultSystemPreferences: SystemPreferences = {
  systemMemoryGb: 32,
  limitMemoryPct: 75,
  limitFusionCachePct: 55,
  gpuProcessingAuto: true,
  gpuProcessingMode: 'Vulkan',
  useNeuralEngine: true,
  gpuSelectionAuto: false,
  selectedGpuIndices: [0],
  mediaStoragePath: 'IndexedDB://CreatorX_MediaVault',
  autoCleanCache: false,
  hardwareDecode: true,
  gpuDecodeH264Hevc: true,
  preserve10BitPipeline: true,
  proxyResolution: 'full',
  audioSampleRate: 48000,
  audioBufferSize: 512,
  audioOutputDevice: 'Default System Output',
  videoMonitorBitDepth: '10-bit',
  enabledVideoPlugins: [
    'Resolve FX Color & Film',
    'ComfyUI Flux/XL Bridge',
    'Upscayl Vulkan x4',
    'Wan 2.2 / LTX Motion',
    'LUT 3D Cube Processor',
  ],
  enabledAudioPlugins: [
    'Fairlight Dynamics Compressor',
    'Parametric 6-Band EQ',
    'De-Esser / Limiter',
    'Kokoro & System TTS',
    'Web Audio Foley Synth',
  ],
  controlPanelProfile: 'Standard',
  jogWheelSensitivity: 1.0,
  artistName: 'Creator X Studio',
  autoSaveIntervalMin: 3,
  createBackupSnapshots: true,
  defaultProjectFps: 24,
  maxConcurrentAgents: 2,
  renderPriority: 'normal',
  autoRetryFailedJobs: true,
  bridgePollSec: 15,
  youtubeHandle: '',
  vimeoHandle: '',
  frameIoWorkspace: '',
  enableExperimentalShaders: false,
  strictLoopbackBridge: true,
};

export const defaultUIPreferences: UIPreferences = {
  language: 'English',
  reloadLastProjectOnStartup: false,
  optimizeVerticalLayout: true,
  showFocusIndicators: false,
  showFontPreviews: true,
  grayUiBackground: false,
  grayViewerBackground: true,
  resizeToSquarePixels: true,
  showOriginalMediaAspect: true,
  delayViewerDisplay: false,
  viewerDelayFrames: 0,
  singleFieldWhenPaused: false,
  stopOnDroppedFrame: false,
  stopRenderOnError: true,
  showPlayheadShadow: false,
  twoDTimelineScrolling: true,
  timelineSortOrder: 'recentlyUsed',
  uiScale: 'auto',
  showSafeAreaGuides: false,
  alwaysShowAiBar: true,
  showSubtitleRegions: true,
  spellingDictionary: 'en-US',
  autoSpellCheck: true,
  liveSave: true,
  backupRevisionsLimit: 10,
  renderCacheMode: 'smart',
  backgroundCacheRender: true,
  defaultSceneDurationSec: 5,
  defaultTransition: 'crossfade',
  rippleEditDefault: false,
  colorScience: 'DaVinci YRGB',
  timelineColorSpace: 'Rec.709',
  colorWheelSensitivity: 1.0,
  defaultAudioFormat: 'stereo',
  defaultCrossfadeMs: 60,
  defaultLoudnessLufs: -14,
  autoDuckMusicOnVo: true,
  showAllFramesScrub: true,
  audioScrubbing: true,
  mouseWheelZoomsTimeline: false,
  metadataAuthor: '',
  metadataCopyright: '',
  metadataCameraPreset: 'ARRI Alexa 35 / 35mm Anamorphic',
};

function stripVolatileOrBase64Url(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('blob:') || url.startsWith('data:')) return undefined;
  return url;
}

export function sanitizeProjectForStorage(proj: StudioProject): StudioProject {
  return {
    ...proj,
    ideaReferenceAttachments: proj.ideaReferenceAttachments?.map((att) => ({
      ...att,
      url: stripVolatileOrBase64Url(att.url),
    })),
    sceneAppearances: proj.sceneAppearances?.map((app) => ({
      ...app,
      previewUrl: stripVolatileOrBase64Url(app.previewUrl),
    })),
    characters: proj.characters.map((c) => ({
      ...c,
      referenceImageUrl: stripVolatileOrBase64Url(c.referenceImageUrl),
      upscaledImageUrl: stripVolatileOrBase64Url(c.upscaledImageUrl),
      turnaround: c.turnaround
        ? {
            ...c.turnaround,
            fullBody: stripVolatileOrBase64Url(c.turnaround.fullBody),
            front: stripVolatileOrBase64Url(c.turnaround.front),
            side: stripVolatileOrBase64Url(c.turnaround.side),
            threeQuarter: stripVolatileOrBase64Url(c.turnaround.threeQuarter),
            back: stripVolatileOrBase64Url(c.turnaround.back),
            expressions: stripVolatileOrBase64Url(c.turnaround.expressions),
          }
        : undefined,
      referenceVersions: c.referenceVersions?.map((rv) => ({
        ...rv,
        url: stripVolatileOrBase64Url(rv.url),
      })),
      outfitVariants: c.outfitVariants?.map((ov) => ({
        ...ov,
        imageUrl: stripVolatileOrBase64Url(ov.imageUrl),
      })),
    })),
    scenes: proj.scenes.map((s) => {
      const cleanStartUrl = stripVolatileOrBase64Url(s.startFrame.imageUrl);
      const cleanStartUpscaled = stripVolatileOrBase64Url(s.startFrame.upscaledUrl);
      const cleanEndUrl = stripVolatileOrBase64Url(s.endFrame.imageUrl);
      const cleanEndUpscaled = stripVolatileOrBase64Url(s.endFrame.upscaledUrl);
      const cleanVideoUrl = stripVolatileOrBase64Url(s.videoUrl);
      return {
        ...s,
        startFrame: {
          ...s.startFrame,
          imageUrl: cleanStartUrl,
          upscaledUrl: cleanStartUpscaled,
          status:
            !cleanStartUrl && !s.startFrame.mediaId && s.startFrame.status === 'ready'
              ? 'idle'
              : s.startFrame.status,
        },
        endFrame: {
          ...s.endFrame,
          imageUrl: cleanEndUrl,
          upscaledUrl: cleanEndUpscaled,
          status:
            !cleanEndUrl && !s.endFrame.mediaId && s.endFrame.status === 'ready'
              ? 'idle'
              : s.endFrame.status,
        },
        frameVersions: s.frameVersions
          ?.filter((fv) => Boolean(fv.mediaId || stripVolatileOrBase64Url(fv.url)))
          .map((fv) => ({
            ...fv,
            url: stripVolatileOrBase64Url(fv.url) || '',
          })),
        videoUrl: cleanVideoUrl,
        videoStatus: !cleanVideoUrl && !s.videoMediaId && s.videoStatus === 'ready' ? 'idle' : s.videoStatus,
        environmentRefUrl: stripVolatileOrBase64Url(s.environmentRefUrl),
        videoVersions: s.videoVersions?.map((v) => ({
          ...v,
          url: stripVolatileOrBase64Url(v.url),
          sourceStartUrl: stripVolatileOrBase64Url(v.sourceStartUrl),
          sourceEndUrl: stripVolatileOrBase64Url(v.sourceEndUrl),
        })),
      };
    }),
    colorStills: (proj.colorStills ?? []).map((st) => ({
      ...st,
      previewUrl: stripVolatileOrBase64Url(st.previewUrl),
    })),
    audioClips: proj.audioClips.map((a) => ({
      ...a,
      audioUrl: stripVolatileOrBase64Url(a.audioUrl),
      versions: a.versions?.map((v) => ({
        ...v,
        url: stripVolatileOrBase64Url(v.url),
      })),
    })),
    mediaLibrary: (proj.mediaLibrary ?? [])
      .filter((m) => Boolean(m.mediaId || stripVolatileOrBase64Url(m.url)))
      .map((m) => ({
        ...m,
        url: stripVolatileOrBase64Url(m.url) || '',
      })),
    vaultFolders: proj.vaultFolders ?? [],
    renderQueue: proj.renderQueue ?? [],
    customExportPresets: proj.customExportPresets ?? [],
    exportHistory: (proj.exportHistory ?? [])
      .filter((ex) =>
        Boolean(ex.mediaId || stripVolatileOrBase64Url(ex.url) || ex.status === 'failed')
      )
      .map((ex) => ({
        ...ex,
        url: ex.url ? stripVolatileOrBase64Url(ex.url) || undefined : undefined,
      })),
  };
}

let lastPersistedJson: string | null = null;
let isInternalStatusUpdate = false;
let storageStatusSink: ((state: 'saving' | 'saved' | 'error', error: string | null) => void) | null =
  null;

const safeStudioStorage: StateStorage = {
  getItem: (name) => {
    if (typeof localStorage === 'undefined') return null;
    try {
      const val = localStorage.getItem(name);
      lastPersistedJson = val;
      return val;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to read browser localStorage.';
      queueMicrotask(() => storageStatusSink?.('error', msg));
      return null;
    }
  },
  setItem: (name, value) => {
    if (typeof localStorage === 'undefined' || isInternalStatusUpdate || value === lastPersistedJson) {
      return;
    }
    isInternalStatusUpdate = true;
    storageStatusSink?.('saving', null);
    isInternalStatusUpdate = false;

    try {
      localStorage.setItem(name, value);
      lastPersistedJson = value;
      queueMicrotask(() => {
        isInternalStatusUpdate = true;
        storageStatusSink?.('saved', null);
        isInternalStatusUpdate = false;
      });
    } catch (err) {
      const isQuota =
        err instanceof DOMException &&
        (err.name === 'QuotaExceededError' || err.name === 'NS_ERROR_DOM_QUOTA_REACHED');
      const msg = isQuota
        ? 'Browser storage quota exceeded. Export a .cxproj.json backup or remove unused projects.'
        : err instanceof Error
        ? `Save failed: ${err.message}`
        : 'Failed to persist project to localStorage.';
      console.error('[Creator X Studio] Persistence error:', err);
      queueMicrotask(() => {
        isInternalStatusUpdate = true;
        storageStatusSink?.('error', msg);
        isInternalStatusUpdate = false;
      });
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
      lastPersistedJson = null;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to clear localStorage key.';
      queueMicrotask(() => storageStatusSink?.('error', msg));
    }
  },
};
function syncProjectList(projects: StudioProject[], updated: StudioProject): StudioProject[] {
  const exists = projects.some((p) => p.id === updated.id);
  if (!exists) return [updated, ...projects];
  return projects.map((p) => (p.id === updated.id ? updated : p));
}

const PRE_PROD_ORDER: PreProdStageId[] = ['brainstorm', 'characters', 'storyboard', 'images', 'video'];

function markDownstreamStagesStale(
  approvals: Partial<Record<PreProdStageId, StageApprovalRecord>> | undefined,
  changedStage: PreProdStageId,
  reason: string
): Partial<Record<PreProdStageId, StageApprovalRecord>> {
  const base: Partial<Record<PreProdStageId, StageApprovalRecord>> = { ...(approvals ?? {}) };
  const idx = PRE_PROD_ORDER.indexOf(changedStage);
  if (idx === -1) return base;
  for (let i = idx + 1; i < PRE_PROD_ORDER.length; i += 1) {
    const depStage = PRE_PROD_ORDER[i];
    const existing = base[depStage];
    if (existing?.approved) {
      base[depStage] = {
        ...existing,
        approved: false,
        status: 'stale',
        stale: true,
        staleReason: reason,
      };
    }
  }
  return base;
}

const STORY_META_FIELDS = new Set<keyof StudioProject>([
  'title',
  'logline',
  'genre',
  'aspectRatio',
  'ideaNotes',
  'storyScript',
  'creativeBrief',
]);

const STORYBOARD_SCENE_FIELDS = new Set<keyof SceneItem>([
  'title',
  'description',
  'visualPrompt',
  'cameraMove',
  'lighting',
  'durationSec',
  'characterIds',
  'dialogue',
  'voiceoverText',
  'sfxCues',
  'musicMood',
  'transition',
  'shotType',
  'cameraAngle',
  'lensComposition',
  'atmosphere',
  'narrativePurpose',
  'location',
  'timeOfDay',
  'continuityNotes',
]);

const CHARACTER_IDENTITY_FIELDS = new Set<keyof CharacterProfile>([
  'name',
  'age',
  'appearance',
  'outfit',
  'personality',
  'voiceStyle',
  'visualPrompt',
  'facialTraits',
  'hairstyle',
  'skinTone',
  'bodyProportions',
  'expressionGuidelines',
  'lockLevel',
  'continuityRules',
  'referenceImageUrl',
  'referenceMediaId',
  'turnaround',
  'approvalStatus',
]);

const MAX_HISTORY = 30;

function pushHistory(past: StudioProject[], snapshot: StudioProject): StudioProject[] {
  const next = [...past, snapshot];
  return next.length > MAX_HISTORY ? next.slice(next.length - MAX_HISTORY) : next;
}

export interface HandoffContext {
  from: StudioPageId;
  to: StudioPageId;
  summary: string;
  timestamp: string;
  characterId?: string;
  referenceMediaIds?: string[];
}

interface StudioState {
  activePage: StudioPageId;
  selectedSceneId: string | null;
  selectedCharacterId: string | null;
  playheadSec: number;
  settingsOpen: boolean;
  localBridgeOnline: boolean;
  saveState: 'saved' | 'saving' | 'error';
  saveError: string | null;
  handoffContext: HandoffContext | null;
  generationTasks: GenerationTaskItem[];
  agentRunLogs: AgentRunLog[];
  aiControlStatus: AiControlStatus;
  projects: StudioProject[];
  project: StudioProject;
  past: StudioProject[];
  future: StudioProject[];
  engineSettings: EngineSettings;
  systemPreferences: SystemPreferences;
  uiPreferences: UIPreferences;
  activeScreenplayId?: string;
  screenplayDocuments?: ScreenplayDocument[];

  setActivePage: (page: StudioPageId) => void;
  setSelectedSceneId: (id: string | null) => void;
  setSelectedCharacterId: (id: string | null) => void;
  setPlayheadSec: (sec: number) => void;
  setSettingsOpen: (open: boolean) => void;
  setLocalBridgeOnline: (online: boolean) => void;
  retrySaveProject: () => void;
  dismissSaveError: () => void;
  handoffToPage: (
    to: StudioPageId,
    summary: string,
    extra?: { characterId?: string; referenceMediaIds?: string[] }
  ) => void;
  clearHandoffContext: () => void;
  setStageApproval: (
    stage: PreProdStageId,
    approved: boolean,
    note?: string,
    versionSnapshot?: string
  ) => void;
  rejectStageApproval: (stage: PreProdStageId, reason: string) => void;
  setOptionalAssetSkip: (
    assetKind: OptionalAssetSkipRecord['assetKind'],
    skipped: boolean,
    reason: string
  ) => void;
  registerCustomAgent: (agent: Omit<CustomAgentConfig, 'id' | 'createdAt'> & { id?: `custom-${string}` }) => CustomAgentConfig;
  removeCustomAgent: (id: `custom-${string}`) => void;
  toggleAgentEnabled: (id: StudioAgentId, enabled: boolean) => void;
  setAgentPowerOverride: (id: StudioAgentId, tier: AgentPowerTier | null) => void;
  addProblemSolverLog: (log: Omit<ProblemSolverLog, 'id' | 'createdAt'>) => void;
  appendAudioClipVersion: (clipId: string, version: Omit<AudioVersionItem, 'id' | 'createdAt'>) => void;
  renameProject: (projectId: string, title: string) => void;
  toggleArchiveProject: (projectId: string, archived?: boolean) => void;
  logAgentRun: (entry: Omit<AgentRunLog, 'id' | 'createdAt'>) => string;
  updateAgentRun: (id: string, patch: Partial<AgentRunLog>) => void;
  clearAgentLogs: () => void;
  addGenerationTask: (task: Omit<GenerationTaskItem, 'id' | 'createdAt'>) => string;
  updateGenerationTask: (id: string, patch: Partial<GenerationTaskItem>) => void;
  clearCompletedTasks: () => void;
  saveStoryVersion: (label?: string, status?: 'draft' | 'approved') => void;
  restoreStoryVersion: (versionId: string) => void;
  setStoryVersionStatus: (versionId: string, status: 'draft' | 'approved') => void;
  addIdeaBoardItem: (
    item: Omit<import('../types/studio').IdeaBoardItem, 'id' | 'createdAt' | 'updatedAt'>
  ) => import('../types/studio').IdeaBoardItem;
  updateIdeaBoardItem: (
    id: string,
    patch: Partial<import('../types/studio').IdeaBoardItem>
  ) => void;
  deleteIdeaBoardItem: (id: string) => void;
  resetIdeaWorkspace: (opts?: { keepIdeaBoard?: boolean }) => void;
  updateProductionBlueprint: (
    updater: Partial<ProductionBlueprint> | ((prev: ProductionBlueprint) => ProductionBlueprint),
    dirtyFieldLabel?: string
  ) => void;
  saveBlueprintVersion: (label?: string) => void;
  restoreBlueprintVersion: (versionId: string) => void;
  appendCharacterReferenceVersion: (
    charId: string,
    version: Omit<CharacterReferenceVersionItem, 'id' | 'createdAt'>
  ) => void;
  upsertSceneAppearance: (plan: SceneAppearancePlan) => void;
  updateSceneAppearance: (id: string, patch: Partial<SceneAppearancePlan>) => void;
  propagateAppearanceStateForward: (
    fromSceneId: string,
    characterId: string,
    weatherOrDamageState: string
  ) => void;
  addBlueprintChangeRequest: (
    req: Omit<BlueprintChangeRequest, 'id' | 'createdAt' | 'status'>
  ) => void;
  resolveBlueprintChangeRequest: (id: string, action: 'accepted' | 'dismissed') => void;
  duplicateCharacter: (id: string) => void;
  appendSceneFrameVersion: (sceneId: string, version: Omit<FrameVersionItem, 'id' | 'createdAt'>) => void;
  appendSceneVideoVersion: (sceneId: string, version: Omit<VideoVersionItem, 'id' | 'createdAt'>) => void;
  /** Accept the latest Cast looks for a shot: clears pins and flags it for regeneration. */
  resyncShotCharacters: (sceneId: string) => void;
  /** Lock a shot to a specific Cast look version (null = unpin and follow latest). */
  pinShotCharacterVersion: (sceneId: string, characterId: string, version: number | null) => void;

  // Resolve-style Undo / Redo
  undo: () => void;
  redo: () => void;

  // Multi-Project Library Actions
  createProject: (opts: {
    title: string;
    genre?: string;
    aspectRatio?: StudioProject['aspectRatio'];
    fps?: StudioProject['fps'];
    idea?: string;
  }) => StudioProject;
  switchProject: (projectId: string) => void;
  duplicateProject: (projectId: string) => void;
  deleteProject: (projectId: string) => void;

  updateProjectMeta: (patch: Partial<StudioProject>) => void;
  addChatMessage: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => void;
  clearChat: () => void;

  // Timeline In/Out & Markers (synced across Edit, Color, Audio, Deliver)
  setMarkIn: (sec: number | null) => void;
  setMarkOut: (sec: number | null) => void;
  clearInOut: () => void;
  addMarker: (sec: number, label?: string, color?: TimelineMarker['color']) => void;
  deleteMarker: (id: string) => void;

  // Global Media Asset Pool & Smart Asset Vault
  addMediaAsset: (asset: Omit<MediaAssetItem, 'id' | 'createdAt'>) => string;
  updateMediaAsset: (id: string, patch: Partial<MediaAssetItem>) => void;
  duplicateMediaAsset: (id: string, targetFolder?: string) => string | null;
  deleteMediaAsset: (id: string) => void;
  createVaultFolder: (name: string, parentPath?: string) => string;
  renameVaultFolder: (id: string, name: string) => void;
  deleteVaultFolder: (id: string) => void;

  // Export & Deliver Persistence
  addExportAsset: (item: Omit<ExportAssetItem, 'id' | 'createdAt'>) => string;
  updateExportAsset: (id: string, patch: Partial<ExportAssetItem>) => void;
  setRenderQueue: (queue: PersistedRenderJob[]) => void;
  addCustomExportPreset: (preset: Omit<CustomExportPreset, 'id' | 'createdAt'>) => string;
  deleteCustomExportPreset: (id: string) => void;

  // Color Stills
  addColorStill: (name: string, previewUrl?: string) => void;
  deleteColorStill: (id: string) => void;

  addScene: (partial?: Partial<SceneItem>) => void;
  createPipelineSnapshot: (label?: string, stage?: StudioPageId) => PipelineSnapshot;
  restorePipelineSnapshot: (snapshotId: string) => void;
  markUpstreamChanged: (stage: StudioPageId, note?: string) => void;
  addCameraAngleShot: (
    sceneId: string,
    preset?: { shotType?: string; cameraAngle?: string; durationSec?: number; titleSuffix?: string }
  ) => string | null;
  syncPipelineAcrossPages: (
    sourceStage: 'idea' | 'cast' | 'storyboard' | 'image' | 'video'
  ) => { syncedCharacters: number; syncedScenes: number };
  updateIdeaLab: (patch: Partial<IdeaLabWorkspaceState>, markDownstream?: boolean) => void;
  saveIdeaPromptVersion: (note?: string) => IdeaPromptVersion;
  restoreIdeaPromptVersion: (versionId: string) => void;
  ensureDefaultIdeaFolders: () => IdeaAssetFolder[];
  createIdeaFolder: (name: string) => IdeaAssetFolder;
  renameIdeaFolder: (folderId: string, name: string) => void;
  deleteIdeaFolder: (folderId: string) => void;
  saveIdeaDocument: (
    doc: Omit<IdeaAssetDocument, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }
  ) => IdeaAssetDocument;
  renameIdeaDocument: (docId: string, title: string) => void;
  duplicateIdeaDocument: (docId: string) => IdeaAssetDocument | null;
  moveIdeaDocument: (docId: string, targetFolderId: string) => void;
  archiveIdeaDocument: (docId: string) => void;
  deleteIdeaDocument: (docId: string) => void;
  syncIdeaLabToPipeline: () => void;
  setProductionMode: (mode: ProductionMode) => void;
  lockProjectScript: (revisionLabel?: string, revisionColor?: string) => void;
  unlockProjectScriptAsNewDraft: () => void;

  // Screenplay Management
  createScreenplay: (title?: string) => ScreenplayDocument;
  setActiveScreenplay: (id: string) => void;
  updateScreenplay: (id: string, patch: Partial<ScreenplayDocument>) => void;
  deleteScreenplay: (id: string) => void;
  duplicateScreenplay: (id: string) => ScreenplayDocument | null;
  saveScreenplayRevision: (screenplayId: string, label?: string, changeSummary?: string) => void;
  restoreScreenplayRevision: (revisionId: string) => void;

  // Director's Vision, Lookbook & Shot List Editor
  updateDirectorsVision: (patch: Partial<DirectorsVisionState>) => void;
  addLookbookItem: (item: Omit<LookbookItem, 'id' | 'createdAt' | 'updatedAt'>) => LookbookItem;
  updateLookbookItem: (id: string, patch: Partial<LookbookItem>) => void;
  deleteLookbookItem: (id: string) => void;
  upsertSceneDirection: (
    scenePlanId: string,
    patch: Partial<Omit<SceneDirectionNote, 'scenePlanId' | 'updatedAt'>>
  ) => void;
  addBlueprintShotPlan: (
    shot: Omit<BlueprintShotPlan, 'id' | 'shotOrder'>
  ) => BlueprintShotPlan | null;
  updateBlueprintShotPlan: (shotId: string, patch: Partial<BlueprintShotPlan>) => void;
  deleteBlueprintShotPlan: (shotId: string) => void;
  reorderBlueprintShotPlan: (shotId: string, direction: 'up' | 'down') => void;
  syncShotPlansToScenes: () => { added: number; updated: number };

  ensureDefaultBreakdownCategories: () => BreakdownCategoryConfig[];
  addBreakdownCategory: (name: string) => BreakdownCategoryConfig;
  renameBreakdownCategory: (id: string, name: string) => void;
  toggleBreakdownCategory: (id: string, enabled: boolean) => void;
  addProductionElement: (el: Omit<ProductionElementItem, 'id'>) => ProductionElementItem;
  updateProductionElement: (id: string, patch: Partial<ProductionElementItem>) => void;
  deleteProductionElement: (id: string) => void;
  insertSceneAtIndex: (index: number, partial?: Partial<SceneItem>) => void;
  updateScene: (id: string, patch: Partial<SceneItem>) => void;
  saveShotPromptRevision: (sceneId: string, label?: string) => void;
  splitSceneAtOffset: (id: string, splitOffsetSec: number) => void;
  splitAllTracksAtPlayhead: (sec: number) => void;
  rollEditBetweenScenes: (leftId: string, rightId: string, deltaSec: number) => void;
  duplicateScene: (id: string) => void;
  batchUpdateScenes: (ids: string[], patch: Partial<SceneItem>) => void;
  deleteScene: (id: string) => void;
  reorderScenes: (fromIndex: number, toIndex: number) => void;

  // V2 Overlay / Titles / Generators Track
  addOverlayClip: (clip: Omit<OverlayClipItem, 'id'>) => OverlayClipItem;
  updateOverlayClip: (id: string, patch: Partial<OverlayClipItem>) => void;
  deleteOverlayClip: (id: string) => void;

  // ST1 Subtitle Track (Editable Timed Captions + Reels/Cinema Styles)
  addSubtitleCue: (cue: Omit<SubtitleCue, 'id'>) => SubtitleCue;
  updateSubtitleCue: (id: string, patch: Partial<SubtitleCue>) => void;
  deleteSubtitleCue: (id: string) => void;
  autoGenerateSubtitlesFromScenes: () => void;
  updateSubtitleStyle: (patch: Partial<SubtitleStyle>) => void;

  // Per-Track Resolve Header States (Lock / Visibility / Mute / Solo) + Dynamic Layer Counts
  updateTrackState: (trackId: TrackId, patch: Partial<TrackStateItem>) => void;
  addVideoTrack: () => void;
  removeVideoTrack: () => void;
  addAudioTrack: () => void;
  removeAudioTrack: () => void;
  applyGeneratedPipeline: (payload: {
    title: string;
    logline: string;
    genre: string;
    aspectRatio: StudioProject['aspectRatio'];
    ideaNotes: string;
    originalIdea?: string;
    storyScript: string;
    characters: CharacterProfile[];
    scenes: SceneItem[];
    audioClips: AudioClipItem[];
    productionBlueprint?: ProductionBlueprint;
    sceneAppearances?: SceneAppearancePlan[];
  }) => void;

  addCharacter: (partial?: Partial<CharacterProfile>) => void;
  updateCharacter: (id: string, patch: Partial<CharacterProfile>) => void;
  deleteCharacter: (id: string) => void;

  updateColorGrade: (patch: Partial<ColorGradeSettings>) => void;
  resetColorGrade: () => void;
  updateSceneColorGrade: (sceneId: string, patch: Partial<ColorGradeSettings>) => void;
  resetSceneColorGrade: (sceneId: string) => void;
  copyClipGradeToAll: (sceneId: string) => void;
  addCustomLut: (lut: Omit<CustomLutItem, 'id' | 'createdAt'>) => void;
  deleteCustomLut: (id: string) => void;
  hydrateProjectMediaUrls: (urlMap: Record<string, string>) => void;

  addAudioClip: (clip: Omit<AudioClipItem, 'id'>) => void;
  updateAudioClip: (id: string, patch: Partial<AudioClipItem>) => void;
  deleteAudioClip: (id: string) => void;

  updateEngineSettings: (patch: Partial<EngineSettings>) => void;
  setAiControlStatus: (patch: Partial<AiControlStatus>) => void;
  clearAiControlStatus: () => void;
  updateSystemPreferences: (patch: Partial<SystemPreferences>) => void;
  updateUIPreferences: (patch: Partial<UIPreferences>) => void;
  replaceAllPreferences: (payload: {
    engineSettings: EngineSettings;
    systemPreferences: SystemPreferences;
    uiPreferences: UIPreferences;
  }) => void;
  resetAllPreferences: () => void;
  autoColorBalance: () => void;
  importProjectJson: (project: StudioProject) => void;
  resetToStarterProject: () => void;
}

export const useStudioStore = create<StudioState>()(
  persist(
    (set, get) => ({
      activePage: 'brainstorm',
      selectedSceneId: 'scene_1',
      selectedCharacterId: 'char_arif',
      playheadSec: 0,
      settingsOpen: false,
      localBridgeOnline: false,
      saveState: 'saved',
      saveError: null,
      handoffContext: null,
      generationTasks: [],
      agentRunLogs: [],
      aiControlStatus: {
        busy: false,
        activeTask: null,
        activeAgent: null,
        currentStep: null,
        lastCommand: null,
        lastSummary: null,
        executedActions: [],
        progressPercent: 0,
        steps: [],
        canUndo: false,
        updatedAt: 0,
      },
      projects: initialProjects,
      project: starterProject,
      past: [],
      future: [],
      engineSettings: defaultEngineSettings,
      systemPreferences: defaultSystemPreferences,
      uiPreferences: defaultUIPreferences,

      setActivePage: (page) => set({ activePage: page }),
      setSelectedSceneId: (id) => set({ selectedSceneId: id }),
      setSelectedCharacterId: (id) => set({ selectedCharacterId: id }),
      setPlayheadSec: (sec) => set({ playheadSec: Math.max(0, sec) }),
      setSettingsOpen: (open) => set({ settingsOpen: open }),
      setLocalBridgeOnline: (online) => set({ localBridgeOnline: online }),

      retrySaveProject: () => {
        lastPersistedJson = null;
        set((state) => {
          const bumped = { ...state.project, updatedAt: nowIso() };
          return {
            project: bumped,
            projects: syncProjectList(state.projects, bumped),
          };
        });
      },

      dismissSaveError: () => set({ saveError: null }),

      handoffToPage: (to, summary, extra) =>
        set((state) => ({
          activePage: to,
          handoffContext: {
            from: state.activePage,
            to,
            summary,
            timestamp: nowIso(),
            ...(extra ?? {}),
          },
        })),

      clearHandoffContext: () => set({ handoffContext: null }),

      setStageApproval: (stage, approved, note, versionSnapshot) =>
        set((state) => {
          const prevApprovals = state.project.stageApprovals ?? {};
          const nextApprovals: Partial<Record<PreProdStageId, StageApprovalRecord>> = approved
            ? {
                ...prevApprovals,
                [stage]: {
                  approved: true,
                  status: 'approved',
                  approvedAt: nowIso(),
                  stale: false,
                  staleReason: undefined,
                  versionSnapshot,
                  note,
                },
              }
            : markDownstreamStagesStale(
                {
                  ...prevApprovals,
                  [stage]: {
                    approved: false,
                    status: 'rejected',
                    approvedAt: prevApprovals[stage]?.approvedAt,
                    stale: false,
                    note,
                  },
                },
                stage,
                `Upstream stage "${stage}" approval was withdrawn.`
              );
          const updated: StudioProject = {
            ...state.project,
            stageApprovals: nextApprovals,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      rejectStageApproval: (stage, reason) =>
        set((state) => {
          const prevApprovals = state.project.stageApprovals ?? {};
          const nextApprovals = markDownstreamStagesStale(
            {
              ...prevApprovals,
              [stage]: {
                approved: false,
                status: 'rejected',
                approvedAt: prevApprovals[stage]?.approvedAt,
                stale: false,
                staleReason: reason,
                note: reason,
              },
            },
            stage,
            `Stage "${stage}" rejected: ${reason}`
          );
          const updated: StudioProject = {
            ...state.project,
            stageApprovals: nextApprovals,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      setOptionalAssetSkip: (assetKind, skipped, reason) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            optionalSkips: {
              ...(state.project.optionalSkips ?? {}),
              [assetKind]: {
                assetKind,
                skipped,
                reason: reason.trim() || (skipped ? 'Marked optional by director' : ''),
                updatedAt: nowIso(),
              },
            },
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      registerCustomAgent: (agent) => {
        const created: CustomAgentConfig = {
          ...agent,
          id: agent.id ?? (`custom-${uid('ag')}` as `custom-${string}`),
          createdAt: nowIso(),
        };
        set((state) => {
          const existing = state.project.customAgents ?? [];
          const deduped = [created, ...existing.filter((a) => a.id !== created.id)].slice(0, 20);
          const updated: StudioProject = {
            ...state.project,
            customAgents: deduped,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return created;
      },

      removeCustomAgent: (id) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            customAgents: (state.project.customAgents ?? []).filter((a) => a.id !== id),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      toggleAgentEnabled: (id, enabled) =>
        set((state) => {
          const prevDisabled = new Set(state.engineSettings.disabledAgents ?? []);
          if (enabled) prevDisabled.delete(id);
          else prevDisabled.add(id);
          return {
            engineSettings: {
              ...state.engineSettings,
              disabledAgents: Array.from(prevDisabled),
            },
          };
        }),

      setAgentPowerOverride: (id, tier) =>
        set((state) => {
          const overrides = { ...(state.engineSettings.agentPowerOverrides ?? {}) };
          if (tier === null) delete overrides[id];
          else overrides[id] = tier;
          return {
            engineSettings: {
              ...state.engineSettings,
              agentPowerOverrides: overrides,
            },
          };
        }),

      addProblemSolverLog: (log) =>
        set((state) => {
          const entry: ProblemSolverLog = { ...log, id: uid('pslog'), createdAt: nowIso() };
          const updated: StudioProject = {
            ...state.project,
            problemSolverLogs: [entry, ...(state.project.problemSolverLogs ?? [])].slice(0, 40),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      appendAudioClipVersion: (clipId, version) =>
        set((state) => {
          const ver: AudioVersionItem = { ...version, id: uid('aver'), createdAt: nowIso() };
          const updated: StudioProject = {
            ...state.project,
            audioClips: state.project.audioClips.map((a) =>
              a.id === clipId
                ? {
                    ...a,
                    audioUrl: ver.url ?? a.audioUrl,
                    audioMediaId: ver.mediaId ?? a.audioMediaId,
                    durationSec: ver.durationSec || a.durationSec,
                    promptOrText: ver.promptOrText || a.promptOrText,
                    versions: [ver, ...(a.versions ?? [])].slice(0, 15),
                  }
                : a
            ),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      renameProject: (projectId, title) =>
        set((state) => {
          const trimmed = title.trim();
          if (!trimmed) return state;
          const nextProjects = state.projects.map((p) =>
            p.id === projectId ? { ...p, title: trimmed, updatedAt: nowIso() } : p
          );
          const nextActive =
            state.project.id === projectId
              ? { ...state.project, title: trimmed, updatedAt: nowIso() }
              : state.project;
          return {
            projects: nextProjects,
            project: nextActive,
          };
        }),

      toggleArchiveProject: (projectId, archived) =>
        set((state) => {
          const nextProjects = state.projects.map((p) =>
            p.id === projectId
              ? { ...p, archived: archived ?? !p.archived, updatedAt: nowIso() }
              : p
          );
          const nextActive =
            state.project.id === projectId
              ? { ...state.project, archived: archived ?? !state.project.archived, updatedAt: nowIso() }
              : state.project;
          return {
            projects: nextProjects,
            project: nextActive,
          };
        }),

      logAgentRun: (entry) => {
        const id = uid('ag');
        const created: AgentRunLog = { ...entry, id, createdAt: nowIso() };
        set((state) => ({
          agentRunLogs: [created, ...state.agentRunLogs].slice(0, 30),
        }));
        return id;
      },

      updateAgentRun: (id, patch) =>
        set((state) => ({
          agentRunLogs: state.agentRunLogs.map((r) => (r.id === id ? { ...r, ...patch } : r)),
        })),

      clearAgentLogs: () => set({ agentRunLogs: [] }),

      addGenerationTask: (task) => {
        const id = uid('task');
        const created: GenerationTaskItem = { ...task, id, createdAt: nowIso() };
        set((state) => ({
          generationTasks: [created, ...state.generationTasks].slice(0, 60),
        }));
        return id;
      },

      updateGenerationTask: (id, patch) =>
        set((state) => ({
          generationTasks: state.generationTasks.map((t) => (t.id === id ? { ...t, ...patch } : t)),
        })),

      clearCompletedTasks: () =>
        set((state) => ({
          generationTasks: state.generationTasks.filter(
            (t) => t.status === 'queued' || t.status === 'processing'
          ),
        })),

      saveStoryVersion: (label, status = 'draft') =>
        set((state) => {
          const existing = state.project.storyVersions ?? [];
          const nextNo = existing.length + 1;
          const snap: StoryVersionItem = {
            id: uid('sver'),
            versionNo: nextNo,
            label: label?.trim() || `v${nextNo} Snapshot`,
            ideaNotes: state.project.ideaNotes,
            logline: state.project.logline,
            storyScript: state.project.storyScript,
            creativeBrief: state.project.creativeBrief
              ? { ...state.project.creativeBrief }
              : undefined,
            createdAt: nowIso(),
            status,
          };
          const updated: StudioProject = {
            ...state.project,
            storyVersions: [snap, ...existing],
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      restoreStoryVersion: (versionId) =>
        set((state) => {
          const target = (state.project.storyVersions ?? []).find((v) => v.id === versionId);
          if (!target) return state;
          const updated: StudioProject = {
            ...state.project,
            ideaNotes: target.ideaNotes,
            logline: target.logline,
            storyScript: target.storyScript,
            creativeBrief: target.creativeBrief
              ? { ...target.creativeBrief }
              : state.project.creativeBrief,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      setStoryVersionStatus: (versionId, status) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            storyVersions: (state.project.storyVersions ?? []).map((v) =>
              v.id === versionId ? { ...v, status } : v
            ),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addIdeaBoardItem: (item) => {
        const now = nowIso();
        const created: import('../types/studio').IdeaBoardItem = {
          ...item,
          id: uid('idea'),
          createdAt: now,
          updatedAt: now,
        };
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            ideaBoard: [created, ...(state.project.ideaBoard ?? [])],
            updatedAt: now,
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return created;
      },

      updateIdeaBoardItem: (id, patch) =>
        set((state) => {
          const now = nowIso();
          const updated: StudioProject = {
            ...state.project,
            ideaBoard: (state.project.ideaBoard ?? []).map((it) =>
              it.id === id ? { ...it, ...patch, updatedAt: now } : it
            ),
            updatedAt: now,
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteIdeaBoardItem: (id) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            ideaBoard: (state.project.ideaBoard ?? []).filter((it) => it.id !== id),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      resetIdeaWorkspace: (opts) =>
        set((state) => {
          const keepBoard = opts?.keepIdeaBoard ?? true;
          const prev = state.project;
          const hasDraft = Boolean(
            prev.ideaNotes.trim() || prev.storyScript.trim() || prev.logline.trim()
          );
          const nextVersions = hasDraft
            ? [
                {
                  id: uid('sver'),
                  versionNo: (prev.storyVersions ?? []).length + 1,
                  label: 'Backup Before Reset',
                  ideaNotes: prev.ideaNotes,
                  logline: prev.logline,
                  storyScript: prev.storyScript,
                  creativeBrief: prev.creativeBrief ? { ...prev.creativeBrief } : undefined,
                  status: 'draft' as const,
                  createdAt: nowIso(),
                },
                ...(prev.storyVersions ?? []),
              ]
            : prev.storyVersions;
          const updated: StudioProject = {
            ...prev,
            logline: '',
            originalIdea: '',
            ideaNotes: '',
            storyScript: '',
            creativeBrief: undefined,
            productionBlueprint: undefined,
            conceptVariations: [],
            scenes: [],
            stageApprovals: {},
            ideaBoard: keepBoard ? prev.ideaBoard ?? [] : [],
            storyVersions: nextVersions,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, prev),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
            selectedSceneId: null,
          };
        }),

      updateProductionBlueprint: (updater, dirtyFieldLabel) =>
        set((state) => {
          const currentBp = state.project.productionBlueprint;
          if (!currentBp) return state;
          const nextBp: ProductionBlueprint =
            typeof updater === 'function'
              ? updater(currentBp)
              : { ...currentBp, ...updater, updatedAt: nowIso() };
          const staleFields = dirtyFieldLabel
            ? Array.from(new Set([...(nextBp.approvalMetadata.staleFields ?? []), dirtyFieldLabel]))
            : nextBp.approvalMetadata.staleFields;
          const patchedBp: ProductionBlueprint = {
            ...nextBp,
            updatedAt: nowIso(),
            approvalMetadata: {
              ...nextBp.approvalMetadata,
              staleFields,
              status: dirtyFieldLabel && nextBp.approvalMetadata.status === 'approved'
                ? 'stale'
                : nextBp.approvalMetadata.status,
            },
          };
          const nextApprovals = dirtyFieldLabel
            ? markDownstreamStagesStale(
                state.project.stageApprovals,
                'brainstorm',
                `IDEA Blueprint updated (${dirtyFieldLabel}) — review Cast & Board.`
              )
            : state.project.stageApprovals;

          const updated: StudioProject = {
            ...state.project,
            pipelineSchemaVersion: CURRENT_PIPELINE_SCHEMA_VERSION,
            title: patchedBp.overview.title,
            logline: patchedBp.overview.logline,
            genre: patchedBp.overview.genre,
            originalIdea: patchedBp.originalIdea,
            ideaNotes: patchedBp.refinedIdea,
            storyScript: patchedBp.story.screenplay,
            productionBlueprint: patchedBp,
            stageApprovals: nextApprovals,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      saveBlueprintVersion: (label) =>
        set((state) => {
          const bp = state.project.productionBlueprint;
          if (!bp) return state;
          const existing = state.project.blueprintVersions ?? [];
          const nextVerNum = existing.length + 1;
          const snapshot: ProductionBlueprint = {
            ...bp,
            id: uid('bpver'),
            version: nextVerNum,
            label: label?.trim() || `v${nextVerNum} Blueprint Snapshot`,
            updatedAt: nowIso(),
          };
          const updated: StudioProject = {
            ...state.project,
            blueprintVersions: [snapshot, ...existing].slice(0, 20),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      restoreBlueprintVersion: (versionId) =>
        set((state) => {
          const snap = (state.project.blueprintVersions ?? []).find((v) => v.id === versionId);
          if (!snap) return state;
          const updated: StudioProject = {
            ...state.project,
            title: snap.overview.title,
            logline: snap.overview.logline,
            genre: snap.overview.genre,
            originalIdea: snap.originalIdea,
            ideaNotes: snap.refinedIdea,
            storyScript: snap.story.screenplay,
            productionBlueprint: { ...snap, updatedAt: nowIso() },
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      appendCharacterReferenceVersion: (charId, version) =>
        set((state) => {
          const entry: CharacterReferenceVersionItem = {
            ...version,
            id: uid('crver'),
            createdAt: nowIso(),
          };
          const updated: StudioProject = {
            ...state.project,
            characters: state.project.characters.map((c) =>
              c.id === charId
                ? {
                    ...c,
                    referenceVersions: [entry, ...(c.referenceVersions ?? [])].slice(0, 24),
                    updatedAt: nowIso(),
                  }
                : c
            ),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      upsertSceneAppearance: (plan) =>
        set((state) => {
          const existing = state.project.sceneAppearances ?? [];
          const hasMatch = existing.some(
            (a) => a.id === plan.id || (a.sceneId === plan.sceneId && a.characterId === plan.characterId)
          );
          const nextApps = hasMatch
            ? existing.map((a) =>
                a.id === plan.id || (a.sceneId === plan.sceneId && a.characterId === plan.characterId)
                  ? { ...a, ...plan }
                  : a
              )
            : [...existing, plan];
          const updated: StudioProject = {
            ...state.project,
            sceneAppearances: nextApps,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateSceneAppearance: (id, patch) =>
        set((state) => {
          const target = (state.project.sceneAppearances ?? []).find((a) => a.id === id);
          if (!target) return state;
          const clearingStale = patch.stale === false && Object.keys(patch).length <= 2;
          const nextScenes = clearingStale
            ? state.project.scenes
            : state.project.scenes.map((sc) =>
                sc.id === target.sceneId && (sc.startFrame.imageUrl || sc.videoUrl)
                  ? {
                      ...sc,
                      stale: true,
                      staleReason: 'Cast wardrobe/appearance updated for this scene — review & regenerate frame.',
                    }
                  : sc
              );
          const nextApprovals = clearingStale
            ? state.project.stageApprovals
            : markDownstreamStagesStale(
                state.project.stageApprovals,
                'characters',
                `Scene appearance modified for S${nextScenes.find((s) => s.id === target.sceneId)?.order ?? ''}.`
              );
          const updated: StudioProject = {
            ...state.project,
            stageApprovals: nextApprovals,
            scenes: nextScenes,
            sceneAppearances: (state.project.sceneAppearances ?? []).map((a) =>
              a.id === id ? { ...a, ...patch } : a
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      propagateAppearanceStateForward: (fromSceneId, characterId, weatherOrDamageState) =>
        set((state) => {
          const startOrder =
            state.project.scenes.find((s) => s.id === fromSceneId)?.order ?? 1;
          const forwardIds = new Set(
            state.project.scenes
              .filter((s) => s.order >= startOrder && s.characterIds.includes(characterId))
              .map((s) => s.id)
          );
          const nextApps = (state.project.sceneAppearances ?? []).map((a) =>
            a.characterId === characterId && forwardIds.has(a.sceneId)
              ? {
                  ...a,
                  weatherOrDamageState,
                  continuityCarryOverNote:
                    a.sceneId === fromSceneId
                      ? a.continuityCarryOverNote
                      : `Continuity propagated from S${startOrder}: ${weatherOrDamageState}`,
                }
              : a
          );
          const updated: StudioProject = {
            ...state.project,
            sceneAppearances: nextApps,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addBlueprintChangeRequest: (req) =>
        set((state) => {
          const created: BlueprintChangeRequest = {
            ...req,
            id: uid('bcreq'),
            status: 'pending',
            createdAt: nowIso(),
          };
          const updated: StudioProject = {
            ...state.project,
            blueprintChangeRequests: [created, ...(state.project.blueprintChangeRequests ?? [])].slice(0, 30),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      resolveBlueprintChangeRequest: (id, action) =>
        set((state) => {
          const target = (state.project.blueprintChangeRequests ?? []).find((r) => r.id === id);
          let nextScenes = state.project.scenes;
          let nextBp = state.project.productionBlueprint;

          if (target && action === 'accepted') {
            if (target.sceneId && (target.targetField === 'cameraAngle' || target.targetField === 'shotType')) {
              nextScenes = state.project.scenes.map((sc) =>
                sc.id === target.sceneId
                  ? {
                      ...sc,
                      [target.targetField]: target.requestedValue,
                      stale: Boolean(sc.startFrame.imageUrl || sc.videoUrl),
                      staleReason: 'Accepted camera change request from CAST.',
                    }
                  : sc
              );
              if (nextBp) {
                nextBp = {
                  ...nextBp,
                  shotPlans: nextBp.shotPlans.map((sh) =>
                    sh.id === target.shotId || sh.id === target.sceneId
                      ? { ...sh, [target.targetField]: target.requestedValue }
                      : sh
                  ),
                };
              }
            }
          }

          const updated: StudioProject = {
            ...state.project,
            scenes: nextScenes,
            productionBlueprint: nextBp,
            blueprintChangeRequests: (state.project.blueprintChangeRequests ?? []).map((r) =>
              r.id === id ? { ...r, status: action } : r
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      duplicateCharacter: (id) =>
        set((state) => {
          const orig = state.project.characters.find((c) => c.id === id);
          if (!orig) return state;
          const copy: CharacterProfile = {
            ...orig,
            id: uid('char'),
            name: `${orig.name} (Copy)`,
            approvalStatus: 'draft',
            turnaround: orig.turnaround ? { ...orig.turnaround } : undefined,
            traitLocks: orig.traitLocks ? { ...orig.traitLocks } : undefined,
            outfitVariants: orig.outfitVariants?.map((o) => ({ ...o })),
            updatedAt: nowIso(),
          };
          const updated: StudioProject = {
            ...state.project,
            characters: [...state.project.characters, copy],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            selectedCharacterId: copy.id,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      appendSceneFrameVersion: (sceneId, version) =>
        set((state) => {
          const item: FrameVersionItem = { ...version, id: uid('fver'), createdAt: nowIso() };
          const updated: StudioProject = {
            ...state.project,
            scenes: state.project.scenes.map((s) =>
              s.id === sceneId
                ? { ...s, frameVersions: [item, ...(s.frameVersions ?? [])].slice(0, 20) }
                : s
            ),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      resyncShotCharacters: (sceneId) =>
        set((state) => {
          const target = state.project.scenes.find((s) => s.id === sceneId);
          if (!target) return {};
          const updated: StudioProject = {
            ...state.project,
            scenes: state.project.scenes.map((s) =>
              s.id === sceneId
                ? {
                    ...s,
                    pinnedCharacterVersions: undefined,
                    stale: true,
                    staleReason:
                      'Re-sync requested: latest Cast look accepted. Regenerate frames/clip to apply it.',
                  }
                : s
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      pinShotCharacterVersion: (sceneId, characterId, version) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            scenes: state.project.scenes.map((s) => {
              if (s.id !== sceneId) return s;
              const pins = { ...(s.pinnedCharacterVersions ?? {}) };
              if (version === null) delete pins[characterId];
              else pins[characterId] = version;
              const hasPins = Object.keys(pins).length > 0;
              return {
                ...s,
                pinnedCharacterVersions: hasPins ? pins : undefined,
                ...(version !== null ? { stale: false, staleReason: undefined } : {}),
              };
            }),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      appendSceneVideoVersion: (sceneId, version) =>
        set((state) => {
          const item: VideoVersionItem = { ...version, id: uid('vver'), createdAt: nowIso() };
          const updated: StudioProject = {
            ...state.project,
            scenes: state.project.scenes.map((s) =>
              s.id === sceneId
                ? { ...s, videoVersions: [item, ...(s.videoVersions ?? [])].slice(0, 12) }
                : s
            ),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      undo: () =>
        set((state) => {
          if (state.past.length === 0) return state;
          const previous = state.past[state.past.length - 1];
          const remainingPast = state.past.slice(0, -1);
          return {
            project: previous,
            projects: syncProjectList(state.projects, previous),
            past: remainingPast,
            future: [state.project, ...state.future].slice(0, MAX_HISTORY),
          };
        }),

      redo: () =>
        set((state) => {
          if (state.future.length === 0) return state;
          const next = state.future[0];
          const remainingFuture = state.future.slice(1);
          return {
            project: next,
            projects: syncProjectList(state.projects, next),
            past: pushHistory(state.past, state.project),
            future: remainingFuture,
          };
        }),

      createProject: ({ title, genre, aspectRatio, fps, idea }) => {
        const created = createBlankProject(
          title.trim() || `New Project ${get().projects.length + 1}`,
          genre,
          aspectRatio,
          fps,
          idea
        );
        set((state) => ({
          projects: [created, ...state.projects],
          project: created,
          past: [],
          future: [],
          playheadSec: 0,
          selectedSceneId: created.scenes[0]?.id ?? null,
          selectedCharacterId: created.characters[0]?.id ?? null,
          activePage: 'brainstorm',
        }));
        return created;
      },

      switchProject: (projectId) =>
        set((state) => {
          const target = state.projects.find((p) => p.id === projectId);
          if (!target) return state;
          return {
            project: target,
            past: [],
            future: [],
            playheadSec: 0,
            selectedSceneId: target.scenes[0]?.id ?? null,
            selectedCharacterId: target.characters[0]?.id ?? null,
          };
        }),

      duplicateProject: (projectId) =>
        set((state) => {
          const orig = state.projects.find((p) => p.id === projectId);
          if (!orig) return state;
          const copy: StudioProject = {
            ...orig,
            id: uid('proj'),
            title: `${orig.title} (Copy)`,
            updatedAt: nowIso(),
          };
          return {
            projects: [copy, ...state.projects],
            project: copy,
            past: [],
            future: [],
            playheadSec: 0,
            selectedSceneId: copy.scenes[0]?.id ?? null,
            selectedCharacterId: copy.characters[0]?.id ?? null,
          };
        }),

      deleteProject: (projectId) =>
        set((state) => {
          if (state.projects.length <= 1) return state;
          const remaining = state.projects.filter((p) => p.id !== projectId);
          const nextActive = state.project.id === projectId ? remaining[0] : state.project;
          return {
            projects: remaining,
            project: nextActive,
            past: [],
            future: [],
            playheadSec: 0,
            selectedSceneId: nextActive.scenes[0]?.id ?? null,
            selectedCharacterId: nextActive.characters[0]?.id ?? null,
          };
        }),

      updateProjectMeta: (patch) =>
        set((state) => {
          const changedStoryMeta = Object.keys(patch).some((k) =>
            STORY_META_FIELDS.has(k as keyof StudioProject)
          );
          const nextApprovals =
            changedStoryMeta && !patch.stageApprovals
              ? markDownstreamStagesStale(
                  state.project.stageApprovals,
                  'brainstorm',
                  'Creative brief, logline, or story script was modified after downstream approval.'
                )
              : patch.stageApprovals ?? state.project.stageApprovals;
          const prevMeta = state.project.syncMeta ?? {
            ideaVersion: 1,
            castVersion: 1,
            storyboardVersion: 1,
            imageVersion: 1,
            videoVersion: 1,
            outdatedStages: [] as StudioPageId[],
            lastSyncedAt: nowIso(),
          };
          const nextSyncMeta: ProjectSyncMeta =
            changedStoryMeta && !patch.syncMeta
              ? {
                  ...prevMeta,
                  ideaVersion: prevMeta.ideaVersion + 1,
                  outdatedStages: Array.from(
                    new Set([...prevMeta.outdatedStages, 'characters', 'storyboard', 'images', 'video'] as StudioPageId[])
                  ),
                  lastChangeNote: 'Idea Lab metadata/script updated — downstream sync available',
                }
              : patch.syncMeta ?? prevMeta;
          const safePatch: Partial<StudioProject> =
            state.project.scriptLocked && patch.storyScript !== undefined && patch.scriptLocked !== false
              ? { ...patch, storyScript: state.project.storyScript }
              : patch;
          const updated = {
            ...state.project,
            ...safePatch,
            syncMeta: nextSyncMeta,
            stageApprovals: nextApprovals,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
            screenplayDocuments: updated.screenplayDocuments,
            activeScreenplayId: updated.activeScreenplayId,
          };
        }),

      addChatMessage: (msg) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            chatHistory: [
              ...state.project.chatHistory,
              { ...msg, id: uid('msg'), timestamp: nowIso() },
            ],
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      clearChat: () =>
        set((state) => {
          const updated = { ...state.project, chatHistory: [], updatedAt: nowIso() };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      setMarkIn: (sec) =>
        set((state) => {
          const updated = { ...state.project, markInSec: sec, updatedAt: nowIso() };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      setMarkOut: (sec) =>
        set((state) => {
          const updated = { ...state.project, markOutSec: sec, updatedAt: nowIso() };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      clearInOut: () =>
        set((state) => {
          const updated = { ...state.project, markInSec: null, markOutSec: null, updatedAt: nowIso() };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      addMarker: (sec, label, color = 'cyan') =>
        set((state) => {
          const existing = state.project.markers ?? [];
          const mk: TimelineMarker = {
            id: uid('mk'),
            sec,
            label: label || `Marker ${existing.length + 1}`,
            color,
          };
          const updated = {
            ...state.project,
            markers: [...existing, mk],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteMarker: (id) =>
        set((state) => {
          const updated = {
            ...state.project,
            markers: (state.project.markers ?? []).filter((m) => m.id !== id),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addMediaAsset: (asset) => {
        const resolveDefaultVaultFolder = (): string => {
          if (asset.vaultFolder && asset.vaultFolder.trim()) {
            return asset.vaultFolder.trim();
          }
          const sceneSeg =
            typeof asset.sceneOrder === 'number' && asset.sceneOrder > 0
              ? `SCN_${String(asset.sceneOrder).padStart(2, '0')}`
              : '';
          const shotSeg = asset.shotLabel
            ? asset.shotLabel.trim().replace(/[^a-zA-Z0-9_-]/g, '_')
            : '';

          if (asset.frameType === 'cast' || asset.characterId) {
            return '02_Cast';
          }
          if (asset.frameType === 'video' || asset.kind === 'video') {
            if (shotSeg) return `05_Generated_Video/${shotSeg}`;
            if (sceneSeg) return `05_Generated_Video/${sceneSeg}`;
            return '05_Generated_Video';
          }
          if (asset.frameType === 'audio' || asset.kind === 'audio') {
            const meta = `${asset.name} ${asset.promptMetadata ?? ''}`.toLowerCase();
            if (/(?:^|[^a-z])(dialogue|dialog|line|adr)(?:[^a-z]|$)/.test(meta))
              return '06_Audio_Tracks/Dialogue';
            if (/(?:^|[^a-z])(voiceover|voice-over|narration|vo)(?:[^a-z]|$)/.test(meta))
              return '06_Audio_Tracks/Voiceover';
            if (/(?:^|[^a-z])(sfx|foley|effect|impact|whoosh)(?:[^a-z]|$)/.test(meta))
              return '06_Audio_Tracks/SFX';
            if (/(?:^|[^a-z])(ambience|ambient|atmo|room tone)(?:[^a-z]|$)/.test(meta))
              return '06_Audio_Tracks/Ambience';
            if (/(?:^|[^a-z])(music|score|theme|ost)(?:[^a-z]|$)/.test(meta))
              return '06_Audio_Tracks/Music';
            return '06_Audio_Tracks';
          }
          if (asset.frameType === 'first' || asset.frameType === 'last') {
            if (sceneSeg && shotSeg) return `04_Keyframes/${sceneSeg}/${shotSeg}`;
            if (sceneSeg) return `04_Keyframes/${sceneSeg}`;
            if (shotSeg) return `04_Keyframes/${shotSeg}`;
            return '04_Keyframes';
          }
          if (sceneSeg) {
            return `03_Storyboards/${sceneSeg}`;
          }
          return '01_Ideas';
        };

        const id = uid('media');
        set((state) => {
          const existing = state.project.mediaLibrary ?? [];
          const item: MediaAssetItem = {
            ...asset,
            id,
            createdAt: nowIso(),
            vaultFolder: resolveDefaultVaultFolder(),
            status: asset.status ?? 'draft',
          };
          const updated = {
            ...state.project,
            mediaLibrary: [item, ...existing],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return id;
      },

      updateMediaAsset: (id, patch) =>
        set((state) => {
          const existing = state.project.mediaLibrary ?? [];
          if (!existing.some((m) => m.id === id)) return state;
          const updated = {
            ...state.project,
            mediaLibrary: existing.map((m) => (m.id === id ? { ...m, ...patch } : m)),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      duplicateMediaAsset: (id, targetFolder) => {
        let createdId: string | null = null;
        set((state) => {
          const existing = state.project.mediaLibrary ?? [];
          const source = existing.find((m) => m.id === id);
          if (!source) return state;
          createdId = uid('media');
          const copy: MediaAssetItem = {
            ...source,
            id: createdId,
            name: `${source.name} (Copy)`,
            vaultFolder: targetFolder ?? source.vaultFolder,
            createdAt: nowIso(),
          };
          const updated = {
            ...state.project,
            mediaLibrary: [copy, ...existing],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return createdId;
      },

      deleteMediaAsset: (id) =>
        set((state) => {
          const updated = {
            ...state.project,
            mediaLibrary: (state.project.mediaLibrary ?? []).filter((m) => m.id !== id),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      createVaultFolder: (name, parentPath = '') => {
        const cleanName = (name.trim() || 'New Folder').replace(/[\\/]/g, '-');
        const cleanParent = parentPath.trim().replace(/^\/+|\/+$/g, '');
        const id = uid('vfolder');
        set((state) => {
          const existing = state.project.vaultFolders ?? [];
          const folder: VaultFolderItem = {
            id,
            name: cleanName,
            parentPath: cleanParent,
            createdAt: nowIso(),
          };
          const updated = {
            ...state.project,
            vaultFolders: [...existing, folder],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return id;
      },

      renameVaultFolder: (id, name) =>
        set((state) => {
          const cleanName = (name.trim() || 'Untitled Folder').replace(/[\\/]/g, '-');
          const existing = state.project.vaultFolders ?? [];
          const target = existing.find((f) => f.id === id);
          if (!target) return state;
          const oldPath = target.parentPath ? `${target.parentPath}/${target.name}` : target.name;
          const newPath = target.parentPath ? `${target.parentPath}/${cleanName}` : cleanName;
          const remapPath = (path?: string) => {
            if (!path) return path;
            if (path === oldPath) return newPath;
            if (path.startsWith(`${oldPath}/`)) return `${newPath}${path.slice(oldPath.length)}`;
            return path;
          };
          const updated = {
            ...state.project,
            vaultFolders: existing.map((f) =>
              f.id === id
                ? { ...f, name: cleanName }
                : { ...f, parentPath: remapPath(f.parentPath) ?? f.parentPath }
            ),
            mediaLibrary: (state.project.mediaLibrary ?? []).map((m) => ({
              ...m,
              vaultFolder: remapPath(m.vaultFolder),
            })),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteVaultFolder: (id) =>
        set((state) => {
          const existing = state.project.vaultFolders ?? [];
          const target = existing.find((f) => f.id === id);
          if (!target) return state;
          const fullPath = target.parentPath ? `${target.parentPath}/${target.name}` : target.name;
          const updated = {
            ...state.project,
            vaultFolders: existing.filter(
              (f) => f.id !== id && f.parentPath !== fullPath && !f.parentPath.startsWith(`${fullPath}/`)
            ),
            mediaLibrary: (state.project.mediaLibrary ?? []).map((m) => {
              if (
                m.customFolderId === id ||
                m.vaultFolder === fullPath ||
                m.vaultFolder?.startsWith(`${fullPath}/`)
              ) {
                return {
                  ...m,
                  customFolderId: undefined,
                  vaultFolder: target.parentPath || '01_Ideas',
                };
              }
              return m;
            }),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addExportAsset: (item) => {
        const id = uid('export');
        set((state) => {
          const existing = state.project.exportHistory ?? [];
          const entry: ExportAssetItem = {
            ...item,
            id,
            createdAt: nowIso(),
          };
          const updated = {
            ...state.project,
            exportHistory: [entry, ...existing],
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return id;
      },

      updateExportAsset: (id, patch) =>
        set((state) => {
          const existing = state.project.exportHistory ?? [];
          if (!existing.some((e) => e.id === id)) return state;
          const updated = {
            ...state.project,
            exportHistory: existing.map((e) => (e.id === id ? { ...e, ...patch } : e)),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      setRenderQueue: (queue) =>
        set((state) => {
          const updated = {
            ...state.project,
            renderQueue: queue,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addCustomExportPreset: (preset) => {
        const id = uid('preset');
        set((state) => {
          const existing = state.project.customExportPresets ?? [];
          const entry: CustomExportPreset = {
            ...preset,
            id,
            createdAt: nowIso(),
          };
          const updated = {
            ...state.project,
            customExportPresets: [...existing, entry],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return id;
      },

      deleteCustomExportPreset: (id) =>
        set((state) => {
          const updated = {
            ...state.project,
            customExportPresets: (state.project.customExportPresets ?? []).filter((p) => p.id !== id),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addColorStill: (name, previewUrl) => {
        const stillId = uid('still');
        set((state) => {
          const existing = state.project.colorStills ?? [];
          const still: ColorStillItem = {
            id: stillId,
            name,
            grade: { ...state.project.colorGrade },
            previewUrl: previewUrl?.startsWith('data:') ? undefined : previewUrl,
            createdAt: nowIso(),
          };
          const updated = {
            ...state.project,
            colorStills: [still, ...existing],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });

        if (previewUrl) {
          void persistImageSourceToVault(previewUrl, `${name}.png`)
            .then(({ mediaId, url }) => {
              set((state) => {
                const updated: StudioProject = {
                  ...state.project,
                  colorStills: (state.project.colorStills ?? []).map((st) =>
                    st.id === stillId ? { ...st, previewUrl: url, previewMediaId: mediaId } : st
                  ),
                };
                return {
                  project: updated,
                  projects: syncProjectList(state.projects, updated),
                };
              });
            })
            .catch(() => {});
        }
      },

      deleteColorStill: (id) =>
        set((state) => {
          const updated = {
            ...state.project,
            colorStills: (state.project.colorStills ?? []).filter((s) => s.id !== id),
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      addScene: (partial) =>
        set((state) => {
          const nextOrder = state.project.scenes.length + 1;
          const defaultDur = Math.max(1, state.uiPreferences?.defaultSceneDurationSec ?? 5);
          const defaultTr = state.uiPreferences?.defaultTransition ?? 'crossfade';
          const newScene: SceneItem = {
            ...partial,
            id: uid('scene'),
            order: nextOrder,
            title: partial?.title ?? `Scene ${nextOrder}`,
            description: partial?.description ?? 'Describe what happens in this scene...',
            visualPrompt: partial?.visualPrompt ?? '',
            cameraMove: partial?.cameraMove ?? 'Static / Subtle push-in',
            lighting: partial?.lighting ?? 'Cinematic natural lighting',
            durationSec: partial?.durationSec ?? defaultDur,
            characterIds: partial?.characterIds ?? [],
            dialogue: partial?.dialogue ?? '',
            voiceoverText: partial?.voiceoverText ?? '',
            sfxCues: partial?.sfxCues ?? '',
            musicMood: partial?.musicMood ?? '',
            startFrame: partial?.startFrame ?? { prompt: '', status: 'idle' },
            endFrame: partial?.endFrame ?? { prompt: '', status: 'idle' },
            videoStatus: partial?.videoStatus ?? 'idle',
            transition: partial?.transition ?? defaultTr,
            trimStartSec: partial?.trimStartSec ?? 0,
            trimEndSec: partial?.trimEndSec ?? partial?.durationSec ?? defaultDur,
            colorTag: partial?.colorTag ?? 'default',
          };
          const updated = {
            ...state.project,
            scenes: [...state.project.scenes, newScene],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            selectedSceneId: newScene.id,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addCameraAngleShot: (sceneId, preset) => {
        const currentState = get();
        const idx = currentState.project.scenes.findIndex((s) => s.id === sceneId);
        if (idx === -1) return null;
        const parent = currentState.project.scenes[idx];
        const groupKey = parent.sourceScenePlanId || parent.id;
        const siblingCount = currentState.project.scenes.filter(
          (s) => s.sourceScenePlanId === groupKey || s.id === groupKey
        ).length;
        const angleCycle = [
          { shotType: 'Medium Shot', cameraAngle: 'Eye-Level' },
          { shotType: 'Over-the-Shoulder', cameraAngle: 'Eye-Level' },
          { shotType: 'Close-Up', cameraAngle: 'Low Angle' },
          { shotType: 'Wide Shot', cameraAngle: 'High Angle' },
          { shotType: 'Extreme Close-Up', cameraAngle: 'Dutch Tilt' },
        ];
        const picked = angleCycle[(siblingCount - 1) % angleCycle.length] ?? angleCycle[0];
        const nextShotType = preset?.shotType || picked.shotType;
        const nextCameraAngle = preset?.cameraAngle || picked.cameraAngle;
        const nextDur = preset?.durationSec ?? Math.max(2, Math.min(6, Math.round(parent.durationSec)));
        const angleLabel = preset?.titleSuffix || `Angle ${siblingCount + 1} (${nextShotType})`;
        const baseTitle = parent.title.replace(/\s*·\s*Angle \d+.*$/i, '').trim();
        const newId = uid('scene');
        const newShot: SceneItem = {
          id: newId,
          order: idx + 2,
          title: `${baseTitle} · ${angleLabel}`,
          description: parent.description,
          visualPrompt: [
            nextShotType,
            nextCameraAngle,
            parent.location ? `Location: ${parent.location}` : '',
            parent.environmentDetails ? parent.environmentDetails : '',
            parent.props ? `Props: ${parent.props}` : '',
            parent.lighting ? `Lighting: ${parent.lighting}` : '',
            parent.visualPrompt || parent.description,
          ]
            .filter(Boolean)
            .join('. '),
          cameraMove: parent.cameraMove || 'Slow Dolly In',
          lighting: parent.lighting,
          durationSec: nextDur,
          characterIds: [...parent.characterIds],
          dialogue: '',
          voiceoverText: '',
          sfxCues: parent.sfxCues,
          musicMood: parent.musicMood,
          startFrame: {
            prompt: `${nextShotType}, ${nextCameraAngle}. ${parent.startFrame.prompt || parent.visualPrompt || parent.description}`,
            status: 'idle',
          },
          endFrame: { prompt: '', status: 'idle' },
          videoStatus: 'idle',
          transition: parent.transition || 'cut',
          trimStartSec: 0,
          trimEndSec: nextDur,
          colorTag: parent.colorTag ?? 'default',
          shotType: nextShotType,
          cameraAngle: nextCameraAngle,
          lensComposition: parent.lensComposition,
          atmosphere: parent.atmosphere,
          narrativePurpose: parent.narrativePurpose,
          location: parent.location,
          timeOfDay: parent.timeOfDay,
          environmentRefUrl: parent.environmentRefUrl,
          environmentRefMediaId: parent.environmentRefMediaId,
          environmentDetails: parent.environmentDetails,
          props: parent.props,
          characterBlocking: parent.characterBlocking,
          subjectAction: parent.subjectAction,
          focalPerspective: parent.focalPerspective,
          sourceScenePlanId: groupKey,
          continuityNotes: `Matched background & props with "${baseTitle}"`,
          approvalStatus: 'draft',
        };
        set((state) => {
          const list = [...state.project.scenes];
          list.splice(idx + 1, 0, newShot);
          const renumbered = list.map((s, i) => ({ ...s, order: i + 1 }));
          const updated = {
            ...state.project,
            scenes: renumbered,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            selectedSceneId: newId,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return newId;
      },

      syncPipelineAcrossPages: (sourceStage) => {
        let syncedCharacters = 0;
        let syncedScenes = 0;
        set((state) => {
          const proj = state.project;
          const bp = proj.productionBlueprint;
          let nextCharacters = [...proj.characters];

          // 1) Sync Idea Blueprint Character Requirements -> Cast without overwriting existing portraits
          if (bp?.characterRequirements?.length) {
            const byId = new Set(nextCharacters.map((c) => c.id));
            const byName = new Set(nextCharacters.map((c) => c.name.toLowerCase()));
            for (const cr of bp.characterRequirements) {
              if (byId.has(cr.id) || byName.has(cr.name.toLowerCase())) continue;
              syncedCharacters += 1;
              nextCharacters.push({
                id: cr.id,
                name: cr.name,
                role: cr.role,
                age: cr.age,
                appearance: cr.appearanceSummary,
                facialTraits: cr.physicalCharacteristics,
                outfit: cr.wardrobeSummary,
                personality: cr.personality,
                voiceStyle: cr.voiceDirection,
                lockLevel: 'hard',
                continuityRules: 'Auto-synced from Stage 01 Idea & Blueprint requirements.',
                visualPrompt: `${proj.genre} portrait of ${cr.name} (${cr.age}yo ${cr.role}), ${cr.appearanceSummary}, wearing ${cr.wardrobeSummary}`,
                seed: Math.floor(Math.random() * 899999) + 100000,
                approvalStatus: 'draft',
                updatedAt: nowIso(),
              });
            }
          }

          // 2) Propagate Blueprint & Cast context non-destructively to Storyboard / Image / Video scenes
          const validCharIds = new Set(nextCharacters.map((c) => c.id));
          let nextScenes: SceneItem[] = proj.scenes.map((sc) => {
            const plan = bp?.scenePlans?.find(
              (sp) => sp.id === sc.sourceScenePlanId || sp.order === sc.order
            );
            const shot = bp?.shotPlans?.find((sh) => sh.id === sc.sourceShotPlanId);
            const mergedCharIds = Array.from(
              new Set([
                ...sc.characterIds.filter((id) => validCharIds.has(id)),
                ...(shot?.characterIds ?? []).filter((id) => validCharIds.has(id)),
                ...(plan?.requiredCharacterIds ?? []).filter((id) => validCharIds.has(id)),
                ...(sc.characterIds.length === 0 && nextCharacters.length > 0 ? [nextCharacters[0].id] : []),
              ])
            );
            const nextLocation = sc.location || plan?.location || '';
            const nextEnvDetails = sc.environmentDetails || plan?.environment || '';
            const nextProps = sc.props || (plan?.props?.length ? plan.props.join(', ') : '');
            const nextLighting = sc.lighting || plan?.lighting || 'Cinematic natural lighting';
            const nextShotType = sc.shotType || shot?.shotType || 'Wide Shot';
            const nextCameraAngle = sc.cameraAngle || shot?.cameraAngle || 'Eye-Level';
            const changed =
              mergedCharIds.length !== sc.characterIds.length ||
              nextLocation !== (sc.location || '') ||
              nextEnvDetails !== (sc.environmentDetails || '') ||
              nextProps !== (sc.props || '') ||
              nextShotType !== (sc.shotType || '') ||
              nextCameraAngle !== (sc.cameraAngle || '');
            if (changed) syncedScenes += 1;
            return {
              ...sc,
              characterIds: mergedCharIds,
              location: nextLocation || undefined,
              environmentDetails: nextEnvDetails || undefined,
              props: nextProps || undefined,
              lighting: nextLighting,
              shotType: nextShotType,
              cameraAngle: nextCameraAngle,
              timeOfDay: sc.timeOfDay || plan?.timeOfDay,
              atmosphere: sc.atmosphere || proj.creativeBrief?.toneTags?.join(', '),
              narrativePurpose: sc.narrativePurpose || plan?.narrativePurpose,
              continuityNotes:
                sc.continuityNotes || `Linked from ${sourceStage.toUpperCase()} (${proj.genre} · ${proj.aspectRatio})`,
            };
          });

          // If project has blueprint shots/scenes but zero timeline scenes yet, seed them cleanly
          if (nextScenes.length === 0 && bp?.shotPlans?.length) {
            nextScenes = bp.shotPlans.map((sh, i) => {
              const parentPlan = bp.scenePlans.find((sp) => sp.id === sh.scenePlanId);
              const shotCharIds = (sh.characterIds?.length ? sh.characterIds : parentPlan?.requiredCharacterIds ?? []).filter((id) =>
                validCharIds.has(id)
              );
              syncedScenes += 1;
              return {
                id: uid('scene'),
                order: i + 1,
                title: parentPlan ? `${parentPlan.title} · Shot ${sh.shotOrder}` : `Shot ${i + 1}`,
                description: sh.subjectAction || parentPlan?.description || '',
                visualPrompt: sh.visualPrompt || `${sh.shotType}, ${sh.cameraAngle}, ${sh.subjectAction}`,
                cameraMove: sh.cameraMovement || 'Slow Dolly In',
                lighting: parentPlan?.lighting || 'Cinematic natural lighting',
                durationSec: sh.durationSec || 5,
                characterIds: shotCharIds,
                dialogue: sh.dialogue || '',
                voiceoverText: sh.voiceoverCue || '',
                sfxCues: sh.sfxCue || '',
                musicMood: sh.musicCue || '',
                startFrame: {
                  prompt: sh.visualPrompt || `${sh.shotType}, ${sh.cameraAngle}, ${sh.subjectAction}`,
                  status: 'idle',
                },
                endFrame: { prompt: '', status: 'idle' },
                videoStatus: 'idle',
                transition: sh.transition || 'crossfade',
                trimStartSec: 0,
                trimEndSec: sh.durationSec || 5,
                shotType: sh.shotType,
                cameraAngle: sh.cameraAngle,
                lensComposition: sh.lens,
                location: parentPlan?.location,
                timeOfDay: parentPlan?.timeOfDay,
                environmentDetails: parentPlan?.environment,
                props: parentPlan?.props?.join(', '),
                characterBlocking: sh.characterBlocking,
                sourceScenePlanId: parentPlan?.id,
                sourceShotPlanId: sh.id,
                approvalStatus: 'draft',
              };
            });
          }

          const prevMeta = state.project.syncMeta ?? {
            ideaVersion: 1,
            castVersion: 1,
            storyboardVersion: 1,
            imageVersion: 1,
            videoVersion: 1,
            outdatedStages: [] as StudioPageId[],
            lastSyncedAt: nowIso(),
          };
          const clearedStages = new Set<StudioPageId>(['characters', 'storyboard', 'images', 'video']);
          const nextMeta: ProjectSyncMeta = {
            ...prevMeta,
            castVersion: prevMeta.castVersion + (syncedCharacters > 0 ? 1 : 0),
            storyboardVersion: prevMeta.storyboardVersion + (syncedScenes > 0 ? 1 : 0),
            outdatedStages: prevMeta.outdatedStages.filter((st) => !clearedStages.has(st)),
            lastSyncedAt: nowIso(),
            lastChangeNote: `Synced from ${sourceStage.toUpperCase()}`,
          };
          const autoSnap: PipelineSnapshot | null =
            (proj.pipelineSnapshots ?? []).length === 0
              ? {
                  id: uid('snap'),
                  versionLabel: `v1.${nextMeta.ideaVersion}`,
                  stage: state.activePage,
                  label: `Auto-Synced (${sourceStage})`,
                  createdAt: nowIso(),
                  characterCount: nextCharacters.length,
                  sceneCount: nextScenes.length,
                  mediaCount: (proj.mediaLibrary ?? []).length,
                  data: {
                    title: proj.title,
                    logline: proj.logline,
                    genre: proj.genre,
                    aspectRatio: proj.aspectRatio,
                    ideaNotes: proj.ideaNotes,
                    storyScript: proj.storyScript,
                    characters: structuredClone(nextCharacters),
                    scenes: structuredClone(nextScenes),
                  },
                }
              : null;

          const updated: StudioProject = {
            ...proj,
            characters: nextCharacters,
            scenes: nextScenes,
            syncMeta: nextMeta,
            pipelineSnapshots: autoSnap ? [autoSnap, ...(proj.pipelineSnapshots ?? [])].slice(0, 20) : proj.pipelineSnapshots,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
            selectedSceneId: state.selectedSceneId || nextScenes[0]?.id || '',
          };
        });
        return { syncedCharacters, syncedScenes };
      },

      insertSceneAtIndex: (index, partial) =>
        set((state) => {
          const clampedIdx = Math.max(0, Math.min(state.project.scenes.length, index));
          const newScene: SceneItem = {
            ...partial,
            id: uid('scene'),
            order: clampedIdx + 1,
            title: partial?.title ?? `Inserted Clip ${state.project.scenes.length + 1}`,
            description: partial?.description ?? 'Inserted at playhead (F9)',
            visualPrompt: partial?.visualPrompt ?? '',
            cameraMove: partial?.cameraMove ?? 'Static',
            lighting: partial?.lighting ?? 'Cinematic lighting',
            durationSec: partial?.durationSec ?? 4,
            characterIds: partial?.characterIds ?? [],
            dialogue: partial?.dialogue ?? '',
            voiceoverText: partial?.voiceoverText ?? '',
            sfxCues: partial?.sfxCues ?? '',
            musicMood: partial?.musicMood ?? '',
            startFrame: partial?.startFrame ?? { prompt: '', status: 'idle' },
            endFrame: partial?.endFrame ?? { prompt: '', status: 'idle' },
            videoStatus: partial?.videoStatus ?? 'idle',
            transition: partial?.transition ?? 'cut',
            trimStartSec: partial?.trimStartSec ?? 0,
            trimEndSec: partial?.trimEndSec ?? partial?.durationSec ?? 4,
            colorTag: partial?.colorTag ?? 'cyan',
          };
          const list = [...state.project.scenes];
          list.splice(clampedIdx, 0, newScene);
          const reordered = list.map((s, i) => ({ ...s, order: i + 1 }));
          const updated = { ...state.project, scenes: reordered, updatedAt: nowIso() };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            selectedSceneId: newScene.id,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateScene: (id, patch) =>
        set((state) => {
          const keys = Object.keys(patch) as (keyof SceneItem)[];
          const isOnlyClearingStale = patch.stale === false && keys.length <= 2;
          const touchedStoryboard = !isOnlyClearingStale && keys.some((k) => STORYBOARD_SCENE_FIELDS.has(k));
          const touchedFrames = keys.some((k) => k === 'startFrame' || k === 'endFrame');
          const currentScene = state.project.scenes.find((s) => s.id === id);
          let nextApprovals = state.project.stageApprovals;
          let injectedStalePatch: Partial<SceneItem> = {};

          if (touchedStoryboard) {
            nextApprovals = markDownstreamStagesStale(
              nextApprovals,
              'storyboard',
              `Board shot "${currentScene?.title || id}" modified after downstream approval.`
            );
            if (currentScene && (currentScene.startFrame.imageUrl || currentScene.videoUrl)) {
              injectedStalePatch = {
                stale: true,
                staleReason: 'Shot details updated after frames/video were rendered — regenerate to sync.',
              };
            }
          } else if (touchedFrames) {
            nextApprovals = markDownstreamStagesStale(
              nextApprovals,
              'images',
              `Scene "${currentScene?.title || id}" start/end frame updated — verify Stage 05 Video.`
            );
          }

          const updated = {
            ...state.project,
            stageApprovals: nextApprovals,
            scenes: state.project.scenes.map((s) => {
              if (s.id !== id) return s;
              let nextRevisions = s.promptRevisions ?? [];
              if (
                patch.visualPrompt !== undefined &&
                patch.visualPrompt.trim() !== s.visualPrompt.trim() &&
                s.approvalStatus === 'approved' &&
                s.visualPrompt.trim() &&
                !patch.promptRevisions &&
                nextRevisions[0]?.prompt !== s.visualPrompt
              ) {
                const snap: ShotPromptRevision = {
                  id: uid('prev'),
                  prompt: s.visualPrompt,
                  label: 'Prior Approved Prompt',
                  approvedAtApproval: true,
                  createdAt: nowIso(),
                };
                nextRevisions = [snap, ...nextRevisions].slice(0, 20);
              }
              // Live cross-page sync: stamp the Cast versions a fresh render was made with.
              const newRender =
                (patch.startFrame?.imageUrl && patch.startFrame.imageUrl !== s.startFrame.imageUrl) ||
                (patch.endFrame?.imageUrl && patch.endFrame.imageUrl !== s.endFrame.imageUrl) ||
                (patch.videoUrl && patch.videoUrl !== s.videoUrl);
              const merged = {
                ...s,
                ...injectedStalePatch,
                ...patch,
                ...(nextRevisions !== (s.promptRevisions ?? []) ? { promptRevisions: nextRevisions } : {}),
              };
              return newRender && !patch.characterVersionsUsed
                ? {
                    ...merged,
                    characterVersionsUsed: {
                      ...(s.characterVersionsUsed ?? {}),
                      ...characterVersionStamp(merged, state.project.characters),
                    },
                  }
                : merged;
            }),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      saveShotPromptRevision: (sceneId, label) =>
        set((state) => {
          const target = state.project.scenes.find((s) => s.id === sceneId);
          if (!target || !target.visualPrompt.trim()) return state;
          const existing = target.promptRevisions ?? [];
          if (existing[0]?.prompt === target.visualPrompt && !label) return state;
          const snap: ShotPromptRevision = {
            id: uid('prev'),
            prompt: target.visualPrompt,
            label: label || `Revision v${existing.length + 1}`,
            approvedAtApproval: target.approvalStatus === 'approved',
            createdAt: nowIso(),
          };
          const updated = {
            ...state.project,
            scenes: state.project.scenes.map((s) =>
              s.id === sceneId
                ? { ...s, promptRevisions: [snap, ...existing].slice(0, 20) }
                : s
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      splitSceneAtOffset: (id, splitOffsetSec) =>
        set((state) => {
          const idx = state.project.scenes.findIndex((s) => s.id === id);
          if (idx === -1) return state;
          const orig = state.project.scenes[idx];
          if (orig.durationSec < 1) return state;
          const leftDur = Math.max(0.5, Math.min(orig.durationSec - 0.5, Math.round(splitOffsetSec * 10) / 10));
          const rightDur = Math.max(0.5, Math.round((orig.durationSec - leftDur) * 10) / 10);

          const leftClip: SceneItem = {
            ...orig,
            durationSec: leftDur,
            trimEndSec: orig.trimStartSec + leftDur,
          };
          const rightClip: SceneItem = {
            ...orig,
            id: uid('scene'),
            title: `${orig.title} (Part 2)`,
            durationSec: rightDur,
            trimStartSec: orig.trimStartSec + leftDur,
            trimEndSec: orig.trimEndSec,
            startFrame: { ...orig.startFrame },
            endFrame: { ...orig.endFrame },
          };
          const list = [...state.project.scenes];
          list.splice(idx, 1, leftClip, rightClip);
          const reordered = list.map((s, i) => ({ ...s, order: i + 1 }));
          const updated = { ...state.project, scenes: reordered, updatedAt: nowIso() };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            selectedSceneId: rightClip.id,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      splitAllTracksAtPlayhead: (sec) =>
        set((state) => {
          const proj = state.project;
          const v1Locked = proj.trackStates?.V1?.locked;
          const v2Locked = proj.trackStates?.V2?.locked;
          const st1Locked = proj.trackStates?.ST1?.locked;

          // 1. Split V1 scene crossing `sec`
          let nextScenes = proj.scenes;
          if (!v1Locked) {
            let cur = 0;
            const rebuilt: SceneItem[] = [];
            for (const s of proj.scenes) {
              const start = cur;
              const end = cur + s.durationSec;
              cur = end;
              if (sec > start + 0.4 && sec < end - 0.4) {
                const leftDur = Math.round((sec - start) * 10) / 10;
                const rightDur = Math.max(0.4, Math.round((end - sec) * 10) / 10);
                rebuilt.push({ ...s, durationSec: leftDur, trimEndSec: s.trimStartSec + leftDur });
                rebuilt.push({
                  ...s,
                  id: uid('scene'),
                  title: `${s.title} (Part 2)`,
                  durationSec: rightDur,
                  trimStartSec: s.trimStartSec + leftDur,
                  startFrame: { ...s.startFrame },
                  endFrame: { ...s.endFrame },
                });
              } else {
                rebuilt.push(s);
              }
            }
            nextScenes = rebuilt.map((s, i) => ({ ...s, order: i + 1 }));
          }

          // 2. Split V2 overlays crossing `sec`
          const nextOverlays = v2Locked
            ? proj.overlayClips
            : (proj.overlayClips ?? []).flatMap((ov) => {
                if (sec > ov.startTimeSec + 0.3 && sec < ov.startTimeSec + ov.durationSec - 0.3) {
                  const leftDur = Math.round((sec - ov.startTimeSec) * 10) / 10;
                  const rightDur = Math.max(0.3, Math.round((ov.durationSec - leftDur) * 10) / 10);
                  return [
                    { ...ov, durationSec: leftDur },
                    { ...ov, id: uid('ovl'), name: `${ov.name} (2)`, startTimeSec: Math.round(sec * 10) / 10, durationSec: rightDur },
                  ];
                }
                return [ov];
              });

          // 3. Split ST1 subtitles crossing `sec`
          const nextSubs = st1Locked
            ? proj.subtitles
            : (proj.subtitles ?? []).flatMap((sub) => {
                if (sec > sub.startTimeSec + 0.3 && sec < sub.startTimeSec + sub.durationSec - 0.3) {
                  const leftDur = Math.round((sec - sub.startTimeSec) * 10) / 10;
                  const rightDur = Math.max(0.3, Math.round((sub.durationSec - leftDur) * 10) / 10);
                  return [
                    { ...sub, durationSec: leftDur },
                    { ...sub, id: uid('sub'), startTimeSec: Math.round(sec * 10) / 10, durationSec: rightDur },
                  ];
                }
                return [sub];
              });

          // 4. Split unlocked audio clips crossing `sec`
          const nextAudio = proj.audioClips.flatMap((a) => {
            const trId: TrackId = a.type === 'voiceover' ? 'A1' : a.type === 'music' ? 'A2' : 'A3';
            if (proj.trackStates?.[trId]?.locked) return [a];
            if (sec > a.startTimeSec + 0.3 && sec < a.startTimeSec + a.durationSec - 0.3) {
              const leftDur = Math.round((sec - a.startTimeSec) * 10) / 10;
              const rightDur = Math.max(0.3, Math.round((a.durationSec - leftDur) * 10) / 10);
              return [
                { ...a, durationSec: leftDur },
                { ...a, id: uid('aud'), name: `${a.name} (2)`, startTimeSec: Math.round(sec * 10) / 10, durationSec: rightDur },
              ];
            }
            return [a];
          });

          const updated = {
            ...proj,
            scenes: nextScenes,
            overlayClips: nextOverlays,
            subtitles: nextSubs,
            audioClips: nextAudio,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      rollEditBetweenScenes: (leftId, rightId, deltaSec) =>
        set((state) => {
          const left = state.project.scenes.find((s) => s.id === leftId);
          const right = state.project.scenes.find((s) => s.id === rightId);
          if (!left || !right) return state;
          const clampedDelta = Math.max(-(left.durationSec - 0.5), Math.min(right.durationSec - 0.5, deltaSec));
          if (Math.abs(clampedDelta) < 0.05) return state;
          const nextLeftDur = Math.round((left.durationSec + clampedDelta) * 10) / 10;
          const nextRightDur = Math.round((right.durationSec - clampedDelta) * 10) / 10;
          const leftTrimStart = left.trimStartSec ?? 0;
          const nextLeftTrimEnd = Number((leftTrimStart + nextLeftDur).toFixed(2));
          const nextRightTrimStart = Math.max(
            0,
            Number(((right.trimStartSec ?? 0) + clampedDelta).toFixed(2))
          );
          const nextRightTrimEnd = Number((nextRightTrimStart + nextRightDur).toFixed(2));
          const updated = {
            ...state.project,
            scenes: state.project.scenes.map((s) =>
              s.id === leftId
                ? {
                    ...s,
                    durationSec: nextLeftDur,
                    trimStartSec: leftTrimStart,
                    trimEndSec: nextLeftTrimEnd,
                  }
                : s.id === rightId
                  ? {
                      ...s,
                      durationSec: nextRightDur,
                      trimStartSec: nextRightTrimStart,
                      trimEndSec: nextRightTrimEnd,
                    }
                  : s
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addOverlayClip: (clip) => {
        const created: OverlayClipItem = { ...clip, id: uid('ovl') };
        set((state) => {
          const updated = {
            ...state.project,
            overlayClips: [...(state.project.overlayClips ?? []), created],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return created;
      },

      updateOverlayClip: (id, patch) =>
        set((state) => {
          const updated = {
            ...state.project,
            overlayClips: (state.project.overlayClips ?? []).map((o) =>
              o.id === id ? { ...o, ...patch } : o
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteOverlayClip: (id) =>
        set((state) => {
          const updated = {
            ...state.project,
            overlayClips: (state.project.overlayClips ?? []).filter((o) => o.id !== id),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addSubtitleCue: (cue) => {
        const created: SubtitleCue = { ...cue, id: uid('sub') };
        set((state) => {
          const updated = {
            ...state.project,
            subtitles: [...(state.project.subtitles ?? []), created].sort(
              (a, b) => a.startTimeSec - b.startTimeSec
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return created;
      },

      updateSubtitleCue: (id, patch) =>
        set((state) => {
          const updated = {
            ...state.project,
            subtitles: (state.project.subtitles ?? [])
              .map((s) => (s.id === id ? { ...s, ...patch } : s))
              .sort((a, b) => a.startTimeSec - b.startTimeSec),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteSubtitleCue: (id) =>
        set((state) => {
          const updated = {
            ...state.project,
            subtitles: (state.project.subtitles ?? []).filter((s) => s.id !== id),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      autoGenerateSubtitlesFromScenes: () =>
        set((state) => {
          let cursor = 0;
          const cues: SubtitleCue[] = [];
          for (const sc of state.project.scenes) {
            const raw = (sc.voiceoverText || sc.dialogue || '').trim();
            if (raw) {
              // Split long sentences cleanly into punchy subtitle chunks
              const words = raw.split(/\s+/);
              if (words.length > 12 && sc.durationSec >= 3) {
                const mid = Math.ceil(words.length / 2);
                const halfDur = Math.round((sc.durationSec / 2) * 10) / 10;
                cues.push({
                  id: uid('sub'),
                  startTimeSec: Math.round(cursor * 10) / 10,
                  durationSec: halfDur,
                  text: words.slice(0, mid).join(' '),
                });
                cues.push({
                  id: uid('sub'),
                  startTimeSec: Math.round((cursor + halfDur) * 10) / 10,
                  durationSec: Math.max(0.5, Math.round((sc.durationSec - halfDur) * 10) / 10),
                  text: words.slice(mid).join(' '),
                });
              } else {
                cues.push({
                  id: uid('sub'),
                  startTimeSec: Math.round(cursor * 10) / 10,
                  durationSec: sc.durationSec,
                  text: raw,
                });
              }
            }
            cursor += sc.durationSec;
          }
          const updated = {
            ...state.project,
            subtitles: cues,
            subtitleStyle: state.project.subtitleStyle ?? defaultSubtitleStyle,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateSubtitleStyle: (patch) =>
        set((state) => {
          const updated = {
            ...state.project,
            subtitleStyle: {
              ...(state.project.subtitleStyle ?? defaultSubtitleStyle),
              ...patch,
            },
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateTrackState: (trackId, patch) =>
        set((state) => {
          const defaults: TrackStateItem = { locked: false, visible: true, muted: false, solo: false };
          const current = state.project.trackStates?.[trackId] ?? defaults;
          const updated = {
            ...state.project,
            trackStates: {
              ...(state.project.trackStates ?? {}),
              [trackId]: { ...current, ...patch },
            },
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addVideoTrack: () =>
        set((state) => {
          const cur = Math.max(2, state.project.videoTrackCount ?? 2);
          const next = Math.min(12, cur + 1);
          const updated = {
            ...state.project,
            videoTrackCount: next,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      removeVideoTrack: () =>
        set((state) => {
          const cur = Math.max(2, state.project.videoTrackCount ?? 2);
          if (cur <= 2) return state;
          const next = cur - 1;
          // Reassign any overlay clips on the removed top track down to `next`
          const nextOverlays = (state.project.overlayClips ?? []).map((ov) =>
            (ov.trackIndex ?? 2) > next ? { ...ov, trackIndex: next } : ov
          );
          const updated = {
            ...state.project,
            videoTrackCount: next,
            overlayClips: nextOverlays,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addAudioTrack: () =>
        set((state) => {
          const cur = Math.max(3, state.project.audioTrackCount ?? 3);
          const next = Math.min(16, cur + 1);
          const updated = {
            ...state.project,
            audioTrackCount: next,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      removeAudioTrack: () =>
        set((state) => {
          const cur = Math.max(3, state.project.audioTrackCount ?? 3);
          if (cur <= 1) return state;
          const next = cur - 1;
          const nextAudio = state.project.audioClips.map((clip) => {
            const idx =
              clip.trackIndex ??
              (clip.type === 'voiceover' ? 1 : clip.type === 'music' ? 2 : 3);
            return idx > next ? { ...clip, trackIndex: next } : clip;
          });
          const updated = {
            ...state.project,
            audioTrackCount: next,
            audioClips: nextAudio,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      duplicateScene: (id) =>
        set((state) => {
          const idx = state.project.scenes.findIndex((s) => s.id === id);
          if (idx === -1) return state;
          const orig = state.project.scenes[idx];
          const copy: SceneItem = {
            ...orig,
            id: uid('scene'),
            title: `${orig.title} (Copy)`,
            startFrame: { ...orig.startFrame },
            endFrame: { ...orig.endFrame },
          };
          const list = [...state.project.scenes];
          list.splice(idx + 1, 0, copy);
          const reordered = list.map((s, i) => ({ ...s, order: i + 1 }));
          const updated = { ...state.project, scenes: reordered, updatedAt: nowIso() };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            selectedSceneId: copy.id,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      batchUpdateScenes: (ids, patch) =>
        set((state) => {
          const idSet = new Set(ids);
          const updated = {
            ...state.project,
            scenes: state.project.scenes.map((s) => (idSet.has(s.id) ? { ...s, ...patch } : s)),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      applyGeneratedPipeline: (payload) =>
        set((state) => {
          const nextApprovals = markDownstreamStagesStale(
            state.project.stageApprovals,
            'brainstorm',
            'IDEA ProductionBlueprint rebuilt — review Cast & downstream stages.'
          );
          const blueprint = payload.productionBlueprint;
          const blueprintVersions = blueprint
            ? [blueprint, ...(state.project.blueprintVersions ?? [])].slice(0, 20)
            : state.project.blueprintVersions;

          const updated: StudioProject = {
            ...state.project,
            pipelineSchemaVersion: CURRENT_PIPELINE_SCHEMA_VERSION,
            title: payload.title,
            logline: payload.logline,
            genre: payload.genre,
            aspectRatio: payload.aspectRatio,
            ideaNotes: payload.ideaNotes,
            originalIdea: payload.originalIdea ?? state.project.originalIdea ?? payload.ideaNotes,
            storyScript: payload.storyScript,
            characters: payload.characters,
            scenes: payload.scenes,
            audioClips: payload.audioClips,
            productionBlueprint: blueprint ?? state.project.productionBlueprint,
            blueprintVersions,
            sceneAppearances: payload.sceneAppearances ?? state.project.sceneAppearances,
            stageApprovals: nextApprovals,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            selectedSceneId: payload.scenes[0]?.id ?? null,
            selectedCharacterId: payload.characters[0]?.id ?? null,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteScene: (id) =>
        set((state) => {
          const remaining = state.project.scenes
            .filter((s) => s.id !== id)
            .map((s, idx) => ({ ...s, order: idx + 1 }));
          const updated = { ...state.project, scenes: remaining, updatedAt: nowIso() };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            selectedSceneId:
              state.selectedSceneId === id ? remaining[0]?.id ?? null : state.selectedSceneId,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      reorderScenes: (fromIndex, toIndex) =>
        set((state) => {
          const list = [...state.project.scenes];
          const [moved] = list.splice(fromIndex, 1);
          if (!moved) return state;
          list.splice(toIndex, 0, moved);
          const reordered = list.map((s, idx) => ({ ...s, order: idx + 1 }));
          const updated = { ...state.project, scenes: reordered, updatedAt: nowIso() };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      createPipelineSnapshot: (label, stage) => {
        const cur = get();
        const proj = cur.project;
        const existing = proj.pipelineSnapshots ?? [];
        const versionNo = (proj.syncMeta?.ideaVersion ?? 1) + existing.length;
        const snap: PipelineSnapshot = {
          id: uid('snap'),
          versionLabel: `v1.${versionNo}`,
          stage: stage ?? cur.activePage,
          label: label?.trim() || `Checkpoint v1.${versionNo}`,
          createdAt: nowIso(),
          characterCount: proj.characters.length,
          sceneCount: proj.scenes.length,
          mediaCount: (proj.mediaLibrary ?? []).length,
          data: {
            title: proj.title,
            logline: proj.logline,
            genre: proj.genre,
            aspectRatio: proj.aspectRatio,
            ideaNotes: proj.ideaNotes,
            storyScript: proj.storyScript,
            characters: structuredClone(proj.characters),
            scenes: structuredClone(proj.scenes),
          },
        };
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            pipelineSnapshots: [snap, ...(state.project.pipelineSnapshots ?? [])].slice(0, 20),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return snap;
      },

      restorePipelineSnapshot: (snapshotId) =>
        set((state) => {
          const proj = state.project;
          const target = (proj.pipelineSnapshots ?? []).find((s) => s.id === snapshotId);
          if (!target) return state;
          const backup: PipelineSnapshot = {
            id: uid('snap'),
            versionLabel: `v1.${(proj.pipelineSnapshots ?? []).length + 1}`,
            stage: state.activePage,
            label: `Auto-Backup before ${target.versionLabel}`,
            createdAt: nowIso(),
            characterCount: proj.characters.length,
            sceneCount: proj.scenes.length,
            mediaCount: (proj.mediaLibrary ?? []).length,
            data: {
              title: proj.title,
              logline: proj.logline,
              genre: proj.genre,
              aspectRatio: proj.aspectRatio,
              ideaNotes: proj.ideaNotes,
              storyScript: proj.storyScript,
              characters: structuredClone(proj.characters),
              scenes: structuredClone(proj.scenes),
            },
          };
          const restoredChars = structuredClone(target.data.characters);
          const restoredScenes = structuredClone(target.data.scenes);
          const updated: StudioProject = {
            ...proj,
            title: target.data.title,
            logline: target.data.logline,
            genre: target.data.genre,
            aspectRatio: target.data.aspectRatio,
            ideaNotes: target.data.ideaNotes,
            storyScript: target.data.storyScript,
            characters: restoredChars,
            scenes: restoredScenes,
            syncMeta: {
              ...(proj.syncMeta ?? {
                ideaVersion: 1,
                castVersion: 1,
                storyboardVersion: 1,
                imageVersion: 1,
                videoVersion: 1,
                outdatedStages: [],
                lastSyncedAt: nowIso(),
              }),
              outdatedStages: [],
              lastSyncedAt: nowIso(),
              lastChangeNote: `Restored ${target.versionLabel} (${target.label})`,
            },
            pipelineSnapshots: [backup, ...(proj.pipelineSnapshots ?? [])].slice(0, 20),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
            selectedSceneId: restoredScenes[0]?.id ?? null,
            selectedCharacterId: restoredChars[0]?.id ?? null,
          };
        }),

      markUpstreamChanged: (stage, note) =>
        set((state) => {
          const chain: StudioPageId[] = ['brainstorm', 'characters', 'storyboard', 'images', 'video'];
          const idx = chain.indexOf(stage);
          const downstream = idx >= 0 ? chain.slice(idx + 1) : (['storyboard', 'images', 'video'] as StudioPageId[]);
          const prev = state.project.syncMeta ?? {
            ideaVersion: 1,
            castVersion: 1,
            storyboardVersion: 1,
            imageVersion: 1,
            videoVersion: 1,
            outdatedStages: [],
            lastSyncedAt: nowIso(),
          };
          const nextMeta: ProjectSyncMeta = {
            ...prev,
            ideaVersion: stage === 'brainstorm' ? prev.ideaVersion + 1 : prev.ideaVersion,
            castVersion: stage === 'characters' ? prev.castVersion + 1 : prev.castVersion,
            storyboardVersion: stage === 'storyboard' ? prev.storyboardVersion + 1 : prev.storyboardVersion,
            imageVersion: stage === 'images' ? prev.imageVersion + 1 : prev.imageVersion,
            videoVersion: stage === 'video' ? prev.videoVersion + 1 : prev.videoVersion,
            outdatedStages: Array.from(new Set([...prev.outdatedStages, ...downstream])),
            lastChangeNote: note || `${stage} changed — sync downstream pages`,
          };
          const updated: StudioProject = {
            ...state.project,
            syncMeta: nextMeta,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateIdeaLab: (patch, markDownstream = false) =>
        set((state) => {
          const base = state.project.ideaLab ?? createDefaultIdeaLabState(state.project);
          const nextLab: IdeaLabWorkspaceState = {
            ...base,
            ...patch,
            updatedAt: nowIso(),
          };
          const prevSync = state.project.syncMeta ?? {
            ideaVersion: 1,
            castVersion: 1,
            storyboardVersion: 1,
            imageVersion: 1,
            videoVersion: 1,
            outdatedStages: [],
            lastSyncedAt: nowIso(),
          };
          const nextSyncMeta: ProjectSyncMeta = markDownstream
            ? {
                ...prevSync,
                ideaVersion: prevSync.ideaVersion + 1,
                outdatedStages: Array.from(
                  new Set<StudioPageId>([
                    ...prevSync.outdatedStages,
                    'characters',
                    'storyboard',
                    'images',
                    'video',
                    'audio',
                  ])
                ),
                lastChangeNote: 'Idea Lab updated — downstream requirements flagged for review',
              }
            : prevSync;

          const updated: StudioProject = {
            ...state.project,
            ideaLab: nextLab,
            originalIdea: nextLab.originalIdea || state.project.originalIdea,
            syncMeta: nextSyncMeta,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      saveIdeaPromptVersion: (note) => {
        const base = get().project.ideaLab ?? createDefaultIdeaLabState(get().project);
        const existingVersions = base.promptVersions ?? [];
        const version: IdeaPromptVersion = {
          id: uid('pver'),
          versionLabel: `v${existingVersions.length + 1}.0`,
          category: base.selectedOutputType,
          title: base.refinedIdea.projectTitle || get().project.title,
          fullPrompt: base.masterPrompt,
          sections: structuredClone(base.masterPromptSections),
          createdAt: nowIso(),
          note,
        };
        set((state) => {
          const cur = state.project.ideaLab ?? base;
          const updated: StudioProject = {
            ...state.project,
            ideaLab: {
              ...cur,
              promptVersions: [version, ...(cur.promptVersions ?? [])].slice(0, 30),
              updatedAt: nowIso(),
            },
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return version;
      },

      restoreIdeaPromptVersion: (versionId) =>
        set((state) => {
          const cur = state.project.ideaLab ?? createDefaultIdeaLabState(state.project);
          const target = (cur.promptVersions ?? []).find((v) => v.id === versionId);
          if (!target) return state;
          const backup: IdeaPromptVersion = {
            id: uid('pver'),
            versionLabel: `v${(cur.promptVersions ?? []).length + 1}.0`,
            category: cur.selectedOutputType,
            title: cur.refinedIdea.projectTitle || state.project.title,
            fullPrompt: cur.masterPrompt,
            sections: structuredClone(cur.masterPromptSections),
            createdAt: nowIso(),
            note: `Auto-backup before restoring ${target.versionLabel}`,
          };
          const updated: StudioProject = {
            ...state.project,
            ideaLab: {
              ...cur,
              selectedOutputType: target.category,
              masterPrompt: target.fullPrompt,
              masterPromptSections: structuredClone(target.sections),
              promptVersions: [backup, ...(cur.promptVersions ?? [])].slice(0, 30),
              updatedAt: nowIso(),
            },
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      ensureDefaultIdeaFolders: () => {
        const existing = get().project.ideaAssetFolders ?? [];
        const existingKeys = new Set(existing.map((f) => f.systemKey).filter(Boolean));
        const missing = DEFAULT_IDEA_FOLDERS.filter((d) => !existingKeys.has(d.systemKey)).map((d) => ({
          id: `fld_${d.systemKey}`,
          name: d.name,
          parentId: d.parentId ?? null,
          systemKey: d.systemKey,
          createdAt: nowIso(),
        }));
        if (missing.length === 0) return existing;
        const merged = [...existing, ...missing];
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            ideaAssetFolders: merged,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return merged;
      },

      createIdeaFolder: (name) => {
        const created: IdeaAssetFolder = {
          id: uid('fld'),
          name: name.trim() || 'New Folder',
          parentId: null,
          createdAt: nowIso(),
        };
        set((state) => {
          const folders = state.project.ideaAssetFolders ?? [];
          const updated: StudioProject = {
            ...state.project,
            ideaAssetFolders: [...folders, created],
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return created;
      },

      renameIdeaFolder: (folderId, name) =>
        set((state) => {
          const clean = name.trim();
          if (!clean) return state;
          const updated: StudioProject = {
            ...state.project,
            ideaAssetFolders: (state.project.ideaAssetFolders ?? []).map((f) =>
              f.id === folderId ? { ...f, name: clean } : f
            ),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteIdeaFolder: (folderId) =>
        set((state) => {
          const remaining = (state.project.ideaAssetFolders ?? []).filter((f) => f.id !== folderId);
          const fallbackFolderId = remaining[0]?.id || 'fld_ideas';
          const updated: StudioProject = {
            ...state.project,
            ideaAssetFolders: remaining,
            ideaAssetDocuments: (state.project.ideaAssetDocuments ?? []).map((d) =>
              d.folderId === folderId ? { ...d, folderId: fallbackFolderId, updatedAt: nowIso() } : d
            ),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      saveIdeaDocument: (doc) => {
        const now = nowIso();
        const existingDocs = get().project.ideaAssetDocuments ?? [];
        const existing = doc.id ? existingDocs.find((d) => d.id === doc.id) : undefined;
        const saved: IdeaAssetDocument = existing
          ? {
              ...existing,
              ...doc,
              id: existing.id,
              updatedAt: now,
            }
          : {
              ...doc,
              id: doc.id || uid('idoc'),
              createdAt: now,
              updatedAt: now,
            };

        set((state) => {
          const curDocs = state.project.ideaAssetDocuments ?? [];
          const exists = curDocs.some((d) => d.id === saved.id);
          const nextDocs = exists
            ? curDocs.map((d) => (d.id === saved.id ? saved : d))
            : [saved, ...curDocs];
          const updated: StudioProject = {
            ...state.project,
            ideaAssetDocuments: nextDocs,
            updatedAt: now,
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return saved;
      },

      renameIdeaDocument: (docId, title) =>
        set((state) => {
          const clean = title.trim();
          if (!clean) return state;
          const updated: StudioProject = {
            ...state.project,
            ideaAssetDocuments: (state.project.ideaAssetDocuments ?? []).map((d) =>
              d.id === docId ? { ...d, title: clean, updatedAt: nowIso() } : d
            ),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      duplicateIdeaDocument: (docId) => {
        const target = (get().project.ideaAssetDocuments ?? []).find((d) => d.id === docId);
        if (!target) return null;
        const now = nowIso();
        const copy: IdeaAssetDocument = {
          ...structuredClone(target),
          id: uid('idoc'),
          title: `${target.title} (Copy)`,
          createdAt: now,
          updatedAt: now,
        };
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            ideaAssetDocuments: [copy, ...(state.project.ideaAssetDocuments ?? [])],
            updatedAt: now,
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return copy;
      },

      moveIdeaDocument: (docId, targetFolderId) =>
        set((state) => {
          const targetFolder = (state.project.ideaAssetFolders ?? []).find(
            (f) => f.id === targetFolderId
          );
          const isArchiveFolder = targetFolder?.systemKey === 'archived';
          const updated: StudioProject = {
            ...state.project,
            ideaAssetDocuments: (state.project.ideaAssetDocuments ?? []).map((d) =>
              d.id === docId
                ? { ...d, folderId: targetFolderId, archived: isArchiveFolder, updatedAt: nowIso() }
                : d
            ),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      archiveIdeaDocument: (docId) =>
        set((state) => {
          const archiveFolder = (state.project.ideaAssetFolders ?? []).find(
            (f) => f.systemKey === 'archived'
          );
          const updated: StudioProject = {
            ...state.project,
            ideaAssetDocuments: (state.project.ideaAssetDocuments ?? []).map((d) =>
              d.id === docId
                ? {
                    ...d,
                    archived: true,
                    folderId: archiveFolder?.id || d.folderId,
                    updatedAt: nowIso(),
                  }
                : d
            ),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteIdeaDocument: (docId) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            ideaAssetDocuments: (state.project.ideaAssetDocuments ?? []).filter((d) => d.id !== docId),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      syncIdeaLabToPipeline: () =>
        set((state) => {
          const proj = state.project;
          const lab = proj.ideaLab ?? createDefaultIdeaLabState(proj);
          const refined = lab.refinedIdea;
          const reqVal = (k: string) =>
            lab.productionRequirements.find((r) => r.key === k)?.value?.trim() || '';
          const genre = reqVal('genre') || refined.style || proj.genre;
          const nextTitle = refined.projectTitle.trim() || proj.title;
          const nextLogline = refined.creativeConcept.trim() || proj.logline;
          const prevSync = proj.syncMeta ?? {
            ideaVersion: 1,
            castVersion: 1,
            storyboardVersion: 1,
            imageVersion: 1,
            videoVersion: 1,
            outdatedStages: [],
            lastSyncedAt: nowIso(),
          };
          const affected: StudioPageId[] =
            lab.selectedOutputType === 'audio'
              ? ['audio', 'edit']
              : lab.selectedOutputType === 'image'
                ? ['characters', 'storyboard', 'images']
                : ['characters', 'storyboard', 'images', 'video', 'audio'];

          const updated: StudioProject = {
            ...proj,
            title: nextTitle,
            logline: nextLogline,
            genre,
            originalIdea: lab.originalIdea || proj.originalIdea,
            ideaNotes: refined.storyOrSubject || lab.originalIdea || proj.ideaNotes,
            creativeBrief: {
              ...(proj.creativeBrief ?? {
                goal: refined.mainObjective,
                audience: refined.targetAudience,
                platform: 'YouTube (16:9)',
                language: 'English',
                toneTags: [],
                targetDurationSec: 60,
                styleRef: refined.creativeDirection,
                creativity: 'balanced',
              }),
              goal: refined.mainObjective || proj.creativeBrief?.goal || '',
              audience: refined.targetAudience || proj.creativeBrief?.audience || 'General audience',
              styleRef: reqVal('visualStyle') || refined.creativeDirection || proj.creativeBrief?.styleRef || '',
              toneTags: refined.moodAndAtmosphere
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
                .slice(0, 4),
            },
            syncMeta: {
              ...prevSync,
              ideaVersion: prevSync.ideaVersion + 1,
              outdatedStages: Array.from(new Set([...prevSync.outdatedStages, ...affected])),
              lastSyncedAt: nowIso(),
              lastChangeNote: `Idea Lab (${lab.selectedOutputType.toUpperCase()}) synced requirements — review downstream`,
            },
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, proj),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      setProductionMode: (mode) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            productionMode: mode,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      lockProjectScript: (revisionLabel, revisionColor) =>
        set((state) => {
          const proj = state.project;
          const backupVer: StoryVersionItem = {
            id: uid('ver'),
            versionNo: (proj.storyVersions ?? []).length + 1,
            label: revisionLabel || `Locked Production Draft`,
            ideaNotes: proj.ideaNotes,
            logline: proj.logline,
            storyScript: proj.storyScript,
            creativeBrief: proj.creativeBrief,
            blueprintSnapshot: proj.productionBlueprint,
            createdAt: nowIso(),
            status: 'approved',
          };
          const updated: StudioProject = {
            ...proj,
            scriptLocked: true,
            scriptDraftStatus: 'locked_production' as ScriptDraftStatus,
            scriptRevisionLabel: revisionLabel || proj.scriptRevisionLabel || 'Locked Production Draft',
            scriptRevisionColor: revisionColor || proj.scriptRevisionColor || 'White',
            storyVersions: [backupVer, ...(proj.storyVersions ?? [])].slice(0, 30),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, proj),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      unlockProjectScriptAsNewDraft: () =>
        set((state) => {
          const proj = state.project;
          const branchVer: StoryVersionItem = {
            id: uid('ver'),
            versionNo: (proj.storyVersions ?? []).length + 1,
            label: `Branched from ${proj.scriptRevisionLabel || 'Locked Draft'}`,
            ideaNotes: proj.ideaNotes,
            logline: proj.logline,
            storyScript: proj.storyScript,
            creativeBrief: proj.creativeBrief,
            blueprintSnapshot: proj.productionBlueprint,
            createdAt: nowIso(),
            status: 'draft',
          };
          const updated: StudioProject = {
            ...proj,
            scriptLocked: false,
            scriptDraftStatus: 'revision_polish',
            storyVersions: [branchVer, ...(proj.storyVersions ?? [])].slice(0, 30),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      createScreenplay: (title) => {
        const proj = get().project;
        const screenplay = createEmptyScreenplay(proj.id, title || `${proj.title} Screenplay`);
        set((state) => {
          const docs = [screenplay, ...(state.project.screenplayDocuments ?? [])];
          const updated: StudioProject = {
            ...state.project,
            screenplayDocuments: docs,
            activeScreenplayId: screenplay.id,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
            screenplayDocuments: docs,
            activeScreenplayId: screenplay.id,
          };
        });
        return screenplay;
      },

      setActiveScreenplay: (id) =>
        set((state) => {
          const updated = { ...state.project, activeScreenplayId: id, updatedAt: nowIso() };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
            activeScreenplayId: id,
            screenplayDocuments: updated.screenplayDocuments,
          };
        }),

      updateScreenplay: (id, patch) =>
        set((state) => {
          const docs = state.project.screenplayDocuments?.map((s) =>
            s.id === id ? { ...s, ...patch, updatedAt: nowIso() } : s
          );
          const updated: StudioProject = {
            ...state.project,
            screenplayDocuments: docs,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
            screenplayDocuments: docs,
          };
        }),

      deleteScreenplay: (id) =>
        set((state) => {
          const docs = state.project.screenplayDocuments?.filter((s) => s.id !== id) ?? [];
          const activeId = state.project.activeScreenplayId === id ? docs[0]?.id : state.project.activeScreenplayId;
          const updated: StudioProject = {
            ...state.project,
            screenplayDocuments: docs,
            activeScreenplayId: activeId,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
            screenplayDocuments: docs,
            activeScreenplayId: activeId,
          };
        }),

      duplicateScreenplay: (id) => {
        const screenplay = get().project.screenplayDocuments?.find((s) => s.id === id);
        if (!screenplay) return null;
        const copy: ScreenplayDocument = {
          ...screenplay,
          id: uid('scr'),
          title: `${screenplay.title} (Copy)`,
          version: 1,
          locked: false,
          lockedAt: undefined,
          lockedBy: undefined,
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        set((state) => {
          const docs = [copy, ...(state.project.screenplayDocuments ?? [])];
          const updated: StudioProject = {
            ...state.project,
            screenplayDocuments: docs,
            activeScreenplayId: copy.id,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
            screenplayDocuments: docs,
            activeScreenplayId: copy.id,
          };
        });
        return copy;
      },

      saveScreenplayRevision: (screenplayId, label, changeSummary) =>
        set((state) => {
          const screenplay = state.project.screenplayDocuments?.find((s) => s.id === screenplayId);
          if (!screenplay) return state;
          const revision: ScriptRevision = {
            id: uid('rev'),
            screenplayId,
            version: screenplay.version,
            label: label || `Revision ${screenplay.version}`,
            color: state.project.scriptRevisionColor || 'White',
            elementsSnapshot: screenplay.elements,
            changeSummary: changeSummary || 'Manual save',
            author: 'user',
            createdAt: nowIso(),
          };
          const docs = state.project.screenplayDocuments?.map((s) =>
            s.id === screenplayId ? { ...s, version: s.version + 1, updatedAt: nowIso() } : s
          );
          const updated: StudioProject = {
            ...state.project,
            scriptRevisions: [revision, ...(state.project.scriptRevisions ?? [])].slice(0, 50),
            screenplayDocuments: docs,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
            screenplayDocuments: docs,
          };
        }),

      restoreScreenplayRevision: (revisionId) =>
        set((state) => {
          const revision = state.project.scriptRevisions?.find((r) => r.id === revisionId);
          if (!revision) return state;
          const docs = state.project.screenplayDocuments?.map((s) =>
            s.id === revision.screenplayId ? { ...s, elements: revision.elementsSnapshot, version: s.version + 1, updatedAt: nowIso() } : s
          );
          const updated: StudioProject = {
            ...state.project,
            screenplayDocuments: docs,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
            screenplayDocuments: docs,
          };
        }),

      updateDirectorsVision: (patch) =>
        set((state) => {
          const current = ensureDirectorsVisionState(state.project);
          const nextVision: DirectorsVisionState = {
            ...current,
            ...patch,
            updatedAt: nowIso(),
          };
          let nextBp = state.project.productionBlueprint;
          if (nextBp && (patch.treatment !== undefined || patch.lightingPhilosophy !== undefined)) {
            nextBp = {
              ...nextBp,
              creativeDirection: {
                ...nextBp.creativeDirection,
                visualStyle: patch.treatment ?? nextBp.creativeDirection.visualStyle,
                colorMood: patch.lightingPhilosophy ?? nextBp.creativeDirection.colorMood,
              },
              updatedAt: nowIso(),
            };
          }
          const updated: StudioProject = {
            ...state.project,
            directorsVision: nextVision,
            productionBlueprint: nextBp,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addLookbookItem: (item) => {
        const created: LookbookItem = {
          ...item,
          id: uid('look'),
          createdAt: nowIso(),
          updatedAt: nowIso(),
        };
        set((state) => {
          const current = ensureDirectorsVisionState(state.project);
          const updated: StudioProject = {
            ...state.project,
            directorsVision: {
              ...current,
              lookbookItems: [created, ...current.lookbookItems],
              updatedAt: nowIso(),
            },
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return created;
      },

      updateLookbookItem: (id, patch) =>
        set((state) => {
          const current = ensureDirectorsVisionState(state.project);
          const updated: StudioProject = {
            ...state.project,
            directorsVision: {
              ...current,
              lookbookItems: current.lookbookItems.map((it) =>
                it.id === id ? { ...it, ...patch, updatedAt: nowIso() } : it
              ),
              updatedAt: nowIso(),
            },
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteLookbookItem: (id) =>
        set((state) => {
          const current = ensureDirectorsVisionState(state.project);
          const updated: StudioProject = {
            ...state.project,
            directorsVision: {
              ...current,
              lookbookItems: current.lookbookItems.filter((it) => it.id !== id),
              updatedAt: nowIso(),
            },
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      upsertSceneDirection: (scenePlanId, patch) =>
        set((state) => {
          const current = ensureDirectorsVisionState(state.project);
          const existing: SceneDirectionNote = current.sceneDirections[scenePlanId] ?? {
            scenePlanId,
            blockingNotes: '',
            cameraIntent: '',
            screenDirection: 'Left-to-Right (Primary Axis)',
            pacingNotes: '',
            continuityChecklist: [],
            updatedAt: nowIso(),
          };
          const nextNote: SceneDirectionNote = {
            ...existing,
            ...patch,
            scenePlanId,
            updatedAt: nowIso(),
          };
          const updated: StudioProject = {
            ...state.project,
            directorsVision: {
              ...current,
              sceneDirections: {
                ...current.sceneDirections,
                [scenePlanId]: nextNote,
              },
              updatedAt: nowIso(),
            },
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addBlueprintShotPlan: (shot) => {
        const bp = get().project.productionBlueprint;
        if (!bp) return null;
        const scenePlan = bp.scenePlans.find((sp) => sp.id === shot.scenePlanId) ?? bp.scenePlans[0];
        if (!scenePlan) return null;

        const existingInScene = bp.shotPlans.filter((sh) => sh.scenePlanId === scenePlan.id).length;
        const created: BlueprintShotPlan = {
          ...shot,
          id: uid('sh'),
          scenePlanId: scenePlan.id,
          shotOrder: bp.shotPlans.length + 1,
          shotCode: shot.shotCode?.trim() || computeStoreShotCode(scenePlan.order, existingInScene),
          coverageStatus: shot.coverageStatus ?? 'planned',
          priority: shot.priority ?? 'coverage',
        };

        set((state) => {
          const currentBp = state.project.productionBlueprint;
          if (!currentBp) return state;
          const normalized = normalizeBlueprintShots(currentBp.scenePlans, [...currentBp.shotPlans, created]);
          const totalSum = normalized.shotPlans.reduce((a, s) => a + s.durationSec, 0);
          const patchedBp: ProductionBlueprint = {
            ...currentBp,
            scenePlans: normalized.scenePlans,
            shotPlans: normalized.shotPlans,
            technicalSettings: {
              ...currentBp.technicalSettings,
              expectedEditorialCuts: normalized.shotPlans.length,
              shotDurationSumSec: totalSum,
            },
            updatedAt: nowIso(),
          };
          const updated: StudioProject = {
            ...state.project,
            productionBlueprint: patchedBp,
            stageApprovals: markDownstreamStagesStale(
              state.project.stageApprovals,
              'brainstorm',
              'Shot List updated — review Board.'
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return created;
      },

      updateBlueprintShotPlan: (shotId, patch) =>
        set((state) => {
          const currentBp = state.project.productionBlueprint;
          if (!currentBp) return state;
          const nextShotPlans = currentBp.shotPlans.map((sh) =>
            sh.id === shotId ? { ...sh, ...patch } : sh
          );
          const normalized = normalizeBlueprintShots(currentBp.scenePlans, nextShotPlans);
          const totalSum = normalized.shotPlans.reduce((a, s) => a + s.durationSec, 0);
          const patchedBp: ProductionBlueprint = {
            ...currentBp,
            scenePlans: normalized.scenePlans,
            shotPlans: normalized.shotPlans,
            technicalSettings: {
              ...currentBp.technicalSettings,
              expectedEditorialCuts: normalized.shotPlans.length,
              shotDurationSumSec: totalSum,
            },
            updatedAt: nowIso(),
          };
          const nextScenes = state.project.scenes.map((sc) => {
            if (sc.id !== shotId && sc.sourceShotPlanId !== shotId) return sc;
            return {
              ...sc,
              shotType: patch.shotType ?? sc.shotType,
              cameraAngle: patch.cameraAngle ?? sc.cameraAngle,
              cameraMove: patch.cameraMovement ?? sc.cameraMove,
              durationSec: patch.durationSec ?? sc.durationSec,
              subjectAction: patch.subjectAction ?? sc.subjectAction,
              characterBlocking: patch.characterBlocking ?? sc.characterBlocking,
              dialogue: patch.dialogue ?? sc.dialogue,
              voiceoverText: patch.voiceoverCue ?? sc.voiceoverText,
              sfxCues: patch.sfxCue ?? sc.sfxCues,
              musicMood: patch.musicCue ?? sc.musicMood,
              continuityNotes: patch.continuityRequirements ?? sc.continuityNotes,
              visualPrompt: patch.visualPrompt ?? sc.visualPrompt,
            };
          });
          const updated: StudioProject = {
            ...state.project,
            productionBlueprint: patchedBp,
            scenes: nextScenes,
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteBlueprintShotPlan: (shotId) =>
        set((state) => {
          const currentBp = state.project.productionBlueprint;
          if (!currentBp) return state;
          const remaining = currentBp.shotPlans.filter((sh) => sh.id !== shotId);
          const normalized = normalizeBlueprintShots(currentBp.scenePlans, remaining);
          const totalSum = normalized.shotPlans.reduce((a, s) => a + s.durationSec, 0);
          const patchedBp: ProductionBlueprint = {
            ...currentBp,
            scenePlans: normalized.scenePlans,
            shotPlans: normalized.shotPlans,
            technicalSettings: {
              ...currentBp.technicalSettings,
              expectedEditorialCuts: normalized.shotPlans.length,
              shotDurationSumSec: totalSum,
            },
            updatedAt: nowIso(),
          };
          const updated: StudioProject = {
            ...state.project,
            productionBlueprint: patchedBp,
            stageApprovals: markDownstreamStagesStale(
              state.project.stageApprovals,
              'brainstorm',
              'Shot removed from Shot List — review Board.'
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      reorderBlueprintShotPlan: (shotId, direction) =>
        set((state) => {
          const currentBp = state.project.productionBlueprint;
          if (!currentBp) return state;
          const idx = currentBp.shotPlans.findIndex((sh) => sh.id === shotId);
          if (idx === -1) return state;
          const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
          if (swapIdx < 0 || swapIdx >= currentBp.shotPlans.length) return state;
          const reordered = [...currentBp.shotPlans];
          const [moved] = reordered.splice(idx, 1);
          reordered.splice(swapIdx, 0, moved);
          const normalized = normalizeBlueprintShots(currentBp.scenePlans, reordered);
          const patchedBp: ProductionBlueprint = {
            ...currentBp,
            scenePlans: normalized.scenePlans,
            shotPlans: normalized.shotPlans,
            updatedAt: nowIso(),
          };
          const updated: StudioProject = {
            ...state.project,
            productionBlueprint: patchedBp,
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      syncShotPlansToScenes: () => {
        let added = 0;
        let updatedCount = 0;
        set((state) => {
          const bp = state.project.productionBlueprint;
          if (!bp) return state;
          const spById = new Map(bp.scenePlans.map((sp) => [sp.id, sp]));
          const existingById = new Map<string, SceneItem>();
          state.project.scenes.forEach((sc) => {
            existingById.set(sc.sourceShotPlanId || sc.id, sc);
          });

          const nextScenes: SceneItem[] = bp.shotPlans.map((sh, idx) => {
            const sp = spById.get(sh.scenePlanId);
            const prev = existingById.get(sh.id);
            if (prev) {
              updatedCount += 1;
              return {
                ...prev,
                order: idx + 1,
                title: sp ? `S${sp.order}.${sh.shotCode || sh.shotOrder} ${sp.title} · ${sh.shotType}` : prev.title,
                shotType: sh.shotType,
                cameraAngle: sh.cameraAngle,
                lensComposition: `${sh.lens} — ${sh.composition}`,
                focalPerspective: sh.focalPerspective,
                cameraMove: sh.cameraMovement,
                characterBlocking: sh.characterBlocking,
                subjectAction: sh.subjectAction || prev.subjectAction,
                durationSec: sh.durationSec,
                transition: sh.transition,
                dialogue: sh.dialogue,
                voiceoverText: sh.voiceoverCue,
                musicMood: sh.musicCue,
                sfxCues: sh.sfxCue,
                continuityNotes: sh.continuityRequirements || sp?.continuityRequirements || prev.continuityNotes,
                sourceScenePlanId: sp?.id,
                sourceShotPlanId: sh.id,
              };
            }
            added += 1;
            return {
              id: sh.id,
              order: idx + 1,
              title: sp ? `S${sp.order}.${sh.shotCode || sh.shotOrder} ${sp.title} · ${sh.shotType}` : `Shot ${idx + 1} · ${sh.shotType}`,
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
              atmosphere: bp.creativeDirection.tone,
              lighting: sp?.lighting || 'Cinematic natural contrast',
              visualPrompt:
                sh.visualPrompt ||
                `${bp.creativeDirection.visualStyle}. ${sh.shotType}, ${sh.cameraAngle}, ${sh.lens}. ${sh.subjectAction}`.trim(),
              durationSec: sh.durationSec,
              characterIds: sh.characterIds.length > 0 ? sh.characterIds : sp?.requiredCharacterIds ?? [],
              sourceScenePlanId: sp?.id,
              sourceShotPlanId: sh.id,
              continuityNotes: sh.continuityRequirements || sp?.continuityRequirements,
              dialogue: sh.dialogue,
              voiceoverText: sh.voiceoverCue,
              sfxCues: sh.sfxCue,
              musicMood: sh.musicCue,
              startFrame: {
                prompt: `Start frame [${sh.shotType} · ${sh.cameraAngle} · ${sh.lens}]: ${sh.subjectAction}`.trim(),
                status: 'idle',
              },
              endFrame: {
                prompt: `End frame [${sh.shotType} · ${sh.cameraMovement}]: ${sh.characterBlocking}`.trim(),
                status: 'idle',
              },
              videoStatus: 'idle',
              transition: sh.transition,
              trimStartSec: 0,
              trimEndSec: sh.durationSec,
              approvalStatus: 'draft',
            };
          });

          const updated: StudioProject = {
            ...state.project,
            scenes: nextScenes,
            stageApprovals: markDownstreamStagesStale(
              state.project.stageApprovals,
              'brainstorm',
              'Shot List synced to Board scenes.'
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        });
        return { added, updated: updatedCount };
      },

      ensureDefaultBreakdownCategories: () => {
        const existing = get().project.breakdownCategories ?? [];
        if (existing.length > 0) return existing;
        const defaults = [
          'Cast Members / Speaking Roles',
          'Background / Extras',
          'Props & Hero Props',
          'Wardrobe / Costume',
          'Art / Sets & Locations',
          'Practical SFX',
          'Visual Effects (VFX)',
          'Camera & Lighting',
          'Sound & Music',
          'Stunts & Safety',
        ].map((name, idx) => ({
          id: `bcat_${idx + 1}`,
          name,
          enabled: true,
          order: idx,
          custom: false,
        }));
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            breakdownCategories: defaults,
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        });
        return defaults;
      },

      addBreakdownCategory: (name) => {
        const list = get().project.breakdownCategories ?? [];
        const created: BreakdownCategoryConfig = {
          id: uid('bcat'),
          name: name.trim() || 'Custom Category',
          enabled: true,
          order: list.length,
          custom: true,
        };
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            breakdownCategories: [...(state.project.breakdownCategories ?? []), created],
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        });
        return created;
      },

      renameBreakdownCategory: (id, name) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            breakdownCategories: (state.project.breakdownCategories ?? []).map((c) =>
              c.id === id ? { ...c, name } : c
            ),
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      toggleBreakdownCategory: (id, enabled) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            breakdownCategories: (state.project.breakdownCategories ?? []).map((c) =>
              c.id === id ? { ...c, enabled } : c
            ),
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      addProductionElement: (el) => {
        const created: ProductionElementItem = { ...el, id: uid('elem') };
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            productionElements: [created, ...(state.project.productionElements ?? [])],
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        });
        return created;
      },

      updateProductionElement: (id, patch) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            productionElements: (state.project.productionElements ?? []).map((e) =>
              e.id === id ? { ...e, ...patch } : e
            ),
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      deleteProductionElement: (id) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            productionElements: (state.project.productionElements ?? []).filter((e) => e.id !== id),
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      addCharacter: (partial) =>
        set((state) => {
          const newChar: CharacterProfile = {
            id: uid('char'),
            name: partial?.name ?? `Character ${state.project.characters.length + 1}`,
            role: partial?.role ?? 'Supporting',
            age: partial?.age ?? '28',
            appearance: partial?.appearance ?? '',
            outfit: partial?.outfit ?? '',
            personality: partial?.personality ?? '',
            voiceStyle: partial?.voiceStyle ?? '',
            visualPrompt: partial?.visualPrompt ?? '',
            seed: partial?.seed ?? Math.floor(Math.random() * 900000) + 100000,
            updatedAt: nowIso(),
          };
          const updated = {
            ...state.project,
            characters: [...state.project.characters, newChar],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            selectedCharacterId: newChar.id,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateCharacter: (id, patch) =>
        set((state) => {
          const touchedIdentity = Object.keys(patch).some((k) =>
            CHARACTER_IDENTITY_FIELDS.has(k as keyof CharacterProfile)
          );
          const targetChar = state.project.characters.find((c) => c.id === id);
          const nextApprovals = touchedIdentity
            ? markDownstreamStagesStale(
                state.project.stageApprovals,
                'characters',
                `Character "${targetChar?.name || id}" identity or visual reference updated after downstream approval.`
              )
            : state.project.stageApprovals;

          // Precision invalidation: mark ONLY scenes & sceneAppearances referencing this character
          // (shots that pinned an older look of this character are intentionally left untouched).
          const nextScenes = touchedIdentity
            ? state.project.scenes.map((sc) =>
                sc.characterIds.includes(id) && sc.pinnedCharacterVersions?.[id] === undefined
                  ? {
                      ...sc,
                      stale: true,
                      staleReason: `Cast identity/reference changed for "${targetChar?.name || id}" — regenerate shot to maintain consistency.`,
                    }
                  : sc
              )
            : state.project.scenes;
          const nextAppearances = touchedIdentity
            ? state.project.sceneAppearances?.map((app) =>
                app.characterId === id
                  ? {
                      ...app,
                      stale: true,
                      staleReason: 'Base character traits or portrait changed — verify scene look.',
                    }
                  : app
              )
            : state.project.sceneAppearances;

          const prevMeta = state.project.syncMeta ?? {
            ideaVersion: 1,
            castVersion: 1,
            storyboardVersion: 1,
            imageVersion: 1,
            videoVersion: 1,
            outdatedStages: [] as StudioPageId[],
            lastSyncedAt: nowIso(),
          };
          const nextSyncMeta: ProjectSyncMeta = touchedIdentity
            ? {
                ...prevMeta,
                castVersion: prevMeta.castVersion + 1,
                outdatedStages: Array.from(
                  new Set([...prevMeta.outdatedStages, 'storyboard', 'images', 'video'] as StudioPageId[])
                ),
                lastChangeNote: `Cast "${targetChar?.name || id}" visual lock updated`,
              }
            : prevMeta;
          const updated = {
            ...state.project,
            stageApprovals: nextApprovals,
            syncMeta: nextSyncMeta,
            scenes: nextScenes,
            sceneAppearances: nextAppearances,
            characters: state.project.characters.map((c) => {
              if (c.id !== id) return c;
              if (!touchedIdentity) return { ...c, ...patch, updatedAt: nowIso() };
              const prevVersion = c.version ?? 1;
              // Only branch a new version once the current look has been consumed by a render
              // or pinned by a shot; otherwise keep editing the same (unrendered) version in place.
              const consumed = state.project.scenes.some(
                (sc) =>
                  sc.characterVersionsUsed?.[id] === prevVersion ||
                  sc.pinnedCharacterVersions?.[id] === prevVersion ||
                  // Legacy renders made before version stamping count as v1 renders.
                  (prevVersion === 1 &&
                    sc.characterIds.includes(id) &&
                    sc.characterVersionsUsed?.[id] === undefined &&
                    Boolean(sc.startFrame.imageUrl || sc.endFrame.imageUrl || sc.videoUrl))
              );
              if (!consumed) return { ...c, ...patch, version: prevVersion, updatedAt: nowIso() };
              const snapshot: CharacterLookSnapshot = {
                version: prevVersion,
                appearance: c.appearance,
                outfit: c.outfit,
                visualPrompt: c.visualPrompt,
                facialTraits: c.facialTraits,
                hairstyle: c.hairstyle,
                referenceImageUrl: c.referenceImageUrl,
                referenceMediaId: c.referenceMediaId,
                createdAt: c.updatedAt || nowIso(),
              };
              const history = c.lookHistory ?? [];
              return {
                ...c,
                ...patch,
                version: prevVersion + 1,
                lookHistory: history.some((h) => h.version === prevVersion)
                  ? history
                  : [snapshot, ...history].slice(0, 20),
                updatedAt: nowIso(),
              };
            }),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteCharacter: (id) =>
        set((state) => {
          const remaining = state.project.characters.filter((c) => c.id !== id);
          const updated = { ...state.project, characters: remaining, updatedAt: nowIso() };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            selectedCharacterId:
              state.selectedCharacterId === id
                ? remaining[0]?.id ?? null
                : state.selectedCharacterId,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateColorGrade: (patch) =>
        set((state) => {
          const updated = {
            ...state.project,
            colorGrade: { ...state.project.colorGrade, ...patch },
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      resetColorGrade: () =>
        set((state) => {
          const updated = {
            ...state.project,
            colorGrade: { ...defaultColorGrade },
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateSceneColorGrade: (sceneId, patch) =>
        set((state) => {
          const updated = {
            ...state.project,
            scenes: state.project.scenes.map((s) =>
              s.id === sceneId
                ? {
                    ...s,
                    colorGrade: {
                      ...(s.colorGrade ?? state.project.colorGrade),
                      ...patch,
                    },
                  }
                : s
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      resetSceneColorGrade: (sceneId) =>
        set((state) => {
          const updated = {
            ...state.project,
            scenes: state.project.scenes.map((s) =>
              s.id === sceneId ? { ...s, colorGrade: undefined } : s
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      copyClipGradeToAll: (sceneId) =>
        set((state) => {
          const src = state.project.scenes.find((s) => s.id === sceneId);
          const gradeToCopy = src?.colorGrade ?? state.project.colorGrade;
          const updated = {
            ...state.project,
            colorGrade: { ...gradeToCopy },
            scenes: state.project.scenes.map((s) => ({ ...s, colorGrade: undefined })),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      addCustomLut: (lut) =>
        set((state) => {
          const created: CustomLutItem = { ...lut, id: uid('lut'), createdAt: nowIso() };
          const updated = {
            ...state.project,
            customLuts: [created, ...(state.project.customLuts ?? [])],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteCustomLut: (id) =>
        set((state) => {
          const updated = {
            ...state.project,
            customLuts: (state.project.customLuts ?? []).filter((l) => l.id !== id),
            updatedAt: nowIso(),
          };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      hydrateProjectMediaUrls: (urlMap) =>
        set((state) => {
          if (Object.keys(urlMap).length === 0) return state;
          const hydrateProj = (p: StudioProject): StudioProject => ({
            ...p,
            ideaReferenceAttachments: p.ideaReferenceAttachments?.map((att) =>
              att.mediaId && urlMap[att.mediaId] ? { ...att, url: urlMap[att.mediaId] } : att
            ),
            sceneAppearances: p.sceneAppearances?.map((app) =>
              app.previewMediaId && urlMap[app.previewMediaId]
                ? { ...app, previewUrl: urlMap[app.previewMediaId] }
                : app
            ),
            characters: p.characters.map((c) => ({
              ...c,
              ...(c.referenceMediaId && urlMap[c.referenceMediaId]
                ? { referenceImageUrl: urlMap[c.referenceMediaId] }
                : {}),
              ...(c.upscaledMediaId && urlMap[c.upscaledMediaId]
                ? { upscaledImageUrl: urlMap[c.upscaledMediaId] }
                : {}),
              ...(c.turnaround
                ? {
                    turnaround: {
                      ...c.turnaround,
                      ...(c.turnaround.fullBodyMediaId && urlMap[c.turnaround.fullBodyMediaId]
                        ? { fullBody: urlMap[c.turnaround.fullBodyMediaId] }
                        : {}),
                      ...(c.turnaround.frontMediaId && urlMap[c.turnaround.frontMediaId]
                        ? { front: urlMap[c.turnaround.frontMediaId] }
                        : {}),
                      ...(c.turnaround.sideMediaId && urlMap[c.turnaround.sideMediaId]
                        ? { side: urlMap[c.turnaround.sideMediaId] }
                        : {}),
                      ...(c.turnaround.threeQuarterMediaId && urlMap[c.turnaround.threeQuarterMediaId]
                        ? { threeQuarter: urlMap[c.turnaround.threeQuarterMediaId] }
                        : {}),
                      ...(c.turnaround.backMediaId && urlMap[c.turnaround.backMediaId]
                        ? { back: urlMap[c.turnaround.backMediaId] }
                        : {}),
                      ...(c.turnaround.expressionsMediaId && urlMap[c.turnaround.expressionsMediaId]
                        ? { expressions: urlMap[c.turnaround.expressionsMediaId] }
                        : {}),
                    },
                  }
                : {}),
              referenceVersions: c.referenceVersions?.map((rv) =>
                rv.mediaId && urlMap[rv.mediaId] ? { ...rv, url: urlMap[rv.mediaId] } : rv
              ),
              outfitVariants: c.outfitVariants?.map((ov) =>
                ov.mediaId && urlMap[ov.mediaId] ? { ...ov, imageUrl: urlMap[ov.mediaId] } : ov
              ),
            })),
            scenes: p.scenes.map((s) => ({
              ...s,
              startFrame: {
                ...s.startFrame,
                ...(s.startFrame.mediaId && urlMap[s.startFrame.mediaId]
                  ? { imageUrl: urlMap[s.startFrame.mediaId], status: 'ready' as const }
                  : {}),
                ...(s.startFrame.upscaledMediaId && urlMap[s.startFrame.upscaledMediaId]
                  ? { upscaledUrl: urlMap[s.startFrame.upscaledMediaId] }
                  : {}),
              },
              endFrame: {
                ...s.endFrame,
                ...(s.endFrame.mediaId && urlMap[s.endFrame.mediaId]
                  ? { imageUrl: urlMap[s.endFrame.mediaId], status: 'ready' as const }
                  : {}),
                ...(s.endFrame.upscaledMediaId && urlMap[s.endFrame.upscaledMediaId]
                  ? { upscaledUrl: urlMap[s.endFrame.upscaledMediaId] }
                  : {}),
              },
              frameVersions: s.frameVersions?.map((fv) =>
                fv.mediaId && urlMap[fv.mediaId] ? { ...fv, url: urlMap[fv.mediaId] } : fv
              ),
              ...(s.videoMediaId && urlMap[s.videoMediaId]
                ? { videoUrl: urlMap[s.videoMediaId], videoStatus: 'ready' as const }
                : {}),
              ...(s.environmentRefMediaId && urlMap[s.environmentRefMediaId]
                ? { environmentRefUrl: urlMap[s.environmentRefMediaId] }
                : {}),
              videoVersions: s.videoVersions?.map((v) =>
                v.mediaId && urlMap[v.mediaId] ? { ...v, url: urlMap[v.mediaId] } : v
              ),
            })),
            colorStills: (p.colorStills ?? []).map((st) =>
              st.previewMediaId && urlMap[st.previewMediaId]
                ? { ...st, previewUrl: urlMap[st.previewMediaId] }
                : st
            ),
            audioClips: p.audioClips.map((a) => ({
              ...a,
              ...(a.audioMediaId && urlMap[a.audioMediaId]
                ? { audioUrl: urlMap[a.audioMediaId] }
                : {}),
              versions: a.versions?.map((v) =>
                v.mediaId && urlMap[v.mediaId] ? { ...v, url: urlMap[v.mediaId] } : v
              ),
            })),
            mediaLibrary: (p.mediaLibrary ?? []).map((m) =>
              m.mediaId && urlMap[m.mediaId]
                ? { ...m, url: urlMap[m.mediaId], missingBinary: false }
                : m
            ),
            exportHistory: (p.exportHistory ?? []).map((ex) =>
              ex.mediaId && urlMap[ex.mediaId] ? { ...ex, url: urlMap[ex.mediaId] } : ex
            ),
          });
          const nextProject = hydrateProj(state.project);
          return {
            project: nextProject,
            projects: state.projects.map(hydrateProj),
          };
        }),

      addAudioClip: (clip) =>
        set((state) => {
          const updated = {
            ...state.project,
            audioClips: [...state.project.audioClips, { ...clip, id: uid('aud') }],
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateAudioClip: (id, patch) =>
        set((state) => {
          const updated = {
            ...state.project,
            audioClips: state.project.audioClips.map((a) =>
              a.id === id ? { ...a, ...patch } : a
            ),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      deleteAudioClip: (id) =>
        set((state) => {
          const updated = {
            ...state.project,
            audioClips: state.project.audioClips.filter((a) => a.id !== id),
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateEngineSettings: (patch) =>
        set((state) => ({
          engineSettings: { ...state.engineSettings, ...patch },
        })),

      updateSystemPreferences: (patch) =>
        set((state) => ({
          systemPreferences: { ...state.systemPreferences, ...patch },
        })),

      setAiControlStatus: (patch) =>
        set((state) => ({
          aiControlStatus: {
            ...state.aiControlStatus,
            ...patch,
            updatedAt: Date.now(),
          },
        })),

      clearAiControlStatus: () =>
        set({
          aiControlStatus: {
            busy: false,
            activeTask: null,
            activeAgent: null,
            currentStep: null,
            lastCommand: null,
            lastSummary: null,
            executedActions: [],
            progressPercent: 0,
            steps: [],
            canUndo: false,
            updatedAt: Date.now(),
          },
        }),

      updateUIPreferences: (patch) =>
        set((state) => ({
          uiPreferences: { ...state.uiPreferences, ...patch },
        })),

      replaceAllPreferences: (payload) =>
        set({
          engineSettings: payload.engineSettings,
          systemPreferences: payload.systemPreferences,
          uiPreferences: payload.uiPreferences,
        }),

      resetAllPreferences: () =>
        set({
          engineSettings: defaultEngineSettings,
          systemPreferences: defaultSystemPreferences,
          uiPreferences: defaultUIPreferences,
        }),

      autoColorBalance: () =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            colorGrade: {
              ...state.project.colorGrade,
              preset: 'Film Kodak 2383',
              exposure: 4,
              contrast: 16,
              saturation: 12,
              temperature: 6,
              tint: -2,
              vignette: 16,
              bypass: false,
            },
            updatedAt: nowIso(),
          };
          return {
            past: pushHistory(state.past, state.project),
            future: [],
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      importProjectJson: (incoming) =>
        set((state) => {
          const normalized: StudioProject = migrateProjectToV42Pipeline({
            ...incoming,
            id: incoming.id || uid('proj'),
            updatedAt: nowIso(),
          });
          return {
            project: normalized,
            projects: syncProjectList(state.projects, normalized),
            past: [],
            future: [],
            playheadSec: 0,
            selectedSceneId: normalized.scenes[0]?.id ?? null,
            selectedCharacterId: normalized.characters[0]?.id ?? null,
            activePage: 'brainstorm',
          };
        }),

      resetToStarterProject: () =>
        set({
          projects: initialProjects,
          project: starterProject,
          past: [],
          future: [],
          playheadSec: 0,
          selectedSceneId: starterProject.scenes[0]?.id ?? null,
          selectedCharacterId: starterProject.characters[0]?.id ?? null,
        }),
    }),
    {
      name: 'creator-x-studio-v3',
      storage: createJSONStorage(() => safeStudioStorage),
      // Task 2.2: Deduplicated persistence — store `projects[]` + lightweight `activeProjectId`, and never persist API secrets in localStorage
      partialize: (state) => ({
        projects: syncProjectList(state.projects, state.project).map(sanitizeProjectForStorage),
        activeProjectId: state.project.id,
        engineSettings: {
          ...state.engineSettings,
          openrouterApiKey: '',
          geminiApiKey: '',
          groqApiKey: '',
          huggingfaceToken: '',
        },
        systemPreferences: state.systemPreferences,
        uiPreferences: state.uiPreferences,
        activePage: state.activePage,
      }),
      merge: (persistedState, currentState) => {
        const p = (persistedState || {}) as Partial<StudioState> & {
          activeProjectId?: string;
          project?: StudioProject;
        };
        const rawProjects =
          Array.isArray(p.projects) && p.projects.length > 0 ? p.projects : currentState.projects;
        const migratedProjects = (p.project ? syncProjectList(rawProjects, p.project) : rawProjects).map(
          migrateProjectToV42Pipeline
        );
        const targetId = p.activeProjectId || p.project?.id || migratedProjects[0]?.id;
        const activeProject =
          migratedProjects.find((proj) => proj.id === targetId) ||
          migratedProjects[0] ||
          migrateProjectToV42Pipeline(currentState.project);
        const { project: _legacyDuplicate, ...restPersisted } = p;
        void _legacyDuplicate;
        return {
          ...currentState,
          ...restPersisted,
          engineSettings: { ...defaultEngineSettings, ...(p.engineSettings ?? {}) },
          systemPreferences: { ...defaultSystemPreferences, ...(p.systemPreferences ?? {}) },
          uiPreferences: { ...defaultUIPreferences, ...(p.uiPreferences ?? {}) },
          projects: migratedProjects,
          project: activeProject,
          selectedSceneId: activeProject.scenes[0]?.id ?? null,
          selectedCharacterId: activeProject.characters[0]?.id ?? null,
        };
      },
    }
  )
);

storageStatusSink = (saveState, saveError) => {
  useStudioStore.setState({ saveState, saveError });
};
