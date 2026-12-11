import { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Film,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { shotGraphId } from '../../services/projectGraph';
import type { CreativeBrief, StudioProject } from '../../types/studio';

interface IdeaStudioCockpitProps {
  buildingPipeline: boolean;
  onGenerateFullPipeline: () => Promise<void>;
  onOpenTab: (tab: 'idea' | 'board' | 'blueprint' | 'brief' | 'story' | 'script' | 'vision' | 'breakdown' | 'outline') => void;
  onNotify: (msg: string) => void;
}

const ASPECT_OPTIONS: StudioProject['aspectRatio'][] = ['16:9', '9:16', '1:1', '2.39:1'];
const QUICK_DURATIONS = [30, 60, 90, 120, 180];
const QUICK_GENRES = [
  'Cinematic Realism',
  'Sci-Fi Noir',
  'Feature Movie',
  'Documentary',
  '3D Animated Film',
  'Commercial Ad',
  'Music Video',
  'Social Reel / Shorts',
];
const QUICK_TONES = ['Cinematic', 'Atmospheric', 'Emotional', 'Gritty', 'Upbeat'];

export function IdeaStudioCockpit({
  buildingPipeline,
  onGenerateFullPipeline,
  onOpenTab,
  onNotify,
}: IdeaStudioCockpitProps) {
  const {
    project,
    selectedSceneId,
    setSelectedSceneId,
    updateProjectMeta,
    saveStoryVersion,
    syncPipelineAcrossPages,
    handoffToPage,
    setStageApproval,
  } = useStudioStore();

  const [activeSceneIdx, setActiveSceneIdx] = useState(0);
  const [narrativeView, setNarrativeView] = useState<'script' | 'premise'>('script');
  const treatmentInputRef = useRef<HTMLInputElement | null>(null);

  const brief: CreativeBrief = useMemo(
    () => ({
      goal: '',
      targetDurationSec: 90,
      audience: 'General Audience',
      platform: 'YouTube / Cinema',
      toneTags: ['Cinematic', 'Atmospheric'],
      styleRef: '',
      language: 'English',
      creativity: 'balanced',
      narrativeStructure: 'three-act',
      ...(project.creativeBrief ?? {}),
    }),
    [project.creativeBrief]
  );

  const scenePlans = project.productionBlueprint?.scenePlans ?? [];
  const activeScenePlan = scenePlans[activeSceneIdx] ?? null;
  const activeShot =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

  const scriptPreviewText = useMemo(() => {
    const activeDoc =
      project.screenplayDocuments?.find((d) => d.id === project.activeScreenplayId) ??
      project.screenplayDocuments?.[0];
    if (activeDoc && activeDoc.elements.length > 0) {
      return activeDoc.elements.map((e) => e.content).join('\n\n');
    }
    return project.storyScript || project.productionBlueprint?.story.screenplay || '';
  }, [project.screenplayDocuments, project.activeScreenplayId, project.storyScript, project.productionBlueprint]);

  const handleImportTreatment = async (file: File | undefined) => {
    if (!file) return;
    const text = await file.text();
    if (!text.trim()) return;
    saveStoryVersion(`Before Import (${file.name})`);
    updateProjectMeta({
      ideaNotes: text.slice(0, 2000),
      storyScript: text,
      originalIdea: project.originalIdea || text.slice(0, 500),
    });
    onNotify(`Imported treatment from "${file.name}" (backup snapshot saved).`);
  };

  const handleNewConcept = () => {
    if (project.ideaNotes.trim() || project.storyScript.trim()) {
      saveStoryVersion('Before New Concept');
    }
    updateProjectMeta({
      ideaNotes: '',
      logline: '',
      storyScript: '',
    });
    onNotify('Ready for a new concept (previous draft saved in Version History).');
  };

  const toggleQuickTone = (tone: string) => {
    const exists = brief.toneTags.includes(tone);
    const next = exists
      ? brief.toneTags.filter((t) => t !== tone)
      : [...brief.toneTags.slice(-2), tone];
    updateProjectMeta({
      creativeBrief: {
        ...brief,
        toneTags: next.length > 0 ? next : ['Cinematic'],
      },
    });
  };

  const handleApproveAndSendAllToBoard = () => {
    const res = syncPipelineAcrossPages('idea');
    setStageApproval(
      'brainstorm',
      true,
      `Approved ${project.scenes.length} shots and synced to Cast & Board.`
    );
    handoffToPage(
      'storyboard',
      `Approved ${project.scenes.length} shot breakdown from Idea Studio (+${res.syncedCharacters} cast, ${res.syncedScenes} shots synced).`
    );
  };

  const promptWords = project.ideaNotes.trim() ? project.ideaNotes.trim().split(/\s+/).length : 0;

  return (
    <div className="h-full flex flex-col min-h-0 bg-[#0D0D10] overflow-y-auto p-4">
      {/* Clean 3-Column Prompt -> Narrative -> Shot Breakdown Workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Column 1: Core Story & Prompt + Inline Production Specs */}
        <section className="lg:col-span-4 flex flex-col gap-3 min-h-0">
          <div className="flex-1 flex flex-col rounded-2xl bg-[#131318] border border-[#F04B5B]/60 shadow-[0_0_24px_-12px_rgba(240,75,91,0.45)] p-4 space-y-3 min-h-[260px]">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[13.5px] font-semibold text-white tracking-tight">
                  Core Story &amp; Script Prompt
                </div>
                <div className="text-[11px] text-zinc-400">
                  Describe your film concept, characters &amp; visual mood
                </div>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={handleNewConcept}
                  title="Clear prompt & start fresh (saves backup)"
                  className="h-6 px-2 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[10.5px] text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>New</span>
                </button>
                <button
                  type="button"
                  onClick={() => treatmentInputRef.current?.click()}
                  title="Import .txt, .md, or .fountain treatment"
                  className="h-6 px-2 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[10.5px] text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Upload className="w-3 h-3" />
                  <span>Import</span>
                </button>
                <input
                  ref={treatmentInputRef}
                  type="file"
                  accept=".txt,.md,.fountain"
                  onChange={(e) => {
                    void handleImportTreatment(e.target.files?.[0]);
                    e.target.value = '';
                  }}
                  className="hidden"
                />
              </div>
            </div>

            <textarea
              value={project.ideaNotes}
              onChange={(e) => updateProjectMeta({ ideaNotes: e.target.value })}
              placeholder="Write your visual story idea, hero conflict, setting, lighting mood, and pacing..."
              className="flex-1 w-full min-h-[160px] p-3 rounded-xl bg-[#09090C] border border-white/[0.08] text-[13px] leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#F04B5B] resize-none select-text"
            />

            <div className="flex items-center justify-between text-[10.5px] font-mono text-zinc-500">
              <span>{promptWords > 0 ? `${promptWords} words` : 'Empty prompt'}</span>
              <span>{project.aspectRatio} · {brief.targetDurationSec}s</span>
            </div>
          </div>

          {/* Interactive Compact Style, Aspect & Duration Controls */}
          <div className="rounded-2xl bg-[#131318] border border-[#272730] p-3.5 space-y-3">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Genre
                </span>
                <select
                  value={QUICK_GENRES.includes(project.genre) ? project.genre : '__custom__'}
                  onChange={(e) => {
                    if (e.target.value !== '__custom__') {
                      updateProjectMeta({ genre: e.target.value });
                    }
                  }}
                  className="w-full h-7 px-2 rounded-lg bg-[#09090C] border border-white/10 text-[11px] text-zinc-100 focus:outline-none focus:border-[#F04B5B]"
                >
                  {!QUICK_GENRES.includes(project.genre) && (
                    <option value="__custom__">{project.genre || 'Custom'}</option>
                  )}
                  {QUICK_GENRES.map((g) => (
                    <option key={g} value={g}>
                      {g}
                    </option>
                  ))}
                </select>
              </label>

              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Structure
                </span>
                <select
                  value={brief.narrativeStructure ?? 'three-act'}
                  onChange={(e) =>
                    updateProjectMeta({
                      creativeBrief: {
                        ...brief,
                        narrativeStructure: e.target.value as CreativeBrief['narrativeStructure'],
                      },
                    })
                  }
                  className="w-full h-7 px-2 rounded-lg bg-[#09090C] border border-white/10 text-[11px] text-zinc-100 focus:outline-none focus:border-[#F04B5B]"
                >
                  <option value="three-act">Three-Act</option>
                  <option value="heros-journey">Hero&apos;s Journey</option>
                  <option value="commercial-hook">Commercial Hook</option>
                  <option value="documentary-arc">Documentary Arc</option>
                </select>
              </label>
            </div>

            {/* Aspect Ratio & Duration Quick Chips */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Frame
                </span>
                <div className="flex items-center gap-1">
                  {ASPECT_OPTIONS.map((ratio) => (
                    <button
                      key={ratio}
                      type="button"
                      onClick={() => updateProjectMeta({ aspectRatio: ratio })}
                      className={`h-6 px-2 rounded-md text-[10px] font-mono border transition-colors cursor-pointer ${
                        project.aspectRatio === ratio
                          ? 'border-[#F04B5B] bg-[#F04B5B]/20 text-white'
                          : 'border-white/10 bg-[#09090C] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {ratio}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                  Length
                </span>
                <div className="flex items-center gap-1">
                  {QUICK_DURATIONS.map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() =>
                        updateProjectMeta({
                          creativeBrief: { ...brief, targetDurationSec: sec },
                        })
                      }
                      className={`h-6 px-2 rounded-md text-[10px] font-mono border transition-colors cursor-pointer ${
                        brief.targetDurationSec === sec
                          ? 'border-[#F04B5B] bg-[#F04B5B]/20 text-white'
                          : 'border-white/10 bg-[#09090C] text-zinc-400 hover:text-white'
                      }`}
                    >
                      {sec >= 60 ? `${sec / 60}m` : `${sec}s`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Quick Tone Chips */}
            <div className="flex flex-wrap items-center gap-1">
              {QUICK_TONES.map((tone) => {
                const active = brief.toneTags.includes(tone);
                return (
                  <button
                    key={tone}
                    type="button"
                    onClick={() => toggleQuickTone(tone)}
                    className={`h-5 px-2 rounded-full text-[10px] border transition-colors cursor-pointer ${
                      active
                        ? 'border-[#F04B5B]/60 bg-[#F04B5B]/15 text-[#FCA5A5]'
                        : 'border-white/10 bg-[#09090C] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {tone}
                  </button>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => void onGenerateFullPipeline()}
              disabled={buildingPipeline}
              className="w-full h-10 px-4 rounded-xl bg-gradient-to-r from-[#F04B5B] to-[#DC2626] hover:from-[#F45A69] hover:to-[#E12D2D] text-white font-semibold text-[12px] shadow-[0_8px_22px_-8px_rgba(240,75,91,0.75)] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {buildingPipeline ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {buildingPipeline
                  ? 'Building Storyboard & Shots...'
                  : 'Generate Full Storyboard & Shot Breakdown'}
              </span>
            </button>
          </div>
        </section>

        {/* Column 2: Narrative & Script Output + Detected Characters */}
        <section className="lg:col-span-4 flex flex-col rounded-2xl bg-[#131318] border border-[#272730] p-4 space-y-3 min-h-[340px]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[13.5px] font-semibold text-white tracking-tight">
                AI Generated Narrative &amp; Script
              </div>
              <div className="text-[11px] text-zinc-400">
                {scenePlans.length > 0
                  ? `${scenePlans.length} scenes mapped`
                  : 'Screenplay & premise overview'}
              </div>
            </div>
            <div className="flex items-center gap-1 bg-[#09090C] border border-white/10 rounded-lg p-0.5">
              <button
                type="button"
                onClick={() => setNarrativeView('script')}
                className={`h-6 px-2 rounded-md text-[10px] font-medium cursor-pointer ${
                  narrativeView === 'script'
                    ? 'bg-white/[0.12] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Script
              </button>
              <button
                type="button"
                onClick={() => setNarrativeView('premise')}
                className={`h-6 px-2 rounded-md text-[10px] font-medium cursor-pointer ${
                  narrativeView === 'premise'
                    ? 'bg-white/[0.12] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Logline
              </button>
              <button
                type="button"
                onClick={() => onOpenTab('script')}
                title="Open Full Screenplay Editor"
                className="h-6 px-2 rounded-md text-[10px] text-[#FCA5A5] hover:bg-white/[0.06] cursor-pointer"
              >
                Editor
              </button>
            </div>
          </div>

          {/* Interactive Scene Selector Strip */}
          {scenePlans.length > 0 && (
            <div className="space-y-1.5">
              <div className="grid grid-cols-5 gap-1.5">
                {scenePlans.slice(0, 5).map((sp, idx) => (
                  <button
                    key={sp.id}
                    type="button"
                    onClick={() => setActiveSceneIdx(idx)}
                    title={sp.title}
                    className={`h-1.5 rounded-full transition-colors cursor-pointer ${
                      idx === activeSceneIdx
                        ? 'bg-[#F04B5B]'
                        : idx < activeSceneIdx
                          ? 'bg-zinc-400'
                          : 'bg-zinc-700 hover:bg-zinc-600'
                    }`}
                  />
                ))}
              </div>
              {activeScenePlan && (
                <div className="px-2.5 py-1.5 rounded-lg bg-[#09090C] border border-white/[0.07] flex items-center justify-between gap-2 text-[11px]">
                  <span className="text-zinc-200 font-medium truncate">
                    <span className="text-[#F04B5B] font-mono mr-1.5">
                      SCN-{String(activeScenePlan.order).padStart(2, '0')}
                    </span>
                    {activeScenePlan.title}
                  </span>
                  <span className="text-zinc-500 font-mono text-[10px] shrink-0">
                    {activeScenePlan.location ? `${activeScenePlan.location} · ` : ''}
                    {activeScenePlan.durationSec}s
                  </span>
                </div>
              )}
            </div>
          )}

          {narrativeView === 'premise' ? (
            <div className="flex-1 flex flex-col gap-2 min-h-0">
              <label className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                Project Title &amp; Logline
              </label>
              <input
                value={project.title}
                onChange={(e) => updateProjectMeta({ title: e.target.value })}
                placeholder="Project Title"
                className="h-8 px-2.5 rounded-lg bg-[#09090C] border border-white/[0.08] text-[12px] font-semibold text-white focus:outline-none focus:border-[#F04B5B]"
              />
              <textarea
                value={project.logline}
                onChange={(e) => updateProjectMeta({ logline: e.target.value })}
                placeholder="One-sentence dramatic hook / logline..."
                className="flex-1 w-full min-h-[120px] p-3 rounded-xl bg-[#09090C] border border-white/[0.08] text-[12.5px] leading-relaxed text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-[#F04B5B] resize-none select-text"
              />
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto rounded-xl bg-[#09090C] border border-white/[0.06] p-3.5 font-mono text-[11.5px] leading-relaxed text-zinc-200 whitespace-pre-wrap select-text">
              {scriptPreviewText.trim() ? (
                scriptPreviewText
              ) : (
                <span className="text-zinc-500 font-sans leading-relaxed block">
                  No script generated yet. Write your story idea on the left and click{' '}
                  <strong className="text-zinc-300">
                    Generate Full Storyboard &amp; Shot Breakdown
                  </strong>
                  .
                </span>
              )}
            </div>
          )}

          {/* Key Characters Strip */}
          <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
              <Users className="w-3.5 h-3.5 text-[#F04B5B] shrink-0" />
              {project.characters.length === 0 ? (
                <span className="text-[11px] text-zinc-500 truncate">No cast detected yet</span>
              ) : (
                project.characters.slice(0, 4).map((ch) => (
                  <span
                    key={ch.id}
                    className="px-2 py-0.5 rounded-full bg-[#1C1C22] border border-white/10 text-[10.5px] text-zinc-200 shrink-0"
                  >
                    {ch.name}
                  </span>
                ))
              )}
            </div>
            <button
              type="button"
              onClick={() => handoffToPage('characters', 'Review & lock character bible from Idea Studio.')}
              className="h-7 px-2.5 rounded-lg bg-[#1B1B21] hover:bg-[#25252E] border border-[#2F2F38] text-[10.5px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <span>Cast</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </section>

        {/* Column 3: AI Shot Breakdown */}
        <section className="lg:col-span-4 flex flex-col rounded-2xl bg-[#131318] border border-[#272730] p-4 space-y-3 min-h-[340px]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[13.5px] font-semibold text-white tracking-tight">
                AI Shot Breakdown
              </div>
              <div className="text-[11px] text-zinc-400">
                {project.scenes.length} {project.scenes.length === 1 ? 'shot' : 'shots'} ready
              </div>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => void onGenerateFullPipeline()}
                disabled={buildingPipeline}
                title="Regenerate Shot Sequence"
                className="h-7 w-7 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-zinc-300 inline-flex items-center justify-center cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${buildingPipeline ? 'animate-spin' : ''}`} />
              </button>
              <button
                type="button"
                onClick={() => onOpenTab('vision')}
                className="h-7 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/10 text-[10.5px] text-zinc-200 cursor-pointer"
              >
                Shot List
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
            {project.scenes.length === 0 ? (
              <div className="h-full min-h-[200px] p-6 rounded-xl bg-[#09090C] border border-dashed border-white/10 flex flex-col items-center justify-center text-center space-y-2">
                <Film className="w-6 h-6 text-zinc-500" />
                <div className="text-[12px] text-zinc-300 font-medium">No shots planned yet</div>
                <p className="text-[11px] text-zinc-500 max-w-[230px]">
                  Your generated scenes and camera framing cards will appear here.
                </p>
              </div>
            ) : (
              project.scenes.map((sc) => {
                const selected = activeShot?.id === sc.id;
                const thumb = sc.startFrame?.imageUrl || sc.endFrame?.imageUrl;
                return (
                  <div
                    key={sc.id}
                    onClick={() => setSelectedSceneId(sc.id)}
                    className={`p-2.5 rounded-xl border transition-colors cursor-pointer space-y-2 ${
                      selected
                        ? 'bg-[#191418] border-[#F04B5B] shadow-[0_0_0_1px_rgba(240,75,91,0.2)]'
                        : 'bg-[#09090C] border-[#25252E] hover:border-[#3A3A46]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-20 h-12 rounded-lg overflow-hidden bg-[#15151B] border border-white/10 shrink-0 flex items-center justify-center">
                        {thumb ? (
                          <img src={thumb} alt={sc.title} className="w-full h-full object-cover" />
                        ) : (
                          <Clapperboard className="w-4 h-4 text-zinc-500" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11.5px] font-semibold text-white truncate">
                            {shotGraphId(sc)} · {sc.title}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                            {sc.durationSec}s
                          </span>
                        </div>
                        <p className="text-[10.5px] text-zinc-400 line-clamp-2 mt-0.5">
                          {sc.subjectAction || sc.description || 'Planned visual shot'}
                        </p>
                        <div className="flex items-center gap-1.5 mt-1 text-[9.5px] text-zinc-400">
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/10 font-mono">
                            {project.aspectRatio}
                          </span>
                          <span className="truncate">{sc.shotType || sc.cameraMove || 'Shot'}</span>
                        </div>
                      </div>
                    </div>
                    {selected && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedSceneId(sc.id);
                          handoffToPage('storyboard', `Inspecting ${shotGraphId(sc)} (${sc.title}) on Storyboard.`);
                        }}
                        className="w-full h-7 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] text-white text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>Open Shot on Storyboard</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          <div className="pt-2 border-t border-white/[0.06]">
            <button
              type="button"
              onClick={handleApproveAndSendAllToBoard}
              disabled={project.scenes.length === 0}
              className="w-full h-9 px-3 rounded-xl bg-[#1A1A22] hover:bg-emerald-500/20 border border-[#2E2E38] hover:border-emerald-500/45 text-[12px] font-medium text-white inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-40"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Approve &amp; Send All to Board</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
