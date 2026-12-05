import { useState } from 'react';
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  Download,
  FileText,
  Layers,
  Loader2,
  Send,
  Sparkles,
  Trash2,
  User,
  Users,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIText } from '../services/aiEngine';
import { generateFullFlowPipeline } from '../services/flowPipeline';
import { exportAllPromptsTxt, exportIdeaAndStoryMarkdown } from '../utils/exporters';

const STYLE_PRESETS = [
  'Cinematic Realism',
  'Cyberpunk Noir',
  'Anime / Ghibli',
  '3D Stylized Film',
  'Commercial Ad',
  'Documentary',
];

const TONE_PRESETS = ['Atmospheric & Tense', 'Epic & Inspiring', 'Emotional & Poetic', 'Fast & Viral', 'Dark Thriller'];

const QUICK_CHIPS = [
  'Write a viral 3-second opening hook for this concept',
  'Suggest a surprising plot twist for the final scene',
  'Upgrade every scene with cinematic lens & lighting cues',
  'Give me 3 fresh alternative story concepts',
];

export function BrainstormPage() {
  const {
    project,
    engineSettings,
    updateProjectMeta,
    addChatMessage,
    clearChat,
    applyGeneratedPipeline,
    setActivePage,
  } = useStudioStore();

  const [leftTab, setLeftTab] = useState<'flow' | 'script'>('flow');
  const [ideaInput, setIdeaInput] = useState(project.ideaNotes || '');
  const [stylePreset, setStylePreset] = useState(STYLE_PRESETS[1]);
  const [tone, setTone] = useState(TONE_PRESETS[0]);
  const [sceneCount, setSceneCount] = useState(5);
  const [buildingPipeline, setBuildingPipeline] = useState(false);
  const [lastPipelineMeta, setLastPipelineMeta] = useState<{
    scenes: number;
    characters: number;
    audio: number;
    source: string;
  } | null>(null);

  const [chatInput, setChatInput] = useState('');
  const [chatLoading, setChatLoading] = useState(false);

  const handleAutoBuildPipeline = async () => {
    const idea = ideaInput.trim() || project.logline;
    if (!idea || buildingPipeline) return;

    setBuildingPipeline(true);
    addChatMessage({
      role: 'user',
      content: `🚀 Auto-Build Full Pipeline (${sceneCount} scenes • ${stylePreset} • ${project.aspectRatio}):\n"${idea}"`,
    });

    try {
      const output = await generateFullFlowPipeline(
        {
          idea,
          sceneCount,
          stylePreset,
          aspectRatio: project.aspectRatio,
          tone,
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

      setLastPipelineMeta({
        scenes: output.scenes.length,
        characters: output.characters.length,
        audio: output.audioClips.length,
        source: output.source === 'ai' ? 'AI Flow Agent' : 'Smart Blueprint Engine',
      });

      addChatMessage({
        role: 'assistant',
        linkedAction: 'generated-storyboard',
        content: `✨ Built **"${output.title}"** across your entire studio!\n\n• **Logline:** ${output.logline}\n• **Storyboard:** ${output.scenes.length} connected scenes with Start/End frame prompts, camera moves & lighting\n• **Characters:** ${output.characters.length} character blueprint(s) with consistency seeds\n• **Audio:** ${output.audioClips.length} voiceover, music & SFX tracks placed on the mixer\n\nYou can now jump straight to **Storyboard**, **Characters**, or **Image Studio** — or keep refining here in chat!`,
      });
    } finally {
      setBuildingPipeline(false);
    }
  };

  const handleSendChat = async (customText?: string) => {
    const text = (customText ?? chatInput).trim();
    if (!text || chatLoading) return;
    if (!customText) setChatInput('');
    addChatMessage({ role: 'user', content: text });
    setChatLoading(true);
    try {
      const reply = await generateAIText(
        text,
        `You are the Creative Director AI inside Creator X Studio. Project: "${project.title}" (${project.genre}, ${project.aspectRatio}). Logline: "${project.logline}". Scenes: ${project.scenes.length}. Help the creator brainstorm vividly, improve hooks, refine prompts, and structure visual storytelling. Reply clearly and concisely.`,
        engineSettings
      );
      addChatMessage({ role: 'assistant', content: reply });
    } catch (err) {
      addChatMessage({
        role: 'assistant',
        content: `AI Engine notice: ${err instanceof Error ? err.message : 'Unable to reach engine.'}`,
      });
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 overflow-hidden">
      {/* LEFT: Idea-to-Production Flow Agent + Script Blueprint */}
      <aside className="lg:col-span-5 xl:col-span-4 studio-panel rounded-xl flex flex-col overflow-hidden">
        {/* Segmented Header */}
        <div className="p-2.5 border-b border-[#242836] flex items-center justify-between gap-2">
          <div className="flex bg-[#0d0f15] p-0.5 rounded-lg border border-[#232735] text-[11px]">
            <button
              onClick={() => setLeftTab('flow')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                leftTab === 'flow'
                  ? 'bg-gradient-to-r from-cyan-500/25 to-violet-500/20 text-cyan-200 border border-cyan-400/30'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <Wand2 className="w-3.5 h-3.5" /> Flow Agent
            </button>
            <button
              onClick={() => setLeftTab('script')}
              className={`flex items-center gap-1.5 px-3 py-1 rounded-md font-semibold transition-all cursor-pointer ${
                leftTab === 'script'
                  ? 'bg-gradient-to-r from-cyan-500/25 to-violet-500/20 text-cyan-200 border border-cyan-400/30'
                  : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
              }`}
            >
              <FileText className="w-3.5 h-3.5" /> Story & Script
            </button>
          </div>

          <div className="flex items-center gap-1">
            <button
              onClick={() => exportIdeaAndStoryMarkdown(project)}
              className="p-1.5 rounded-md bg-[#181c26] hover:bg-[#222836] text-zinc-300 border border-[#282e3d] cursor-pointer"
              title="Export Story & Breakdown (.md)"
            >
              <Download className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => exportAllPromptsTxt(project)}
              className="px-2 py-1 rounded-md bg-[#181c26] hover:bg-[#222836] text-[10px] font-medium text-zinc-300 border border-[#282e3d] cursor-pointer"
              title="Export All Prompts (.txt)"
            >
              Prompts
            </button>
          </div>
        </div>

        {leftTab === 'flow' ? (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-cyan-300">
                  1. Share Your Raw Idea
                </label>
                <span className="text-[10px] text-zinc-500">Any language / Banglish OK</span>
              </div>
              <textarea
                rows={4}
                value={ideaInput}
                onChange={(e) => setIdeaInput(e.target.value)}
                placeholder="Describe your video, short film, reel, ad, or story idea in 1-3 sentences... Creator X will plan every scene, character, prompt, and sound cue automatically."
                className="w-full studio-input rounded-lg p-3 text-xs text-zinc-100 leading-relaxed resize-none"
              />
            </div>

            {/* Visual Style Pills */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-zinc-400">Visual Style</span>
              <div className="flex flex-wrap gap-1.5">
                {STYLE_PRESETS.map((style) => (
                  <button
                    key={style}
                    onClick={() => setStylePreset(style)}
                    className={`px-2.5 py-1 rounded-full text-[11px] border transition-all cursor-pointer ${
                      stylePreset === style
                        ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200 font-medium'
                        : 'bg-[#12151d] border-[#252a38] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {style}
                  </button>
                ))}
              </div>
            </div>

            {/* Controls Grid */}
            <div className="grid grid-cols-3 gap-2">
              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Scenes</span>
                <select
                  value={sceneCount}
                  onChange={(e) => setSceneCount(Number(e.target.value))}
                  className="w-full studio-input rounded-md px-2 py-1.5 text-zinc-100"
                >
                  <option value={3}>3 Scenes (Teaser)</option>
                  <option value={5}>5 Scenes (Short)</option>
                  <option value={8}>8 Scenes (Story)</option>
                  <option value={12}>12 Scenes (Full)</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Format</span>
                <select
                  value={project.aspectRatio}
                  onChange={(e) =>
                    updateProjectMeta({
                      aspectRatio: e.target.value as typeof project.aspectRatio,
                    })
                  }
                  className="w-full studio-input rounded-md px-2 py-1.5 text-zinc-100"
                >
                  <option value="16:9">16:9 YouTube</option>
                  <option value="9:16">9:16 Reels</option>
                  <option value="2.39:1">2.39:1 Cinema</option>
                  <option value="1:1">1:1 Square</option>
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[11px] text-zinc-400">Tone</span>
                <select
                  value={tone}
                  onChange={(e) => setTone(e.target.value)}
                  className="w-full studio-input rounded-md px-2 py-1.5 text-zinc-100"
                >
                  {TONE_PRESETS.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Primary Flow CTA */}
            <button
              onClick={handleAutoBuildPipeline}
              disabled={buildingPipeline}
              className="w-full py-2.5 rounded-lg bg-gradient-to-r from-cyan-400 via-sky-400 to-violet-400 hover:brightness-110 disabled:opacity-60 text-zinc-950 font-bold text-xs flex items-center justify-center gap-2 glow-cyan transition-all cursor-pointer"
            >
              {buildingPipeline ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Building Story, Cast, Scenes & Audio...
                </>
              ) : (
                <>
                  <Sparkles className="w-4 h-4" />
                  Auto-Build Full Production Pipeline
                </>
              )}
            </button>

            {/* Pipeline Readiness Card */}
            {lastPipelineMeta && (
              <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 space-y-2">
                <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                  <CheckCircle2 className="w-4 h-4" />
                  Pipeline Ready ({lastPipelineMeta.source})
                </div>
                <div className="grid grid-cols-3 gap-1.5 text-center">
                  <button
                    onClick={() => setActivePage('storyboard')}
                    className="p-2 rounded bg-[#10141c] border border-[#242b3b] hover:border-cyan-400/50 cursor-pointer"
                  >
                    <div className="text-sm font-bold text-cyan-300">{lastPipelineMeta.scenes}</div>
                    <div className="text-[10px] text-zinc-400">Scenes →</div>
                  </button>
                  <button
                    onClick={() => setActivePage('characters')}
                    className="p-2 rounded bg-[#10141c] border border-[#242b3b] hover:border-violet-400/50 cursor-pointer"
                  >
                    <div className="text-sm font-bold text-violet-300">{lastPipelineMeta.characters}</div>
                    <div className="text-[10px] text-zinc-400">Cast →</div>
                  </button>
                  <button
                    onClick={() => setActivePage('images')}
                    className="p-2 rounded bg-[#10141c] border border-[#242b3b] hover:border-amber-400/50 cursor-pointer"
                  >
                    <div className="text-sm font-bold text-amber-300">{lastPipelineMeta.scenes * 2}</div>
                    <div className="text-[10px] text-zinc-400">Frames →</div>
                  </button>
                </div>
              </div>
            )}

            {/* Quick Jump Strip */}
            <div className="pt-1 border-t border-[#222634] flex items-center justify-between text-[11px] text-zinc-400">
              <span>Next stage in workflow:</span>
              <button
                onClick={() => setActivePage('storyboard')}
                className="text-cyan-300 hover:text-cyan-200 font-semibold flex items-center gap-1 cursor-pointer"
              >
                Multi-Scene Storyboard <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        ) : (
          <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs flex flex-col">
            <label className="space-y-1">
              <span className="text-zinc-400">Logline</span>
              <textarea
                rows={2}
                value={project.logline}
                onChange={(e) => updateProjectMeta({ logline: e.target.value })}
                className="w-full studio-input rounded-lg p-2.5 text-zinc-100 resize-none"
              />
            </label>
            <label className="space-y-1 flex-1 flex flex-col">
              <span className="text-zinc-400">Master Script</span>
              <textarea
                rows={12}
                value={project.storyScript}
                onChange={(e) => updateProjectMeta({ storyScript: e.target.value })}
                className="w-full flex-1 studio-input rounded-lg p-3 text-zinc-100 font-mono text-[11px] leading-relaxed resize-none"
              />
            </label>
          </div>
        )}
      </aside>

      {/* RIGHT: Conversational AI Director Chat */}
      <section className="lg:col-span-7 xl:col-span-8 studio-panel rounded-xl flex flex-col overflow-hidden">
        <div className="px-4 py-2.5 border-b border-[#242836] flex items-center justify-between bg-[#101219]/70">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-500/30 to-violet-500/30 border border-cyan-400/30 flex items-center justify-center">
              <Bot className="w-4 h-4 text-cyan-300" />
            </div>
            <div>
              <div className="text-xs font-bold text-zinc-100 flex items-center gap-2">
                AI Creative Director
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                  {engineSettings.mode.toUpperCase()}
                </span>
              </div>
              <div className="text-[10px] text-zinc-400">
                Brainstorm ideas, dialogue, hooks, visual prompts & pacing
              </div>
            </div>
          </div>
          <button
            onClick={clearChat}
            className="flex items-center gap-1 text-[11px] text-zinc-400 hover:text-rose-400 px-2 py-1 rounded hover:bg-rose-500/10 transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" /> Clear
          </button>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {project.chatHistory.map((msg) => (
            <div
              key={msg.id}
              className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              {msg.role !== 'user' && (
                <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0 mt-0.5">
                  <Bot className="w-3.5 h-3.5 text-cyan-300" />
                </div>
              )}
              <div className="max-w-[82%] space-y-2">
                <div
                  className={`rounded-xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    msg.role === 'user'
                      ? 'bg-gradient-to-r from-cyan-500/20 to-sky-500/15 border border-cyan-400/35 text-zinc-100'
                      : 'bg-[#171b24] border border-[#282e3d] text-zinc-200'
                  }`}
                >
                  {msg.content}
                </div>
                {msg.linkedAction === 'generated-storyboard' && (
                  <div className="flex flex-wrap gap-1.5">
                    <button
                      onClick={() => setActivePage('storyboard')}
                      className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md bg-cyan-500/15 border border-cyan-500/35 text-cyan-200 hover:bg-cyan-500/25 cursor-pointer"
                    >
                      <Layers className="w-3 h-3" /> Open Storyboard
                    </button>
                    <button
                      onClick={() => setActivePage('characters')}
                      className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md bg-violet-500/15 border border-violet-500/35 text-violet-200 hover:bg-violet-500/25 cursor-pointer"
                    >
                      <Users className="w-3 h-3" /> Open Characters
                    </button>
                    <button
                      onClick={() => setActivePage('images')}
                      className="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-md bg-amber-500/15 border border-amber-500/35 text-amber-200 hover:bg-amber-500/25 cursor-pointer"
                    >
                      <Sparkles className="w-3 h-3" /> Generate Frames
                    </button>
                  </div>
                )}
              </div>
              {msg.role === 'user' && (
                <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0 mt-0.5">
                  <User className="w-3.5 h-3.5 text-amber-300" />
                </div>
              )}
            </div>
          ))}
          {chatLoading && (
            <div className="flex items-center gap-2 text-xs text-cyan-300 pl-9">
              <Loader2 className="w-3.5 h-3.5 animate-spin" /> AI Director is thinking...
            </div>
          )}
        </div>

        {/* Quick Prompt Chips + Input */}
        <div className="p-3 border-t border-[#242836] bg-[#0e1017] space-y-2.5">
          <div className="flex gap-1.5 overflow-x-auto pb-0.5">
            {QUICK_CHIPS.map((chip) => (
              <button
                key={chip}
                onClick={() => handleSendChat(chip)}
                className="shrink-0 text-[10px] px-2.5 py-1 rounded-full bg-[#171b25] border border-[#292f40] text-zinc-300 hover:border-cyan-400/50 hover:text-cyan-200 transition-colors cursor-pointer"
              >
                ✦ {chip}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
            <input
              value={chatInput}
              onChange={(e) => setChatInput(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && handleSendChat()}
              placeholder="Chat with your AI Director — refine scenes, write dialogue, plan camera angles..."
              className="flex-1 studio-input rounded-lg px-3.5 py-2.5 text-xs text-zinc-100"
            />
            <button
              onClick={() => handleSendChat()}
              disabled={chatLoading}
              className="px-4 py-2.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 disabled:opacity-50 text-zinc-950 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Send className="w-3.5 h-3.5" /> Send
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
