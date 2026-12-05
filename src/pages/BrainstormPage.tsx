import { useEffect, useState } from 'react';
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
import { ResizeHandle } from '../components/ui/ResizeHandle';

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
  'Write a viral 3-second opening hook',
  'Suggest a surprising ending twist',
  'Upgrade camera & lighting prompts',
  'Brainstorm 3 alternative concepts',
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

  const [leftWidth, setLeftWidth] = useState(400);
  const [leftTab, setLeftTab] = useState<'flow' | 'script'>('flow');
  const [ideaInput, setIdeaInput] = useState(project.ideaNotes || '');

  useEffect(() => {
    setIdeaInput(project.ideaNotes || '');
    setLastPipelineMeta(null);
  }, [project.id]);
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
        { idea, sceneCount, stylePreset, aspectRatio: project.aspectRatio, tone },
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
        content: `✨ Built "${output.title}" across your entire studio!\n\n• Logline: ${output.logline}\n• Storyboard: ${output.scenes.length} connected scenes with Start/End prompts, camera & lighting\n• Characters: ${output.characters.length} cast sheet(s) with locked seeds\n• Audio: ${output.audioClips.length} voiceover, music & SFX tracks placed on Fairlight`,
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
        `You are the Creative Director AI inside Creator X Studio. Project: "${project.title}" (${project.genre}, ${project.aspectRatio}). Logline: "${project.logline}". Scenes: ${project.scenes.length}. Reply vividly and concisely.`,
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
    <div className="h-full flex flex-col bg-[#0f1014] overflow-hidden select-none">
      {/* Unified Resolve 21 Sub-Header */}
      <div className="min-h-9 resolve-subbar px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex bg-[#101116] p-0.5 rounded-full border border-[#2a2e3a]">
            <button
              onClick={() => setLeftTab('flow')}
              className={`btn-studio btn-pill px-3 py-0.5 text-[11px] ${
                leftTab === 'flow' ? 'btn-ghost-active' : 'btn-ghost'
              }`}
            >
              <Wand2 className="w-3 h-3 text-cyan-300" /> Flow Agent
            </button>
            <button
              onClick={() => setLeftTab('script')}
              className={`btn-studio btn-pill px-3 py-0.5 text-[11px] ${
                leftTab === 'script' ? 'btn-ghost-active' : 'btn-ghost'
              }`}
            >
              <FileText className="w-3 h-3" /> Story & Script
            </button>
          </div>
          <span className="hidden md:inline text-[10px] text-zinc-500">
            1. Brainstorm & Idea-to-Production Flow
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => exportIdeaAndStoryMarkdown(project)}
            className="btn-studio btn-secondary btn-pill px-3 py-1 text-[11px]"
          >
            <Download className="w-3 h-3" /> Export Story
          </button>
          <button
            onClick={() => exportAllPromptsTxt(project)}
            className="btn-studio btn-secondary btn-pill px-3 py-1 text-[11px]"
          >
            Prompts (.txt)
          </button>
          <button
            onClick={() => setActivePage('storyboard')}
            className="btn-studio btn-primary btn-pill px-3 py-1 text-[11px]"
          >
            Storyboard <ArrowRight className="w-3 h-3" />
          </button>
        </div>
      </div>

      {/* Resizable Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT: Resizable Flow Agent & Script Blueprint */}
        <aside
          style={{ width: `${leftWidth}px` }}
          className="shrink-0 bg-[#16171c] flex flex-col overflow-hidden min-w-[290px]"
        >
          <div className="resolve-panel-header px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-300">
            {leftTab === 'flow' ? 'Idea-to-Production Flow Builder' : 'Master Story & Script'}
          </div>

          {leftTab === 'flow' ? (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-4 text-xs">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label className="text-[11px] font-semibold text-zinc-200">Your Raw Idea</label>
                  <span className="text-[10px] text-zinc-500">English / বাংলা / Banglish</span>
                </div>
                <textarea
                  rows={4}
                  value={ideaInput}
                  onChange={(e) => setIdeaInput(e.target.value)}
                  placeholder="Share your raw concept... Creator X will auto-generate the full script, characters, multi-scene storyboard, start/end prompts & sound tracks."
                  className="w-full studio-input rounded-lg p-3 text-xs text-zinc-100 leading-relaxed resize-none"
                />
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] font-medium text-zinc-400">Visual Style</span>
                <div className="flex flex-wrap gap-1.5">
                  {STYLE_PRESETS.map((style) => (
                    <button
                      key={style}
                      onClick={() => setStylePreset(style)}
                      className={`btn-studio btn-pill px-2.5 py-1 text-[10px] ${
                        stylePreset === style ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      {style}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Scenes</span>
                  <select
                    value={sceneCount}
                    onChange={(e) => setSceneCount(Number(e.target.value))}
                    className="w-full studio-input rounded-md px-2 py-1.5 text-zinc-100"
                  >
                    <option value={3}>3 Scenes</option>
                    <option value={5}>5 Scenes</option>
                    <option value={8}>8 Scenes</option>
                    <option value={12}>12 Scenes</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Format</span>
                  <select
                    value={project.aspectRatio}
                    onChange={(e) =>
                      updateProjectMeta({
                        aspectRatio: e.target.value as typeof project.aspectRatio,
                      })
                    }
                    className="w-full studio-input rounded-md px-2 py-1.5 text-zinc-100"
                  >
                    <option value="16:9">16:9</option>
                    <option value="9:16">9:16 Reels</option>
                    <option value="2.39:1">2.39:1</option>
                    <option value="1:1">1:1</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Tone</span>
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

              <button
                onClick={handleAutoBuildPipeline}
                disabled={buildingPipeline}
                className="w-full btn-studio btn-ai btn-pill py-2.5 text-xs"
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

              {lastPipelineMeta && (
                <div className="rounded-lg bg-emerald-500/10 border border-emerald-500/30 p-3 space-y-2">
                  <div className="flex items-center gap-1.5 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    Ready ({lastPipelineMeta.source})
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-center">
                    <button onClick={() => setActivePage('storyboard')} className="btn-studio btn-secondary flex-col py-2">
                      <span className="text-sm font-bold text-cyan-300">{lastPipelineMeta.scenes}</span>
                      <span className="text-[10px] text-zinc-400">Scenes</span>
                    </button>
                    <button onClick={() => setActivePage('characters')} className="btn-studio btn-secondary flex-col py-2">
                      <span className="text-sm font-bold text-violet-300">{lastPipelineMeta.characters}</span>
                      <span className="text-[10px] text-zinc-400">Cast</span>
                    </button>
                    <button onClick={() => setActivePage('images')} className="btn-studio btn-secondary flex-col py-2">
                      <span className="text-sm font-bold text-amber-300">{lastPipelineMeta.scenes * 2}</span>
                      <span className="text-[10px] text-zinc-400">Frames</span>
                    </button>
                  </div>
                </div>
              )}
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

        <ResizeHandle
          direction="horizontal"
          onDelta={(dx) => setLeftWidth((w) => Math.max(290, Math.min(620, w + dx)))}
          onReset={() => setLeftWidth(400)}
        />

        {/* RIGHT: AI Creative Director Chat Workspace */}
        <section className="flex-1 bg-[#121317] flex flex-col min-w-[280px] overflow-hidden">
          <div className="resolve-panel-header px-3.5 py-1.5 flex items-center justify-between text-xs">
            <div className="flex items-center gap-2">
              <Bot className="w-4 h-4 text-cyan-400" />
              <span className="font-semibold text-zinc-200">AI Creative Director Workspace</span>
              <span className="text-[9px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/30">
                {engineSettings.mode.toUpperCase()}
              </span>
            </div>
            <button onClick={clearChat} className="btn-studio btn-ghost px-2 py-1 text-[11px] hover:!text-rose-400">
              <Trash2 className="w-3.5 h-3.5" /> Clear
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
            {project.chatHistory.map((msg) => (
              <div key={msg.id} className={`flex gap-2.5 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                {msg.role !== 'user' && (
                  <div className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-500/30 flex items-center justify-center shrink-0 mt-0.5">
                    <Bot className="w-3.5 h-3.5 text-cyan-300" />
                  </div>
                )}
                <div className="max-w-[82%] space-y-2">
                  <div
                    className={`rounded-lg px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                      msg.role === 'user'
                        ? 'bg-[#242938] border border-cyan-400/30 text-zinc-100'
                        : 'bg-[#1a1c24] border border-[#2a2e3b] text-zinc-200'
                    }`}
                  >
                    {msg.content}
                  </div>
                  {msg.linkedAction === 'generated-storyboard' && (
                    <div className="flex flex-wrap gap-1.5">
                      <button onClick={() => setActivePage('storyboard')} className="btn-studio btn-secondary btn-pill px-3 py-1 text-[11px]">
                        <Layers className="w-3 h-3 text-cyan-400" /> Open Storyboard
                      </button>
                      <button onClick={() => setActivePage('characters')} className="btn-studio btn-secondary btn-pill px-3 py-1 text-[11px]">
                        <Users className="w-3 h-3 text-violet-400" /> Open Characters
                      </button>
                      <button onClick={() => setActivePage('images')} className="btn-studio btn-ai btn-pill px-3 py-1 text-[11px]">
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

          <div className="p-3 border-t border-[#272a34] bg-[#15161b] space-y-2">
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CHIPS.map((chip) => (
                <button
                  key={chip}
                  onClick={() => handleSendChat(chip)}
                  className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[10px]"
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
                placeholder="Brainstorm plot twists, dialogue, cinematic lenses, sound ideas..."
                className="flex-1 studio-input rounded-lg px-3.5 py-2 text-xs text-zinc-100"
              />
              <button
                onClick={() => handleSendChat()}
                disabled={chatLoading || !chatInput.trim()}
                className="btn-studio btn-primary btn-pill px-4 py-2 text-xs"
              >
                <Send className="w-3.5 h-3.5" /> Send
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
