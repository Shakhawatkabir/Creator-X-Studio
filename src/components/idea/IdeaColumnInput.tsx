import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronRight,
  History,
  Loader2,
  Redo2,
  RefreshCw,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Trash2,
  Undo2,
  Wand2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { refineRawIdeaText, type IdeaRefinementResult } from '../../services/flowPipeline';
import type { CreativeBrief, StudioProject } from '../../types/studio';

const GENRE_CHOICES = [
  'Action',
  'Adventure',
  'Drama',
  'Thriller',
  'Sci-Fi',
  'Horror',
  'Mystery',
  'Comedy',
  'Romance',
  'Documentary',
  'Fantasy',
  'Animation',
];

const PACE_CHOICES: NonNullable<CreativeBrief['pace']>[] = [
  'Slow',
  'Moderate',
  'Fast-paced',
  'Dynamic',
  'Mixed',
];

const TONE_CHOICES = [
  'Gritty',
  'Emotional',
  'Dark',
  'Suspenseful',
  'Inspirational',
  'Mysterious',
  'Cinematic',
  'Realistic',
  'Lighthearted',
];

const VISUAL_STYLES = [
  'Photorealistic',
  'Hollywood Live Action',
  '3D Animation',
  'Stylized 3D Animation',
  '2D Animation',
  'Anime',
  'Documentary',
  'Cinematic Illustration',
];

const DURATION_CHOICES = [
  { label: '15s', sec: 15 },
  { label: '30s', sec: 30 },
  { label: '60s', sec: 60 },
  { label: '90s', sec: 90 },
  { label: '2m', sec: 120 },
  { label: '3m', sec: 180 },
  { label: '5m', sec: 300 },
  { label: '10m', sec: 600 },
];

const ASPECT_CHOICES: StudioProject['aspectRatio'][] = ['16:9', '9:16', '1:1', '2.39:1'];

export const GENERATION_STAGE_LABELS = [
  { step: 'STEP 01', title: 'Understanding the Idea', detail: 'Analyzing creative intent, entities & conflicts' },
  { step: 'STEP 02', title: 'Refining the Story', detail: 'Improving clarity, flow & structure' },
  { step: 'STEP 03', title: 'Developing the Narrative', detail: 'Building complete multi-act narrative' },
  { step: 'STEP 04', title: 'Creating the Screenplay', detail: 'Formatting scenes, action & dialogue' },
  { step: 'STEP 05', title: 'Identifying Characters', detail: 'Extracting protagonists, allies & character briefs' },
  { step: 'STEP 06', title: 'Creating Scene Breakdown', detail: 'Mapping locations, time of day & beats' },
  { step: 'STEP 07', title: 'Creating Cinematic Shots', detail: 'Planning shot sizes, lenses & camera moves' },
  { step: 'STEP 08', title: 'Organizing Production Details', detail: 'Attaching timing, lighting & audio cues' },
  { step: 'STEP 09', title: 'Preparing Assets for Review', detail: 'Packaging blueprint for approval & handoff' },
];

export function IdeaColumnInput({
  brief,
  buildingPipeline,
  generationStepIdx,
  onGenerate,
  onCancelGeneration,
  onNotify,
}: {
  brief: CreativeBrief;
  buildingPipeline: boolean;
  generationStepIdx: number;
  onGenerate: () => Promise<void>;
  onCancelGeneration: () => void;
  onNotify: (msg: string) => void;
}) {
  const {
    project,
    engineSettings,
    updateProjectMeta,
    saveStoryVersion,
    undo,
    redo,
    past,
    future,
  } = useStudioStore();
  const canUndo = past.length > 0;
  const canRedo = future.length > 0;

  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const [refining, setRefining] = useState(false);
  const [refinement, setRefinement] = useState<IdeaRefinementResult | null>(null);
  const [refinedDraft, setRefinedDraft] = useState('');
  const [dismissedSuggestions, setDismissedSuggestions] = useState<string[]>([]);
  const [acceptedSuggestions, setAcceptedSuggestions] = useState<string[]>([]);
  const [showCompare, setShowCompare] = useState(true);

  const [briefOpen, setBriefOpen] = useState(true);
  const [additionalBriefOpen, setAdditionalBriefOpen] = useState(false);
  const [devSettingsOpen, setDevSettingsOpen] = useState(false);
  const [promptHistoryOpen, setPromptHistoryOpen] = useState(false);
  const [sparseWarning, setSparseWarning] = useState<string | null>(null);

  // Auto-resize multiline story input comfortably
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(150, Math.min(340, el.scrollHeight))}px`;
  }, [project.ideaNotes]);

  const updateBrief = (patch: Partial<CreativeBrief>) => {
    updateProjectMeta({
      creativeBrief: { ...brief, ...patch },
    });
  };

  const wordCount = project.ideaNotes.trim() ? project.ideaNotes.trim().split(/\s+/).length : 0;
  const charCount = project.ideaNotes.length;

  const handleRefine = async (alternative = false) => {
    const raw = project.ideaNotes.trim();
    if (!raw) {
      setSparseWarning('Write a short story idea above before refining.');
      return;
    }
    setSparseWarning(null);
    setRefining(true);
    try {
      if (!project.originalIdea?.trim()) {
        updateProjectMeta({ originalIdea: raw });
      }
      const res = await refineRawIdeaText(raw, engineSettings, {
        alternativeTo: alternative ? refinedDraft : undefined,
      });
      setRefinement(res);
      setRefinedDraft(res.refinedIdea);
      setDismissedSuggestions([]);
      setAcceptedSuggestions([]);
      setShowCompare(true);
      onNotify(
        alternative
          ? 'Generated alternative refinement while preserving your original idea.'
          : 'Refined idea ready for review below.'
      );
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Could not refine idea.');
    } finally {
      setRefining(false);
    }
  };

  const handleAcceptRefined = () => {
    if (!refinedDraft.trim()) return;
    saveStoryVersion('Before Accepting Refined Idea', 'draft');
    updateProjectMeta({
      originalIdea: project.originalIdea || refinement?.originalIdea || project.ideaNotes,
      ideaNotes: refinedDraft.trim(),
    });
    if (refinement?.suggestedGenre && !project.genre) {
      updateProjectMeta({ genre: refinement.suggestedGenre });
    }
    onNotify('Accepted refined idea (original remains preserved in Version History).');
  };

  const handleRestoreOriginal = () => {
    const orig = project.originalIdea || refinement?.originalIdea;
    if (!orig) return;
    updateProjectMeta({ ideaNotes: orig });
    onNotify('Restored your original story wording.');
  };

  const handleAcceptSuggestion = (s: string) => {
    if (acceptedSuggestions.includes(s)) return;
    setAcceptedSuggestions((prev) => [...prev, s]);
    const base = refinedDraft || project.ideaNotes;
    const next = `${base.trim()} (${s})`;
    if (refinement) setRefinedDraft(next);
    else updateProjectMeta({ ideaNotes: next });
  };

  const handleRejectSuggestion = (s: string) => {
    setDismissedSuggestions((prev) => [...prev, s]);
  };

  const handleTriggerGenerate = () => {
    if (!project.ideaNotes.trim() && !project.logline.trim()) {
      setSparseWarning('Enter at least a rough story sentence so AI can build your screenplay & shots.');
      return;
    }
    setSparseWarning(
      wordCount < 6
        ? 'Your idea is very short — AI will preserve your core intent and infer missing scene details.'
        : null
    );
    void onGenerate();
  };

  const toggleSecondaryGenre = (g: string) => {
    if (project.genre === g) return;
    const cur = brief.secondaryGenres ?? [];
    const next = cur.includes(g) ? cur.filter((x) => x !== g) : [...cur.slice(-2), g];
    updateBrief({ secondaryGenres: next });
  };

  const toggleTone = (t: string) => {
    const cur = brief.toneTags ?? [];
    const next = cur.includes(t) ? cur.filter((x) => x !== t) : [...cur.slice(-3), t];
    updateBrief({ toneTags: next.length > 0 ? next : ['Cinematic'] });
  };

  const resetDevDefaults = () => {
    updateBrief({
      narrativeStructure: 'three-act',
      dialogueStyle: 'Cinematic',
      narrationStyle: 'No Narration',
      storyComplexity: 'balanced',
      sceneDensity: 'balanced',
      cameraStyle: 'Mixed',
    });
    onNotify('Story development settings reset to recommended defaults.');
  };

  const promptVersions = (project.storyVersions ?? []).slice(0, 8);

  return (
    <section className="flex flex-col min-h-0 bg-[#101012] border-r border-[#303036] overflow-y-auto p-3.5 space-y-3">
      {/* 6.1 Story Input Editor */}
      <div className="rounded-xl bg-[#151518] border border-[#303036] focus-within:border-[#E8455B] transition-colors p-3.5 space-y-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h2 className="text-[13px] font-semibold text-[#F4F4F5]">
              Core Story &amp; Script Prompt
            </h2>
            <p className="text-[11px] text-[#A1A1AA]">
              Describe your story, characters, location, events, or visual idea in your own words.
            </p>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={() => undo()}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className="p-1.5 rounded bg-[#1C1C20] border border-[#303036] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-35 cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => redo()}
              disabled={!canRedo}
              title="Redo (Ctrl+Shift+Z)"
              className="p-1.5 rounded bg-[#1C1C20] border border-[#303036] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-35 cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setPromptHistoryOpen((v) => !v)}
                title="Prompt History"
                className="p-1.5 rounded bg-[#1C1C20] border border-[#303036] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
              >
                <History className="w-3.5 h-3.5" />
              </button>
              {promptHistoryOpen && (
                <div className="absolute right-0 top-8 z-30 w-64 p-2 rounded-lg bg-[#151518] border border-[#303036] shadow-2xl space-y-1">
                  <div className="text-[10px] font-mono uppercase text-[#71717A] px-1">
                    Recent Drafts
                  </div>
                  {promptVersions.length === 0 ? (
                    <div className="text-[11px] text-[#71717A] p-1">No draft history yet.</div>
                  ) : (
                    promptVersions.map((pv) => (
                      <button
                        key={pv.id}
                        type="button"
                        onClick={() => {
                          updateProjectMeta({ ideaNotes: pv.ideaNotes });
                          setPromptHistoryOpen(false);
                          onNotify(`Loaded draft from v${pv.versionNo}.`);
                        }}
                        className="w-full text-left px-2 py-1 rounded hover:bg-[#1C1C20] text-[11px] text-[#F4F4F5] truncate cursor-pointer"
                      >
                        v{pv.versionNo}: {pv.label}
                      </button>
                    ))
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        <textarea
          ref={textareaRef}
          value={project.ideaNotes}
          onChange={(e) => {
            setSparseWarning(null);
            updateProjectMeta({ ideaNotes: e.target.value });
          }}
          placeholder="Start with your idea. Describe what happens, who is involved, where the story takes place, and what kind of experience you want to create. Write naturally — AI will help organize your concept."
          className="w-full min-h-[150px] p-3 rounded-lg bg-[#09090B] border border-[#303036] text-[12.5px] leading-relaxed text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#E8455B] resize-none select-text"
        />

        <div className="flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#71717A]">
          <span className="font-mono">
            {wordCount} words · {charCount} chars
          </span>
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => {
                saveStoryVersion('Saved Draft', 'draft');
                onNotify('Draft saved to Version History.');
              }}
              className="h-6 px-2 rounded bg-[#1C1C20] border border-[#303036] text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer"
            >
              <Save className="w-3 h-3" />
              Save Draft
            </button>
            <button
              type="button"
              onClick={() => {
                if (project.ideaNotes.trim()) saveStoryVersion('Before Clear Draft', 'draft');
                updateProjectMeta({ ideaNotes: '' });
              }}
              disabled={!project.ideaNotes}
              className="h-6 px-2 rounded bg-[#1C1C20] border border-[#303036] text-[10.5px] text-[#A1A1AA] hover:text-[#EF4444] disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer"
            >
              <Trash2 className="w-3 h-3" />
              Clear
            </button>
            <button
              type="button"
              onClick={() => void handleRefine(false)}
              disabled={refining || !project.ideaNotes.trim()}
              className="h-7 px-3 rounded-md bg-[#1C1C20] hover:bg-[#25252B] border border-[#E8455B]/60 text-[11px] font-semibold text-[#F4F4F5] inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
            >
              {refining ? <Loader2 className="w-3 h-3 animate-spin" /> : <Wand2 className="w-3 h-3 text-[#E8455B]" />}
              <span>REFINE MY IDEA</span>
            </button>
          </div>
        </div>
      </div>

      {/* 6.3–6.4 Story Refinement & AI Suggestions */}
      {refinement && (
        <div className="rounded-xl bg-[#151518] border border-[#303036] p-3 space-y-2.5 text-[11.5px]">
          <div className="flex items-center justify-between gap-2">
            <span className="font-semibold text-[#F4F4F5] flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#E8455B]" />
              Story Refinement ({refinement.languageDetected})
            </span>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setShowCompare((v) => !v)}
                className="h-6 px-2 rounded bg-[#1C1C20] border border-[#303036] text-[10px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
              >
                {showCompare ? 'Hide Original' : 'Compare Original'}
              </button>
              <button
                type="button"
                onClick={() => void handleRefine(true)}
                disabled={refining}
                className="h-6 px-2 rounded bg-[#1C1C20] border border-[#303036] text-[10px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
              >
                Another Refinement
              </button>
            </div>
          </div>

          {showCompare && (
            <div className="p-2 rounded-lg bg-[#09090B] border border-[#303036] space-y-1">
              <span className="text-[9.5px] font-mono uppercase text-[#71717A]">ORIGINAL IDEA</span>
              <p className="text-[11px] text-[#A1A1AA] whitespace-pre-wrap">
                {project.originalIdea || refinement.originalIdea}
              </p>
            </div>
          )}

          <div className="space-y-1">
            <span className="text-[9.5px] font-mono uppercase text-[#22C55E]">REFINED IDEA (Editable)</span>
            <textarea
              rows={3}
              value={refinedDraft}
              onChange={(e) => setRefinedDraft(e.target.value)}
              className="w-full p-2 rounded-lg bg-[#09090B] border border-[#303036] text-[11.5px] text-[#F4F4F5] focus:outline-none focus:border-[#E8455B]"
            />
          </div>

          {/* Detected corrections, ambiguities & actionable suggestions */}
          {(refinement.detectedCorrections.length > 0 ||
            refinement.suggestedImprovements.length > 0 ||
            refinement.ambiguities.length > 0) && (
            <div className="space-y-1.5">
              <span className="text-[9.5px] font-mono uppercase text-[#F59E0B]">AI SUGGESTIONS</span>
              {refinement.ambiguities.map((amb, idx) => (
                <div key={`amb-${idx}`} className="px-2 py-1 rounded bg-[#F59E0B]/10 border border-[#F59E0B]/30 text-[10.5px] text-[#F59E0B]">
                  Missing / Ambiguous: {amb}
                </div>
              ))}
              {[...refinement.detectedCorrections, ...refinement.suggestedImprovements]
                .filter((s) => !dismissedSuggestions.includes(s))
                .map((sug, idx) => {
                  const accepted = acceptedSuggestions.includes(sug);
                  return (
                    <div
                      key={`sug-${idx}`}
                      className="p-2 rounded bg-[#09090B] border border-[#303036] flex items-center justify-between gap-2 text-[10.5px]"
                    >
                      <span className={accepted ? 'text-[#22C55E]' : 'text-[#A1A1AA]'}>{sug}</span>
                      {!accepted && (
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleAcceptSuggestion(sug)}
                            title="Accept suggestion"
                            className="p-1 rounded bg-[#22C55E]/15 text-[#22C55E] hover:bg-[#22C55E]/25 cursor-pointer"
                          >
                            <Check className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleRejectSuggestion(sug)}
                            title="Reject suggestion"
                            className="p-1 rounded bg-[#1C1C20] text-[#71717A] hover:text-[#EF4444] cursor-pointer"
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleRestoreOriginal}
              className="h-7 px-2.5 rounded bg-[#1C1C20] border border-[#303036] text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="w-3 h-3" />
              Restore Original
            </button>
            <button
              type="button"
              onClick={handleAcceptRefined}
              className="h-7 px-3 rounded bg-[#E8455B] hover:bg-[#d63b50] text-[10.5px] font-semibold text-white cursor-pointer"
            >
              Accept Refined Version
            </button>
          </div>
        </div>
      )}

      {/* 07. Production Brief Panel */}
      <div className="rounded-xl bg-[#151518] border border-[#303036] overflow-hidden">
        <button
          type="button"
          onClick={() => setBriefOpen((v) => !v)}
          className="w-full px-3.5 py-2.5 bg-[#1C1C20]/60 flex items-center justify-between text-left cursor-pointer"
        >
          <span className="text-[12px] font-semibold text-[#F4F4F5]">Production Brief</span>
          <span className="text-[10.5px] font-mono text-[#A1A1AA] flex items-center gap-1.5">
            {project.genre} · {project.aspectRatio} · {brief.targetDurationSec}s
            {briefOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
          </span>
        </button>

        {briefOpen && (
          <div className="p-3.5 space-y-3 text-[11px]">
            {/* Genre & Secondary Genres */}
            <div className="grid grid-cols-2 gap-2">
              <div className="space-y-1">
                <label className="text-[10px] font-mono uppercase text-[#71717A]">Primary Genre</label>
                <select
                  value={GENRE_CHOICES.includes(project.genre) ? project.genre : 'Custom'}
                  onChange={(e) => {
                    if (e.target.value !== 'Custom') updateProjectMeta({ genre: e.target.value });
                  }}
                  className="w-full h-8 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
                >
                  {GENRE_CHOICES.map((g) => (
                    <option key={g} value={g}>{g}</option>
                  ))}
                  <option value="Custom">Custom ({project.genre || 'Custom'})</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-[10px] font-mono uppercase text-[#71717A]">Pace</label>
                <select
                  value={brief.pace || 'Moderate'}
                  onChange={(e) => updateBrief({ pace: e.target.value as CreativeBrief['pace'] })}
                  className="w-full h-8 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
                >
                  {PACE_CHOICES.map((p) => (
                    <option key={p} value={p}>{p}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-[#71717A]">
                Compatible Sub-Genres
              </label>
              <div className="flex flex-wrap gap-1">
                {GENRE_CHOICES.slice(0, 8).map((g) => {
                  const active = (brief.secondaryGenres ?? []).includes(g);
                  return (
                    <button
                      key={g}
                      type="button"
                      onClick={() => toggleSecondaryGenre(g)}
                      className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
                        active
                          ? 'border-[#E8455B] bg-[#E8455B]/15 text-[#F4F4F5]'
                          : 'border-[#303036] bg-[#09090B] text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {g}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Tone */}
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-[#71717A]">Tone</label>
              <div className="flex flex-wrap gap-1">
                {TONE_CHOICES.map((t) => {
                  const active = brief.toneTags.includes(t);
                  return (
                    <button
                      key={t}
                      type="button"
                      onClick={() => toggleTone(t)}
                      className={`px-2 py-0.5 rounded text-[10px] border cursor-pointer ${
                        active
                          ? 'border-[#E8455B] bg-[#E8455B]/15 text-[#F4F4F5]'
                          : 'border-[#303036] bg-[#09090B] text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {t}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Visual Style */}
            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-[#71717A]">Visual Style</label>
              <select
                value={brief.visualStyle || 'Hollywood Live Action'}
                onChange={(e) => updateBrief({ visualStyle: e.target.value, styleRef: e.target.value })}
                className="w-full h-8 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
              >
                {VISUAL_STYLES.map((vs) => (
                  <option key={vs} value={vs}>{vs}</option>
                ))}
                <option value="Custom">Custom</option>
              </select>
            </div>

            {/* Target Duration & Aspect Ratio */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[10px] font-mono uppercase text-[#71717A]">Target Duration</label>
                <span className="text-[10.5px] font-mono text-[#F4F4F5]">{brief.targetDurationSec}s</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {DURATION_CHOICES.map((d) => (
                  <button
                    key={d.sec}
                    type="button"
                    onClick={() => updateBrief({ targetDurationSec: d.sec })}
                    className={`h-6 px-2 rounded text-[10px] font-mono border cursor-pointer ${
                      brief.targetDurationSec === d.sec
                        ? 'border-[#E8455B] bg-[#E8455B]/15 text-[#F4F4F5]'
                        : 'border-[#303036] bg-[#09090B] text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-[10px] font-mono uppercase text-[#71717A]">Aspect Ratio</label>
              <div className="grid grid-cols-4 gap-1">
                {ASPECT_CHOICES.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => updateProjectMeta({ aspectRatio: r })}
                    className={`h-7 rounded text-[10.5px] font-mono border cursor-pointer ${
                      project.aspectRatio === r
                        ? 'border-[#E8455B] bg-[#E8455B]/15 text-[#F4F4F5]'
                        : 'border-[#303036] bg-[#09090B] text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>

            {/* 7.7 Additional Settings toggle */}
            <button
              type="button"
              onClick={() => setAdditionalBriefOpen((v) => !v)}
              className="text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer"
            >
              {additionalBriefOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <span>Additional Brief Settings (Language, Audience, Platform, Ending)</span>
            </button>

            {additionalBriefOpen && (
              <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#303036]">
                <label className="space-y-0.5">
                  <span className="text-[9.5px] text-[#71717A]">Story Language</span>
                  <input
                    value={brief.language}
                    onChange={(e) => updateBrief({ language: e.target.value })}
                    className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[11px] text-[#F4F4F5]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[9.5px] text-[#71717A]">Dialogue Language</span>
                  <input
                    value={brief.dialogueLanguage ?? brief.language}
                    onChange={(e) => updateBrief({ dialogueLanguage: e.target.value })}
                    className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[11px] text-[#F4F4F5]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[9.5px] text-[#71717A]">Target Audience</span>
                  <input
                    value={brief.audience}
                    onChange={(e) => updateBrief({ audience: e.target.value })}
                    className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[11px] text-[#F4F4F5]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[9.5px] text-[#71717A]">Intended Platform</span>
                  <input
                    value={brief.platform}
                    onChange={(e) => updateBrief({ platform: e.target.value })}
                    className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[11px] text-[#F4F4F5]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[9.5px] text-[#71717A]">Production Type</span>
                  <input
                    value={brief.productionType ?? 'AI Hybrid Production'}
                    onChange={(e) => updateBrief({ productionType: e.target.value })}
                    className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[11px] text-[#F4F4F5]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[9.5px] text-[#71717A]">Realism Level</span>
                  <input
                    value={brief.realismLevel ?? 'Grounded Cinema'}
                    onChange={(e) => updateBrief({ realismLevel: e.target.value })}
                    className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[11px] text-[#F4F4F5]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[9.5px] text-[#71717A]">Narration Preference</span>
                  <input
                    value={brief.narrationDirection ?? 'Visual + Selective VO'}
                    onChange={(e) => updateBrief({ narrationDirection: e.target.value })}
                    className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[11px] text-[#F4F4F5]"
                  />
                </label>
                <label className="space-y-0.5">
                  <span className="text-[9.5px] text-[#71717A]">Ending Preference</span>
                  <input
                    value={brief.endingPreference ?? 'Resonant Dramatic Resolution'}
                    onChange={(e) => updateBrief({ endingPreference: e.target.value })}
                    className="w-full h-7 px-2 rounded bg-[#09090B] border border-[#303036] text-[11px] text-[#F4F4F5]"
                  />
                </label>
              </div>
            )}
          </div>
        )}
      </div>

      {/* 08. Story Development Settings */}
      <div className="rounded-xl bg-[#151518] border border-[#303036] overflow-hidden">
        <button
          type="button"
          onClick={() => setDevSettingsOpen((v) => !v)}
          className="w-full px-3.5 py-2.5 bg-[#1C1C20]/60 flex items-center justify-between text-left cursor-pointer"
        >
          <span className="text-[12px] font-semibold text-[#F4F4F5] flex items-center gap-1.5">
            <SlidersHorizontal className="w-3.5 h-3.5 text-[#A1A1AA]" />
            Story Development Settings
          </span>
          {devSettingsOpen ? <ChevronDown className="w-3.5 h-3.5 text-[#A1A1AA]" /> : <ChevronRight className="w-3.5 h-3.5 text-[#A1A1AA]" />}
        </button>

        {devSettingsOpen && (
          <div className="p-3.5 space-y-2.5 text-[11px]">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-[#71717A]">Narrative Structure</span>
                <select
                  value={brief.narrativeStructure ?? 'three-act'}
                  onChange={(e) => updateBrief({ narrativeStructure: e.target.value as CreativeBrief['narrativeStructure'] })}
                  className="w-full h-8 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
                >
                  <option value="three-act">Three-Act Structure</option>
                  <option value="heros-journey">Hero&apos;s Journey</option>
                  <option value="commercial-hook">Commercial Hook</option>
                  <option value="documentary-arc">Documentary Structure</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-[#71717A]">Dialogue Style</span>
                <select
                  value={brief.dialogueStyle ?? 'Cinematic'}
                  onChange={(e) => updateBrief({ dialogueStyle: e.target.value as CreativeBrief['dialogueStyle'] })}
                  className="w-full h-8 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
                >
                  {['Natural', 'Cinematic', 'Minimal', 'Emotional', 'Realistic', 'Dialogue-Heavy'].map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-[#71717A]">Narration</span>
                <select
                  value={brief.narrationStyle ?? 'No Narration'}
                  onChange={(e) => updateBrief({ narrationStyle: e.target.value as CreativeBrief['narrationStyle'] })}
                  className="w-full h-8 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
                >
                  {['No Narration', 'First Person', 'Third Person', 'Voiceover', 'Custom'].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-[#71717A]">Story Complexity</span>
                <select
                  value={brief.storyComplexity ?? 'balanced'}
                  onChange={(e) => updateBrief({ storyComplexity: e.target.value as CreativeBrief['storyComplexity'] })}
                  className="w-full h-8 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
                >
                  <option value="simple">Simple</option>
                  <option value="balanced">Balanced</option>
                  <option value="detailed">Detailed</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-[#71717A]">Scene Density</span>
                <select
                  value={brief.sceneDensity ?? 'balanced'}
                  onChange={(e) => updateBrief({ sceneDensity: e.target.value as CreativeBrief['sceneDensity'] })}
                  className="w-full h-8 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
                >
                  <option value="fewer">Fewer Detailed Scenes</option>
                  <option value="balanced">Balanced Scene Count</option>
                  <option value="dense">More Short Scenes</option>
                </select>
              </label>
              <label className="space-y-1">
                <span className="text-[10px] font-mono uppercase text-[#71717A]">Camera Style</span>
                <select
                  value={brief.cameraStyle ?? 'Mixed'}
                  onChange={(e) => updateBrief({ cameraStyle: e.target.value as CreativeBrief['cameraStyle'] })}
                  className="w-full h-8 px-2 rounded bg-[#09090B] border border-[#303036] text-[#F4F4F5]"
                >
                  {['Static', 'Handheld', 'Tracking', 'Cinematic Crane', 'Drone', 'Mixed'].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </label>
            </div>
            <div className="flex justify-end">
              <button
                type="button"
                onClick={resetDevDefaults}
                className="text-[10.5px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                Reset to Recommended Defaults
              </button>
            </div>
          </div>
        )}
      </div>

      {/* 09. Primary Generation Workflow + 9-Step Progress */}
      <div className="space-y-2 pt-1">
        {sparseWarning && (
          <div className="px-3 py-2 rounded-lg bg-[#F59E0B]/10 border border-[#F59E0B]/40 text-[11px] text-[#F59E0B] flex items-center gap-2">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>{sparseWarning}</span>
          </div>
        )}

        <button
          type="button"
          title="Generate Full Storyboard &amp; Shot Breakdown"
          onClick={handleTriggerGenerate}
          disabled={buildingPipeline}
          className="w-full h-10 px-4 rounded-xl bg-[#E8455B] hover:bg-[#d63b50] text-white font-semibold text-[12px] tracking-wide inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-55"
        >
          {buildingPipeline ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Sparkles className="w-4 h-4" />
          )}
          <span>
            {buildingPipeline
              ? 'GENERATING STORY & BREAKDOWN...'
              : 'GENERATE STORY & CINEMATIC BREAKDOWN'}
          </span>
        </button>

        {buildingPipeline && (
          <div className="rounded-xl bg-[#151518] border border-[#303036] p-3 space-y-2">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-mono text-[#E8455B]">
                {GENERATION_STAGE_LABELS[generationStepIdx]?.step ?? 'STEP 01'} —{' '}
                {GENERATION_STAGE_LABELS[generationStepIdx]?.title ?? 'Processing'}
              </span>
              <button
                type="button"
                onClick={onCancelGeneration}
                className="text-[10.5px] text-[#A1A1AA] hover:text-[#EF4444] cursor-pointer"
              >
                Cancel
              </button>
            </div>
            <p className="text-[10.5px] text-[#71717A]">
              {GENERATION_STAGE_LABELS[generationStepIdx]?.detail}
            </p>
            <div className="grid grid-cols-9 gap-1">
              {GENERATION_STAGE_LABELS.map((st, idx) => (
                <div
                  key={st.step}
                  title={`${st.step}: ${st.title}`}
                  className={`h-1.5 rounded-full transition-colors ${
                    idx < generationStepIdx
                      ? 'bg-[#22C55E]'
                      : idx === generationStepIdx
                      ? 'bg-[#E8455B]'
                      : 'bg-[#303036]'
                  }`}
                />
              ))}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
