import { useEffect, useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  Film,
  Loader2,
  Mic,
  Music,
  Plus,
  Send,
  Sparkles,
  Trash2,
  User,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIText } from '../services/aiEngine';
import { generateFullFlowPipeline } from '../services/flowPipeline';
import { exportAllPromptsTxt, exportIdeaAndStoryMarkdown } from '../utils/exporters';
import type { StudioProject } from '../types/studio';

const GENRE_PRESETS = [
  'Cinematic Realism',
  '3D Pixar Style',
  'Cyberpunk Noir',
  'Sci-Fi Thriller',
  'Anime / Ghibli',
  'Commercial Ad',
];

const MOOD_PRESETS = [
  'Ambient & Emotional',
  'Tense & Suspenseful',
  'Epic & Heroic',
  'Fast & Viral',
  'Dark Atmospheric',
];

const QUICK_CHIPS = [
  'Write a 3-sec viral opening hook',
  'Add a dramatic Act 3 plot twist',
  'Upgrade dialogue & voiceover pacing',
  'Suggest cinematic music & SFX cues',
];

export function BrainstormPage() {
  const {
    project,
    engineSettings,
    updateProjectMeta,
    addScene,
    updateScene,
    deleteScene,
    addChatMessage,
    clearChat,
    applyGeneratedPipeline,
    setActivePage,
  } = useStudioStore();

  const [ideaInput, setIdeaInput] = useState(project.ideaNotes || project.logline || '');
  const [stylePreset, setStylePreset] = useState(project.genre || GENRE_PRESETS[0]);
  const [musicMood, setMusicMood] = useState(MOOD_PRESETS[0]);
  const [voStyle, setVoStyle] = useState('Warm cinematic narration, measured pacing');
  const [targetDurationSec, setTargetDurationSec] = useState(
    Math.max(15, Math.min(180, Math.round(project.scenes.reduce((a, s) => a + s.durationSec, 0)) || 60))
  );
  const [centerTab, setCenterTab] = useState<'beats' | 'script'>('beats');
  const [buildingPipeline, setBuildingPipeline] = useState(false);
  const [lastBuild, setLastBuild] = useState<{ scenes: number; characters: number; audio: number } | null>(null);
  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  useEffect(() => {
    setIdeaInput(project.ideaNotes || project.logline || '');
    setStylePreset(project.genre || GENRE_PRESETS[0]);
    setLastBuild(null);
  }, [project.id]);

  const estimatedScenes = Math.max(3, Math.min(10, Math.round(targetDurationSec / 10)));
  const totalTimelineSec = Math.round(project.scenes.reduce((a, s) => a + s.durationSec, 0));

  const handleGenerateScriptAndBeats = async () => {
    const idea = ideaInput.trim() || project.logline || project.title;
    if (!idea || buildingPipeline) return;
    setBuildingPipeline(true);
    addChatMessage({
      role: 'user',
      content: `Generate ${estimatedScenes}-scene Script & Beats (${targetDurationSec}s • ${stylePreset} • ${project.aspectRatio}):\n"${idea}"`,
    });
    try {
      const output = await generateFullFlowPipeline(
        {
          idea,
          sceneCount: estimatedScenes,
          stylePreset,
          aspectRatio: project.aspectRatio,
          tone: musicMood,
        },
        engineSettings
      );
      applyGeneratedPipeline({
        title: output.title,
        logline: output.logline,
        genre: output.genre,
        aspectRatio: project.aspectRatio,
        ideaNotes: idea,
        storyScript: output.storyScript,
        characters: output.characters,
        scenes: output.scenes,
        audioClips: output.audioClips,
      });
      setLastBuild({
        scenes: output.scenes.length,
        characters: output.characters.length,
        audio: output.audioClips.length,
      });
      addChatMessage({
        role: 'assistant',
        linkedAction: 'generated-storyboard',
        content: `Built "${output.title}" — ${output.scenes.length} scene beats, ${output.characters.length} character(s), and ${output.audioClips.length} audio tracks ready for Storyboard!`,
      });
    } finally {
      setBuildingPipeline(false);
    }
  };

  const handleSendChat = async (customText?: string) => {
    const text = (customText ?? chatInput).trim();
    if (!text || chatLoading) return;
    setChatInput('');
    setChatLoading(true);
    addChatMessage({ role: 'user', content: text });
    try {
      const reply = await generateAIText(
        `Project: "${project.title}" (${stylePreset}, ${project.aspectRatio}, ${totalTimelineSec}s).\nMood: ${musicMood}\nIdea: ${ideaInput}\nUser request: ${text}`,
        'You are an executive film director & screenwriter inside Creator X Studio. Reply with concise, actionable beats, dialogue, or sound notes.',
        engineSettings
      );
      addChatMessage({ role: 'assistant', content: reply });
    } catch {
      addChatMessage({
        role: 'assistant',
        content: `Director Note for "${project.title}": Open with a tight 3s visual hook, build tension through Act 2 with ${musicMood.toLowerCase()} score, and land on an unforgettable final frame.`,
      });
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="h-full flex flex-col bg-black text-white overflow-hidden relative select-none">
      {/* Subtle Crimson Ambient Glow */}
      <div className="pointer-events-none absolute -top-28 left-1/3 w-96 h-96 bg-rose-600/10 rounded-full blur-3xl" />

      {/* TOP STUDIO BAR */}
      <header className="h-11 border-b border-white/10 bg-zinc-950/90 backdrop-blur-md px-4 flex items-center justify-between gap-3 shrink-0 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-rose-600 shadow-[0_0_10px_#e11d48]" />
          <span className="text-xs font-semibold tracking-wide text-white truncate">
            1. Brainstorm — Idea, Script & Audio Direction Lab
          </span>
          {lastBuild && (
            <span className="hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-[10px] text-emerald-300">
              <CheckCircle2 className="w-3 h-3" /> {lastBuild.scenes} beats • {lastBuild.characters} cast • {lastBuild.audio} audio
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => exportIdeaAndStoryMarkdown(project)}
            className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] text-zinc-300 flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-3 h-3" /> Script .md
          </button>
          <button
            onClick={() => exportAllPromptsTxt(project)}
            className="hidden sm:flex px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] text-zinc-300 items-center gap-1.5 cursor-pointer"
          >
            <FileText className="w-3 h-3" /> Prompts .txt
          </button>
          <button
            onClick={() => setActivePage('storyboard')}
            className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-[0_0_18px_rgba(225,29,72,0.45)] flex items-center gap-1.5 transition cursor-pointer"
          >
            <span>Approve & Send to Storyboard</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* 3-COLUMN STUDIO GRID (25% Parameters | 45% Script & Scene Beats | 30% AI Director & Sound Notes) */}
      <div className="flex-1 min-h-0 p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden z-10">
        {/* LEFT PANEL (25% / 3 cols): Prompt & Parameters */}
        <aside className="lg:col-span-3 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-xl p-4 flex flex-col justify-between gap-3 overflow-y-auto">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                Concept & Parameters
              </span>
              <span className="text-[10px] font-mono text-rose-400">{project.aspectRatio}</span>
            </div>

            <label className="block space-y-1">
              <span className="text-[10px] text-zinc-400">Project Title</span>
              <input
                value={project.title}
                onChange={(e) => updateProjectMeta({ title: e.target.value })}
                className="w-full rounded-xl bg-black/70 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500/60"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[10px] text-zinc-400">One-Line Story Idea / Concept</span>
              <textarea
                rows={4}
                value={ideaInput}
                onChange={(e) => {
                  setIdeaInput(e.target.value);
                  updateProjectMeta({ ideaNotes: e.target.value });
                }}
                placeholder="Describe your film, reel, or ad idea in 1–3 sentences..."
                className="w-full rounded-xl bg-black/70 border border-white/10 p-3 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-rose-500/60 resize-none"
              />
            </label>

            {/* Genre / Visual Style Chips */}
            <div className="space-y-1.5">
              <span className="text-[10px] text-zinc-400">Genre & Visual Style</span>
              <div className="flex flex-wrap gap-1.5">
                {GENRE_PRESETS.map((g) => (
                  <button
                    key={g}
                    onClick={() => {
                      setStylePreset(g);
                      updateProjectMeta({ genre: g });
                    }}
                    className={`px-2.5 py-1 rounded-lg text-[10px] border transition cursor-pointer ${
                      stylePreset === g
                        ? 'bg-rose-600/20 border-rose-500/60 text-rose-300 font-semibold'
                        : 'bg-black/50 border-white/10 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {g}
                  </button>
                ))}
              </div>
            </div>

            {/* Duration Slider */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px]">
                <span className="text-zinc-400 flex items-center gap-1">
                  <Clock className="w-3 h-3 text-rose-400" /> Target Duration
                </span>
                <span className="font-mono text-white">
                  {targetDurationSec}s (~{estimatedScenes} scenes)
                </span>
              </div>
              <input
                type="range"
                min={15}
                max={120}
                step={5}
                value={targetDurationSec}
                onChange={(e) => setTargetDurationSec(Number(e.target.value))}
                className="w-full accent-rose-600"
              />
            </div>

            {/* Aspect Ratio Selector */}
            <div className="space-y-1.5">
              <span className="text-[10px] text-zinc-400">Aspect Ratio</span>
              <div className="grid grid-cols-4 gap-1.5">
                {(['16:9', '9:16', '2.39:1', '1:1'] as StudioProject['aspectRatio'][]).map((ar) => (
                  <button
                    key={ar}
                    onClick={() => updateProjectMeta({ aspectRatio: ar })}
                    className={`py-1.5 rounded-lg text-[10px] font-mono border transition cursor-pointer ${
                      project.aspectRatio === ar
                        ? 'bg-rose-600/20 border-rose-500/60 text-rose-300 font-bold'
                        : 'bg-black/50 border-white/10 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            onClick={handleGenerateScriptAndBeats}
            disabled={buildingPipeline}
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white shadow-[0_0_24px_rgba(225,29,72,0.45)] flex items-center justify-center gap-2 transition cursor-pointer"
          >
            {buildingPipeline ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Generating Script & Beats...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" /> Generate Script & Beats
              </>
            )}
          </button>
        </aside>

        {/* CENTER PANEL (45% / 5 cols): Script & Scene-by-Scene Breakdown */}
        <section className="lg:col-span-5 rounded-2xl bg-white/[0.025] border border-white/10 backdrop-blur-xl flex flex-col overflow-hidden">
          <div className="px-4 py-2.5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-1 bg-black/60 p-0.5 rounded-lg border border-white/10 text-[11px]">
              <button
                onClick={() => setCenterTab('beats')}
                className={`px-3 py-1 rounded-md transition cursor-pointer ${
                  centerTab === 'beats' ? 'bg-rose-600/25 text-rose-300 font-semibold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Scene Beats ({project.scenes.length})
              </button>
              <button
                onClick={() => setCenterTab('script')}
                className={`px-3 py-1 rounded-md transition cursor-pointer ${
                  centerTab === 'script' ? 'bg-rose-600/25 text-rose-300 font-semibold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Master Script
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-[10px] font-mono text-zinc-400">{totalTimelineSec}s total</span>
              <button
                onClick={() => addScene()}
                className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10px] text-zinc-200 flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3 text-rose-400" /> Scene
              </button>
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 space-y-2.5">
            {centerTab === 'beats' ? (
              project.scenes.map((sc) => (
                <div
                  key={sc.id}
                  className="rounded-xl bg-black/65 border border-white/10 hover:border-rose-500/40 p-3 space-y-2 transition-colors"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="px-2 py-0.5 rounded-md bg-rose-600/20 border border-rose-500/35 text-[10px] font-mono font-bold text-rose-300 shrink-0">
                        Scene {String(sc.order).padStart(2, '0')}
                      </span>
                      <input
                        value={sc.title}
                        onChange={(e) => updateScene(sc.id, { title: e.target.value })}
                        className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-white focus:outline-none border-b border-transparent focus:border-rose-500/60"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-mono text-zinc-300">
                        {sc.durationSec}s
                      </span>
                      {project.scenes.length > 1 && (
                        <button
                          onClick={() => deleteScene(sc.id)}
                          className="p-1 text-zinc-500 hover:text-rose-400 cursor-pointer"
                          title="Delete Scene"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>

                  <textarea
                    rows={2}
                    value={sc.description}
                    onChange={(e) => updateScene(sc.id, { description: e.target.value })}
                    placeholder="Visual action & shot direction..."
                    className="w-full rounded-lg bg-zinc-950/80 border border-white/5 px-2.5 py-1.5 text-[11px] text-zinc-200 focus:outline-none focus:border-rose-500/50 resize-none"
                  />

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-[10px]">
                    <div className="flex items-center gap-1.5 bg-zinc-950/70 border border-white/5 rounded-lg px-2 py-1">
                      <Mic className="w-3 h-3 text-rose-400 shrink-0" />
                      <input
                        value={sc.voiceoverText}
                        onChange={(e) => updateScene(sc.id, { voiceoverText: e.target.value })}
                        placeholder="Voiceover / Dialogue..."
                        className="w-full bg-transparent text-zinc-200 placeholder-zinc-600 focus:outline-none"
                      />
                    </div>
                    <div className="flex items-center gap-1.5 bg-zinc-950/70 border border-white/5 rounded-lg px-2 py-1">
                      <Film className="w-3 h-3 text-cyan-400 shrink-0" />
                      <input
                        value={sc.cameraMove}
                        onChange={(e) => updateScene(sc.id, { cameraMove: e.target.value })}
                        placeholder="Camera movement..."
                        className="w-full bg-transparent text-zinc-300 placeholder-zinc-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))
            ) : (
              <textarea
                value={project.storyScript}
                onChange={(e) => updateProjectMeta({ storyScript: e.target.value })}
                placeholder="Write or refine your 3-Act master script here..."
                className="w-full h-full min-h-[360px] rounded-xl bg-black/70 border border-white/10 p-4 text-xs text-zinc-100 leading-relaxed font-mono focus:outline-none focus:border-rose-500/60 resize-none"
              />
            )}
          </div>
        </section>

        {/* RIGHT PANEL (30% / 4 cols): AI Director & Sound Direction Notes */}
        <aside className="lg:col-span-4 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-xl flex flex-col overflow-hidden">
          {/* Audio & Mood Direction Card */}
          <div className="p-3.5 border-b border-white/10 space-y-2.5 shrink-0 bg-black/30">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-semibold uppercase tracking-widest text-zinc-400 flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-rose-400" /> Emotional Beat & Sound Notes
              </span>
              <span className="text-[10px] font-mono text-zinc-500">{project.audioClips.length} tracks</span>
            </div>
            <div className="flex flex-wrap gap-1">
              {MOOD_PRESETS.map((m) => (
                <button
                  key={m}
                  onClick={() => setMusicMood(m)}
                  className={`px-2 py-0.5 rounded-full text-[9px] border cursor-pointer ${
                    musicMood === m
                      ? 'bg-rose-600/20 border-rose-500/50 text-rose-300'
                      : 'bg-black/50 border-white/10 text-zinc-400 hover:text-white'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 bg-black/60 border border-white/10 rounded-lg px-2.5 py-1.5 text-[10px]">
              <Mic className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <input
                value={voStyle}
                onChange={(e) => setVoStyle(e.target.value)}
                className="w-full bg-transparent text-zinc-200 focus:outline-none"
                placeholder="Voiceover tone & delivery notes..."
              />
            </div>
          </div>

          {/* AI Director Co-Writer Chat */}
          <div className="px-3.5 py-2 border-b border-white/5 flex items-center justify-between text-[10px] text-zinc-400 shrink-0">
            <span className="flex items-center gap-1.5 font-semibold text-zinc-200">
              <Sparkles className="w-3.5 h-3.5 text-rose-400" /> AI Director Co-Writer
            </span>
            {project.chatHistory.length > 0 && (
              <button onClick={clearChat} className="text-zinc-500 hover:text-rose-400 cursor-pointer">
                Clear
              </button>
            )}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs">
            {project.chatHistory.length === 0 ? (
              <div className="space-y-2 pt-2">
                <p className="text-[11px] text-zinc-500">
                  Ask the AI Director to punch up your hook, refine dialogue, or suggest emotional sound design:
                </p>
                <div className="space-y-1.5">
                  {QUICK_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      onClick={() => handleSendChat(chip)}
                      className="w-full text-left px-3 py-2 rounded-xl bg-black/60 hover:bg-rose-600/15 border border-white/10 hover:border-rose-500/40 text-[11px] text-zinc-300 hover:text-white transition cursor-pointer"
                    >
                      {chip}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              project.chatHistory.map((msg) => (
                <div
                  key={msg.id}
                  className={`p-2.5 rounded-xl border text-[11px] leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-rose-600/15 border-rose-500/30 text-rose-50 ml-4'
                      : 'bg-black/65 border-white/10 text-zinc-200 mr-2'
                  }`}
                >
                  <div className="flex items-center gap-1.5 text-[9px] uppercase tracking-wider text-zinc-400 mb-1">
                    {msg.role === 'user' ? <User className="w-2.5 h-2.5" /> : <Bot className="w-2.5 h-2.5 text-rose-400" />}
                    <span>{msg.role === 'user' ? 'Director' : 'AI Co-Writer'}</span>
                  </div>
                  {msg.content}
                </div>
              ))
            )}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleSendChat();
            }}
            className="p-3 border-t border-white/10 bg-black/50 flex items-center gap-2 shrink-0"
          >
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              placeholder="Ask AI Director for beats, twists, or dialogue..."
              className="flex-1 rounded-xl bg-black/80 border border-white/10 px-3 py-2 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-rose-500/60"
            />
            <button
              type="submit"
              disabled={chatLoading || !chatInput.trim()}
              className="p-2 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-40 text-white cursor-pointer"
            >
              {chatLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </form>
        </aside>
      </div>
    </div>
  );
}
