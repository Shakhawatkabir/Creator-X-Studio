import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AudioClipItem,
  CharacterProfile,
  ChatMessage,
  ColorGradeSettings,
  EngineSettings,
  SceneItem,
  StudioPageId,
  StudioProject,
} from '../types/studio';

const nowIso = () => new Date().toISOString();
const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 9)}`;

const defaultColorGrade: ColorGradeSettings = {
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
};

function createBlankProject(
  title: string,
  genre = 'Cinematic Film',
  aspectRatio: StudioProject['aspectRatio'] = '16:9',
  fps: StudioProject['fps'] = 24,
  idea = ''
): StudioProject {
  return {
    id: uid('proj'),
    title,
    logline: idea || `A brand new AI production titled "${title}".`,
    genre,
    aspectRatio,
    fps,
    ideaNotes: idea || '',
    storyScript: '',
    chatHistory: [
      {
        id: uid('msg'),
        role: 'assistant',
        content: `Welcome to **${title}**! Share your idea on the left and click **Auto-Build Full Production Pipeline**, or chat with me to plan your scenes, characters, visuals, color grade, and sound.`,
        timestamp: nowIso(),
      },
    ],
    characters: [],
    scenes: [
      {
        id: uid('scene'),
        order: 1,
        title: 'Opening Shot',
        description: 'Establishing opening frame of the story.',
        visualPrompt: `Cinematic wide establishing shot for ${title}, dramatic atmospheric lighting, 24mm anamorphic`,
        cameraMove: 'Slow dolly-in',
        lighting: 'Cinematic natural contrast',
        durationSec: 5,
        characterIds: [],
        dialogue: '',
        voiceoverText: '',
        sfxCues: 'Subtle room tone & atmosphere',
        musicMood: 'Atmospheric intro',
        startFrame: { prompt: `Start frame: Wide opening shot for ${title}`, status: 'idle' },
        endFrame: { prompt: `End frame: Closing beat of opening shot for ${title}`, status: 'idle' },
        videoStatus: 'idle',
        transition: 'crossfade',
        trimStartSec: 0,
        trimEndSec: 5,
      },
    ],
    colorGrade: { ...defaultColorGrade },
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
        'Welcome to **Creator X Studio**! Share your raw idea here—I will help you brainstorm, break it into multi-scene storyboards, lock character consistency, generate start/end frames, upscale with Upscayl, generate video, grade color, design sound, and export every asset separately or as a final video.',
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
    },
  ],
  colorGrade: defaultColorGrade,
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
  localAudioUrl: 'http://localhost:8000',
  upscaylBinaryPath: 'upscayl-bin',
  upscaylModel: 'realesrgan-x4plus',
  geminiApiKey: '',
  groqApiKey: '',
  huggingfaceToken: '',
};

function syncProjectList(projects: StudioProject[], updated: StudioProject): StudioProject[] {
  const exists = projects.some((p) => p.id === updated.id);
  if (!exists) return [updated, ...projects];
  return projects.map((p) => (p.id === updated.id ? updated : p));
}

interface StudioState {
  activePage: StudioPageId;
  selectedSceneId: string | null;
  selectedCharacterId: string | null;
  settingsOpen: boolean;
  localBridgeOnline: boolean;
  projects: StudioProject[];
  project: StudioProject;
  engineSettings: EngineSettings;

  setActivePage: (page: StudioPageId) => void;
  setSelectedSceneId: (id: string | null) => void;
  setSelectedCharacterId: (id: string | null) => void;
  setSettingsOpen: (open: boolean) => void;
  setLocalBridgeOnline: (online: boolean) => void;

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

  addScene: (partial?: Partial<SceneItem>) => void;
  updateScene: (id: string, patch: Partial<SceneItem>) => void;
  duplicateScene: (id: string) => void;
  batchUpdateScenes: (ids: string[], patch: Partial<SceneItem>) => void;
  deleteScene: (id: string) => void;
  reorderScenes: (fromIndex: number, toIndex: number) => void;
  applyGeneratedPipeline: (payload: {
    title: string;
    logline: string;
    genre: string;
    aspectRatio: StudioProject['aspectRatio'];
    ideaNotes: string;
    storyScript: string;
    characters: CharacterProfile[];
    scenes: SceneItem[];
    audioClips: AudioClipItem[];
  }) => void;

  addCharacter: (partial?: Partial<CharacterProfile>) => void;
  updateCharacter: (id: string, patch: Partial<CharacterProfile>) => void;
  deleteCharacter: (id: string) => void;

  updateColorGrade: (patch: Partial<ColorGradeSettings>) => void;
  resetColorGrade: () => void;

  addAudioClip: (clip: Omit<AudioClipItem, 'id'>) => void;
  updateAudioClip: (id: string, patch: Partial<AudioClipItem>) => void;
  deleteAudioClip: (id: string) => void;

  updateEngineSettings: (patch: Partial<EngineSettings>) => void;
  importProjectJson: (project: StudioProject) => void;
  resetToStarterProject: () => void;
}

export const useStudioStore = create<StudioState>()(
  persist(
    (set, get) => ({
      activePage: 'brainstorm',
      selectedSceneId: 'scene_1',
      selectedCharacterId: 'char_arif',
      settingsOpen: false,
      localBridgeOnline: false,
      projects: initialProjects,
      project: starterProject,
      engineSettings: defaultEngineSettings,

      setActivePage: (page) => set({ activePage: page }),
      setSelectedSceneId: (id) => set({ selectedSceneId: id }),
      setSelectedCharacterId: (id) => set({ selectedCharacterId: id }),
      setSettingsOpen: (open) => set({ settingsOpen: open }),
      setLocalBridgeOnline: (online) => set({ localBridgeOnline: online }),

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
            selectedSceneId: copy.scenes[0]?.id ?? null,
            selectedCharacterId: copy.characters[0]?.id ?? null,
          };
        }),

      deleteProject: (projectId) =>
        set((state) => {
          if (state.projects.length <= 1) return state;
          const remaining = state.projects.filter((p) => p.id !== projectId);
          const nextActive =
            state.project.id === projectId ? remaining[0] : state.project;
          return {
            projects: remaining,
            project: nextActive,
            selectedSceneId: nextActive.scenes[0]?.id ?? null,
            selectedCharacterId: nextActive.characters[0]?.id ?? null,
          };
        }),

      updateProjectMeta: (patch) =>
        set((state) => {
          const updated = { ...state.project, ...patch, updatedAt: nowIso() };
          return {
            project: updated,
            projects: syncProjectList(state.projects, updated),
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

      addScene: (partial) =>
        set((state) => {
          const nextOrder = state.project.scenes.length + 1;
          const newScene: SceneItem = {
            id: uid('scene'),
            order: nextOrder,
            title: partial?.title ?? `Scene ${nextOrder}`,
            description: partial?.description ?? 'Describe what happens in this scene...',
            visualPrompt: partial?.visualPrompt ?? '',
            cameraMove: partial?.cameraMove ?? 'Static / Subtle push-in',
            lighting: partial?.lighting ?? 'Cinematic natural lighting',
            durationSec: partial?.durationSec ?? 5,
            characterIds: partial?.characterIds ?? [],
            dialogue: partial?.dialogue ?? '',
            voiceoverText: partial?.voiceoverText ?? '',
            sfxCues: partial?.sfxCues ?? '',
            musicMood: partial?.musicMood ?? '',
            startFrame: partial?.startFrame ?? { prompt: '', status: 'idle' },
            endFrame: partial?.endFrame ?? { prompt: '', status: 'idle' },
            videoStatus: 'idle',
            transition: partial?.transition ?? 'cut',
            trimStartSec: 0,
            trimEndSec: partial?.durationSec ?? 5,
          };
          const updated = {
            ...state.project,
            scenes: [...state.project.scenes, newScene],
            updatedAt: nowIso(),
          };
          return {
            selectedSceneId: newScene.id,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateScene: (id, patch) =>
        set((state) => {
          const updated = {
            ...state.project,
            scenes: state.project.scenes.map((s) => (s.id === id ? { ...s, ...patch } : s)),
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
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
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      applyGeneratedPipeline: (payload) =>
        set((state) => {
          const updated: StudioProject = {
            ...state.project,
            title: payload.title,
            logline: payload.logline,
            genre: payload.genre,
            aspectRatio: payload.aspectRatio,
            ideaNotes: payload.ideaNotes,
            storyScript: payload.storyScript,
            characters: payload.characters,
            scenes: payload.scenes,
            audioClips: payload.audioClips,
            updatedAt: nowIso(),
          };
          return {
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
            selectedCharacterId: newChar.id,
            project: updated,
            projects: syncProjectList(state.projects, updated),
          };
        }),

      updateCharacter: (id, patch) =>
        set((state) => {
          const updated = {
            ...state.project,
            characters: state.project.characters.map((c) =>
              c.id === id ? { ...c, ...patch, updatedAt: nowIso() } : c
            ),
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      deleteCharacter: (id) =>
        set((state) => {
          const remaining = state.project.characters.filter((c) => c.id !== id);
          const updated = { ...state.project, characters: remaining, updatedAt: nowIso() };
          return {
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
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      resetColorGrade: () =>
        set((state) => {
          const updated = {
            ...state.project,
            colorGrade: { ...defaultColorGrade },
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      addAudioClip: (clip) =>
        set((state) => {
          const updated = {
            ...state.project,
            audioClips: [...state.project.audioClips, { ...clip, id: uid('aud') }],
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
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
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      deleteAudioClip: (id) =>
        set((state) => {
          const updated = {
            ...state.project,
            audioClips: state.project.audioClips.filter((a) => a.id !== id),
            updatedAt: nowIso(),
          };
          return { project: updated, projects: syncProjectList(state.projects, updated) };
        }),

      updateEngineSettings: (patch) =>
        set((state) => ({
          engineSettings: { ...state.engineSettings, ...patch },
        })),

      importProjectJson: (incoming) =>
        set((state) => {
          const normalized: StudioProject = {
            ...incoming,
            id: incoming.id || uid('proj'),
            updatedAt: nowIso(),
          };
          return {
            project: normalized,
            projects: syncProjectList(state.projects, normalized),
            selectedSceneId: normalized.scenes[0]?.id ?? null,
            selectedCharacterId: normalized.characters[0]?.id ?? null,
          };
        }),

      resetToStarterProject: () =>
        set({
          projects: initialProjects,
          project: starterProject,
          selectedSceneId: starterProject.scenes[0]?.id ?? null,
          selectedCharacterId: starterProject.characters[0]?.id ?? null,
        }),
    }),
    {
      name: 'creator-x-studio-v2',
      partialize: (state) => ({
        projects: state.projects,
        project: state.project,
        engineSettings: state.engineSettings,
        activePage: state.activePage,
      }),
    }
  )
);
