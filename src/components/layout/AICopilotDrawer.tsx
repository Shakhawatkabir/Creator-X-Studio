import { useState } from 'react';
import { Bot, Loader2, Send, Sparkles, User, Wand2, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { generateAIText } from '../../services/aiEngine';
import {
  exportAllPromptsTxt,
  exportFullProjectJson,
  exportIdeaAndStoryMarkdown,
  exportSubtitlesSrt,
} from '../../utils/exporters';

const PAGE_SUGGESTIONS: Record<string, string[]> = {
  brainstorm: ['Brainstorm 3 viral hooks', 'Add a plot twist scene'],
  storyboard: ['Add new action scene', 'Export all prompts'],
  characters: ['Add a new villain character', 'Suggest outfit details'],
  images: ['Improve start frame prompt', 'Add cinematic lighting cues'],
  video: ['Suggest camera movement', 'Set transition to whip-pan'],
  edit: ['Add a new scene clip', 'Set transition to crossfade', 'Split selected clip'],
  color: ['Apply Teal & Orange look', 'Make it Cyberpunk Neon', 'Noir B&W grade', 'Reset color grade'],
  audio: ['Add rain SFX track', 'Add cinematic music track', 'Write dramatic voiceover'],
  deliver: ['Export story & script', 'Export subtitles SRT', 'Export full project JSON'],
};

export function AICopilotDrawer({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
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
  } = useStudioStore();

  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);

  if (!open) return null;

  const activeScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

  /**
   * Executes real studio commands directly from natural language (English / Banglish).
   * Returns a confirmation string if an instant studio action was executed.
   */
  const tryExecuteStudioCommand = (raw: string): string | null => {
    const q = raw.toLowerCase();

    // Color grading live commands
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
      return 'Applied **Teal & Orange** cinema LUT and balanced Lift/Gamma/Gain on the Color page!';
    }
    if (q.includes('cyberpunk') || q.includes('neon')) {
      updateColorGrade({
        preset: 'Cyberpunk Neon',
        exposure: 3,
        contrast: 24,
        saturation: 32,
        temperature: -18,
        tint: 18,
        vignette: 28,
      });
      return 'Applied **Cyberpunk Neon** color grade with high contrast, cool shadows & magenta/cyan pop!';
    }
    if (q.includes('noir') || q.includes('black and white') || q.includes('b&w') || q.includes('sada kalo')) {
      updateColorGrade({
        preset: 'Noir B&W',
        exposure: 0,
        contrast: 32,
        saturation: -100,
        temperature: 0,
        tint: 0,
        vignette: 35,
      });
      return 'Applied **Noir B&W** high-contrast monochrome grade!';
    }
    if (q.includes('sunset') || q.includes('warm')) {
      updateColorGrade({
        preset: 'Warm Sunset',
        exposure: 6,
        contrast: 10,
        saturation: 18,
        temperature: 28,
        tint: 6,
        vignette: 14,
      });
      return 'Applied **Warm Sunset** golden hour color grade!';
    }
    if (q.includes('kodak') || q.includes('film look')) {
      updateColorGrade({
        preset: 'Film Kodak 2383',
        exposure: 2,
        contrast: 16,
        saturation: 8,
        temperature: 10,
        tint: 4,
        vignette: 18,
      });
      return 'Applied **Film Kodak 2383** print emulation grade!';
    }
    if (q.includes('reset') && (q.includes('color') || q.includes('grade') || q.includes('lut'))) {
      resetColorGrade();
      return 'Reset all Color Wheels, LUTs, and primary sliders back to Neutral.';
    }

    // Edit & Scene commands
    if (q.includes('split') && activeScene) {
      const half = Math.max(1, Math.floor(activeScene.durationSec / 2));
      updateScene(activeScene.id, { durationSec: half });
      duplicateScene(activeScene.id);
      return `Split **Scene ${activeScene.order}: ${activeScene.title}** into two clips on the timeline.`;
    }
    if ((q.includes('add') || q.includes('new') || q.includes('banao')) && q.includes('scene')) {
      addScene({
        title: `AI Scene ${project.scenes.length + 1}`,
        description: raw,
      });
      return `Added **Scene ${project.scenes.length + 1}** to your Storyboard & Edit Timeline!`;
    }
    if (q.includes('crossfade') && activeScene) {
      updateScene(activeScene.id, { transition: 'crossfade' });
      return `Set **Scene ${activeScene.order}** transition to **Crossfade**.`;
    }
    if (q.includes('whip') && activeScene) {
      updateScene(activeScene.id, { transition: 'whip-pan' });
      return `Set **Scene ${activeScene.order}** transition to **Whip Pan**.`;
    }

    // Character commands
    if ((q.includes('add') || q.includes('new') || q.includes('create')) && (q.includes('character') || q.includes('villain') || q.includes('hero'))) {
      const role = q.includes('villain') ? 'Antagonist' : 'Supporting Lead';
      addCharacter({
        name: q.includes('villain') ? 'Vex (Antagonist)' : `Character ${project.characters.length + 1}`,
        role,
        appearance: `Distinctive cinematic look inspired by "${raw}"`,
      });
      return `Created a new **${role}** character profile with a locked consistency seed!`;
    }

    // Audio commands
    if (q.includes('rain') && (q.includes('sfx') || q.includes('sound') || q.includes('add'))) {
      addAudioClip({
        name: 'SFX — Monsoon Rain Bed',
        type: 'sfx',
        promptOrText: 'Heavy monsoon rain on rooftop with distant thunder',
        startTimeSec: 0,
        durationSec: 12,
        volume: 65,
        muted: false,
        solo: false,
      });
      return 'Added **SFX — Monsoon Rain Bed** to your Fairlight Audio Console & Timeline!';
    }
    if ((q.includes('add') || q.includes('create')) && q.includes('music')) {
      addAudioClip({
        name: `Music — ${project.genre} Score`,
        type: 'music',
        promptOrText: `Cinematic ${project.genre} soundtrack based on: ${raw}`,
        startTimeSec: 0,
        durationSec: 15,
        volume: 70,
        muted: false,
        solo: false,
      });
      return 'Added a new **Music Score** channel to your Fairlight Console & Timeline!';
    }

    // Export commands
    if (q.includes('export') && q.includes('subtitle')) {
      exportSubtitlesSrt(project);
      return 'Exported **Subtitles (.srt)** file!';
    }
    if (q.includes('export') && q.includes('prompt')) {
      exportAllPromptsTxt(project);
      return 'Exported **Master AI Prompt Pack (.txt)**!';
    }
    if (q.includes('export') && (q.includes('story') || q.includes('script'))) {
      exportIdeaAndStoryMarkdown(project);
      return 'Exported **Idea, Story & Storyboard (.md)**!';
    }
    if (q.includes('export') && q.includes('json')) {
      exportFullProjectJson(project);
      return 'Exported **Full Studio Project Backup (.json)**!';
    }

    // Page navigation by chat
    if (q.startsWith('go to ') || q.startsWith('open ')) {
      if (q.includes('color')) { setActivePage('color'); return 'Switched to **Color Page**.'; }
      if (q.includes('edit')) { setActivePage('edit'); return 'Switched to **Edit Page**.'; }
      if (q.includes('deliver') || q.includes('export')) { setActivePage('deliver'); return 'Switched to **Deliver Page**.'; }
      if (q.includes('audio') || q.includes('fairlight')) { setActivePage('audio'); return 'Switched to **Fairlight Audio Page**.'; }
      if (q.includes('storyboard')) { setActivePage('storyboard'); return 'Switched to **Storyboard Page**.'; }
      if (q.includes('character')) { setActivePage('characters'); return 'Switched to **Characters Page**.'; }
      if (q.includes('image')) { setActivePage('images'); return 'Switched to **Image Studio**.'; }
      if (q.includes('video')) { setActivePage('video'); return 'Switched to **Video Studio**.'; }
    }

    return null;
  };

  const handleSend = async (overrideText?: string) => {
    const text = (overrideText ?? input).trim();
    if (!text || loading) return;
    if (!overrideText) setInput('');

    addChatMessage({ role: 'user', content: `[${activePage.toUpperCase()}] ${text}` });

    // 1. Try instant local studio action first
    const actionResult = tryExecuteStudioCommand(text);
    if (actionResult) {
      addChatMessage({ role: 'assistant', content: `⚡ ${actionResult}` });
      return;
    }

    // 2. Otherwise call AI Director LLM with live page context
    setLoading(true);
    try {
      const reply = await generateAIText(
        text,
        `You are the built-in AI Studio Copilot inside Creator X Studio (DaVinci Resolve-style).
Current active page: "${activePage}".
Project: "${project.title}" (${project.genre}, ${project.aspectRatio}, ${project.scenes.length} scenes).
Selected scene: ${activeScene ? `Scene ${activeScene.order}: "${activeScene.title}" (${activeScene.durationSec}s)` : 'None'}.
Help the user accomplish their creative/editing/grading/audio/export task concisely and practically. Respond in the same language the user writes in (English or Bengali/Banglish).`,
        engineSettings
      );
      addChatMessage({ role: 'assistant', content: reply });
    } catch (err) {
      addChatMessage({
        role: 'assistant',
        content: `AI Engine notice: ${err instanceof Error ? err.message : 'Unable to reach engine.'}`,
      });
    } finally {
      setLoading(false);
    }
  };

  const chips = PAGE_SUGGESTIONS[activePage] ?? PAGE_SUGGESTIONS.edit;

  return (
    <aside className="w-80 sm:w-96 shrink-0 bg-[#17181d] border-l border-[#2c2f38] flex flex-col h-full shadow-2xl z-30">
      {/* Header */}
      <div className="resolve-panel-header px-3 py-2 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-6 h-6 rounded bg-[#e5484d]/20 border border-[#e5484d]/40 flex items-center justify-center">
            <Sparkles className="w-3.5 h-3.5 text-[#e5484d]" />
          </div>
          <div>
            <div className="text-xs font-bold text-zinc-100 leading-tight">AI Studio Chat</div>
            <div className="text-[10px] text-zinc-400 capitalize">
              Active on: <span className="text-cyan-300 font-medium">{activePage}</span>
            </div>
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-1 rounded hover:bg-[#2a2d38] text-zinc-400 hover:text-white cursor-pointer"
          title="Close AI Chat"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
        {project.chatHistory.slice(-20).map((msg) => (
          <div
            key={msg.id}
            className={`flex gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
          >
            {msg.role !== 'user' && (
              <div className="w-6 h-6 rounded bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <Bot className="w-3.5 h-3.5 text-cyan-300" />
              </div>
            )}
            <div
              className={`max-w-[84%] rounded-md px-2.5 py-2 leading-relaxed whitespace-pre-wrap ${
                msg.role === 'user'
                  ? 'bg-[#262b38] border border-cyan-500/30 text-zinc-100'
                  : 'bg-[#1e2027] border border-[#2d303c] text-zinc-200'
              }`}
            >
              {msg.content}
            </div>
            {msg.role === 'user' && (
              <div className="w-6 h-6 rounded bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 mt-0.5">
                <User className="w-3.5 h-3.5 text-amber-300" />
              </div>
            )}
          </div>
        ))}
        {loading && (
          <div className="flex items-center gap-1.5 text-cyan-300 pl-8">
            <Loader2 className="w-3.5 h-3.5 animate-spin" /> Working on it...
          </div>
        )}
      </div>

      {/* Contextual Action Chips + Input */}
      <div className="p-2.5 border-t border-[#2a2d36] bg-[#131418] space-y-2">
        <div className="flex flex-wrap gap-1">
          {chips.map((chip) => (
            <button
              key={chip}
              onClick={() => handleSend(chip)}
              className="text-[10px] px-2 py-1 rounded bg-[#1d2028] border border-[#2e323f] text-zinc-300 hover:border-cyan-400/60 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
            >
              <Wand2 className="w-2.5 h-2.5 text-cyan-400" />
              {chip}
            </button>
          ))}
        </div>

        <div className="flex gap-1.5">
          <input
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && handleSend()}
            placeholder={`Talk to AI on ${activePage} page...`}
            className="flex-1 studio-input rounded px-2.5 py-2 text-xs text-zinc-100"
          />
          <button
            onClick={() => handleSend()}
            disabled={loading}
            className="px-3 py-2 rounded bg-[#e5484d] hover:brightness-110 disabled:opacity-50 text-white font-semibold text-xs flex items-center justify-center cursor-pointer"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </aside>
  );
}
