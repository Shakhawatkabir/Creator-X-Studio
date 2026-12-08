import { useStudioStore } from '../store/useStudioStore';
import { useWorkforceStore } from '../store/useWorkforceStore';
import { generateAIImage } from './aiEngine';
import { getSpecialistForPage, runStudioAgent } from './agentOrchestrator';
import { generateFullFlowPipeline, refineRawIdeaText } from './flowPipeline';
import { evaluateStageValidation } from './approvalEngine';
import { persistImageSourceToVault } from '../utils/mediaDb';
import {
  exportAllPromptsTxt,
  exportCharacterBibleJson,
  exportColorPresetJson,
  exportFullProjectJson,
  exportIdeaAndStoryMarkdown,
  exportStoryboardCsv,
  exportSubtitlesSrt,
} from '../utils/exporters';
import type {
  AiControlStep,
  PreProdStageId,
  SceneItem,
  StudioPageId,
  StudioProject,
} from '../types/studio';

export const PAGE_AI_CHIPS: Record<StudioPageId, string[]> = {
  brainstorm: ['Auto-refine current idea', 'Build full production blueprint', 'Approve Idea & open Cast'],
  characters: ['Add a new lead hero character', 'Add a new villain character', 'Approve Cast & open Board'],
  storyboard: ['Add new action scene', 'Set camera to Low Angle', 'Approve Board & open Image'],
  images: ['Generate start frame', 'Generate end frame', 'Approve Image & open Video'],
  video: ['Set transition to whip-pan', 'Set clip to 6 seconds', 'Approve Video & open Edit'],
  edit: ['Split selected clip', 'Add new action scene', 'Set transition to crossfade'],
  color: ['Apply Teal & Orange grade', 'Apply Cyberpunk Neon grade', 'Apply Kodak Film LUT', 'Reset Color grade'],
  audio: ['Add rain SFX', 'Add cinematic music score', 'Add boom SFX'],
  deliver: ['Export story markdown', 'Export subtitles SRT', 'Export all prompts TXT', 'Export project JSON'],
};

export interface AiCommandGroup {
  group: string;
  options: { label: string; command: string }[];
}

export const AI_CONTROL_GROUPS: AiCommandGroup[] = [
  {
    group: 'Workflow & Stage Automation',
    options: [
      { label: 'Auto-Refine Current Idea (Spell & Grammar)', command: 'Auto-refine current idea' },
      { label: 'Build Complete Production Blueprint & Scenes', command: 'Build full production blueprint' },
      { label: 'Complete & Approve Active Stage -> Next', command: 'Approve current stage and advance' },
      { label: 'Open Next Stage Workspace', command: 'Go to next stage' },
    ],
  },
  {
    group: 'Scene, Camera & Timeline Control',
    options: [
      { label: 'Add New Action Scene to Timeline', command: 'Add new action scene' },
      { label: 'Add Linked Camera Angle Shot', command: 'Add camera angle shot' },
      { label: 'Sync Requirements Across All Pages', command: 'Sync pipeline across all pages' },
      { label: 'Split Selected Scene into Two Clips', command: 'Split selected clip' },
      { label: 'Set Camera Angle -> Low Angle Hero', command: 'Set camera angle to Low Angle' },
      { label: 'Set Camera Angle -> Bird\'s Eye Overhead', command: 'Set camera angle to Bird\'s Eye' },
      { label: 'Set Camera Move -> Slow Push-In', command: 'Set camera movement to Slow Push-In' },
      { label: 'Set Clip Duration -> 6 Seconds', command: 'Set clip to 6 seconds' },
      { label: 'Set Transition -> Whip Pan', command: 'Set transition to whip-pan' },
      { label: 'Set Transition -> Crossfade', command: 'Set transition to crossfade' },
    ],
  },
  {
    group: 'Cast & Visual Generation',
    options: [
      { label: 'Create New Lead Character Profile', command: 'Add a new lead hero character' },
      { label: 'Create New Antagonist Character', command: 'Add a new villain character' },
      { label: 'Generate Active Scene Start Frame (A)', command: 'Generate start frame' },
      { label: 'Generate Active Scene End Frame (B)', command: 'Generate end frame' },
    ],
  },
  {
    group: 'Color Grading & Audio Console',
    options: [
      { label: 'Apply Teal & Orange Cinema LUT', command: 'Apply Teal & Orange grade' },
      { label: 'Apply Cyberpunk Neon Grade', command: 'Apply Cyberpunk Neon grade' },
      { label: 'Apply Kodak 2383 Film Grade', command: 'Apply Kodak Film LUT' },
      { label: 'Apply Noir B&W Monochrome Grade', command: 'Apply Noir B&W grade' },
      { label: 'Reset Color Grade to Neutral', command: 'Reset Color grade' },
      { label: 'Add Monsoon Rain SFX Track', command: 'Add rain SFX' },
      { label: 'Add Cinematic Sub-Bass Boom SFX', command: 'Add boom SFX' },
      { label: 'Add Cinematic Background Score', command: 'Add cinematic music score' },
    ],
  },
  {
    group: 'UI Navigation & Preferences',
    options: [
      { label: 'Go to 01 · Idea Studio', command: 'Go to brainstorm' },
      { label: 'Go to 02 · Cast Studio', command: 'Go to characters' },
      { label: 'Go to 03 · Storyboard', command: 'Go to storyboard' },
      { label: 'Go to 04 · Image Studio', command: 'Go to images' },
      { label: 'Go to 05 · Video Studio', command: 'Go to video' },
      { label: 'Go to 06 · Edit Timeline', command: 'Go to edit' },
      { label: 'Go to 07 · Color Page', command: 'Go to color' },
      { label: 'Go to 08 · Fairlight Audio', command: 'Go to audio' },
      { label: 'Go to 09 · Deliver & Export', command: 'Go to deliver' },
      { label: 'Open Studio Preferences Window', command: 'Open settings' },
      { label: 'Toggle Neutral Gray Viewer Background', command: 'Toggle gray viewer background' },
      { label: 'Toggle Safe Area Viewer Guides', command: 'Toggle safe area guides' },
    ],
  },
  {
    group: 'Quick Exports',
    options: [
      { label: 'Export Idea & Breakdown (.md)', command: 'Export story markdown' },
      { label: 'Export All AI Prompts (.txt)', command: 'Export all prompts TXT' },
      { label: 'Export Subtitles (.srt)', command: 'Export subtitles SRT' },
      { label: 'Export Full Studio Backup (.json)', command: 'Export project JSON' },
    ],
  },
];

interface DirectiveAction {
  type:
    | 'navigate'
    | 'update_scene'
    | 'color_grade'
    | 'update_meta'
    | 'toggle_pref'
    | 'open_settings'
    | 'add_scene'
    | 'add_camera_angle'
    | 'add_character'
    | 'add_audio'
    | 'sync_pipeline'
    | 'generate_frame'
    | 'approve_stage';
  page?: StudioPageId;
  title?: string;
  logline?: string;
  genre?: string;
  ideaNotes?: string;
  storyScript?: string;
  aspectRatio?: StudioProject['aspectRatio'];
  description?: string;
  visualPrompt?: string;
  shotType?: string;
  cameraAngle?: string;
  cameraMove?: string;
  location?: string;
  props?: string;
  lighting?: string;
  dialogue?: string;
  voiceoverText?: string;
  durationSec?: number;
  transition?: SceneItem['transition'];
  preset?: StudioProject['colorGrade']['preset'];
  exposure?: number;
  contrast?: number;
  saturation?: number;
  temperature?: number;
  name?: string;
  role?: string;
  appearance?: string;
  outfit?: string;
  audioType?: 'voiceover' | 'music' | 'sfx';
  promptOrText?: string;
  slot?: 'startFrame' | 'endFrame';
  prefKey?: 'grayViewerBackground' | 'showSafeAreaGuides' | 'showSubtitleRegions' | 'showPlayheadShadow';
}

const PREPROD_NEXT: Record<PreProdStageId, { next: StudioPageId; label: string }> = {
  brainstorm: { next: 'characters', label: '02 · Cast' },
  characters: { next: 'storyboard', label: '03 · Board' },
  storyboard: { next: 'images', label: '04 · Image' },
  images: { next: 'video', label: '05 · Video' },
  video: { next: 'edit', label: '06 · Edit' },
};

const isBrowserUi = () => typeof window !== 'undefined' && typeof document !== 'undefined';

async function pauseStep(ms = 160): Promise<void> {
  if (!isBrowserUi() || ms <= 0) return;
  await new Promise<void>((resolve) => window.setTimeout(resolve, ms));
}

function updateLiveSteps(
  steps: AiControlStep[],
  activeIdx: number,
  progressPercent: number,
  currentStep: string,
  extra?: { executedActions?: string[]; activeAgent?: string }
) {
  const mapped: AiControlStep[] = steps.map((s, idx) => ({
    ...s,
    status: idx < activeIdx ? 'done' : idx === activeIdx ? 'running' : 'pending',
  }));
  useStudioStore.getState().setAiControlStatus({
    steps: mapped,
    progressPercent,
    currentStep,
    ...(extra?.executedActions ? { executedActions: [...extra.executedActions] } : {}),
    ...(extra?.activeAgent ? { activeAgent: extra.activeAgent } : {}),
  });
}

async function applyStructuredDirectivesLive(
  rawText: string,
  executedActions: string[],
  baseSteps: AiControlStep[]
): Promise<{ cleanedText: string; steps: AiControlStep[] }> {
  const regex = /\[\[ACTION:(\{[\s\S]*?\})\]\]/g;
  let cleaned = rawText;
  const parsedCmds: DirectiveAction[] = [];
  let match: RegExpExecArray | null;

  while ((match = regex.exec(rawText)) !== null) {
    cleaned = cleaned.replace(match[0], '');
    try {
      parsedCmds.push(JSON.parse(match[1]) as DirectiveAction);
    } catch {
      // Ignore malformed AI action directives safely
    }
  }

  const steps: AiControlStep[] = [...baseSteps];
  for (let i = 0; i < parsedCmds.length; i += 1) {
    const cmd = parsedCmds[i];
    steps.push({ id: `dir_${i}`, label: `Apply ${cmd.type.replace('_', ' ')}`, status: 'pending' });
  }

  for (let i = 0; i < parsedCmds.length; i += 1) {
    const cmd = parsedCmds[i];
    const stepIndex = baseSteps.length + i;
    const pct = Math.min(96, Math.round(45 + ((i + 1) / Math.max(1, parsedCmds.length)) * 50));
    const store = useStudioStore.getState();
    const activeScene =
      store.project.scenes.find((s) => s.id === store.selectedSceneId) ?? store.project.scenes[0];

    let stepLabel = `Updating ${cmd.type.replace('_', ' ')}...`;
    if (cmd.type === 'navigate' && cmd.page) {
      stepLabel = `Switching workspace to ${cmd.page}`;
      updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
      store.setActivePage(cmd.page);
      executedActions.push(`Switched UI -> ${cmd.page}`);
    } else if (cmd.type === 'open_settings') {
      stepLabel = 'Opening Studio Preferences';
      updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
      store.setSettingsOpen(true);
      executedActions.push('Opened Studio Preferences');
    } else if (cmd.type === 'update_scene' && activeScene) {
      const patch: Partial<SceneItem> = {};
      if (cmd.title) patch.title = cmd.title;
      if (cmd.description) patch.description = cmd.description;
      if (cmd.visualPrompt) {
        patch.visualPrompt = cmd.visualPrompt;
        patch.startFrame = { ...activeScene.startFrame, prompt: cmd.visualPrompt };
      }
      if (cmd.shotType) patch.shotType = cmd.shotType;
      if (cmd.cameraAngle) patch.cameraAngle = cmd.cameraAngle;
      if (cmd.cameraMove) patch.cameraMove = cmd.cameraMove;
      if (cmd.location) patch.location = cmd.location;
      if (cmd.props) patch.props = cmd.props;
      if (cmd.lighting) patch.lighting = cmd.lighting;
      if (cmd.dialogue !== undefined) patch.dialogue = cmd.dialogue;
      if (cmd.voiceoverText !== undefined) patch.voiceoverText = cmd.voiceoverText;
      if (cmd.transition) patch.transition = cmd.transition;
      if (typeof cmd.durationSec === 'number') {
        patch.durationSec = Math.max(1, Math.min(60, cmd.durationSec));
      }
      if (Object.keys(patch).length > 0) {
        stepLabel = `Updating S${String(activeScene.order).padStart(2, '0')} (${Object.keys(patch).join(', ')})`;
        updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
        store.updateScene(activeScene.id, patch);
        executedActions.push(`Updated Scene ${activeScene.order}: ${Object.keys(patch).join(', ')}`);
      }
    } else if (cmd.type === 'update_meta') {
      const patch: Partial<Pick<StudioProject, 'title' | 'logline' | 'genre' | 'ideaNotes' | 'storyScript' | 'aspectRatio'>> = {};
      if (cmd.title) patch.title = cmd.title;
      if (cmd.logline) patch.logline = cmd.logline;
      if (cmd.genre) patch.genre = cmd.genre;
      if (cmd.ideaNotes) patch.ideaNotes = cmd.ideaNotes;
      if (cmd.storyScript) patch.storyScript = cmd.storyScript;
      if (cmd.aspectRatio) patch.aspectRatio = cmd.aspectRatio;
      if (Object.keys(patch).length > 0) {
        stepLabel = `Updating project ${Object.keys(patch).join(', ')}`;
        updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
        store.updateProjectMeta(patch);
        executedActions.push(`Updated Project: ${Object.keys(patch).join(', ')}`);
      }
    } else if (cmd.type === 'add_scene') {
      const title = cmd.title || `Scene ${store.project.scenes.length + 1}`;
      stepLabel = `Creating scene "${title}"`;
      updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
      store.addScene({
        title,
        description: cmd.description || '',
        visualPrompt: cmd.visualPrompt || cmd.description || '',
        shotType: cmd.shotType,
        cameraAngle: cmd.cameraAngle,
        cameraMove: cmd.cameraMove,
        location: cmd.location,
        props: cmd.props,
        lighting: cmd.lighting,
        durationSec: typeof cmd.durationSec === 'number' ? Math.max(1, Math.min(60, cmd.durationSec)) : undefined,
      });
      executedActions.push(`Added Scene: ${title}`);
    } else if (cmd.type === 'add_camera_angle' && activeScene) {
      stepLabel = `Adding camera angle to S${String(activeScene.order).padStart(2, '0')}`;
      updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
      store.addCameraAngleShot(activeScene.id, {
        shotType: cmd.shotType,
        cameraAngle: cmd.cameraAngle,
        durationSec: cmd.durationSec,
      });
      executedActions.push(`Added Camera Angle (${cmd.shotType || 'Auto'})`);
    } else if (cmd.type === 'add_character') {
      const charName = cmd.name || `Character ${store.project.characters.length + 1}`;
      stepLabel = `Adding cast profile "${charName}"`;
      updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
      store.addCharacter({
        name: charName,
        role: cmd.role || 'Supporting',
        appearance: cmd.appearance,
        outfit: cmd.outfit,
      });
      executedActions.push(`Added Cast: ${charName}`);
    } else if (cmd.type === 'color_grade') {
      const gradePatch: Partial<StudioProject['colorGrade']> = {};
      if (cmd.preset) gradePatch.preset = cmd.preset;
      if (typeof cmd.exposure === 'number') gradePatch.exposure = cmd.exposure;
      if (typeof cmd.contrast === 'number') gradePatch.contrast = cmd.contrast;
      if (typeof cmd.saturation === 'number') gradePatch.saturation = cmd.saturation;
      if (typeof cmd.temperature === 'number') gradePatch.temperature = cmd.temperature;
      stepLabel = `Applying color grade (${cmd.preset || 'custom'})`;
      updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
      store.updateColorGrade(gradePatch);
      executedActions.push(`Color Grade -> ${cmd.preset || 'Updated'}`);
    } else if (cmd.type === 'add_audio') {
      const audioName = cmd.name || `AI Audio ${store.project.audioClips.length + 1}`;
      stepLabel = `Adding ${cmd.audioType || 'music'} track "${audioName}"`;
      updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
      store.addAudioClip({
        name: audioName,
        type: cmd.audioType || 'music',
        promptOrText: cmd.promptOrText || cmd.description || audioName,
        startTimeSec: 0,
        durationSec: typeof cmd.durationSec === 'number' ? cmd.durationSec : 8,
        volume: 75,
        muted: false,
        solo: false,
      });
      executedActions.push(`Added Audio: ${audioName}`);
    } else if (cmd.type === 'sync_pipeline') {
      stepLabel = 'Syncing requirements across Cast, Board, Image & Video';
      updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
      const syncRes = store.syncPipelineAcrossPages('idea');
      executedActions.push(`Synced +${syncRes.syncedCharacters} cast & ${syncRes.syncedScenes} shots`);
    } else if (cmd.type === 'generate_frame' && activeScene) {
      const targetSlot = cmd.slot || 'startFrame';
      stepLabel = `Rendering S${String(activeScene.order).padStart(2, '0')} ${targetSlot === 'endFrame' ? 'End B' : 'Start A'}`;
      updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
      const framePrompt = cmd.visualPrompt || activeScene[targetSlot].prompt || activeScene.visualPrompt || activeScene.description;
      const gen = await generateAIImage(framePrompt, { aspectRatio: store.project.aspectRatio }, store.engineSettings);
      const { mediaId, url } = await persistImageSourceToVault(gen.imageUrl, `scene-${activeScene.order}-${targetSlot}.png`);
      store.updateScene(activeScene.id, {
        [targetSlot]: {
          ...activeScene[targetSlot],
          prompt: framePrompt,
          imageUrl: url,
          mediaId,
          status: 'ready',
        },
      });
      executedActions.push(`Rendered Scene ${activeScene.order} ${targetSlot}`);
    } else if (cmd.type === 'toggle_pref' && cmd.prefKey) {
      const curVal = Boolean(store.uiPreferences[cmd.prefKey]);
      stepLabel = `Toggling ${cmd.prefKey}`;
      updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
      store.updateUIPreferences({ [cmd.prefKey]: !curVal });
      executedActions.push(`Toggled ${cmd.prefKey} -> ${!curVal ? 'ON' : 'OFF'}`);
    } else if (cmd.type === 'approve_stage' && cmd.page && cmd.page in PREPROD_NEXT) {
      const stage = cmd.page as PreProdStageId;
      const rep = evaluateStageValidation(store.project, stage);
      if (rep.signal !== 'RED') {
        stepLabel = `Approving ${stage} -> ${PREPROD_NEXT[stage].label}`;
        updateLiveSteps(steps, stepIndex, pct, stepLabel, { executedActions });
        store.setStageApproval(stage, true, 'Approved via AI Director command');
        store.setActivePage(PREPROD_NEXT[stage].next);
        executedActions.push(`Approved ${stage} & opened ${PREPROD_NEXT[stage].label}`);
      }
    }

    steps[stepIndex] = { ...steps[stepIndex], label: stepLabel, status: 'done' };
    await pauseStep(150);
  }

  return { cleanedText: cleaned.trim(), steps };
}

let activeCommandCancelled = false;

export function cancelActiveStudioCommand(): void {
  activeCommandCancelled = true;
  const st = useStudioStore.getState();
  if (st.aiControlStatus.busy) {
    st.setAiControlStatus({
      ...st.aiControlStatus,
      busy: false,
      currentStep: 'Cancelled by user',
      lastSummary: 'Command cancelled before applying remaining actions.',
      progressPercent: 0,
    });
  }
}

/**
 * Unified AI Director command processor usable from BOTH the Always-On AI Chat Bar
 * and the expandable AI Chat History Drawer across all 9 pages.
 * Tracks every executed UI action into `aiControlStatus` and logs unified Workforce comms.
 */
export async function runStudioAICommand(rawInput: string): Promise<string> {
  const text = rawInput.trim();
  if (!text) return '';
  activeCommandCancelled = false;

  const state = useStudioStore.getState();
  const {
    activePage,
    project,
    selectedSceneId,
    selectedCharacterId,
    engineSettings,
    addChatMessage,
    addScene,
    updateScene,
    duplicateScene,
    addCharacter,
    updateColorGrade,
    resetColorGrade,
    addAudioClip,
    setActivePage,
    updateProjectMeta,
    updateUIPreferences,
    setSettingsOpen,
    applyGeneratedPipeline,
    setStageApproval,
    handoffToPage,
    setAiControlStatus,
  } = state;

  const activeScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];
  const activeCharacter =
    project.characters.find((c) => c.id === selectedCharacterId) ?? project.characters[0];
  const specialistRoute = getSpecialistForPage(activePage);
  const contextLabel = [
    activeScene ? `SCN-${String(activeScene.order).padStart(2, '0')} (${activeScene.shotType || activeScene.title})` : null,
    activeCharacter ? `Cast: ${activeCharacter.name}` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  addChatMessage({ role: 'user', content: `[${activePage.toUpperCase()}] ${text}` });

  if (engineSettings.disabledAgents?.includes(specialistRoute.agentId)) {
    const blockedMsg = `${specialistRoute.title} (${specialistRoute.agentId}) is currently turned Off. Toggle it On in the AI drawer header or Settings -> AI Workforce to run commands.`;
    addChatMessage({ role: 'assistant', content: blockedMsg });
    setAiControlStatus({
      busy: false,
      activeTask: null,
      activeAgent: specialistRoute.title,
      currentStep: null,
      lastSummary: blockedMsg,
      executedActions: [],
      progressPercent: 0,
      steps: [{ id: 'disabled', label: 'Specialist agent paused/disabled', status: 'error' }],
      canUndo: false,
    });
    try {
      useWorkforceStore.getState().recordSpecialistCommand({
        page: activePage,
        agentId: specialistRoute.agentId,
        agentName: specialistRoute.title,
        skill: specialistRoute.skill,
        department: specialistRoute.department,
        prompt: text,
        summary: blockedMsg,
        status: 'cancelled',
        contextNote: contextLabel || undefined,
      });
    } catch {
      // non-fatal if workforce store uninitialized
    }
    return blockedMsg;
  }

  const executedActions: string[] = [];
  const taskSteps: AiControlStep[] = [
    { id: 's1', label: `Analyze "${activePage}" request`, status: 'running' },
    { id: 's2', label: 'Execute AI & apply live changes', status: 'pending' },
    { id: 's3', label: 'Sync workspace & finalize', status: 'pending' },
  ];
  setAiControlStatus({
    busy: true,
    activeTask: text,
    activeAgent: specialistRoute.title,
    currentStep: `Analyzing "${activePage}" task...`,
    lastCommand: text,
    executedActions: [],
    progressPercent: 18,
    steps: taskSteps,
  });
  await pauseStep(120);
  if (activeCommandCancelled) {
    return 'Command cancelled.';
  }
  updateLiveSteps(taskSteps, 1, 48, `Executing changes via ${specialistRoute.title}...`);

  const q = text.toLowerCase();
  let instantReply: string | null = null;

  try {
    // 1. Live Color Grading commands
    if (q.includes('teal') || q.includes('orange')) {
      updateColorGrade({
        preset: 'Teal & Orange',
        exposure: 4,
        contrast: 18,
        saturation: 14,
        temperature: 14,
        tint: -8,
        vignette: 20,
      });
      executedActions.push('Applied Teal & Orange LUT');
      instantReply = 'Applied Teal & Orange cinema LUT grade across viewer & timeline.';
    } else if (q.includes('cyberpunk') || q.includes('neon')) {
      updateColorGrade({
        preset: 'Cyberpunk Neon',
        exposure: 3,
        contrast: 24,
        saturation: 32,
        temperature: -18,
        tint: 18,
        vignette: 28,
      });
      executedActions.push('Applied Cyberpunk Neon Grade');
      instantReply = 'Applied Cyberpunk Neon look with cool shadows & vivid saturation.';
    } else if (q.includes('noir') || q.includes('b&w') || q.includes('black and white') || q.includes('sada kalo')) {
      updateColorGrade({
        preset: 'Noir B&W',
        exposure: 0,
        contrast: 32,
        saturation: -100,
        temperature: 0,
        tint: 0,
        vignette: 35,
      });
      executedActions.push('Applied Noir B&W Grade');
      instantReply = 'Applied Noir B&W high-contrast monochrome grade.';
    } else if (q.includes('sunset') || q.includes('warm') || q.includes('golden')) {
      updateColorGrade({
        preset: 'Warm Sunset',
        exposure: 6,
        contrast: 10,
        saturation: 18,
        temperature: 28,
        tint: 6,
        vignette: 14,
      });
      executedActions.push('Applied Warm Sunset Grade');
      instantReply = 'Applied Warm Sunset golden-hour grade.';
    } else if (q.includes('kodak') || q.includes('film lut') || q.includes('film grade')) {
      updateColorGrade({
        preset: 'Film Kodak 2383',
        exposure: 2,
        contrast: 16,
        saturation: 8,
        temperature: 10,
        tint: 4,
        vignette: 18,
      });
      executedActions.push('Applied Film Kodak 2383 LUT');
      instantReply = 'Applied Film Kodak 2383 print emulation LUT.';
    } else if (q.includes('brighter') || q.includes('alo barao') || q.includes('exposure up')) {
      const nextExp = Math.min(60, project.colorGrade.exposure + 12);
      updateColorGrade({ exposure: nextExp });
      executedActions.push(`Exposure -> ${nextExp}`);
      instantReply = `Increased exposure to ${nextExp}.`;
    } else if (q.includes('darker') || q.includes('alo komao')) {
      const nextExp = Math.max(-60, project.colorGrade.exposure - 12);
      updateColorGrade({ exposure: nextExp });
      executedActions.push(`Exposure -> ${nextExp}`);
      instantReply = `Lowered exposure to ${nextExp}.`;
    } else if (q.includes('more contrast')) {
      const nextCon = Math.min(60, project.colorGrade.contrast + 14);
      updateColorGrade({ contrast: nextCon });
      executedActions.push(`Contrast -> ${nextCon}`);
      instantReply = `Increased contrast to ${nextCon}.`;
    } else if (q.includes('reset') && (q.includes('color') || q.includes('grade') || q.includes('lut'))) {
      resetColorGrade();
      executedActions.push('Reset Color Grade -> Neutral');
      instantReply = 'Reset Color Wheels, LUTs & sliders back to Neutral.';
    }

    // 2. Automated Idea Refinement & Full Production Blueprint
    else if (q.includes('auto-refine') || q.includes('refine current idea') || q.includes('fix idea')) {
      const source =
        project.originalIdea?.trim() ||
        project.ideaNotes?.trim() ||
        project.logline?.trim() ||
        'A lone cyberpunk courier crosses a rain-slicked neon metropolis to deliver an encrypted drive before sunrise.';
      setAiControlStatus({
        activeAgent: 'Story & Grammar AI',
        currentStep: 'Refining raw idea & preserving original wording...',
      });
      const refined = await refineRawIdeaText(source, engineSettings);
      updateProjectMeta({
        originalIdea: project.originalIdea || refined.originalIdea,
        ideaNotes: refined.refinedIdea,
      });
      executedActions.push(`Refined Idea (${refined.languageDetected})`);
      executedActions.push(`Planned ${refined.suggestedSceneCount} scenes / ${refined.suggestedShotCount} shots`);
      instantReply = `Refined Idea (${refined.languageDetected}): "${refined.refinedIdea.slice(0, 140)}..." — Original preserved cleanly.`;
    } else if (q.includes('full production blueprint') || q.includes('build blueprint')) {
      const ideaText =
        project.ideaNotes?.trim() ||
        project.originalIdea?.trim() ||
        project.logline?.trim() ||
        'Neon rain courier thriller with emotional twist.';
      setAiControlStatus({
        activeAgent: 'Principal Blueprint Architect',
        currentStep: 'Planning scenes, camera angles, cast roles & runtime...',
      });
      const out = await generateFullFlowPipeline(
        {
          idea: ideaText,
          originalIdea: project.originalIdea || ideaText,
          sceneCount: 'auto',
          characterCount: 'auto',
          targetDurationSec: project.creativeBrief?.targetDurationSec ?? 60,
          stylePreset: project.creativeBrief?.styleRef || 'Cinematic anamorphic film look',
          aspectRatio: project.aspectRatio,
          fps: project.fps,
          tone: project.creativeBrief?.toneTags.join(', ') || 'Cinematic',
          audience: project.creativeBrief?.audience,
          platform: project.creativeBrief?.platform,
          language: project.creativeBrief?.language,
        },
        engineSettings
      );
      applyGeneratedPipeline({
        title: out.title,
        logline: out.logline,
        genre: out.genre,
        aspectRatio: project.aspectRatio,
        ideaNotes: out.productionBlueprint?.refinedIdea || ideaText,
        originalIdea: project.originalIdea || ideaText,
        storyScript: out.storyScript,
        characters: out.characters,
        scenes: out.scenes,
        audioClips: project.audioClips,
        productionBlueprint: out.productionBlueprint,
        sceneAppearances: out.sceneAppearances,
      });
      executedActions.push(`Generated "${out.title}" Blueprint`);
      executedActions.push(`Created ${out.scenes.length} Scenes & ${out.characters.length} Cast`);
      instantReply = `Built Complete Blueprint: "${out.title}" (${out.scenes.length} shots, ${out.characters.length} cast roles).`;
    }

    // 3. Stage Approval & Workflow Advancement via AI
    else if (q.includes('approve') && (q.includes('stage') || q.includes('idea') || q.includes('cast') || q.includes('board') || q.includes('image') || q.includes('video'))) {
      const stageId: PreProdStageId =
        q.includes('idea') ? 'brainstorm'
        : q.includes('cast') ? 'characters'
        : q.includes('board') ? 'storyboard'
        : q.includes('image') ? 'images'
        : q.includes('video') ? 'video'
        : activePage in PREPROD_NEXT
          ? (activePage as PreProdStageId)
          : 'brainstorm';
      const rep = evaluateStageValidation(useStudioStore.getState().project, stageId);
      if (rep.signal === 'RED' && rep.blockers.length > 0) {
        executedActions.push(`Checked ${stageId}: ${rep.blockers.length} blocker(s)`);
        instantReply = `Cannot approve ${stageId} yet: ${rep.blockers[0].title}. ${rep.blockers[0].recommendedAction}`;
      } else {
        const dest = PREPROD_NEXT[stageId];
        setStageApproval(stageId, true, `Validated (${rep.score}%) & Approved by AI UI Control`);
        handoffToPage(dest.next, `Stage ${stageId} approved via AI Director`);
        executedActions.push(`Approved ${stageId} Stage`);
        executedActions.push(`Unlocked & Opened ${dest.label}`);
        instantReply = `Approved ${stageId} (${rep.score}%) and opened ${dest.label}!`;
      }
    }

    // 4. Live Image Generation from chat
    else if (q.includes('generate start frame') && activeScene) {
      setAiControlStatus({
        activeAgent: 'Visual Frame AI',
        currentStep: `Rendering Scene ${activeScene.order} Start Frame...`,
      });
      const prompt = activeScene.startFrame.prompt || activeScene.visualPrompt || activeScene.description;
      const gen = await generateAIImage(prompt, { aspectRatio: project.aspectRatio }, engineSettings);
      const { mediaId, url } = await persistImageSourceToVault(gen.imageUrl, `scene-${activeScene.order}-start.png`);
      updateScene(activeScene.id, {
        startFrame: {
          ...activeScene.startFrame,
          imageUrl: url,
          mediaId,
          upscaledUrl: undefined,
          upscaledMediaId: undefined,
          status: 'ready',
        },
      });
      executedActions.push(`Generated Scene ${activeScene.order} Start Frame`);
      instantReply = `Generated Start Frame for Scene ${activeScene.order}: ${activeScene.title}!`;
    } else if (q.includes('generate end frame') && activeScene) {
      setAiControlStatus({
        activeAgent: 'Visual Frame AI',
        currentStep: `Rendering Scene ${activeScene.order} End Frame...`,
      });
      const prompt = activeScene.endFrame.prompt || activeScene.visualPrompt || activeScene.description;
      const gen = await generateAIImage(prompt, { aspectRatio: project.aspectRatio }, engineSettings);
      const { mediaId, url } = await persistImageSourceToVault(gen.imageUrl, `scene-${activeScene.order}-end.png`);
      updateScene(activeScene.id, {
        endFrame: {
          ...activeScene.endFrame,
          imageUrl: url,
          mediaId,
          upscaledUrl: undefined,
          upscaledMediaId: undefined,
          status: 'ready',
        },
      });
      executedActions.push(`Generated Scene ${activeScene.order} End Frame`);
      instantReply = `Generated End Frame for Scene ${activeScene.order}: ${activeScene.title}!`;
    }

    // 5. Timeline, Camera Angle, Camera Move & Scene commands
    else if (q.includes('camera angle') && (q.includes('add') || q.includes('new') || q.includes('shot')) && activeScene) {
      const createdId = useStudioStore.getState().addCameraAngleShot(activeScene.id);
      if (createdId) {
        executedActions.push(`Added Camera Angle Shot after S${activeScene.order}`);
        instantReply = `Added new linked camera angle shot after Scene ${activeScene.order} (sharing set, props & cast).`;
      }
    } else if (q.includes('sync pipeline') || q.includes('sync all') || q.includes('sync requirements')) {
      const syncRes = useStudioStore.getState().syncPipelineAcrossPages('idea');
      executedActions.push(`Synced +${syncRes.syncedCharacters} cast & ${syncRes.syncedScenes} shots`);
      instantReply = `Synced requirements across Cast (+${syncRes.syncedCharacters}) and Storyboard/Image/Video (${syncRes.syncedScenes} shots updated).`;
    } else if (q.includes('camera angle') && activeScene) {
      const angle =
        q.includes('low') ? 'Low Angle'
        : q.includes('high') ? 'High Angle'
        : q.includes('bird') ? "Bird's Eye"
        : q.includes('dutch') ? 'Dutch Tilt'
        : 'Eye-Level';
      updateScene(activeScene.id, { cameraAngle: angle });
      executedActions.push(`Scene ${activeScene.order} Angle -> ${angle}`);
      instantReply = `Updated Scene ${activeScene.order} camera angle to ${angle}.`;
    } else if (q.includes('camera move') && activeScene) {
      const move =
        q.includes('push') ? 'Slow Push-In'
        : q.includes('orbit') ? '360° Orbit'
        : q.includes('dolly') ? 'Dolly Pull-Out'
        : q.includes('track') ? 'Tracking Pan'
        : 'Static Tripod';
      updateScene(activeScene.id, { cameraMove: move });
      executedActions.push(`Scene ${activeScene.order} Move -> ${move}`);
      instantReply = `Updated Scene ${activeScene.order} camera movement to ${move}.`;
    } else if (q.includes('split') && activeScene) {
      const half = Math.max(1, Math.floor(activeScene.durationSec / 2));
      updateScene(activeScene.id, { durationSec: half });
      duplicateScene(activeScene.id);
      executedActions.push(`Split Scene ${activeScene.order} (${half}s x 2)`);
      instantReply = `Split Scene ${activeScene.order} ("${activeScene.title}") into two clips.`;
    } else if ((q.includes('add') || q.includes('new') || q.includes('notun') || q.includes('banao')) && q.includes('scene')) {
      addScene({ title: `Scene ${project.scenes.length + 1}`, description: text });
      executedActions.push(`Added Scene ${project.scenes.length + 1}`);
      instantReply = `Added Scene ${project.scenes.length + 1} to Storyboard & Edit Timeline.`;
    } else if (q.includes('crossfade') && activeScene) {
      updateScene(activeScene.id, { transition: 'crossfade' });
      executedActions.push(`Scene ${activeScene.order} Transition -> Crossfade`);
      instantReply = `Set Scene ${activeScene.order} transition to Cross Dissolve.`;
    } else if (q.includes('whip') && activeScene) {
      updateScene(activeScene.id, { transition: 'whip-pan' });
      executedActions.push(`Scene ${activeScene.order} Transition -> Whip Pan`);
      instantReply = `Set Scene ${activeScene.order} transition to Whip Pan.`;
    } else if (q.includes('fade black') && activeScene) {
      updateScene(activeScene.id, { transition: 'fade-black' });
      executedActions.push(`Scene ${activeScene.order} Transition -> Fade Black`);
      instantReply = `Set Scene ${activeScene.order} transition to Dip to Black.`;
    } else if (/\b(\d+)\s*(sec|second|s)\b/.test(q) && activeScene) {
      const match = q.match(/\b(\d+)\s*(sec|second|s)\b/);
      const secs = Math.max(1, Math.min(60, Number(match?.[1] || 5)));
      updateScene(activeScene.id, { durationSec: secs });
      executedActions.push(`Scene ${activeScene.order} Duration -> ${secs}s`);
      instantReply = `Updated Scene ${activeScene.order} duration to ${secs}s.`;
    }

    // 6. Characters
    else if ((q.includes('add') || q.includes('new') || q.includes('create')) && (q.includes('character') || q.includes('villain') || q.includes('hero') || q.includes('lead'))) {
      const role = q.includes('villain') ? 'Antagonist' : 'Protagonist';
      const name = q.includes('villain') ? 'Vex (Antagonist)' : `Lead Character ${project.characters.length + 1}`;
      addCharacter({
        name,
        role,
        appearance: `Cinematic character profile: ${text}`,
      });
      executedActions.push(`Created ${name} (${role})`);
      instantReply = `Created new ${role} character with locked consistency seed.`;
    }

    // 7. Audio / Fairlight
    else if (q.includes('rain') && (q.includes('sfx') || q.includes('sound') || q.includes('add'))) {
      addAudioClip({
        name: 'SFX — Monsoon Rain Bed',
        type: 'sfx',
        promptOrText: 'Heavy tropical monsoon rain on concrete rooftop with distant thunder',
        startTimeSec: 0,
        durationSec: 12,
        volume: 65,
        muted: false,
        solo: false,
      });
      executedActions.push('Added Monsoon Rain SFX Track');
      instantReply = 'Added Monsoon Rain Bed SFX track to Fairlight Console & Timeline.';
    } else if (q.includes('boom') && (q.includes('sfx') || q.includes('add'))) {
      addAudioClip({
        name: 'SFX — Cinematic Sub-Bass Boom',
        type: 'sfx',
        promptOrText: 'Deep cinema trailer bass drop impact',
        startTimeSec: 0,
        durationSec: 3,
        volume: 82,
        muted: false,
        solo: false,
      });
      executedActions.push('Added Sub-Bass Boom SFX Track');
      instantReply = 'Added Cinematic Sub-Bass Boom SFX track to Fairlight Console.';
    } else if ((q.includes('add') || q.includes('create')) && q.includes('music')) {
      addAudioClip({
        name: `Music — ${project.genre} Score`,
        type: 'music',
        promptOrText: `Cinematic ${project.genre} score: ${text}`,
        startTimeSec: 0,
        durationSec: 15,
        volume: 70,
        muted: false,
        solo: false,
      });
      executedActions.push(`Added ${project.genre} Music Track`);
      instantReply = `Added ${project.genre} Music track to Fairlight Console & Timeline.`;
    }

    // 8. UI Preferences & Settings Modal Control
    else if (q.includes('open settings') || q.includes('open preferences')) {
      setSettingsOpen(true);
      executedActions.push('Opened Studio Preferences');
      instantReply = 'Opened System & User Preferences window.';
    } else if (q.includes('gray viewer')) {
      const next = !state.uiPreferences.grayViewerBackground;
      updateUIPreferences({ grayViewerBackground: next });
      executedActions.push(`Gray Viewer BG -> ${next ? 'ON' : 'OFF'}`);
      instantReply = `Turned neutral gray viewer background ${next ? 'ON' : 'OFF'}.`;
    } else if (q.includes('safe area')) {
      const next = !state.uiPreferences.showSafeAreaGuides;
      updateUIPreferences({ showSafeAreaGuides: next });
      executedActions.push(`Safe Area Guides -> ${next ? 'ON' : 'OFF'}`);
      instantReply = `Turned Viewer Safe Area guides ${next ? 'ON' : 'OFF'}.`;
    }

    // 9. Exports
    else if (q.includes('export') && (q.includes('subtitle') || q.includes('srt'))) {
      exportSubtitlesSrt(project);
      executedActions.push('Exported Subtitles (.srt)');
      instantReply = 'Exported Subtitles (.srt)!';
    } else if (q.includes('export') && q.includes('prompt')) {
      exportAllPromptsTxt(project);
      executedActions.push('Exported Prompt Pack (.txt)');
      instantReply = 'Exported Master AI Prompt Pack (.txt)!';
    } else if (q.includes('export') && (q.includes('story') || q.includes('script') || q.includes('markdown'))) {
      exportIdeaAndStoryMarkdown(project);
      executedActions.push('Exported Story Markdown (.md)');
      instantReply = 'Exported Story & Storyboard Breakdown (.md)!';
    } else if (q.includes('export') && q.includes('csv')) {
      exportStoryboardCsv(project);
      executedActions.push('Exported Storyboard Sheet (.csv)');
      instantReply = 'Exported Storyboard Sheet (.csv)!';
    } else if (q.includes('export') && q.includes('character')) {
      exportCharacterBibleJson(project);
      executedActions.push('Exported Character Bible (.json)');
      instantReply = 'Exported Character Bible (.json)!';
    } else if (q.includes('export') && (q.includes('lut') || q.includes('color'))) {
      exportColorPresetJson(project);
      executedActions.push('Exported Color LUT (.json)');
      instantReply = 'Exported Color Grading LUT Preset (.json)!';
    } else if (q.includes('export') && q.includes('json')) {
      exportFullProjectJson(project);
      executedActions.push('Exported Project Backup (.json)');
      instantReply = 'Exported Full Studio Project Backup (.json)!';
    }

    // 10. Page Navigation
    else if (q.startsWith('go to ') || q.startsWith('open ')) {
      if (q.includes('next stage') && activePage in PREPROD_NEXT) {
        const dest = PREPROD_NEXT[activePage as PreProdStageId];
        setActivePage(dest.next);
        executedActions.push(`Opened ${dest.label}`);
        instantReply = `Switched workspace to ${dest.label}.`;
      } else if (q.includes('brainstorm') || q.includes('idea')) {
        setActivePage('brainstorm');
        executedActions.push('Opened 01 · Idea');
        instantReply = 'Switched to 01 · Idea Studio.';
      } else if (q.includes('storyboard') || q.includes('board')) {
        setActivePage('storyboard');
        executedActions.push('Opened 03 · Board');
        instantReply = 'Switched to 03 · Storyboard page.';
      } else if (q.includes('character') || q.includes('cast')) {
        setActivePage('characters');
        executedActions.push('Opened 02 · Cast');
        instantReply = 'Switched to 02 · Cast Studio.';
      } else if (q.includes('image')) {
        setActivePage('images');
        executedActions.push('Opened 04 · Image');
        instantReply = 'Switched to 04 · Image Studio.';
      } else if (q.includes('video')) {
        setActivePage('video');
        executedActions.push('Opened 05 · Video');
        instantReply = 'Switched to 05 · Video Studio.';
      } else if (q.includes('edit')) {
        setActivePage('edit');
        executedActions.push('Opened 06 · Edit');
        instantReply = 'Switched to 06 · Edit page.';
      } else if (q.includes('color')) {
        setActivePage('color');
        executedActions.push('Opened 07 · Color');
        instantReply = 'Switched to 07 · Color page.';
      } else if (q.includes('audio') || q.includes('fairlight')) {
        setActivePage('audio');
        executedActions.push('Opened 08 · Audio');
        instantReply = 'Switched to 08 · Fairlight Audio page.';
      } else if (q.includes('deliver') || q.includes('export')) {
        setActivePage('deliver');
        executedActions.push('Opened 09 · Export');
        instantReply = 'Switched to 09 · Deliver page.';
      }
    }

    if (instantReply) {
      updateLiveSteps(taskSteps, 2, 86, 'Syncing live UI view...', { executedActions });
      await pauseStep(140);
      const completedSteps: AiControlStep[] = taskSteps.map((s) => ({ ...s, status: 'done' }));
      addChatMessage({ role: 'assistant', content: `⚡ ${instantReply}` });
      setAiControlStatus({
        busy: false,
        activeTask: null,
        activeAgent: specialistRoute.title,
        currentStep: null,
        lastSummary: instantReply,
        executedActions,
        progressPercent: 100,
        steps: completedSteps,
        canUndo: useStudioStore.getState().past.length > 0,
      });
      try {
        useWorkforceStore.getState().recordSpecialistCommand({
          page: activePage,
          agentId: specialistRoute.agentId,
          agentName: specialistRoute.title,
          skill: specialistRoute.skill,
          department: specialistRoute.department,
          prompt: text,
          summary: instantReply,
          status: 'completed',
          contextNote: contextLabel || undefined,
        });
      } catch {
        // non-fatal
      }
      return `⚡ ${instantReply}`;
    }

    // Fallback to specialized active-page AI Agent with live UI-Action Directive support!
    const routed = specialistRoute;

    const agentSteps: AiControlStep[] = [
      { id: 's1', label: `Analyze "${activePage}" request`, status: 'done' },
      { id: 's2', label: `Consult ${routed.agentId}`, status: 'running' },
    ];
    updateLiveSteps(agentSteps, 1, 40, `Running ${routed.agentId} on "${activePage}"...`, {
      activeAgent: routed.title,
    });

    const agentRes = await runStudioAgent({
      agentId: routed.agentId,
      skill: routed.skill,
      prompt: text,
      systemOverride: `You are the built-in AI Studio UI Controller & Creative Director (${routed.agentId}).
Active Page: "${activePage}".
Project: "${project.title}" (${project.genre}, ${project.aspectRatio}, ${project.scenes.length} scenes).
Selected Scene: ${activeScene ? `Scene ${activeScene.order}: "${activeScene.title}" (${activeScene.durationSec}s, Angle: ${activeScene.cameraAngle || 'Eye-Level'}, Location: ${activeScene.location || 'Unspecified'})` : 'None'}.
Selected Character: ${activeCharacter ? `"${activeCharacter.name}" (${activeCharacter.role}, look v${activeCharacter.version ?? 1})` : 'None'}.
IMPORTANT: Actually perform every requested task directly on the live UI by emitting one or more [[ACTION:{...}]] tags in sequence:
- [[ACTION:{"type":"update_meta","title":"...","logline":"...","genre":"...","ideaNotes":"...","storyScript":"...","aspectRatio":"16:9"}]]
- [[ACTION:{"type":"add_character","name":"...","role":"Protagonist","appearance":"...","outfit":"..."}]]
- [[ACTION:{"type":"add_scene","title":"...","description":"...","visualPrompt":"...","shotType":"Wide Shot","cameraAngle":"Eye-Level","location":"...","props":"...","durationSec":5}]]
- [[ACTION:{"type":"add_camera_angle","shotType":"Close-Up","cameraAngle":"Low Angle","durationSec":4}]]
- [[ACTION:{"type":"update_scene","title":"...","description":"...","visualPrompt":"...","cameraAngle":"Low Angle","cameraMove":"Slow Push-In","durationSec":6,"transition":"crossfade","location":"...","props":"..."}]]
- [[ACTION:{"type":"color_grade","preset":"Teal & Orange","exposure":4,"contrast":18,"saturation":14,"temperature":12}]]
- [[ACTION:{"type":"add_audio","audioType":"music","name":"...","promptOrText":"...","durationSec":10}]]
- [[ACTION:{"type":"sync_pipeline"}]]
- [[ACTION:{"type":"generate_frame","slot":"startFrame"}]]
- [[ACTION:{"type":"navigate","page":"storyboard"}]]
- [[ACTION:{"type":"open_settings"}]]
Give a clear, concise response explaining the steps completed, plus the exact [[ACTION:...]] tags.`,
      settings: engineSettings,
      sceneCount: project.scenes.length,
    });

    if (activeCommandCancelled) {
      return 'Command cancelled before applying updates.';
    }
    agentSteps[1] = { ...agentSteps[1], status: 'done' };
    const { cleanedText, steps: executedSteps } = await applyStructuredDirectivesLive(
      agentRes.text,
      executedActions,
      agentSteps
    );

    // If user is on Idea page asking to write/expand/create an idea/story and the model returned pure prose without ACTION tags, apply live cleanly
    if (
      executedActions.length === 0 &&
      activePage === 'brainstorm' &&
      cleanedText.length > 35 &&
      /\b(idea|story|script|write|create|likho|banao|improve|refine|plot|outline)\b/i.test(text)
    ) {
      if (/\b(script|screenplay|dialogue)\b/i.test(text)) {
        updateProjectMeta({ storyScript: cleanedText });
        executedActions.push('Updated Screenplay & Script live');
      } else {
        updateProjectMeta({ ideaNotes: cleanedText });
        executedActions.push('Updated Idea Canvas live');
      }
      executedSteps.push({ id: 'live_apply', label: 'Applied text to Idea screen', status: 'done' });
    }

    const doneSteps: AiControlStep[] = [
      ...executedSteps.map((s) => ({ ...s, status: 'done' as const })),
      { id: 'sync_end', label: 'Live screen updated', status: 'done' as const },
    ];
    const finalMsg = cleanedText || (executedActions.length > 0 ? executedActions.join(' · ') : agentRes.text);
    addChatMessage({ role: 'assistant', content: finalMsg });
    setAiControlStatus({
      busy: false,
      activeTask: null,
      activeAgent: agentRes.agentName,
      currentStep: null,
      lastSummary: finalMsg,
      executedActions,
      progressPercent: 100,
      steps: doneSteps,
      canUndo: executedActions.length > 0 && useStudioStore.getState().past.length > 0,
    });
    try {
      useWorkforceStore.getState().recordSpecialistCommand({
        page: activePage,
        agentId: routed.agentId,
        agentName: specialistRoute.title,
        skill: routed.skill,
        department: specialistRoute.department,
        prompt: text,
        summary: finalMsg,
        status: 'completed',
        contextNote: contextLabel || undefined,
      });
    } catch {
      // non-fatal
    }
    return finalMsg;
  } catch (err) {
    const msg = `AI Engine notice: ${err instanceof Error ? err.message : 'Unable to reach AI engine.'}`;
    addChatMessage({ role: 'assistant', content: msg });
    setAiControlStatus({
      busy: false,
      activeTask: null,
      activeAgent: specialistRoute.title,
      currentStep: null,
      lastSummary: msg,
      executedActions,
      progressPercent: 0,
      steps: taskSteps.map((s) => (s.status === 'running' ? { ...s, status: 'error' } : s)),
      canUndo: false,
    });
    try {
      useWorkforceStore.getState().recordSpecialistCommand({
        page: activePage,
        agentId: specialistRoute.agentId,
        agentName: specialistRoute.title,
        skill: specialistRoute.skill,
        department: specialistRoute.department,
        prompt: text,
        summary: msg,
        status: 'failed',
        contextNote: contextLabel || undefined,
      });
    } catch {
      // non-fatal
    }
    return msg;
  }
}
