import { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AudioLines,
  BookmarkPlus,
  Check,
  CheckCircle2,
  ChevronDown,
  Clipboard,
  Copy,
  FilePlus2,
  Film,
  History,
  Image as ImageIcon,
  Layers,
  Loader2,
  Paperclip,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import {
  OUTPUT_CATEGORY_META,
  analyzeAndBuildIdeaLabPackage,
  composeMasterPromptFromSections,
  createDefaultIdeaLabState,
  getDynamicRequirementFields,
} from '../../services/ideaLabEngine';
import { IdeaUploadExtractorCard } from './IdeaUploadExtractorCard';
import type {
  IdeaOutputCategory,
  IdeaRequirementField,
  MasterPromptSections,
  ProductionMode,
  RefinedIdeaDraft,
} from '../../types/studio';

// Dark Modern Theme Constants
const THEME = {
  bgPrimary: 'bg-slate-950',
  bgSecondary: 'bg-slate-900/80',
  bgCard: 'bg-[#0f172a]',
  bgElevated: 'bg-[#1e293b]',
  borderPrimary: 'border-slate-800',
  borderAccent: 'border-cyan-500/50',
  textPrimary: 'text-white',
  textSecondary: 'text-slate-400',
  textMuted: 'text-slate-500',
  primary: 'bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400',
  secondary: 'bg-slate-800 hover:bg-slate-700',
  danger: 'bg-red-500/20 text-red-400 border-red-500/30',
  success: 'bg-green-500/20 text-green-400 border-green-500/30',
  accent: 'text-cyan-400',
  inputBg: 'bg-slate-900/50 border-slate-700 focus:border-cyan-500',
  buttonDefault: 'bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-medium rounded-lg px-4 py-2 transition-all shadow-lg shadow-blue-900/20',
};

const PROMPT_SECTION_META: { key: keyof MasterPromptSections; label: string }[] = [
  { key: 'mainObjective', label: 'Main Objective' },reativeContext', label: 'Creative Context' },
  { key: 'subjectDescription', label: 'Subject Description' },
  { key: 'detailedRequirements', label: 'Detailed Requirements' },
  { key: 'technicalSpecs', label: 'Technical Specifications' },
  { key: 'creativeDirection', label: 'Creative Direction' },
  { key: 'styleInstructions', label: 'Style Instructions' },
  { key: 'qualityRequirements', label: 'Quality Requirements' },
  { key: 'negativeRestrictions', label: 'Negative Instructions / Restrictions' },
  { key: 'outputExpectations', label: 'Output Expectations' },
];

export function IdeaLabWorkspace({ onNotify }: { onNotify: (msg: string) => void }) {
  const {
    project,
    engineSettings,
    saveState,
    updateIdeaLab,
    saveIdeaPromptVersion,
    restoreIdeaPromptVersion,
    saveIdeaDocument,
    syncIdeaLabToPipeline,
    setProductionMode,
  } = useStudioStore();

  const lab = useMemo(
    () => project.ideaLab ?? createDefaultIdeaLabState(project),
    [project]
  );

  const [busyMode, setBusyMode] = useState<string | null>(null);

  // Dark Modern Theme UI Enhancements
  const progressIndicatorClass = 'flex items-center justify-between min-h-[2rem] relative';
  const sectionNumber = (num: number) => (
    <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-xs transition-all ${num === 1 ? 'bg-gradient-to-br from-blue-600 to-cyan-500 text-white shadow-lg shadow-cyan-500/30' : num === lab.currentSection ? 'bg-slate-800 text-cyan-400 ring-2 ring-cyan-500/50' : 'bg-slate-900 text-slate-500'}`}>
      {num}
    </div>
  );
  const [attachmentsOpen, setAttachmentsOpen] = useState(false);
  const [structuredPromptOpen, setStructuredPromptOpen] = useState(false);
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);
  const [customReqLabel, setCustomReqLabel] = useState('');
  const [updateInstruction, setUpdateInstruction] = useState('');
  const [analysisOpen, setAnalysisOpen] = useState(false);
  const [refinedOpen, setRefinedOpen] = useState(false);
  const [requirementsOpen, setRequirementsOpen] = useState(false);

  // Ensure initial workspace structure exists in store cleanly without side effects during render
  useEffect(() => {
    if (!project.ideaLab) {
      updateIdeaLab(createDefaultIdeaLabState(project), false);
    }
  }, [project.id, project.ideaLab, updateIdeaLab]);

  const rawIdea = lab.originalIdea ?? '';
  const wordCount = useMemo(
    () => (rawIdea.trim() ? rawIdea.trim().split(/\s+/).length : 0),
    [rawIdea]
  );
  const charCount = rawIdea.length;

  const runAnalysisPipeline = async (
    mode: 'generate' | 'regenerate' | 'update',
    section?: 'analysis' | 'refined' | 'requirements' | 'prompt'
  ) => {
    if (!rawIdea.trim()) {
      onNotify('Write or paste your creative idea first.');
      return;
    }
    setBusyMode(section ? `${mode}:${section}` : mode);
    try {
      const next = await analyzeAndBuildIdeaLabPackage({
        rawIdea,
        category: lab.selectedOutputType,
        existingState: lab,
        mode,
        section,
        instruction: updateInstruction.trim() || undefined,
        project,
        engineSettings,
      });
      updateIdeaLab(next, true);
      setUpdateInstruction('');
      if (!section || section === 'analysis') setAnalysisOpen(true);
      if (!section || section === 'refined') setRefinedOpen(true);
      if (!section || section === 'requirements') setRequirementsOpen(true);
      onNotify(
        section
          ? `Regenerated ${section} section for ${lab.selectedOutputType.toUpperCase()}.`
          : mode === 'update'
            ? 'Updated affected Idea Lab sections while preserving manual edits.'
            : `Generated ${lab.selectedOutputType.toUpperCase()} Brief, Requirements & Master Prompt.`
      );
    } finally {
      setBusyMode(null);
    }
  };

  const handleCategorySwitch = (nextCat: IdeaOutputCategory) => {
    if (nextCat === lab.selectedOutputType) return;
    const nextReqs = getDynamicRequirementFields(
      nextCat,
      rawIdea,
      project,
      lab.productionRequirements
    );
    updateIdeaLab(
      {
        selectedOutputType: nextCat,
        productionRequirements: nextReqs,
      },
      true
    );
    onNotify(`Switched output focus to ${nextCat.toUpperCase()} without clearing your idea or prompt.`);
  };

  const handleNewGenerate = () => {
    // Save current non-empty draft as a preserved document first
    if (rawIdea.trim() || lab.masterPrompt.trim()) {
      const folderId =
        project.ideaAssetFolders?.find((f) => f.systemKey === 'ideas')?.id || 'fld_ideas';
      saveIdeaDocument({
        folderId,
        title: lab.refinedIdea.projectTitle || 'Previous Idea Draft',
        docType: 'idea',
        category: lab.selectedOutputType,
        content: lab.masterPrompt || rawIdea,
        payload: JSON.stringify(lab),
      });
    }
    const fresh = createDefaultIdeaLabState({
      ...project,
      originalIdea: '',
      ideaNotes: '',
      ideaLab: { ...lab, selectedOutputType: lab.selectedOutputType },
    });
    updateIdeaLab(
      {
        ...fresh,
        originalIdea: '',
        promptVersions: lab.promptVersions,
      },
      false
    );
    onNotify('Started a fresh Idea Lab draft (previous draft archived in Project Assets).');
  };

  const handleSaveAll = () => {
    const ver = saveIdeaPromptVersion('Manual Save');
    const folderKey =
      lab.selectedOutputType === 'video'
        ? 'video_prompts'
        : lab.selectedOutputType === 'image'
          ? 'image_prompts'
          : 'audio_prompts';
    const folderId =
      project.ideaAssetFolders?.find((f) => f.systemKey === folderKey)?.id || 'fld_master_prompts';
    saveIdeaDocument({
      id: lab.activeDocumentId || undefined,
      folderId,
      title: `${lab.refinedIdea.projectTitle || project.title} (${lab.selectedOutputType.toUpperCase()} ${ver.versionLabel})`,
      docType: 'master_prompt',
      category: lab.selectedOutputType,
      content: lab.masterPrompt,
      payload: JSON.stringify(lab),
    });
    syncIdeaLabToPipeline();
    onNotify(`Saved ${ver.versionLabel}, Project Asset doc, and flagged downstream sync.`);
  };

  const handlePasteClipboard = async () => {
    try {
      const clip = await navigator.clipboard.readText();
      if (clip) {
        updateIdeaLab({ originalIdea: rawIdea ? `${rawIdea}\n${clip}` : clip });
        onNotify('Pasted clipboard text into Idea Input.');
      }
    } catch {
      onNotify('Clipboard access blocked — press Ctrl+V directly inside the editor.');
    }
  };

  const updateRefinedField = (key: keyof RefinedIdeaDraft, value: string) => {
    updateIdeaLab({
      refinedIdea: { ...lab.refinedIdea, [key]: value },
    });
  };

  const updateReqField = (id: string, value: string) => {
    updateIdeaLab({
      productionRequirements: lab.productionRequirements.map((r) =>
        r.id === id ? { ...r, value, aiSuggested: false, provenance: 'user_provided' } : r
      ),
    });
  };

  const addCustomRequirement = () => {
    const label = customReqLabel.trim();
    if (!label) return;
    const item: IdeaRequirementField = {
      id: `req_${Math.random().toString(36).slice(2, 8)}`,
      key: label.toLowerCase().replace(/[^a-z0-9]+/g, '_'),
      label,
      value: '',
      category: lab.selectedOutputType,
      aiSuggested: false,
      provenance: 'user_provided',
    };
    updateIdeaLab({
      productionRequirements: [...lab.productionRequirements, item],
    });
    setCustomReqLabel('');
  };

  const removeReqField = (id: string) => {
    updateIdeaLab({
      productionRequirements: lab.productionRequirements.filter((r) => r.id !== id),
    });
  };

  const updatePromptSection = (key: keyof MasterPromptSections, value: string) => {
    const nextSections = { ...lab.masterPromptSections, [key]: value };
    updateIdeaLab({
      masterPromptSections: nextSections,
      masterPrompt: composeMasterPromptFromSections(
        nextSections,
        lab.selectedOutputType,
        lab.refinedIdea.projectTitle
      ),
    });
  };

  return (
    <div className="flex flex-col h-full min-h-0">
      {/* DARK MODERN ACTION TOOLBAR */}
      <div className="px-4 py-2 border-b border-cyan-500/10 bg-${THEME.panel}/80 flex flex-wrap items-center justify-between gap-2 shrink-0 relative overflow-hidden">
        {/* Background gradient accent */}
        <div className="absolute left-0 top-0 bottom-0 w-1 bg-gradient-to-b from-cyan-500/50 to-blue-600/30"></div>
        
        <div className="flex flex-wrap items-center gap-1.5 z-10">
          <button
            type="button"
            onClick={handleNewGenerate}
            className={`${THEME.buttonDefault} inline-flex items-center gap-1.5 cursor-pointer hover:scale-[1.02] active:scale-[0.98]`}
          >
            <FilePlus2 className="w-4 h-4" />
            <span>New Generate</span>
          </button>
          <button
            type="button"
            onClick={() => void runAnalysisPipeline('regenerate')}
            disabled={Boolean(busyMode)}
            className={`${THEME.secondary} text-cyan-100 inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98]`}
          >
            {busyMode === 'regenerate' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-cyan-400" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5 text-cyan-400 shadow-sm shadow-cyan-500/20" />
            )}
            <span>Regenerate</span>
          </button>
          <button
            type="button"
            onClick={() => void runAnalysisPipeline('update')}
            disabled={Boolean(busyMode)}
            className={`${THEME.secondary} text-amber-200 inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed hover:scale-[1.02] active:scale-[0.98]`}
          >
            {busyMode === 'update' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
            ) : (
              <Wand2 className="w-3.5 h-3.5 text-amber-400 shadow-sm shadow-amber-500/20" />
            )}
            <span>Update</span>
          </button>
          <button
            type="button"
            onClick={handleSaveAll}
            className={`${THEME.secondary} border-green-500/30 text-emerald-300 hover:text-emerald-200 inline-flex items-center gap-1.5 cursor-pointer`}
          >
            <Save className="w-3.5 h-3.5" />
            <span>Save</span>
          </button>

          <div className="relative">
            <button
              type="button"
              onClick={() => setResetConfirmOpen((v) => !v)}
              className={`${THEME.secondary} border-rose-500/30 text-zinc-300 hover:text-rose-400 inline-flex items-center gap-1 cursor-pointer`}
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>
            {resetConfirmOpen && (
              <div className="absolute left-0 top-9 z-40 w-64 p-3 rounded-lg bg-${THEME.panel} border ${THEME.divider} shadow-2xl space-y-2 text-[11px]">
                <div className="font-semibold text-white">Clear unsaved editing draft?</div>
                <p className="text-zinc-400">
                  Saved Project Assets &amp; Prompt Versions remain untouched.
                </p>
                <div className="flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => setResetConfirmOpen(false)}
                    className="h-6 px-2 rounded bg-white/10 text-zinc-200 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      updateIdeaLab(createDefaultIdeaLabState({ ...project, originalIdea: '', ideaNotes: '' }), false);
                      setResetConfirmOpen(false);
                      onNotify('Cleared active Idea Lab draft (saved assets intact).');
                    }}
                    className="h-6 px-2.5 rounded bg-rose-600 text-white font-semibold cursor-pointer"
                  >
                    Confirm Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={project.productionMode || 'ai'}
            onChange={(e) => {
              const mode = e.target.value as ProductionMode;
              setProductionMode(mode);
              onNotify(`Switched project to ${mode.toUpperCase()} Production Mode.`);
            }}
            title="Project Production Mode (AI-only mode never blocks on live-action paperwork)"
            className="h-7 px-2 rounded-md bg-${THEME.panel} border ${THEME.divider} text-[10.5px] font-medium text-zinc-200 focus:outline-ring-${THEME.cyan}"
          >
            <option value="ai">AI Mode</option>
            <option value="live-action">Live-Action</option>
            <option value="hybrid">Hybrid Mode</option>
          </select>
          <span
            className={`text-[10.5px] font-mono inline-flex items-center gap-1 ${
              saveState === 'error' ? 'text-rose-300' : 'text-emerald-300'
            }`}
          >
            <CheckCircle2 className="w-3 h-3" />
            {saveState === 'saving' ? 'Autosaving...' : 'Autosaved'}
          </span>
          <button
            type="button"
            onClick={() => {
              syncIdeaLabToPipeline();
              onNotify('Synced Idea Lab requirements & flagged downstream modules for review.');
            }}
            className={`${THEME.syncButton} hover:scale-[1.02] active:scale-[0.98] shadow-md shadow-blue-500/10`}
          >
            <Layers className="w-3.5 h-3.5 text-cyan-300" />
            <span>Sync to Pipeline</span>
          </button>
        </div>
      </div>

      {/* SCROLLABLE CENTRAL 6-SECTION WORKSPACE */}
      <div className="flex-1 overflow-y-auto p-4 lg:p-6 space-y-6 custom-scrollbar">
        <div className="max-w-5xl mx-auto space-y-6">
          {/* SECTION 1 — IDEA INPUT */}
          <section className={`${THEME.sectionCard} rounded-xl p-4 lg:p-5 space-y-3`}>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[16px] font-bold text-white tracking-tight">
                  What&apos;s Your Creative Idea?
                </h2>
                <p className="text-[11.5px] text-zinc-400 mt-0.5">
                  Describe your idea naturally. The AI will understand, organize, and transform it into a complete production-ready creative brief.
                </p>
              </div>
              <span className={`${THEME.badge} border-white/10 text-cyan-400 font-mono`}>
                TEXT-ONLY PLANNING WORKSPACE
              </span>
            </div>

            <textarea
              rows={5}
              value={rawIdea}
              onChange={(e) => updateIdeaLab({ originalIdea: e.target.value })}
              placeholder='Example: "I want to make a cinematic short video about a lonely astronaut who discovers an unknown signal on Mars."'
              className={`${THEME.inputField} rounded-lg resize-y focus:border-cyan-400/60 focus:ring-[#22D3EE]/20`}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                <span className={`${THEME.badge} border-cyan-500/30 text-cyan-300 font-mono`}>
                  {wordCount} words · {charCount} chars
                </span>
                <button
                  type="button"
                  onClick={() => void handlePasteClipboard()}
                  className={`${THEME.buttonSecondary} hover:bg-cyan-500/10 border-cyan-500/30`}
                >
                  <Clipboard className="w-3 h-3" />
                  <span>Paste</span>
                </button>
                <button
                  type="button"
                  onClick={() => updateIdeaLab({ originalIdea: '' })}
                  disabled={!rawIdea}
                  className={`h-7 px-2.5 rounded border bg-white/[0.04] hover:bg-rose-500/10 text-zinc-300 disabled:opacity-40 inline-flex items-center gap-1 cursor-pointer ${THEME.buttonReset}`}\n                >
                  <Trash2 className="w-3 h-3" />
                  <span>Clear</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAttachmentsOpen((v) => !v)}
                  className={`h-7 px-2.5 rounded border ${THEME.divider} inline-flex items-center gap-1 cursor-pointer ${
                    attachmentsOpen
                      ? 'bg-[#F04B5B]/15 border-cyan-400/45 text-white'
                      : `${THEME.panel} hover:border-cyan-400/30`
                  }`}
                >
                  <Paperclip className="w-3 h-3 text-cyan-400" />
                  <span>Reference Attachment</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <input
                  value={updateInstruction}
                  onChange={(e) => setUpdateInstruction(e.target.value)}
                  placeholder="Optional instruction (e.g. noir tone, 45s)..."
                  className={`${THEME.inputField} focus:ring-[#22D3EE]/20 rounded-lg border focus:border-cyan-400/60`}
                />
                <button
                  type="button"
                  onClick={() => void runAnalysisPipeline('generate')}
                  disabled={Boolean(busyMode)}
                  className="h-8 px-4 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-semibold text-white inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
                >
                  {busyMode === 'generate' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Sparkles className="w-3.5 h-3.5" />
                  )}
                  <span>Generate Brief &amp; Prompt</span>
                </button>
              </div>
            </div>

            {attachmentsOpen && (
              <div className="pt-2 border-t border-white/[0.07]">
                <IdeaUploadExtractorCard rawIdeaText={rawIdea} onNotify={onNotify} />
              </div>
            )}
          </section>

          {/* SECTION 2 — CREATIVE OUTPUT SELECTOR */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-[11px] font-mono uppercase tracking-wider text-zinc-400">
                Section 2 · Creative Output Category (Text Prompt Target)
              </h3>
              <span className="text-[10.5px] text-zinc-500">
                Switching category updates requirement fields without erasing your idea
              </span>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {(
                [
                  { id: 'video', Icon: Film },
                  { id: 'image', Icon: ImageIcon },
                  { id: 'audio', Icon: AudioLines },
                ] as { id: IdeaOutputCategory; Icon: typeof Film }[]
              ).map(({ id, Icon }) => {
                const active = lab.selectedOutputType === id;
                const meta = OUTPUT_CATEGORY_META[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleCategorySwitch(id)}
                    className={`p-3.5 rounded-xl border text-left transition-all cursor-pointer space-y-1.5 ${THEME.sectionCard} hover:shadow-lg ${
                      active
                        ? 'bg-gradient-to-br from-cyan-900/20 to-blue-950/20 border-cyan-400/50 text-white'
                        : 'bg-zinc-900/30 border-zinc-800/50 text-zinc-300 hover:border-cyan-700/40 hover:bg-zinc-800/40'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2 font-bold text-[13px]">
                        <Icon className={`w-4 h-4 transition-all ${active ? 'text-cyan-300 drop-shadow-[0_0_6px_rgba(34,211,238,0.7)]' : 'text-zinc-500 group-hover:text-cyan-400/70'}`} />
                        <span className={active ? 'text-white' : 'text-zinc-300'}>{meta.label}</span>
                      </div>
                      <span
                        className={`text-[9.5px] font-mono px-1.5 py-0.5 rounded ${
                          active ? 'bg-cyan-600/80 text-white border border-cyan-400/30 shadow-[0_0_8px_rgba(34,211,238,0.4)]' : 'bg-zinc-800/50 text-zinc-500 border border-white/5'
                        }`}
                      >
                        {active ? 'ACTIVE' : 'SELECT'}
                      </span>
                    </div>
                    <p className="text-[11px] text-zinc-400 leading-snug">{meta.shortDesc}</p>
                  </button>
                );
              })}
            </div>
          </section>

          {/* SECTION 3 — AI IDEA ANALYSIS (Collapsible) */}
          <section className="rounded-xl bg-${THEME.sectionCard} border ${THEME.divider} overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setAnalysisOpen((v) => !v)}
                className="flex items-center gap-2 text-left cursor-pointer min-w-0 flex-1 bg-zinc-900/50 hover:bg-zinc-800/50 border border-zinc-800/50 rounded-lg px-2 py-1.5"
              >
                <ChevronDown
                  className={`w-4 h-4 text-zinc-400 transition-transform shrink-0 ${
                    analysisOpen ? '' : '-rotate-90'
                  }`}
                />
                <AlertCircle className="w-4 h-4 text-cyan-300 shrink-0" />
                <h3 className="text-[12.5px] font-semibold text-white truncate">
                  AI Idea Analysis &amp; Original Preservation
                </h3>
                {lab.analysis && (
                  <span className="hidden sm:inline text-[10px] font-mono px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-cyan-300">
                    {lab.analysis.languageDetected}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => void runAnalysisPipeline('regenerate', 'analysis')}
                disabled={Boolean(busyMode)}
                className={`h-6 px-2.5 rounded border inline-flex items-center gap-1 cursor-pointer shrink-0 ${
                  busyMode 
                    ? 'bg-white/[0.04] opacity-60 text-zinc-400' 
                    : `${THEME.buttonSecondary} hover:bg-cyan-500/10`}
                }`}\n              >
                <RefreshCw className="w-3 h-3" />
                <span>Re-analyze</span>
              </button>
            </div>

            {analysisOpen && (
              <div className="px-4 pb-4 pt-1 border-t border-white/[0.06] grid grid-cols-1 lg:grid-cols-2 gap-3 text-[11px]">
              <div className="p-3 rounded-lg ${THEME.sectionCard} space-y-1">
                <div className="text-[10px] font-mono uppercase text-zinc-500">
                  Original User Idea (Preserved Verbatim)
                </div>
                <p className="text-zinc-200 whitespace-pre-wrap leading-relaxed">
                  {lab.originalIdea || 'No original idea entered yet.'}
                </p>
              </div>

              <div className="p-3 rounded-lg ${THEME.sectionCard} space-y-1.5 bg-gradient-to-br from-cyan-900/10 to-blue-950/10">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-mono uppercase text-zinc-500">
                    Intent &amp; Clarity Diagnostics
                  </span>
                  {lab.analysis && (
                    <span className="text-[10px] font-mono text-cyan-300">
                      {lab.analysis.languageDetected} · {lab.analysis.intendedCategory.toUpperCase()}
                    </span>
                  )}
                </div>
                {lab.analysis ? (
                  <div className="space-y-1 text-zinc-300">
                    <p>
                      <strong className="text-white">Objective:</strong> {lab.analysis.creativeObjective}
                    </p>
                    <p>
                      <strong className="text-emerald-300">Explicit:</strong>{' '}
                      {lab.analysis.explicitRequirements.join(' · ')}
                    </p>
                    <p>
                      <strong className="text-amber-300">Missing / Clarified:</strong>{' '}
                      {lab.analysis.missingInformation.join(' · ')}
                    </p>
                  </div>
                ) : (
                  <p className="text-zinc-500">
                    Click Generate Brief &amp; Prompt to run full requirement &amp; ambiguity analysis.
                  </p>
                )}
              </div>
            </div>
            )}
          </section>

          {/* SECTION 4 — REFINED CREATIVE IDEA (Collapsible) */}
          <section className="rounded-xl bg-${THEME.sectionCard} border ${THEME.divider} overflow-hidden">
            <div className="px-4 py-3 flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setRefinedOpen((v) => !v)}
                className="flex items-center gap-2 text-left cursor-pointer min-w-0 flex-1"
              >
                <ChevronDown
                  className={`w-4 h-4 text-zinc-400 transition-transform shrink-0 ${
                    refinedOpen ? '' : '-rotate-90'
                  }`}
                />
                <h3 className="text-[12.5px] font-semibold text-white truncate">
                  Refined Creative Concept &amp; Brief
                </h3>
                <span className="hidden sm:inline text-[10px] font-mono text-zinc-400 truncate max-w-[200px]">
                  {lab.refinedIdea.projectTitle}
                </span>
              </button>
              <button
                type="button"
                onClick={() => void runAnalysisPipeline('regenerate', 'refined')}
                disabled={Boolean(busyMode)}
                className="h-6 px-2.5 rounded bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[10.5px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Regenerate Concept</span>
              </button>
            </div>

            {refinedOpen && (
              <div className="px-4 pb-4 pt-2 border-t border-white/[0.06] space-y-3 text-[11px]">
                {/* Side-by-Side Original vs Refined Compare + Accept / Reject */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5 p-2.5 rounded-lg ${THEME.sectionCard} border ${THEME.divider}">
                  <div className="space-y-1">
                    <div className="text-[10px] font-mono uppercase text-zinc-400">
                      Original Idea (Preserved Read-Only)
                    </div>
                    <p className="text-zinc-300 text-[11px] leading-relaxed whitespace-pre-wrap max-h-24 overflow-y-auto">
                      {lab.originalIdea?.trim() || 'No original idea entered yet.'}
                    </p>
                  </div>
                  <div className="space-y-1 border-t lg:border-t-0 lg:border-l border-white/[0.08] pt-2 lg:pt-0 lg:pl-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[10px] font-mono uppercase text-emerald-300">
                        Active Refined Concept
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => {
                            saveIdeaPromptVersion('Accepted Refined Concept');
                            syncIdeaLabToPipeline();
                            onNotify('Accepted refined concept & synced to project pipeline.');
                          }}
                          className="h-6 px-2 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-emerald-200 text-[10px] font-medium cursor-pointer"
                        >
                          Accept &amp; Sync
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!lab.originalIdea.trim()) {
                              onNotify('Original idea is empty.');
                              return;
                            }
                            saveIdeaPromptVersion('Before Reject Refined');
                            updateIdeaLab({
                              refinedIdea: {
                                ...lab.refinedIdea,
                                creativeConcept: lab.originalIdea.trim(),
                                storyOrSubject: lab.originalIdea.trim(),
                              },
                            });
                            onNotify('Reverted refined concept to preserved original idea (snapshot saved).');
                          }}
                          className="h-6 px-2 rounded bg-rose-500/15 hover:bg-rose-500/30 border border-rose-500/35 text-rose-200 text-[10px] font-medium cursor-pointer"
                        >
                          Reject &amp; Keep Original
                        </button>
                      </div>
                    </div>
                    <p className="text-zinc-100 text-[11px] leading-relaxed whitespace-pre-wrap max-h-24 overflow-y-auto">
                      {lab.refinedIdea.creativeConcept?.trim() || lab.refinedIdea.storyOrSubject?.trim() || 'Click Generate Brief & Prompt to synthesize.'}
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {(
                [
                  { key: 'projectTitle', label: 'Project Title', rows: 1 },
                  { key: 'targetAudience', label: 'Target Audience', rows: 1 },
                  { key: 'style', label: 'Style', rows: 1 },
                  { key: 'creativeConcept', label: 'Creative Concept', rows: 2 },
                  { key: 'mainObjective', label: 'Main Objective', rows: 2 },
                  { key: 'moodAndAtmosphere', label: 'Mood & Atmosphere', rows: 2 },
                  { key: 'storyOrSubject', label: 'Story / Subject', rows: 3 },
                  { key: 'creativeDirection', label: 'Creative Direction', rows: 3 },
                  { key: 'importantRequirements', label: 'Important Requirements', rows: 3 },
                ] as { key: keyof RefinedIdeaDraft; label: string; rows: number }[]
              ).map((f) => (
                <div key={f.key} className="space-y-1">
                  <label className="text-[10px] font-mono uppercase text-zinc-400">{f.label}</label>
                  <textarea
                    rows={f.rows}
                    value={lab.refinedIdea[f.key]}
                    onChange={(e) => updateRefinedField(f.key, e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-md bg-${THEME.panel} border ${THEME.divider} focus:border-${THEME.cyan} text-[11.5px] text-zinc-100 resize-none focus:outline-ring-${THEME.cyan}"
                  />
                </div>
              ))}
                </div>
              </div>
            )}
          </section>

          {/* SECTION 5 — COMPLETE PRODUCTION REQUIREMENTS (Collapsible) */}
          <section className="rounded-xl ${THEME.sectionCard} border ${THEME.divider} overflow-hidden">
            <div className="px-4 py-3 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => setRequirementsOpen((v) => !v)}
                className="flex items-center gap-2 text-left cursor-pointer min-w-0 flex-1"
              >
                <ChevronDown
                  className={`w-4 h-4 text-zinc-400 transition-transform shrink-0 ${
                    requirementsOpen ? '' : '-rotate-90'
                  }`}
                />
                <h3 className="text-[12.5px] font-semibold text-white truncate">
                  Dynamic {lab.selectedOutputType.toUpperCase()} Production Requirements
                </h3>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white/[0.05] border border-white/10 text-zinc-300 shrink-0">
                  {lab.productionRequirements.filter((r) => r.category === lab.selectedOutputType).length} fields
                </span>
              </button>
              <div className="flex items-center gap-1.5">
                {requirementsOpen && (
                  <>
                    <input
                      value={customReqLabel}
                      onChange={(e) => setCustomReqLabel(e.target.value)}
                      placeholder="Add requirement field..."
                      className="h-7 px-2.5 rounded bg-${THEME.panel} border ${THEME.divider} text-[10.5px] text-white w-36 focus:outline-none focus:border-cyan-400"
                    />
                    <button
                      type="button"
                      onClick={addCustomRequirement}
                      className="h-7 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10.5px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-[#F04B5B]" />
                      <span>Add</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  onClick={() => void runAnalysisPipeline('regenerate', 'requirements')}
                  disabled={Boolean(busyMode)}
                  className="h-7 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10.5px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Regenerate</span>
                </button>
              </div>
            </div>

            {requirementsOpen && (
              <div className="px-4 pb-4 pt-2 border-t border-white/[0.06] grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {lab.productionRequirements
                .filter((r) => r.category === lab.selectedOutputType)
                .map((req) => (
                  <div
                    key={req.id}
                    className="p-2.5 rounded-lg bg-${THEME.panel} border ${THEME.divider} space-y-1"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[10px] font-mono uppercase text-zinc-400 truncate">
                        {req.label}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[8.5px] font-mono px-1 rounded bg-white/[0.04] text-zinc-500">
                          {req.provenance || (req.aiSuggested ? 'ai_suggested' : 'user_provided')}
                        </span>
                        <button
                          type="button"
                          onClick={() => removeReqField(req.id)}
                          title="Remove requirement field"
                          className="text-zinc-600 hover:text-rose-400 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <input
                      value={req.value}
                      onChange={(e) => updateReqField(req.id, e.target.value)}
                      placeholder={`Specify ${req.label.toLowerCase()}...`}
                      className="w-full h-7 px-2 rounded bg-${THEME.panel} border ${THEME.divider} focus:border-${THEME.cyan} text-[11px] text-zinc-100 focus:outline-ring-${THEME.cyan}"
                    />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* SECTION 6 — MASTER PROMPT EDITOR */}
          <section className="p-4 rounded-xl ${THEME.sectionCard} border ${THEME.divider} space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-[13px] font-bold text-white">
                  Section 6 · Production Master Prompt Editor ({lab.selectedOutputType.toUpperCase()})
                </h3>
                <p className="text-[10.5px] text-zinc-400">
                  Structured prompt ready for downstream Cast, Storyboard, Image, Video, and Audio workflows.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setStructuredPromptOpen((v) => !v)}
                  className="h-7 px-2.5 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10.5px] text-zinc-200 cursor-pointer"
                >
                  {structuredPromptOpen ? 'Hide 10 Sub-Sections' : 'Edit 10 Sub-Sections'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard?.writeText(lab.masterPrompt).catch(() => {});
                    setCopiedPrompt(true);
                    window.setTimeout(() => setCopiedPrompt(false), 1800);
                  }}
                  className="h-7 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10.5px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedPrompt ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                  <span>{copiedPrompt ? 'Copied' : 'Copy Prompt'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const ver = saveIdeaPromptVersion('Prompt Snapshot');
                    onNotify(`Saved Master Prompt ${ver.versionLabel}.`);
                  }}
                  className="h-7 px-2.5 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[10.5px] text-emerald-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <BookmarkPlus className="w-3 h-3" />
                  <span>Save Version</span>
                </button>
                <button
                  type="button"
                  onClick={() => void runAnalysisPipeline('regenerate', 'prompt')}
                  disabled={Boolean(busyMode)}
                  className="h-7 px-2.5 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[10.5px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Regenerate Prompt</span>
                </button>
              </div>
            </div>

            {structuredPromptOpen && (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5 p-3 rounded-lg ${THEME.sectionCard} border ${THEME.divider}">
                {PROMPT_SECTION_META.map((sec) => (
                  <div key={sec.key} className="space-y-1">
                    <label className="text-[10px] font-mono uppercase text-zinc-400">
                      {sec.label}
                    </label>
                    <textarea
                      rows={2}
                      value={lab.masterPromptSections[sec.key]}
                      onChange={(e) => updatePromptSection(sec.key, e.target.value)}
                      className="w-full px-2 py-1.5 rounded bg-${THEME.panel} border ${THEME.divider} focus:border-${THEME.cyan} text-[11px] text-zinc-100 resize-none focus:outline-ring-${THEME.cyan}"
                    />
                  </div>
                ))}
              </div>
            )}

            <textarea
              rows={9}
              value={lab.masterPrompt}
              onChange={(e) => updateIdeaLab({ masterPrompt: e.target.value })}
              className="w-full p-3.5 rounded-lg ${THEME.sectionCard} border ${THEME.divider} focus:border-${THEME.cyan} font-mono text-[11.5px] text-zinc-100 leading-relaxed resize-y focus:outline-ring-${THEME.cyan}"
            />

            {/* Prompt Version History */}
            {(lab.promptVersions ?? []).length > 0 && (
              <div className="pt-2 border-t border-white/[0.07] flex items-center gap-2 overflow-x-auto">
                <span className="text-[10px] font-mono uppercase text-zinc-400 inline-flex items-center gap-1 shrink-0">
                  <History className="w-3 h-3 text-cyan-300" />
                  Prompt Versions ({lab.promptVersions.length}):
                </span>
                {lab.promptVersions.slice(0, 10).map((ver) => (
                  <button
                    key={ver.id}
                    type="button"
                    onClick={() => {
                      restoreIdeaPromptVersion(ver.id);
                      onNotify(`Restored ${ver.versionLabel} (auto-backup created).`);
                    }}
                    title={`${ver.category.toUpperCase()} · ${ver.note || ver.title} (${new Date(ver.createdAt).toLocaleTimeString()})`}
                    className="h-6 px-2 rounded bg-${THEME.panel} hover:bg-zinc-800/80 hover:border-cyan-400/35 border ${THEME.divider} text-[10px] font-mono text-zinc-200 shrink-0 cursor-pointer"
                  >
                    Restore {ver.versionLabel} · {ver.category.toUpperCase()}
                  </button>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
