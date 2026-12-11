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
import type { CreativeBrief } from '../../types/studio';

interface IdeaStudioCockpitProps {
  buildingPipeline: boolean;
  onGenerateFullPipeline: () => Promise<void>;
  onOpenTab: (tab: 'idea' | 'board' | 'blueprint' | 'brief' | 'story' | 'script' | 'vision' | 'breakdown' | 'outline') => void;
  onNotify: (msg: string) => void;
}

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
  const activeScenePlan = scenePlans[activeSceneIdx];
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

  const formatDurationLabel = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return m > 0 ? `${m} min ${s}s` : `${s}s`;
  };

  return (
    <div className="h-full flex flex-col min-h-0 bg-[#0D0D10] overflow-y-auto p-4 space-y-3.5">
      {/* Studio Sub-Header matching Mockup #1 */}
      <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2 border-b border-white/[0.06]">
        <div className="min-w-0">
          <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
            <span className="text-[#F04B5B] font-semibold">&quot;IDEA&quot;</span>
            <span>Prompt to Script &amp; Shot Breakdown Studio</span>
          </div>
          <h2 className="text-[15px] font-semibold text-white truncate mt-0.5">
            Idea Studio — {activeScenePlan ? `SCN-${String(activeScenePlan.order).padStart(2, '0')}: ${activeScenePlan.title}` : 'SCN-01: Concept & Script Formulation'}
          </h2>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleNewConcept}
            className="h-8 px-3 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11.5px] font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Concept</span>
          </button>
          <button
            type="button"
            onClick={() => treatmentInputRef.current?.click()}
            className="h-8 px-3 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11.5px] font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Import Treatment</span>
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
          <button
            type="button"
            onClick={() => {
              const res = syncPipelineAcrossPages('idea');
              onNotify(`Generated & synced assets (+${res.syncedCharacters} cast, ${res.syncedScenes} shots).`);
            }}
            className="h-8 px-3 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11.5px] font-medium text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />
            <span>Generate to Assets</span>
          </button>
        </div>
      </div>

      {/* 3-Column Prompt -> Script -> Shot Breakdown Cockpit */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-3.5">
        {/* Column 1: Core Story & Script Prompt (Crimson Focus Card) */}
        <section className="lg:col-span-4 flex flex-col gap-3 min-h-0">
          <div className="flex-1 flex flex-col rounded-xl bg-[#131317] border border-[#F04B5B]/70 shadow-[0_0_0_1px_rgba(240,75,91,0.18)] p-3.5 space-y-2.5 min-h-[260px]">
            <div>
              <div className="text-[13px] font-semibold text-white">Core Story &amp; Script Prompt</div>
              <div className="text-[10.5px] text-zinc-400">
                Active input and conception from your prompt
              </div>
            </div>
            <textarea
              value={project.ideaNotes}
              onChange={(e) => updateProjectMeta({ ideaNotes: e.target.value })}
              placeholder="Write your visual story concept, setting, protagonist conflict, atmosphere, camera mood, and pacing..."
              className="flex-1 w-full min-h-[170px] p-3 rounded-lg bg-[#0B0B0E] border border-white/[0.08] text-[12.5px] leading-relaxed text-zinc-100 placeholder:text-zinc-500 focus:outline-none focus:border-[#F04B5B] resize-none select-text"
            />
            <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
              <span>{project.ideaNotes.trim() ? `${project.ideaNotes.trim().split(/\s+/).length} words` : 'Empty draft'}</span>
              <span>Aspect {project.aspectRatio}</span>
            </div>
          </div>

          <div className="rounded-xl bg-[#131317] border border-[#27272E] p-3.5 space-y-3">
            <div className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-1 col-span-2">
                <span className="text-zinc-400">Genre:</span>
                <input
                  value={project.genre}
                  onChange={(e) => updateProjectMeta({ genre: e.target.value })}
                  className="bg-transparent text-right font-medium text-zinc-100 focus:outline-none border-b border-transparent focus:border-[#F04B5B] w-44"
                />
              </div>
              <div className="flex items-center justify-between gap-1 col-span-2">
                <span className="text-zinc-400">Structure:</span>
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
                  className="bg-[#0B0B0E] border border-white/10 rounded px-2 py-0.5 text-zinc-200 text-[11px]"
                >
                  <option value="three-act">Three-Act</option>
                  <option value="heros-journey">Hero&apos;s Journey</option>
                  <option value="commercial-hook">Commercial Hook</option>
                  <option value="documentary-arc">Documentary Arc</option>
                </select>
              </div>
              <div className="flex items-center justify-between gap-1 col-span-2">
                <span className="text-zinc-400">Tone:</span>
                <span className="text-zinc-200 font-medium truncate max-w-[190px]">
                  {brief.toneTags.join(', ') || 'Cinematic'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-1 col-span-2">
                <span className="text-zinc-400">Est. Duration:</span>
                <span className="text-zinc-200 font-mono">
                  {formatDurationLabel(brief.targetDurationSec)}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => void onGenerateFullPipeline()}
              disabled={buildingPipeline}
              className="w-full h-11 px-4 rounded-xl bg-gradient-to-r from-[#F04B5B] to-[#DC2626] hover:from-[#F45A69] hover:to-[#E12D2D] text-white font-semibold text-[12.5px] shadow-[0_6px_22px_-6px_rgba(240,75,91,0.7)] inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              {buildingPipeline ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>
                {buildingPipeline ? 'Building Storyboard & Shots...' : 'Generate Full Storyboard & Shot Breakdown'}
              </span>
            </button>
          </div>
        </section>

        {/* Column 2: AI Generated Narrative & Script */}
        <section className="lg:col-span-4 flex flex-col rounded-xl bg-[#131317] border border-[#27272E] p-3.5 space-y-3 min-h-[340px]">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="text-[13px] font-semibold text-white">AI Generated Narrative &amp; Script</div>
              <div className="text-[10.5px] text-zinc-400">Scene Timeline Progress</div>
            </div>
            <button
              type="button"
              onClick={() => onOpenTab('script')}
              className="h-6 px-2 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10px] text-zinc-200 cursor-pointer"
            >
              Full Editor
            </button>
          </div>

          {/* Scene Timeline Progress Segmented Bar */}
          <div className="grid grid-cols-5 gap-1.5">
            {(scenePlans.length > 0
              ? scenePlans.slice(0, 5)
              : [{ id: 's1', order: 1, title: 'Scene 1' }]
            ).map((sp, idx) => (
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

          {/* Formatted Screenplay / Narrative Preview */}
          <div className="flex-1 min-h-0 overflow-y-auto rounded-lg bg-[#0B0B0E] border border-white/[0.06] p-3.5 font-mono text-[11.5px] leading-relaxed text-zinc-200 whitespace-pre-wrap select-text">
            {scriptPreviewText.trim() ? (
              scriptPreviewText
            ) : (
              <span className="text-zinc-500 font-sans">
                No narrative or screenplay generated yet. Enter your prompt on the left and click{' '}
                <strong className="text-zinc-300">Generate Full Storyboard &amp; Shot Breakdown</strong>, or open the{' '}
                <strong className="text-zinc-300">Script</strong> tab to write directly.
              </span>
            )}
          </div>

          {/* Key Characters Identified */}
          <div className="pt-1 border-t border-white/[0.06] space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11.5px] font-semibold text-white flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#F04B5B]" />
                <span>Key Characters Identified ({project.characters.length})</span>
              </span>
            </div>
            {project.characters.length === 0 ? (
              <div className="text-[10.5px] text-zinc-500">
                Characters will appear here after script breakdown or Cast creation.
              </div>
            ) : (
              <ul className="space-y-1 text-[11px] text-zinc-300 max-h-24 overflow-y-auto">
                {project.characters.slice(0, 5).map((ch) => (
                  <li key={ch.id} className="flex items-center gap-1.5 truncate">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#F04B5B] shrink-0" />
                    <span className="font-medium text-white truncate">{ch.name}</span>
                    {ch.role && <span className="text-zinc-400 truncate">({ch.role})</span>}
                  </li>
                ))}
              </ul>
            )}
            <button
              type="button"
              onClick={() => handoffToPage('characters', 'Review & lock character bible from Idea Studio.')}
              className="h-7 px-2.5 rounded-md bg-[#1B1B21] hover:bg-[#25252E] border border-[#2F2F38] text-[10.5px] text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
            >
              <span>Send to Cast Page</span>
              <ArrowRight className="w-3 h-3" />
            </button>
          </div>
        </section>

        {/* Column 3: AI Shot Breakdown */}
        <section className="lg:col-span-4 flex flex-col rounded-xl bg-[#131317] border border-[#27272E] p-3.5 space-y-2.5 min-h-[340px]">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="text-[13px] font-semibold text-white">AI Shot Breakdown</div>
              <div className="text-[10.5px] text-zinc-400">
                ({project.scenes.length} Shots Generated)
              </div>
            </div>
            <button
              type="button"
              onClick={() => onOpenTab('vision')}
              className="h-6 px-2 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10px] text-zinc-200 cursor-pointer"
            >
              Shot List
            </button>
          </div>

          {/* Scrollable Shot Cards */}
          <div className="flex-1 min-h-0 overflow-y-auto space-y-2 pr-0.5">
            {project.scenes.length === 0 ? (
              <div className="p-6 rounded-lg bg-[#0B0B0E] border border-dashed border-white/10 text-center space-y-1.5">
                <Film className="w-6 h-6 text-zinc-500 mx-auto" />
                <div className="text-[12px] text-zinc-300 font-medium">No shots generated yet</div>
                <p className="text-[10.5px] text-zinc-500">
                  Run Generate Full Storyboard &amp; Shot Breakdown to populate shots.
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
                        ? 'bg-[#171418] border-[#F04B5B] shadow-[0_0_0_1px_rgba(240,75,91,0.2)]'
                        : 'bg-[#0E0E12] border-[#26262E] hover:border-[#3A3A44]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5">
                      <div className="w-20 h-12 rounded-md overflow-hidden bg-[#18181E] border border-white/10 shrink-0 flex items-center justify-center">
                        {thumb ? (
                          <img src={thumb} alt={sc.title} className="w-full h-full object-cover" />
                        ) : (
                          <Clapperboard className="w-4 h-4 text-zinc-500" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-[11.5px] font-semibold text-white truncate">
                          {shotGraphId(sc)}: {sc.title}
                        </div>
                        <p className="text-[10.5px] text-zinc-400 line-clamp-2 mt-0.5">
                          {sc.subjectAction || sc.description || 'Planned visual shot'}
                        </p>
                        <div className="flex flex-wrap items-center gap-1 mt-1.5">
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[9.5px] font-mono text-zinc-300">
                            {project.aspectRatio}
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[9.5px] text-zinc-300">
                            {sc.shotType || 'Shot'}
                          </span>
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
                        className="w-full h-7 rounded-md bg-[#F04B5B] hover:bg-[#DC2626] text-white text-[11px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <span>Send to Board / Storyboard</span>
                      </button>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Sticky Bottom Actions */}
          <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
            <button
              type="button"
              onClick={handleApproveAndSendAllToBoard}
              className="w-full h-8 px-3 rounded-lg bg-[#1A1A20] hover:bg-emerald-500/20 border border-[#2D2D36] hover:border-emerald-500/40 text-[11.5px] font-medium text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
              <span>Approve &amp; Send All to Board</span>
            </button>
            <button
              type="button"
              onClick={() => void onGenerateFullPipeline()}
              disabled={buildingPipeline}
              className="w-full h-8 px-3 rounded-lg bg-[#141418] hover:bg-[#1E1E24] border border-[#282830] text-[11px] font-medium text-zinc-300 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <RefreshCw className={`w-3 h-3 ${buildingPipeline ? 'animate-spin' : ''}`} />
              <span>Regenerate Shot Sequence</span>
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
