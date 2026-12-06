import { useStudioStore } from '../store/useStudioStore';
import { generateAIImage } from './aiEngine';
import { runStudioAgent } from './agentOrchestrator';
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
import type { StudioPageId } from '../types/studio';

export const PAGE_AI_CHIPS: Record<StudioPageId, string[]> = {
  brainstorm: ['Brainstorm 3 viral hooks', 'Add a plot twist scene'],
  storyboard: ['Add new action scene', 'Export all prompts'],
  characters: ['Add a new villain character', 'Export character bible'],
  images: ['Generate start frame', 'Generate end frame'],
  video: ['Set transition to whip-pan', 'Set clip to 6 seconds'],
  edit: ['Split selected clip', 'Add new scene', 'Set crossfade'],
  color: ['Teal & Orange', 'Cyberpunk Neon', 'Kodak Film', 'Reset Color'],
  audio: ['Add rain SFX', 'Add cinematic music', 'Add boom SFX'],
  deliver: ['Export story', 'Export subtitles', 'Export prompts', 'Export JSON'],
};

/**
 * Unified AI Director command processor usable from BOTH the Always-On AI Chat Bar
 * and the expandable AI Chat History Drawer across all 9 pages.
 */
export async function runStudioAICommand(rawInput: string): Promise<string> {
  const text = rawInput.trim();
  if (!text) return '';

  const state = useStudioStore.getState();
  const {
    activePage,
    project,
    selectedSceneId,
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
  } = state;

  const activeScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

  addChatMessage({ role: 'user', content: `[${activePage.toUpperCase()}] ${text}` });

  const q = text.toLowerCase();
  let instantReply: string | null = null;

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
    instantReply = 'Applied Teal & Orange cinema LUT grade.';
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
    instantReply = 'Applied Warm Sunset golden-hour grade.';
  } else if (q.includes('kodak') || q.includes('film')) {
    updateColorGrade({
      preset: 'Film Kodak 2383',
      exposure: 2,
      contrast: 16,
      saturation: 8,
      temperature: 10,
      tint: 4,
      vignette: 18,
    });
    instantReply = 'Applied Film Kodak 2383 print emulation LUT.';
  } else if (q.includes('brighter') || q.includes('alo barao') || q.includes('exposure up')) {
    updateColorGrade({ exposure: Math.min(60, project.colorGrade.exposure + 12) });
    instantReply = `Increased exposure to ${Math.min(60, project.colorGrade.exposure + 12)}.`;
  } else if (q.includes('darker') || q.includes('alo komao')) {
    updateColorGrade({ exposure: Math.max(-60, project.colorGrade.exposure - 12) });
    instantReply = `Lowered exposure to ${Math.max(-60, project.colorGrade.exposure - 12)}.`;
  } else if (q.includes('more contrast')) {
    updateColorGrade({ contrast: Math.min(60, project.colorGrade.contrast + 14) });
    instantReply = `Increased contrast to ${Math.min(60, project.colorGrade.contrast + 14)}.`;
  } else if (q.includes('reset') && (q.includes('color') || q.includes('grade') || q.includes('lut'))) {
    resetColorGrade();
    instantReply = 'Reset Color Wheels, LUTs & sliders back to Neutral.';
  }

  // 2. Live Image Generation from chat
  else if (q.includes('generate start frame') && activeScene) {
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
    instantReply = `Generated Start Frame for Scene ${activeScene.order}: ${activeScene.title}!`;
  } else if (q.includes('generate end frame') && activeScene) {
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
    instantReply = `Generated End Frame for Scene ${activeScene.order}: ${activeScene.title}!`;
  }

  // 3. Timeline & Scene commands
  else if (q.includes('split') && activeScene) {
    const half = Math.max(1, Math.floor(activeScene.durationSec / 2));
    updateScene(activeScene.id, { durationSec: half });
    duplicateScene(activeScene.id);
    instantReply = `Split Scene ${activeScene.order} ("${activeScene.title}") into two clips.`;
  } else if ((q.includes('add') || q.includes('new') || q.includes('notun') || q.includes('banao')) && q.includes('scene')) {
    addScene({ title: `Scene ${project.scenes.length + 1}`, description: text });
    instantReply = `Added Scene ${project.scenes.length + 1} to Storyboard & Edit Timeline.`;
  } else if (q.includes('crossfade') && activeScene) {
    updateScene(activeScene.id, { transition: 'crossfade' });
    instantReply = `Set Scene ${activeScene.order} transition to Cross Dissolve.`;
  } else if (q.includes('whip') && activeScene) {
    updateScene(activeScene.id, { transition: 'whip-pan' });
    instantReply = `Set Scene ${activeScene.order} transition to Whip Pan.`;
  } else if (q.includes('fade black') && activeScene) {
    updateScene(activeScene.id, { transition: 'fade-black' });
    instantReply = `Set Scene ${activeScene.order} transition to Dip to Black.`;
  } else if (/\b(\d+)\s*(sec|second|s)\b/.test(q) && activeScene) {
    const match = q.match(/\b(\d+)\s*(sec|second|s)\b/);
    const secs = Math.max(1, Math.min(60, Number(match?.[1] || 5)));
    updateScene(activeScene.id, { durationSec: secs });
    instantReply = `Updated Scene ${activeScene.order} duration to ${secs}s.`;
  }

  // 4. Characters
  else if ((q.includes('add') || q.includes('new') || q.includes('create')) && (q.includes('character') || q.includes('villain') || q.includes('hero'))) {
    const role = q.includes('villain') ? 'Antagonist' : 'Lead';
    addCharacter({
      name: q.includes('villain') ? 'Vex (Antagonist)' : `Character ${project.characters.length + 1}`,
      role,
      appearance: `Cinematic character inspired by: ${text}`,
    });
    instantReply = `Created new ${role} character with locked consistency seed.`;
  }

  // 5. Audio / Fairlight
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
    instantReply = `Added ${project.genre} Music track to Fairlight Console & Timeline.`;
  }

  // 6. Exports
  else if (q.includes('export') && (q.includes('subtitle') || q.includes('srt'))) {
    exportSubtitlesSrt(project);
    instantReply = 'Exported Subtitles (.srt)!';
  } else if (q.includes('export') && q.includes('prompt')) {
    exportAllPromptsTxt(project);
    instantReply = 'Exported Master AI Prompt Pack (.txt)!';
  } else if (q.includes('export') && (q.includes('story') || q.includes('script'))) {
    exportIdeaAndStoryMarkdown(project);
    instantReply = 'Exported Story & Storyboard Breakdown (.md)!';
  } else if (q.includes('export') && q.includes('csv')) {
    exportStoryboardCsv(project);
    instantReply = 'Exported Storyboard Sheet (.csv)!';
  } else if (q.includes('export') && q.includes('character')) {
    exportCharacterBibleJson(project);
    instantReply = 'Exported Character Bible (.json)!';
  } else if (q.includes('export') && (q.includes('lut') || q.includes('color'))) {
    exportColorPresetJson(project);
    instantReply = 'Exported Color Grading LUT Preset (.json)!';
  } else if (q.includes('export') && q.includes('json')) {
    exportFullProjectJson(project);
    instantReply = 'Exported Full Studio Project Backup (.json)!';
  }

  // 7. Page Navigation
  else if (q.startsWith('go to ') || q.startsWith('open ')) {
    if (q.includes('brainstorm')) { setActivePage('brainstorm'); instantReply = 'Switched to Brainstorm page.'; }
    else if (q.includes('storyboard')) { setActivePage('storyboard'); instantReply = 'Switched to Storyboard page.'; }
    else if (q.includes('character')) { setActivePage('characters'); instantReply = 'Switched to Characters page.'; }
    else if (q.includes('image')) { setActivePage('images'); instantReply = 'Switched to Image Studio.'; }
    else if (q.includes('video')) { setActivePage('video'); instantReply = 'Switched to Video Studio.'; }
    else if (q.includes('edit')) { setActivePage('edit'); instantReply = 'Switched to Edit page.'; }
    else if (q.includes('color')) { setActivePage('color'); instantReply = 'Switched to Color page.'; }
    else if (q.includes('audio') || q.includes('fairlight')) { setActivePage('audio'); instantReply = 'Switched to Fairlight Audio page.'; }
    else if (q.includes('deliver') || q.includes('export')) { setActivePage('deliver'); instantReply = 'Switched to Deliver page.'; }
  }

  if (instantReply) {
    addChatMessage({ role: 'assistant', content: `⚡ ${instantReply}` });
    return `⚡ ${instantReply}`;
  }

  // Fallback to specialized active-page AI Agent + canonical skill (@openrouter/sdk + resilient fallbacks)
  const PAGE_AGENT_MAP: Record<StudioPageId, { agentId: Parameters<typeof runStudioAgent>[0]['agentId']; skill: string }> = {
    brainstorm: { agentId: 'story-architect', skill: 'idea-development' },
    characters: { agentId: 'character-designer', skill: 'character-bible' },
    storyboard: { agentId: 'director-shot', skill: 'storyboard-planning' },
    images: { agentId: 'visual-prompt', skill: 'image-prompt-engineering' },
    video: { agentId: 'motion-audio', skill: 'motion-prompt-engineering' },
    edit: { agentId: 'director-shot', skill: 'shot-composition' },
    color: { agentId: 'visual-prompt', skill: 'visual-style-consistency' },
    audio: { agentId: 'sfx-designer', skill: 'sound-design' },
    deliver: { agentId: 'project-organizer', skill: 'project-organization' },
  };
  const routed = PAGE_AGENT_MAP[activePage] ?? { agentId: 'quick-assist', skill: 'idea-development' };

  try {
    const agentRes = await runStudioAgent({
      agentId: routed.agentId,
      skill: routed.skill,
      prompt: text,
      systemOverride: `You are the built-in AI Studio Copilot inside Creator X Studio (${routed.agentId}).
Active Page: "${activePage}".
Project: "${project.title}" (${project.genre}, ${project.aspectRatio}, ${project.scenes.length} scenes).
Selected Scene: ${activeScene ? `Scene ${activeScene.order}: "${activeScene.title}" (${activeScene.durationSec}s)` : 'None'}.
Give concise, actionable, creative guidance in the same language the user used (English or Bengali/Banglish).`,
      settings: engineSettings,
      sceneCount: project.scenes.length,
    });
    addChatMessage({ role: 'assistant', content: agentRes.text });
    return agentRes.text;
  } catch (err) {
    const msg = `AI Engine notice: ${err instanceof Error ? err.message : 'Unable to reach AI engine.'}`;
    addChatMessage({ role: 'assistant', content: msg });
    return msg;
  }
}
