import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import IdeaSettingsControlBar from '../controls/settings/IdeaSettingsControlBar';
import MasterPromptSection from './sections/MasterPromptSection';
import RawIdeaFields from './fields/RawIdeaFields';
import ProductionRequirementsFields from './fields/ProductionRequirementsFields';
import ProjectMetaEditor from './editors/ProjectMetaEditor';
import ProjectDetailsEditor from './editors/ProjectDetailsEditor';
import IdeaLabStatusBar from '../idea/IdeaLabStatusbar';
import { MasterPromptSections, MasterPromptSectionKey } from '../../types/MasterPrompt';
import { useIdeaLab } from './hooks/useIdeaLabContext';
import { useSessionStorage } from '../../hooks/useSessionStorage';

const PROMPT_SECTION_META: { key: keyof MasterPromptSections; label: string }[] = [
  { key: 'mainObjective', label: 'Main Objective' },
  { key: 'creativeContext', label: 'Creative Context' },
  { key: 'subjectMatter', label: 'Subject Matter' },
  { key: 'toneVoice', label: 'Tone & Voice' },
  { key: 'constraints', label: 'Constraints' },
  { key: 'specifications', label: 'Specifications' },
];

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

type IdeaOutputCategory = 'novel' | 'poetry' | 'gamebook' | 'interactive-fiction';

type IdeaLabState = {
  selectedOutputType: IdeaOutputCategory;
  productionRequirements: Record<string, string>;
};

const INITIAL_LAB_STATE: Partial<IdeaLabState> = {
  selectedOutputType: 'novel',
  productionRequirements: {},
};

export default function IdeaLabWorkspace() {
  const { lab, updateIdeaLab } = useIdeaLab();
  const [rawIdea, setRawIdea] = useState(() => ({
    objective: '',
    context: '',
    subject: '',
    tone: '',
    constraints: '',
    specifications: '',
  }));

  const [activeSectionId, setActiveSectionId] = useSessionStorage(
    'ideaLabActiveSection',
    'mainObjective'
  );
  const [analysisOpen, setAnalysisOpen] = useState(true);
  const [refinedOpen, setRefinedOpen] = useState(false);
  const [requirementsOpen, setRequirementsOpen] = useState(false);

  // Debounced state for sync button updates
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (debounceTimerRef.current) {
      clearTimeout(debounceTimerRef.current);
    }
    debounceTimerRef.current = setTimeout(() => {
      const next: IdeaLabState = {
        ...lab,
        selectedOutputType: rawIdea.category as IdeaOutputCategory,
      };
      updateIdeaLab(next, true);
      setUpdateInstruction('');
    }, 100);

    return () => {
      if (debounceTimerRef.current) {
        clearTimeout(debounceTimerRef.current);
      }
    };
  }, [lab, rawIdea.category, updateIdeaLab]);

  const updateRawIdea = useCallback(
    (updates: Partial<typeof rawIdea>) => setRawIdea((prev) => ({ ...prev, ...updates })),
    []
  );

  const getDynamicRequirementFields = (category: IdeaOutputCategory) => {
    const baseFields = [
      { key: 'format', label: 'Format' },
      { key: 'length', label: 'Length' },
      { key: 'genre', label: 'Genre' },
      { key: 'era', label: 'Era/Setting' },
      { key: 'targetAudience', label: 'Target Audience' },
      { key: 'styleNotes', label: 'Style Notes' },
    ];

    if (category === 'poetry') {
      return baseFields.slice(1); // Remove format, adjust for poetry
    } else if (category === 'gamebook') {
      return [
        ...baseFields.slice(0, 5),
        { key: 'gameplayMechanics', label: 'Gameplay Mechanics' },
        { key: 'platform', label: 'Target Platform' },
        { key: 'difficultyLevel', label: 'Difficulty Level' },
      ];
    }

    return baseFields;
  };

  const onNotify = (message?: string) => {
    if (typeof updateInstruction === 'function') {
      updateInstruction(message);
    }
  };

  const handleSectionToggle = useCallback(
    (section: MasterPromptSectionKey | null, open?: boolean) => {
      setAnalysisOpen((prev) => (section === 'analysis' ? open : prev));
      setRefinedOpen((prev) => (section === 'refined' ? open : prev));
      setRequirementsOpen((prev) => (section === 'requirements' ? open : prev));
    },
    [updateInstruction]
  );

  const getSectionById = useCallback(
    (id: string) => {
      return PROMPT_SECTION_META.find((s) => s.key === (id as MasterPromptSectionKey)) || null;
    },
    []
  );

  // Group meta fields by section key for the dropdown menu
  const groupedMetaFields = useMemo(() => {
    const groups: Record<string, typeof PROMPT_SECTION_META[0]>[] = [];
    if (rawIdea.objective)
      groups['mainObjective'] = { key: 'mainObjective', label: 'Main Objective' };
    if (rawIdea.context) groups['creativeContext'] = { key: 'creativeContext', label: 'Creative Context' };
    if (rawIdea.subject) groups['subjectMatter'] = { key: 'subjectMatter', label: 'Subject Matter' };
    if (rawIdea.tone) groups['toneVoice'] = { key: 'toneVoice', label: 'Tone & Voice' };
    if (rawIdea.constraints) groups['constraints'] = { key: 'constraints', label: 'Constraints' };
    if (rawIdea.specifications) groups['specifications'] = { key: 'specifications', label: 'Specifications' };
    return Object.values(groups);
  }, [rawIdea]);

  const getUpdateInstruction = useCallback(
    (message?: string): React.ReactNode => {
      if (updateInstruction === message || !message) {
        return (
          <div className="text-[11px] text-cyan-400">
            {message || 'Synced with Idea Settings.'}
            <button
              type="button"
              onClick={() => onNotify('')}
              className="text-cyan-400/60 hover:text-cyan-400 ml-1 inline-flex items-center gap-0.5"
            >
              dismiss
            </button>
          </div>
        );
      }
      return null;
    },
    [updateInstruction, onNotify]
  );

  const handleRegenerate = async () => {
    if (!lab.selectedOutputType) return;

    setBusyMode('analyzing');
    try {
      // Simulate regeneration
      await new Promise((resolve) => setTimeout(resolve, 800));

      const selectedReqs = getDynamicRequirementFields(lab.selectedOutputType);
      const next: IdeaLabState = {
        ...lab,
        productionRequirements: selectedReqs.reduce(
          (acc, field) => ({ ...acc, [field.key]: acc[field.key] || '' }),
          {}
        ),
      };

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
        ...lab,
        selectedOutputType: nextCat,
        productionRequirements: nextReqs.reduce((acc, field) => ({ ...acc, [field.key]: '' }), {}),
      },
      true
    );
  };

  const handleMetaFieldChange = (key: keyof typeof rawIdea, value: string) => {
    setRawIdea((prev) => {
      const next = { ...prev, [key]: value };
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = setTimeout(() => {
        updateIdeaLab({ ...lab, [key as keyof typeof lab]: value }, true);
      }, 500);
      return next;
    });
  };

  const getRequiredField = useCallback(
    (category: IdeaOutputCategory) =>
      PROMPT_SECTION_META.find((s) => {
        switch (category) {
          case 'poetry':
            return s.key === 'creativeContext';
          case 'gamebook':
            return s.key === 'subjectMatter';
          default:
            return s.key === 'mainObjective';
        }
      }),
    []
  );

  const requiredSection = getRequiredField(lab.selectedOutputType);
  const requiredLabel = useMemo(
    () => PROMPT_SECTION_META.find((s) => s.key === requiredSection)?.label,
    [requiredSection]
  );

  const handleSettingsChange = (next: Partial<typeof lab>) => updateIdeaLab({ ...lab, ...next });

  // Build section data for rendering
  const [project, engineSettings, rawReqs, reqs] = useMemo(
    () => ({}, {}, [], []),
    []
  );

  const syncButton = (
    <button
      type="button"
      className={`${THEME.buttonDefault} inline-flex items-center gap-1.5 cursor-pointer hover:scale-[1.02] active:scale-[0.98]`}
      onClick={handleRegenerate}
      disabled={!lab.selectedOutputType || !!busyMode}
    >
      {busyMode ? (
        <span className="flex items-center gap-1.5">
          <span className="relative flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-cyan-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-cyan-500"></span>
          </span>
          Analyzing...
        </span>
      ) : (
        <>
          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.581 6.642V4h15.837M19.294 17a8.001 8.001 0 01-15.07 1.808l-.063.07v2.586" />
          </svg>
          Sync {lab.selectedOutputType.toUpperCase()} Data
        </>
      )}
    </button>
  );

  return (
    <div className={`h-full flex flex-col p-4 ${THEME.bgPrimary}`}>
      <div className="px-4 py-2 border-b border-cyan-500/10 bg-slate-900/80 flex flex-wrap items-center justify-between gap-2 shrink-0 relative overflow-hidden">
        <h2 className="flex items-center gap-2.5 font-semibold text-zinc-200 text-[14px] shrink">
          <svg className="w-4 h-4 flex-none text-cyan-400" viewBox="0 0 24 24" fill="currentColor">
            <path d="M12 2L1 21h22L12 2zm0 4.59L18.36 19H5.64L12 6.59zM11 10v7m2-7v7m-6 0l3 3 3-3" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" fill="none"/>
          </svg>
          Idea Lab • {rawIdea.category}
        </h2>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg bg-slate-800 p-1 border border-slate-700">
            {['novel', 'poetry', 'gamebook', 'interactive-fiction'].map((cat) => (
              <button
                key={cat}
                type="button"
                className={`h-7 px-2.5 rounded border ${THEME.divider} inline-flex items-center gap-1 cursor-pointer ${
                  lab.selectedOutputType === cat
                    ? 'bg-cyan-900/30 text-cyan-400 border-cyan-500/40'
                    : 'text-zinc-400 hover:bg-slate-700/50 hover:text-zinc-200'
                }`}
                onClick={() => handleCategorySwitch(cat as IdeaOutputCategory)}
              >
                <span className="capitalize">{cat.replace('-', ' ')}</span>
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto pr-1 relative">
        {activeSectionId && (
          <div className="relative z-50">
            <MasterPromptSection
              meta={getSectionById(activeSectionId)}
              fields={PROMPT_SECTION_META.find((s) => s.key === activeSectionId)?.key}
              onChange={(value) => handleMetaFieldChange(activeSectionId as keyof typeof rawIdea, value)}
              initial={rawIdea[activeSectionId as keyof typeof rawIdea]}
            />

            {!analysisOpen && (
              <button
                type="button"
                onClick={() => handleSectionToggle('analysis', true)}
                className="absolute left-0 top-9 z-40 w-64 p-3 rounded-lg bg-slate-950 border border-slate-800 shadow-2xl space-y-2 text-[11px] flex flex-col justify-center"
              >
                <div className="flex items-center gap-2">
                  <svg className="w-4 h-4 text-cyan-400" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-8.636l-.707-.707m2.828 9.205l1.414-1.414m5.05-5.05l1.121-1.121" />
                  </svg>
                  <span className="font-medium text-zinc-300">
                    {PROMPT_SECTION_META.find((s) => s.key === activeSectionId)?.label} Section
                  </span>
                </div>
                <div className="flex items-center gap-1 text-cyan-400/60 hover:text-cyan-400">
                  <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M19 9l-7 7-7-7" />
                  </svg>
                  <span>Show</span>
                </div>
              </button>
            )}

            <div className={`rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden`}>
              {analysisOpen && (
                <>
                  <section className="p-4">
                    <h3 className="text-xs font-semibold text-zinc-400 mb-2.5 uppercase tracking-wide">
                      Raw Fields
                    </h3>
                    <RawIdeaFields />
                  </section>

                  <section className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden px-4 py-2 space-y-2">
                    {PROMPT_SECTION_META.map((item) => (
                      <div key={item.key} className="flex items-center gap-3 shrink-0">
                        <button
                          type="button"
                          onClick={() => setActiveSectionId(item.key)}
                          disabled={activeSectionId === item.key}
                          className={`h-7 px-2.5 rounded border ${THEME.divider} inline-flex items-center gap-1 cursor-pointer ${
                            activeSectionId === item.key
                              ? 'bg-cyan-900/30 text-cyan-400 border-cyan-500/40'
                              : 'text-zinc-400 hover:bg-slate-700/50 hover:text-zinc-200'
                          }`}
                        >
                          <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                          </svg>
                          <span className="capitalize">{item.key.replace(/[A-Z]/g, (m) => `_${m.toLowerCase()}`)}</span>
                        </button>

                        <div className="flex-1 min-w-0">
                          {getUpdateInstruction()}
                        </div>

                        {item.key === requiredSection && (
                          <span className="text-[9px] uppercase tracking-wide text-yellow-500/80 font-medium whitespace-nowrap shrink-0 ml-1.5 relative flex items-center justify-center">
                            *
                            <span className="absolute -top-1 -right-1 w-1 h-1 bg-yellow-500 rounded-full opacity-75"></span>
                          </span>
                        )}
                      </div>
                    ))}
                  </section>

                  <ProjectMetaEditor />

                  <section className="p-4">
                    <h3 className="text-xs font-semibold text-zinc-400 mb-2.5 uppercase tracking-wide">
                      Idea Settings Control Bar
                    </h3>
                    <div className="bg-slate-950 rounded-lg p-3 space-y-3 border border-slate-800">
                      <IdeaSettingsControlBar onSettingsChange={handleSettingsChange} />
                    </div>

                    <div className="grid grid-cols-[auto_1fr] items-start gap-4 mt-2 mb-2 rounded-lg border border-slate-800 overflow-hidden bg-slate-950">
                      <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wide whitespace-nowrap shrink-0">
                        Meta Fields
                      </span>

                      {groupedMetaFields.map((field) => (
                        <div key={field.key} className="flex items-center gap-3">
                          <button
                            type="button"
                            onClick={() => setActiveSectionId(field.key)}
                            disabled={activeSectionId === field.key}
                            className={`h-7 px-2.5 rounded border ${THEME.divider} inline-flex items-center gap-1 cursor-pointer ${
                              activeSectionId === field.key
                                ? 'bg-cyan-900/30 text-cyan-400 border-cyan-500/40'
                                : 'text-zinc-400 hover:bg-slate-700/50 hover:text-zinc-200'
                            }`}
                          >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                            </svg>
                            <span className="capitalize">{field.label}</span>
                          </button>

                          {activeSectionId === field.key && (
                            <div className="flex-1 min-w-0">
                              {getUpdateInstruction()}
                            </div>
                          )}
                        </div>
                      ))}

                      {groupedMetaFields.length === 0 && (
                        <span className="text-xs text-zinc-500">No meta fields are populated.</span>
                      )}
                    </div>

                    <ProjectDetailsEditor />

                    <div className="grid grid-cols-[auto_1fr] items-start gap-4 mt-2 mb-2 rounded-lg border border-slate-800 overflow-hidden bg-slate-950">
                      <span className="text-xs font-semibold text-zinc-400 uppercase tracking-wide whitespace-nowrap shrink-0">
                        Required Section for {lab.selectedOutputType}
                      </span>

                      {requiredSection && (
                        <div className={`flex items-center gap-3 ${THEME.bgElevated}`}>
                          <button
                            type="button"
                            onClick={() => setActiveSectionId(requiredSection)}
                            disabled={activeSectionId === requiredSection}
                            className={`h-7 px-2.5 rounded border ${THEME.divider} inline-flex items-center gap-1 cursor-pointer ${
                              activeSectionId === requiredSection
                                ? 'bg-cyan-900/30 text-cyan-400 border-cyan-500/40'
                                : 'text-zinc-400 hover:bg-slate-700/50 hover:text-zinc-200'
                            }`}
                          >
                            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.5} d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2" />
                            </svg>
                            <span className="capitalize">{requiredLabel}</span>
                          </button>

                          {activeSectionId === requiredSection && (
                            <div className="flex-1 min-w-0">
                              {getUpdateInstruction()}
                            </div>
                          )}
                        </div>
                      )}
                    </div>

                    <ProductionRequirementsFields />

                    <section className="rounded-xl bg-slate-900/80 border border-slate-800 overflow-hidden">
                      <section className="p-4 space-y-3">
                        <div className="flex items-center justify-between shrink-0 relative overflow-hidden">
                          <h3 className="text-xs font-semibold text-zinc-400 whitespace-nowrap">
                            {requiredLabel || 'Brief'}
                          </h3>

                          {syncButton}
                        </div>

                        {activeSectionId === requiredSection && (
                          <MasterPromptSection meta={requiredSection} readOnly />
                        )}
                      </section>

                      {!analysisOpen && syncButton}
                    </section>
                  </section>

                  <div className="p-4 pt-5">
                    <IdeaLabStatusBar />
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </div>

      {!activeSectionId && (
        <div className="flex-1 flex flex-col items-center justify-center p-4">
          <h2 className="text-sm text-zinc-500 mb-3 text-center">Select a section to begin</h2>
        </div>
      )}
    </div>
  );
}

export default IdeaLabWorkspace;
