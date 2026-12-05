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

export type ClipColorTag = 'default' | 'cyan' | 'emerald' | 'amber' | 'rose' | 'violet';

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  timestamp: string;
  linkedAction?: 'generated-storyboard' | 'generated-characters' | 'prompt-pack';
}

export interface CharacterTurnaround {
  front?: string;
  side?: string;
  threeQuarter?: string;
  expressions?: string;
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
  upscaledImageUrl?: string;
  turnaround?: CharacterTurnaround;
  updatedAt: string;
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
  upscaledUrl?: string;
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
}

export interface OverlayClipItem {
  id: string;
  name: string;
  kind: 'title' | 'lower-third' | 'solid' | 'gradient';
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

export type TrackId = 'ST1' | 'V2' | 'V1' | 'A1' | 'A2' | 'A3';

export interface TrackStateItem {
  locked: boolean;
  visible: boolean;
  muted: boolean;
  solo: boolean;
}

export type TrackStateMap = Record<TrackId, TrackStateItem>;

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
  hslHue?: number;
  hslSat?: number;
  hslLum?: number;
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
}

export interface AudioClipItem {
  id: string;
  name: string;
  type: 'voiceover' | 'music' | 'sfx';
  sceneId?: string;
  promptOrText: string;
  audioUrl?: string;
  audioMediaId?: string;
  waveformPeaks?: number[];
  volumeKeyframes?: VolumeKeyframe[];
  startTimeSec: number;
  durationSec: number;
  volume: number; // 0 to 100
  muted: boolean;
  solo: boolean;
}

export interface UIPreferences {
  reloadLastProjectOnStartup: boolean;
  grayViewerBackground: boolean;
  showSafeAreaGuides: boolean;
  showFocusIndicators: boolean;
  alwaysShowAiBar: boolean;
  showSubtitleRegions: boolean;
  uiScale: 'compact' | 'auto' | 'comfortable';
}

export interface EngineSettings {
  mode: EngineMode;
  localBridgeUrl: string;
  ollamaUrl: string;
  ollamaModel: string;
  comfyUiUrl: string;
  localAudioUrl: string;
  upscaylBinaryPath: string;
  upscaylModel: string;
  geminiApiKey: string;
  groqApiKey: string;
  huggingfaceToken: string;
}

export interface StudioProject {
  id: string;
  title: string;
  logline: string;
  genre: string;
  aspectRatio: '16:9' | '9:16' | '1:1' | '2.39:1';
  fps: 24 | 30 | 60;
  ideaNotes: string;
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
  colorGrade: ColorGradeSettings;
  colorStills?: ColorStillItem[];
  customLuts?: CustomLutItem[];
  markers?: TimelineMarker[];
  mediaLibrary?: MediaAssetItem[];
  markInSec?: number | null;
  markOutSec?: number | null;
  audioClips: AudioClipItem[];
  updatedAt: string;
}
