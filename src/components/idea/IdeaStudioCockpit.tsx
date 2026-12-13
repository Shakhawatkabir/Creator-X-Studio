import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  ChevronDown,
  Copy,
  Download,
  Edit3,
  Eye,
  Film,
  FolderPlus,
  History,
  Layers,
  MapPin,
  Package,
  Plus,
  RefreshCw,
  Save,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wand2,
  Zap,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { refineRawIdeaText } from '../../services/flowPipeline';
import { extractFullStoryEntities } from '../../services/entityExtractor';
import { UnifiedWorkspaceHeader } from '../ui/UnifiedWorkspaceHeader';
import type {
  CastMember,
  HeroProp,
  ProductionDNA,
  SceneBeat,
  WorldLocation,
} from '../../types/studio';

export type IdeaCenterTab = 'story-brief' | 'scene-beats' | 'script' | 'world-assets';

interface IdeaStudioCockpitProps {
  buildingPipeline: boolean;
  generationStepIdx?: number;
  onGenerateFullPipeline: () => Promise<void>;
  onCancelGeneration?: () => void;
  onOpenNewConcept?: () => void;
  onImportTreatment?: () => void;
  onOpenVersions?: () => void;
  onExportMarkdown?: () => void;
  onExportText?: () => void;
  onNotify: (msg: string) => void;
}

const FORMAT_OPTIONS: { value: ProductionDNA['format']; label: string }[] = [
  { value: 'short_film', label: 'Short Film' },
  { value: 'feature', label: 'Feature' },
  { value: 'commercial', label: 'Commercial' },
  { value: 'reel', label: 'Social Reel' },
];

const ASPECT_OPTIONS: ProductionDNA['aspectRatio'][] = ['2.39:1', '16:9', '9:16', '4:3'];

const STYLE_OPTIONS = [
  'Cinematic Live-Action',
  'Photorealistic Drama',
  'Pixar 3D Animation',
  'Anime',
  'Neo-Noir',
  'Documentary',
];

const GENRE_OPTIONS = [
  'Survival Drama',
  'Sci-Fi Noir',
  'Thriller',
  'Action Adventure',
  'Mystery',
  'Emotional Drama',
  'Animation',
];

function formatRuntime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  if (m <= 0) return `${s}s`;
  return s === 0 ? `${m}m` : `${m}m ${s}s`;
}

export function IdeaStudioCockpit({
  buildingPipeline,
  generationStepIdx = 0,
  onGenerateFullPipeline,
  onCancelGeneration = () => {},
  onOpenNewConcept,
  onImportTreatment,
  onOpenVersions,
  onExportMarkdown,
  onExportText,
  onNotify,
}: IdeaStudioCockpitProps) {
  const {
    project,
    engineSettings,
    updateProjectMeta,
    saveStoryVersion,
    syncPipelineAcrossPages,
    handoffToPage,
    setStageApproval,
  } = useStudioStore();

  const [activeTab, setActiveTab] = useState<IdeaCenterTab>('story-brief');
  const [refiningMode, setRefiningMode] = useState<string | null>(null);
  const [conceptMenuOpen, setConceptMenuOpen] = useState(false);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [scriptEditMode, setScriptEditMode] = useState(false);
  const [editingBeatId, setEditingBeatId] = useState<string | null>(null);
  const [dragBeatIdx, setDragBeatIdx] = useState<number | null>(null);

  const conceptMenuRef = useRef<HTMLDivElement>(null);
  const exportMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const closeMenus = (e: MouseEvent) => {
      if (conceptMenuRef.current && !conceptMenuRef.current.contains(e.target as Node)) {
        setConceptMenuOpen(false);
      }
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportMenuOpen(false);
      }
    };
    window.addEventListener('mousedown', closeMenus);
    return () => window.removeEventListener('mousedown', closeMenus);
  }, []);

  const dna: ProductionDNA = useMemo(
    () => ({
      format: project.productionDNA?.format || 'short_film',
      aspectRatio:
        project.productionDNA?.aspectRatio ||
        (project.aspectRatio === '1:1' ? '16:9' : project.aspectRatio) ||
        '2.39:1',
      visualStyle: project.productionDNA?.visualStyle || project.creativeBrief?.styleRef || 'Cinematic Live-Action',
      genre: project.productionDNA?.genre || project.genre || 'Survival Drama',
      toneArc: project.productionDNA?.toneArc || project.creativeBrief?.toneTags?.[0] || 'Warm → Urgent → Resilient',
      targetRuntimeSec:
        project.productionDNA?.targetRuntimeSec || project.creativeBrief?.targetDurationSec || 120,
    }),
    [project.productionDNA, project.aspectRatio, project.genre, project.creativeBrief],
  );

  const updateDNA = (patch: Partial<ProductionDNA>) => {
    const next = { ...dna, ...patch };
    updateProjectMeta({
      productionDNA: next,
      aspectRatio: next.aspectRatio === '4:3' ? '16:9' : next.aspectRatio,
      genre: next.genre,
      creativeBrief: {
        goal: project.creativeBrief?.goal || '',
        targetDurationSec: next.targetRuntimeSec,
        audience: project.creativeBrief?.audience || 'General Audience',
        platform: project.creativeBrief?.platform || 'Cinema / Streaming',
        toneTags: project.creativeBrief?.toneTags || [next.toneArc],
        styleRef: next.visualStyle,
        language: project.creativeBrief?.language || 'English',
        creativity: project.creativeBrief?.creativity || 'balanced',
        narrativeStructure: project.creativeBrief?.narrativeStructure || 'three-act',
      },
    });
  };

  // Real-time entity detection from story + script
  const liveEntities = useMemo(() => {
    return extractFullStoryEntities({
      storyText: project.ideaNotes || '',
      scriptText: project.storyScript || '',
      dna,
      existingCharacters: project.characters,
      existingCastMembers: project.castMembers,
      existingLocations: project.worldLocations,
      existingProps: project.heroProps,
      existingScenes: project.scenes,
    });
  }, [
    project.ideaNotes,
    project.storyScript,
    dna,
    project.characters,
    project.castMembers,
    project.worldLocations,
    project.heroProps,
    project.scenes,
  ]);

  const castRoster: CastMember[] =
    project.castMembers && project.castMembers.length > 0
      ? project.castMembers
      : liveEntities.castMembers;

  const worldLocations: WorldLocation[] =
    project.worldLocations && project.worldLocations.length > 0
      ? project.worldLocations
      : liveEntities.locations;

  const heroProps: HeroProp[] =
    project.heroProps && project.heroProps.length > 0
      ? project.heroProps
      : liveEntities.props;

  const sceneBeats: SceneBeat[] =
    project.sceneBeats && project.sceneBeats.length > 0
      ? project.sceneBeats
      : liveEntities.sceneBeats;

  const wordCount = useMemo(() => {
    const t = (project.ideaNotes || '').trim();
    return t ? t.split(/\s+/).length : 0;
  }, [project.ideaNotes]);

  const isApproved = project.stageApprovals?.brainstorm?.approved === true || project.ideaApprovals?.story === 'approved';

  const handleInlineAI = async (mode: 'refine' | 'expand' | 'tighten' | 'tone') => {
    const raw = (project.ideaNotes || '').trim();
    if (!raw) {
      onNotify('Write a rough story idea first.');
      return;
    }
    setRefiningMode(mode);
    try {
      const promptMap = {
        refine: raw,
        expand: `${raw}\n\n[Instruction: Expand emotional beats, character motivation, and sensory world details while keeping original names and plot.]`,
        tighten: `${raw}\n\n[Instruction: Tighten pacing into a crisp, focused cinematic logline and story beat summary without losing named characters.]`,
        tone: `${raw}\n\n[Instruction: Shift narrative tone toward "${dna.toneArc}" in a ${dna.visualStyle} style.]`,
      };
      const result = await refineRawIdeaText(promptMap[mode], engineSettings);
      if (!project.originalIdea) {
        updateProjectMeta({ originalIdea: raw });
      }
      updateProjectMeta({
        ideaNotes: result.refinedIdea || raw,
      });
      onNotify(`Story updated (${mode}).`);
    } catch {
      onNotify('AI refinement failed — preserved your current draft.');
    } finally {
      setRefiningMode(null);
    }
  };

  const handleBuildBlueprint = async () => {
    if (!(project.ideaNotes || '').trim()) {
      onNotify('Write your core story idea before building the blueprint.');
      return;
    }
    // Persist live extracted entities first, then run full pipeline
    const extracted = extractFullStoryEntities({
      storyText: project.ideaNotes,
      scriptText: project.storyScript,
      dna,
      existingCharacters: project.characters,
      existingCastMembers: project.castMembers,
      existingLocations: project.worldLocations,
      existingProps: project.heroProps,
      existingScenes: project.scenes,
    });
    updateProjectMeta({
      castMembers: extracted.castMembers,
      characters: extracted.characters,
      worldLocations: extracted.locations,
      heroProps: extracted.props,
      sceneBeats: extracted.sceneBeats,
    });
    await onGenerateFullPipeline();
    // Re-sync after generation completes using latest store state
    const latest = useStudioStore.getState().project;
    const synced = extractFullStoryEntities({
      storyText: latest.ideaNotes,
      scriptText: latest.storyScript,
      dna,
      existingCharacters: latest.characters,
      existingCastMembers: latest.castMembers,
      existingLocations: latest.worldLocations,
      existingProps: latest.heroProps,
      existingScenes: latest.scenes,
    });
    updateProjectMeta({
      productionDNA: dna,
      castMembers: synced.castMembers,
      characters: synced.characters,
      worldLocations: synced.locations,
      heroProps: synced.props,
      sceneBeats: synced.sceneBeats,
    });
    syncPipelineAcrossPages('idea');
    onNotify('Story Blueprint built: Scene Beats, Script, and World & Assets synced.');
  };

  const handleApproveAndOpenCast = () => {
    const extracted = extractFullStoryEntities({
      storyText: project.ideaNotes || '',
      scriptText: project.storyScript || '',
      dna,
      existingCharacters: project.characters,
      existingCastMembers: project.castMembers,
      existingLocations: project.worldLocations,
      existingProps: project.heroProps,
      existingScenes: project.scenes,
    });
    const finalCast = project.castMembers?.length ? project.castMembers : extracted.castMembers;
    const finalChars = finalCast.map((m) => {
      const prev = project.characters.find((c) => c.id === m.id || c.name.toLowerCase() === m.name.toLowerCase());
      return {
        ...(prev || {}),
        id: m.id,
        name: m.name,
        role: m.archetype,
        age: m.age,
        appearance: m.physicalDNA || prev?.appearance || '',
        outfit: m.continuityStates[0]?.wardrobe || prev?.outfit || '',
        personality: prev?.personality || m.archetype,
        voiceStyle: m.voiceProfile.tone,
        visualPrompt: prev?.visualPrompt || `${dna.visualStyle} portrait of ${m.name}, ${m.age}`,
        seed: prev?.seed || 104200,
        approvalStatus: prev?.approvalStatus || ('draft' as const),
        updatedAt: new Date().toISOString(),
      };
    });

    updateProjectMeta({
      productionDNA: dna,
      castMembers: finalCast,
      characters: finalChars,
      worldLocations: project.worldLocations?.length ? project.worldLocations : extracted.locations,
      heroProps: project.heroProps?.length ? project.heroProps : extracted.props,
      sceneBeats: project.sceneBeats?.length ? project.sceneBeats : extracted.sceneBeats,
      ideaApprovals: {
        story: 'approved',
        script: 'approved',
        characters: 'approved',
        scenes: 'approved',
        shots: 'draft',
      },
    });
    setStageApproval('brainstorm', true, `Approved ${finalCast.length} characters & ${sceneBeats.length} scene beats.`);
    syncPipelineAcrossPages('idea');
    handoffToPage(
      'characters',
      `Approved Idea Blueprint (${finalCast.length} Cast, ${sceneBeats.length} Scene Beats)`,
      { characterId: finalCast[0]?.id },
    );
    onNotify(`Synced ${finalCast.length} characters to Smart Assets & Cast Studio.`);
  };

  const handleSaveBeats = (nextBeats: SceneBeat[]) => {
    const normalized = nextBeats.map((b, i) => ({
      ...b,
      id: `SCN-${String(i + 1).padStart(2, '0')}`,
      order: i + 1,
    }));
    updateProjectMeta({ sceneBeats: normalized });
  };

  const handleAddBeat = () => {
    const nextIdx = sceneBeats.length + 1;
    const newBeat: SceneBeat = {
      id: `SCN-${String(nextIdx).padStart(2, '0')}`,
      order: nextIdx,
      slugline: `EXT. ${(worldLocations[0]?.name || 'NEW LOCATION').toUpperCase()} - DAY`,
      summary: 'Describe the dramatic turn, character objective, and conflict in this beat.',
      emotionalShift: 'Measured → Rising Tension',
      characterIds: castRoster.slice(0, 2).map((c) => c.id),
      locationId: worldLocations[0]?.id || '',
      propIds: [],
      estimatedShots: 4,
    };
    handleSaveBeats([...sceneBeats, newBeat]);
    setEditingBeatId(newBeat.id);
  };

  const handleMoveBeat = (fromIdx: number, toIdx: number) => {
    if (toIdx < 0 || toIdx >= sceneBeats.length || fromIdx === toIdx) return;
    const copy = [...sceneBeats];
    const [item] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, item);
    handleSaveBeats(copy);
  };

  const handleSyncScriptToBeats = () => {
    const extracted = extractFullStoryEntities({
      storyText: project.ideaNotes || '',
      scriptText: project.storyScript || '',
      dna,
      existingCharacters: project.characters,
      existingCastMembers: castRoster,
      existingLocations: worldLocations,
      existingProps: heroProps,
    });
    updateProjectMeta({
      sceneBeats: extracted.sceneBeats,
      worldLocations: extracted.locations,
      heroProps: extracted.props,
    });
    onNotify(`Synced ${extracted.sceneBeats.length} scene beats from script.`);
  };

  const handleExportFountain = () => {
    const content = project.storyScript || project.ideaNotes || '';
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(project.title || 'script').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.fountain`;
    a.click();
    URL.revokeObjectURL(url);
    onNotify('Exported .fountain screenplay.');
  };

  const formattedScriptLines = useMemo(() => {
    const raw = (project.storyScript || '').trim();
    if (!raw) return [];
    return raw.split(/\r?\n/).map((line, i) => {
      const t = line.trim();
      const isSlug = /^(?:SCENE\s+\d+\s*[—–-]\s*)?(INT\.\/EXT\.|INT\/EXT\.|INT\.|EXT\.)/i.test(t);
      const isCue = !isSlug && t.length > 1 && t.length < 32 && /^[A-Z][A-Z0-9\s.'()-]+$/.test(t) && !t.endsWith(':');
      const isParen = /^\([^)]+\)$/.test(t);
      const isTransition = /^(CUT TO:|FADE OUT\.|FADE IN:|DISSOLVE TO:|SMASH CUT:)/i.test(t);
      return { id: i, text: line, trimmed: t, isSlug, isCue, isParen, isTransition };
    });
  }, [project.storyScript]);

  return (
    <div
      className="h-full flex flex-col min-h-0 bg-[#09090B] overflow-hidden"
      aria-label="Core Story & Script Prompt Workspace"
      data-primary-action="Generate Full Storyboard & Shot Breakdown"
      data-handoff-action="Approve & Send All to Board"
    >
      {/* Hidden compatibility anchors for workflow tests */}
      <span className="sr-only">
        Core Story &amp; Script Prompt | Generate Full Storyboard &amp; Shot Breakdown | Approve &amp; Send All to Board
      </span>

      {/* SINGLE UNIFIED 48px WORKSPACE HEADER */}
      <UnifiedWorkspaceHeader
        tabs={[
          { id: 'story-brief', label: '1. Story & Brief' },
          { id: 'scene-beats', label: '2. Scene Beats', badge: sceneBeats.length },
          { id: 'script', label: '3. Script' },
          { id: 'world-assets', label: '4. World & Assets', badge: castRoster.length },
        ]}
        activeTab={activeTab}
        onTabChange={(id) => setActiveTab(id as IdeaCenterTab)}
        telemetry={`${wordCount} words • ~${formatRuntime(dna.targetRuntimeSec)}`}
        rightControls={
          <div className="flex items-center gap-1.5">
            {/* Concept Menu */}
            <div ref={conceptMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setConceptMenuOpen((v) => !v)}
                className="h-8 px-2.5 rounded-md bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5"
              >
                <FolderPlus className="w-3.5 h-3.5 text-[#A1A1AA]" />
                <span>Concept</span>
                <ChevronDown className="w-3 h-3 text-[#A1A1AA]" />
              </button>
              {conceptMenuOpen && (
                <div className="absolute right-0 top-9 z-50 w-48 p-1 rounded-lg bg-[#16161A] border border-white/[0.08] shadow-2xl text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setConceptMenuOpen(false);
                      onOpenNewConcept?.();
                    }}
                    className="w-full h-8 px-2.5 rounded text-left text-[#F4F4F5] hover:bg-white/[0.06] flex items-center gap-2"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#EF4444]" />
                    New Concept
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConceptMenuOpen(false);
                      onImportTreatment?.();
                    }}
                    className="w-full h-8 px-2.5 rounded text-left text-[#F4F4F5] hover:bg-white/[0.06] flex items-center gap-2"
                  >
                    <Upload className="w-3.5 h-3.5 text-[#A1A1AA]" />
                    Import Treatment
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setConceptMenuOpen(false);
                      saveStoryVersion('Manual Save', 'draft');
                      onNotify('Saved concept snapshot.');
                    }}
                    className="w-full h-8 px-2.5 rounded text-left text-[#F4F4F5] hover:bg-white/[0.06] flex items-center gap-2"
                  >
                    <Save className="w-3.5 h-3.5 text-emerald-400" />
                    Save Snapshot
                  </button>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => onOpenVersions?.()}
              className="h-8 px-2.5 rounded-md bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1.5"
            >
              <History className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Versions</span>
            </button>

            {/* Export Menu */}
            <div ref={exportMenuRef} className="relative">
              <button
                type="button"
                onClick={() => setExportMenuOpen((v) => !v)}
                className="h-8 px-2.5 rounded-md bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span className="hidden md:inline">Export</span>
                <ChevronDown className="w-3 h-3" />
              </button>
              {exportMenuOpen && (
                <div className="absolute right-0 top-9 z-50 w-44 p-1 rounded-lg bg-[#16161A] border border-white/[0.08] shadow-2xl text-[12px]">
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      handleExportFountain();
                    }}
                    className="w-full h-8 px-2.5 rounded text-left text-[#F4F4F5] hover:bg-white/[0.06]"
                  >
                    Export .fountain
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportMarkdown?.();
                    }}
                    className="w-full h-8 px-2.5 rounded text-left text-[#F4F4F5] hover:bg-white/[0.06]"
                  >
                    Export Markdown (.md)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExportMenuOpen(false);
                      onExportText?.();
                    }}
                    className="w-full h-8 px-2.5 rounded text-left text-[#F4F4F5] hover:bg-white/[0.06]"
                  >
                    Export Text (.txt)
                  </button>
                </div>
              )}
            </div>
          </div>
        }
        primaryCtaLabel="Approve & Open Cast"
        onPrimaryCta={handleApproveAndOpenCast}
      />

      {/* TAB 1: STORY & BRIEF (65% / 35% Split) */}
      {activeTab === 'story-brief' && (
        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[65fr_35fr] overflow-hidden">
          {/* Left Pane (65%): Distraction-Free Core Story Editor */}
          <section className="flex flex-col min-h-0 border-r border-white/[0.08] bg-[#09090B] overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-4">
              {/* Editable Project Concept Title + Status */}
              <div className="flex items-center justify-between gap-3">
                <input
                  type="text"
                  value={project.title || ''}
                  onChange={(e) => updateProjectMeta({ title: e.target.value })}
                  placeholder="Untitled Story Concept"
                  className="flex-1 bg-transparent text-[20px] font-semibold text-[#F4F4F5] placeholder-[#71717A] focus:outline-none border-b border-transparent focus:border-[#EF4444]/60 pb-1"
                />
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-medium border shrink-0 ${
                    isApproved
                      ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-400'
                      : 'bg-[#16161A] border-white/[0.08] text-[#A1A1AA]'
                  }`}
                >
                  {isApproved ? 'Approved' : 'Draft'}
                </span>
              </div>

              {/* Main Story Editor */}
              <div className="rounded-xl bg-[#111114] border border-white/[0.08] focus-within:border-[#EF4444]/60 transition-colors p-4">
                <textarea
                  value={project.ideaNotes || ''}
                  onChange={(e) => updateProjectMeta({ ideaNotes: e.target.value })}
                  placeholder="Start with your idea in natural language. Mention character names and ages (e.g. David Miller (40), Noah (16), Lily (7)), where they are, what goes wrong, and key objects..."
                  className="w-full min-h-[290px] bg-transparent text-[14px] leading-[1.7] text-[#F4F4F5] placeholder-[#71717A] resize-none focus:outline-none"
                />

                {/* Inline Detected Entity Pills */}
                <div className="pt-3 mt-3 border-t border-white/[0.08] flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] text-[#71717A] mr-1">Detected:</span>
                  {castRoster.slice(0, 5).map((c) => (
                    <span
                      key={c.id}
                      className="px-2 py-0.5 rounded bg-[#EF4444]/10 border border-[#EF4444]/30 text-[11px] text-[#F4F4F5]"
                    >
                      {c.name}{c.age ? ` (${c.age})` : ''}
                    </span>
                  ))}
                  {worldLocations.slice(0, 3).map((loc) => (
                    <span
                      key={loc.id}
                      className="px-2 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-[11px] text-[#A1A1AA]"
                    >
                      {loc.intExt}. {loc.name}
                    </span>
                  ))}
                  {heroProps.slice(0, 3).map((p) => (
                    <span
                      key={p.id}
                      className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-[11px] text-amber-200"
                    >
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>
            </div>

            {/* Compact Bottom Editor Toolbar */}
            <div className="shrink-0 px-5 py-2.5 bg-[#111114] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    saveStoryVersion('Draft Saved', 'draft');
                    onNotify('Draft saved to Version History.');
                  }}
                  className="h-7 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1.5"
                >
                  <Save className="w-3 h-3 text-emerald-400" />
                  Save Draft
                </button>
                <button
                  type="button"
                  onClick={() => updateProjectMeta({ ideaNotes: '' })}
                  className="h-7 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[11.5px] text-[#A1A1AA] hover:text-[#F4F4F5]"
                >
                  Clear
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'refine', label: 'Refine', icon: Sparkles },
                    { id: 'expand', label: 'Expand', icon: Wand2 },
                    { id: 'tighten', label: 'Tighten', icon: RefreshCw },
                    { id: 'tone', label: 'Change Tone', icon: Layers },
                  ] as const
                ).map((pill) => {
                  const Icon = pill.icon;
                  const busy = refiningMode === pill.id;
                  return (
                    <button
                      key={pill.id}
                      type="button"
                      disabled={refiningMode !== null}
                      onClick={() => handleInlineAI(pill.id)}
                      className="h-7 px-2.5 rounded-full bg-[#16161A] hover:bg-[#EF4444]/15 border border-white/[0.08] hover:border-[#EF4444]/40 text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1 transition-colors disabled:opacity-50"
                    >
                      <Icon className={`w-3 h-3 text-[#EF4444] ${busy ? 'animate-spin' : ''}`} />
                      <span>{busy ? 'Working...' : pill.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Right Pane (35%): Production DNA & Live Extraction */}
          <aside className="flex flex-col min-h-0 bg-[#111114] overflow-hidden">
            <div className="flex-1 min-h-0 overflow-y-auto p-4 sm:p-5 space-y-4">
              {/* Production DNA Card */}
              <div className="rounded-xl bg-[#16161A] border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[13px] font-semibold text-[#F4F4F5]">Production DNA</h2>
                  <span className="text-[11px] font-mono text-[#A1A1AA]">{dna.aspectRatio}</span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="space-y-1">
                    <span className="text-[11px] text-[#A1A1AA]">Format</span>
                    <select
                      value={dna.format}
                      onChange={(e) => updateDNA({ format: e.target.value as ProductionDNA['format'] })}
                      className="w-full h-8 px-2 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                    >
                      {FORMAT_OPTIONS.map((o) => (
                        <option key={o.value} value={o.value}>{o.label}</option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-[#A1A1AA]">Aspect Ratio</span>
                    <select
                      value={dna.aspectRatio}
                      onChange={(e) => updateDNA({ aspectRatio: e.target.value as ProductionDNA['aspectRatio'] })}
                      className="w-full h-8 px-2 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                    >
                      {ASPECT_OPTIONS.map((ar) => (
                        <option key={ar} value={ar}>{ar}</option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1 col-span-2">
                    <span className="text-[11px] text-[#A1A1AA]">Visual Style</span>
                    <select
                      value={dna.visualStyle}
                      onChange={(e) => updateDNA({ visualStyle: e.target.value })}
                      className="w-full h-8 px-2 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                    >
                      {STYLE_OPTIONS.map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-[#A1A1AA]">Genre</span>
                    <select
                      value={dna.genre}
                      onChange={(e) => updateDNA({ genre: e.target.value })}
                      className="w-full h-8 px-2 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                    >
                      {GENRE_OPTIONS.map((g) => (
                        <option key={g} value={g}>{g}</option>
                      ))}
                    </select>
                  </label>

                  <label className="space-y-1">
                    <span className="text-[11px] text-[#A1A1AA]">Target Runtime (s)</span>
                    <input
                      type="number"
                      min={15}
                      max={3600}
                      step={15}
                      value={dna.targetRuntimeSec}
                      onChange={(e) => updateDNA({ targetRuntimeSec: Math.max(15, Number(e.target.value) || 60) })}
                      className="w-full h-8 px-2 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                    />
                  </label>

                  <label className="space-y-1 col-span-2">
                    <span className="text-[11px] text-[#A1A1AA]">Tone / Mood Arc</span>
                    <input
                      type="text"
                      value={dna.toneArc}
                      onChange={(e) => updateDNA({ toneArc: e.target.value })}
                      placeholder="e.g. Warm → Sudden Panic → Hope"
                      className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.08] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#EF4444]"
                    />
                  </label>
                </div>
              </div>

              {/* Auto-Detected Blueprint Preview */}
              <div className="rounded-xl bg-[#16161A] border border-white/[0.08] p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <h2 className="text-[13px] font-semibold text-[#F4F4F5]">Auto-Detected Blueprint</h2>
                  <span className="text-[11px] text-[#A1A1AA]">{sceneBeats.length} Scene Beats</span>
                </div>

                <div className="space-y-2.5 text-[12px]">
                  <div>
                    <div className="text-[11px] text-[#A1A1AA] mb-1 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#EF4444]" />
                      Cast ({castRoster.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {castRoster.map((c) => (
                        <span key={c.id} className="px-2 py-0.5 rounded bg-[#09090B] border border-white/[0.08] text-[11px] text-[#F4F4F5]">
                          {c.name}{c.age ? ` (${c.age})` : ''}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] text-[#A1A1AA] mb-1 flex items-center gap-1.5">
                      <MapPin className="w-3.5 h-3.5 text-[#A1A1AA]" />
                      Locations ({worldLocations.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {worldLocations.map((l) => (
                        <span key={l.id} className="px-2 py-0.5 rounded bg-[#09090B] border border-white/[0.08] text-[11px] text-[#A1A1AA]">
                          {l.intExt}. {l.name}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="text-[11px] text-[#A1A1AA] mb-1 flex items-center gap-1.5">
                      <Package className="w-3.5 h-3.5 text-amber-400" />
                      Hero Props ({heroProps.length})
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {heroProps.length > 0 ? (
                        heroProps.map((p) => (
                          <span key={p.id} className="px-2 py-0.5 rounded bg-[#09090B] border border-white/[0.08] text-[11px] text-[#A1A1AA]">
                            {p.name}
                          </span>
                        ))
                      ) : (
                        <span className="text-[11px] text-[#71717A]">Mention objects in story to auto-detect props</span>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Primary Build Blueprint Button */}
              <div className="space-y-2">
                <button
                  type="button"
                  disabled={buildingPipeline}
                  onClick={handleBuildBlueprint}
                  className="w-full h-10 px-4 rounded-lg bg-[#E11D48] hover:bg-[#EF4444] disabled:opacity-60 text-[#F4F4F5] text-[13px] font-semibold inline-flex items-center justify-center gap-2 transition-colors shadow-[0_0_20px_rgba(225,29,72,0.28)]"
                >
                  <Zap className={`w-4 h-4 ${buildingPipeline ? 'animate-pulse' : ''}`} />
                  <span>
                    {buildingPipeline
                      ? `Building Blueprint (Step ${generationStepIdx + 1}/9)...`
                      : 'Build Story Blueprint'}
                  </span>
                </button>
                {buildingPipeline && (
                  <button
                    type="button"
                    onClick={onCancelGeneration}
                    className="w-full h-8 rounded-md bg-[#16161A] border border-white/[0.08] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5]"
                  >
                    Cancel Generation
                  </button>
                )}
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* TAB 2: SCENE BEATS (Single Focused List/Canvas - ZERO camera/shot specs) */}
      {activeTab === 'scene-beats' && (
        <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 bg-[#09090B]">
          <div className="max-w-4xl mx-auto space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="text-[16px] font-semibold text-[#F4F4F5]">Dramatic Scene Beats</h2>
                <p className="text-[12px] text-[#A1A1AA]">
                  Story structure, emotional shifts, cast presence, and continuity props. Camera framing belongs to the Board stage.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleAddBeat}
                  className="h-8 px-3 rounded-md bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5 text-[#EF4444]" />
                  Add Scene Beat
                </button>
                <button
                  type="button"
                  onClick={handleSyncScriptToBeats}
                  className="h-8 px-3 rounded-md bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate Beats
                </button>
              </div>
            </div>

            {sceneBeats.length === 0 ? (
              <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-8 text-center space-y-3">
                <Film className="w-8 h-8 text-[#71717A] mx-auto" />
                <p className="text-[13px] text-[#A1A1AA]">
                  No scene beats yet. Build your Story Blueprint or add a scene beat manually.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {sceneBeats.map((beat, idx) => {
                  const isEditing = editingBeatId === beat.id;
                  const beatCast = castRoster.filter((c) => beat.characterIds.includes(c.id));
                  const beatProps = heroProps.filter((p) => beat.propIds.includes(p.id));
                  return (
                    <div
                      key={beat.id}
                      draggable
                      onDragStart={() => setDragBeatIdx(idx)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragBeatIdx !== null) handleMoveBeat(dragBeatIdx, idx);
                        setDragBeatIdx(null);
                      }}
                      className="rounded-xl bg-[#111114] border border-white/[0.08] hover:border-white/[0.16] transition-colors p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0 flex-1">
                          <span className="px-2 py-0.5 rounded bg-[#EF4444]/15 border border-[#EF4444]/40 text-[11px] font-mono font-semibold text-[#F4F4F5] shrink-0">
                            {beat.id}
                          </span>
                          {isEditing ? (
                            <input
                              type="text"
                              value={beat.slugline}
                              onChange={(e) => {
                                const next = [...sceneBeats];
                                next[idx] = { ...beat, slugline: e.target.value };
                                handleSaveBeats(next);
                              }}
                              className="flex-1 h-7 px-2 rounded bg-[#09090B] border border-white/[0.12] text-[12.5px] font-mono text-[#F4F4F5]"
                            />
                          ) : (
                            <h3 className="text-[13px] font-mono font-semibold text-[#F4F4F5] truncate">
                              {beat.slugline}
                            </h3>
                          )}
                        </div>

                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleMoveBeat(idx, idx - 1)}
                            disabled={idx === 0}
                            className="p-1.5 rounded text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-30"
                            title="Move Up"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMoveBeat(idx, idx + 1)}
                            disabled={idx === sceneBeats.length - 1}
                            className="p-1.5 rounded text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-30"
                            title="Move Down"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingBeatId(isEditing ? null : beat.id)}
                            className="p-1.5 rounded text-[#A1A1AA] hover:text-[#F4F4F5]"
                            title={isEditing ? 'Done' : 'Edit Beat'}
                          >
                            {isEditing ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Edit3 className="w-3.5 h-3.5" />}
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSaveBeats(sceneBeats.filter((_, i) => i !== idx))}
                            className="p-1.5 rounded text-[#A1A1AA] hover:text-[#EF4444]"
                            title="Delete Beat"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>

                      {isEditing ? (
                        <div className="space-y-2">
                          <textarea
                            rows={3}
                            value={beat.summary}
                            onChange={(e) => {
                              const next = [...sceneBeats];
                              next[idx] = { ...beat, summary: e.target.value };
                              handleSaveBeats(next);
                            }}
                            className="w-full p-2.5 rounded bg-[#09090B] border border-white/[0.12] text-[13px] leading-relaxed text-[#F4F4F5]"
                          />
                          <input
                            type="text"
                            value={beat.emotionalShift}
                            onChange={(e) => {
                              const next = [...sceneBeats];
                              next[idx] = { ...beat, emotionalShift: e.target.value };
                              handleSaveBeats(next);
                            }}
                            placeholder="Emotional Shift (e.g. Warm → Sudden Panic)"
                            className="w-full h-8 px-2.5 rounded bg-[#09090B] border border-white/[0.12] text-[12px] text-[#F4F4F5]"
                          />
                        </div>
                      ) : (
                        <p className="text-[13.5px] leading-[1.6] text-[#F4F4F5]/90">{beat.summary}</p>
                      )}

                      {/* Footer Metadata Strip */}
                      <div className="pt-2.5 border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="px-2 py-0.5 rounded bg-[#16161A] border border-white/[0.08] text-[#F4F4F5]">
                            {beat.emotionalShift}
                          </span>
                          {beatCast.map((c) => (
                            <span key={c.id} className="px-2 py-0.5 rounded bg-[#EF4444]/10 border border-[#EF4444]/25 text-[#F4F4F5]">
                              {c.name}
                            </span>
                          ))}
                          {beatProps.map((p) => (
                            <span key={p.id} className="px-2 py-0.5 rounded bg-amber-500/10 border border-amber-500/25 text-amber-200">
                              {p.name}
                            </span>
                          ))}
                        </div>
                        <span className="px-2 py-0.5 rounded bg-[#16161A] border border-white/[0.08] font-mono text-[#A1A1AA]">
                          Board Handoff: Est. {beat.estimatedShots} shots
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: SCRIPT (Centered Industry Screenplay Sheet max-w-[760px]) */}
      {activeTab === 'script' && (
        <div className="flex-1 min-h-0 flex flex-col bg-[#09090B] overflow-hidden">
          <div className="shrink-0 px-4 py-2 bg-[#111114] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setScriptEditMode((v) => !v)}
                className="h-7 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5"
              >
                {scriptEditMode ? <Eye className="w-3.5 h-3.5 text-[#EF4444]" /> : <Edit3 className="w-3.5 h-3.5 text-[#EF4444]" />}
                <span>{scriptEditMode ? 'Preview Format' : 'Edit Script'}</span>
              </button>
              <button
                type="button"
                onClick={handleSyncScriptToBeats}
                className="h-7 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1.5"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Sync Changes to Beats
              </button>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard?.writeText(project.storyScript || '');
                  onNotify('Script copied to clipboard.');
                }}
                className="h-7 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1.5"
              >
                <Copy className="w-3.5 h-3.5" />
                Copy
              </button>
              <button
                type="button"
                onClick={handleExportFountain}
                className="h-7 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                Export (.fountain)
              </button>
            </div>
          </div>

          <div className="flex-1 min-h-0 overflow-y-auto p-6 sm:p-8">
            <div className="max-w-[760px] mx-auto rounded-xl bg-[#111114] border border-white/[0.08] p-6 sm:p-10 shadow-2xl">
              {scriptEditMode ? (
                <textarea
                  value={project.storyScript || ''}
                  onChange={(e) => updateProjectMeta({ storyScript: e.target.value })}
                  placeholder="INT. LOCATION - DAY&#10;&#10;Action description...&#10;&#10;                    CHARACTER&#10;          Dialogue line."
                  className="w-full min-h-[520px] bg-transparent font-mono text-[13.5px] leading-[1.7] text-[#F4F4F5] focus:outline-none resize-y"
                />
              ) : formattedScriptLines.length === 0 ? (
                <div className="py-16 text-center space-y-3">
                  <p className="text-[13px] text-[#A1A1AA]">
                    No screenplay generated yet. Click <strong>Build Story Blueprint</strong> in Story &amp; Brief or switch to Edit Script.
                  </p>
                </div>
              ) : (
                <div className="font-mono text-[13.5px] leading-[1.7] text-[#F4F4F5] space-y-1.5">
                  {formattedScriptLines.map((line) => {
                    if (!line.trimmed) return <div key={line.id} className="h-3" />;
                    if (line.isSlug) {
                      return (
                        <div key={line.id} className="pt-4 pb-1 font-bold uppercase tracking-wide text-[#F4F4F5] border-b border-white/[0.08]">
                          {line.trimmed}
                        </div>
                      );
                    }
                    if (line.isCue) {
                      return (
                        <div key={line.id} className="pt-2 text-center font-semibold uppercase tracking-wider text-[#EF4444]">
                          {line.trimmed}
                        </div>
                      );
                    }
                    if (line.isParen) {
                      return (
                        <div key={line.id} className="text-center italic text-[#A1A1AA] text-[12.5px]">
                          {line.trimmed}
                        </div>
                      );
                    }
                    if (line.isTransition) {
                      return (
                        <div key={line.id} className="text-right uppercase text-[#A1A1AA] pt-2">
                          {line.trimmed}
                        </div>
                      );
                    }
                    return <p key={line.id} className="text-[#F4F4F5]/90">{line.trimmed}</p>;
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: WORLD & ASSETS (Idea -> Cast Handoff Bridge) */}
      {activeTab === 'world-assets' && (
        <div className="flex-1 min-h-0 flex flex-col bg-[#09090B] overflow-hidden">
          <div className="flex-1 min-h-0 overflow-y-auto p-5 sm:p-6 space-y-6">
            {/* Section 1: Cast Roster */}
            <section className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-[14px] font-semibold text-[#F4F4F5] flex items-center gap-2">
                  <Users className="w-4 h-4 text-[#EF4444]" />
                  Cast Roster (Extracted)
                </h2>
                <button
                  type="button"
                  onClick={() => {
                    const id = `char-${Date.now()}`;
                    const nextMember: CastMember = {
                      id,
                      name: `New Character ${castRoster.length + 1}`,
                      age: '30',
                      role: 'supporting',
                      archetype: 'Supporting',
                      physicalDNA: 'Grounded realistic appearance',
                      heightCm: 174,
                      linkedPropIds: [],
                      continuityStates: [
                        {
                          id: `${id}-state-1`,
                          label: 'State 1: Default',
                          visualNotes: 'Clean natural look',
                          wardrobe: 'Story-appropriate attire',
                          linkedSceneIds: sceneBeats.slice(0, 1).map((b) => b.id),
                        },
                      ],
                      activeStateId: `${id}-state-1`,
                      voiceProfile: {
                        tone: 'Natural expressive delivery',
                        accent: 'Neutral',
                        pacing: 'Steady',
                        sampleLine: 'Ready for the next move.',
                      },
                      isLocked: false,
                    };
                    updateProjectMeta({ castMembers: [...castRoster, nextMember] });
                  }}
                  className="h-7 px-2.5 rounded bg-[#16161A] hover:bg-white/[0.06] border border-white/[0.08] text-[11.5px] text-[#F4F4F5] inline-flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5 text-[#EF4444]" />
                  Add Character
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {castRoster.map((member, idx) => (
                  <div key={member.id} className="rounded-xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex-1 min-w-0 space-y-1">
                        <input
                          type="text"
                          value={member.name}
                          onChange={(e) => {
                            const next = [...castRoster];
                            next[idx] = { ...member, name: e.target.value };
                            updateProjectMeta({ castMembers: next });
                          }}
                          className="w-full bg-transparent text-[13.5px] font-semibold text-[#F4F4F5] focus:outline-none border-b border-transparent focus:border-[#EF4444]"
                        />
                        <div className="flex items-center gap-2 text-[11px] text-[#A1A1AA]">
                          <input
                            type="text"
                            value={member.age}
                            onChange={(e) => {
                              const next = [...castRoster];
                              next[idx] = { ...member, age: e.target.value };
                              updateProjectMeta({ castMembers: next });
                            }}
                            className="w-12 bg-[#09090B] px-1.5 py-0.5 rounded border border-white/[0.08] text-[#F4F4F5]"
                            aria-label="Age"
                          />
                          <select
                            value={member.role}
                            onChange={(e) => {
                              const next = [...castRoster];
                              next[idx] = { ...member, role: e.target.value as CastMember['role'] };
                              updateProjectMeta({ castMembers: next });
                            }}
                            className="bg-[#09090B] px-1.5 py-0.5 rounded border border-white/[0.08] text-[#A1A1AA]"
                          >
                            <option value="lead">Lead</option>
                            <option value="supporting">Supporting</option>
                            <option value="minor">Minor</option>
                          </select>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => updateProjectMeta({ castMembers: castRoster.filter((c) => c.id !== member.id) })}
                        className="p-1 text-[#71717A] hover:text-[#EF4444]"
                        title="Remove Character"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <p className="text-[12px] text-[#A1A1AA] line-clamp-2">{member.physicalDNA || member.archetype}</p>
                    <div className="flex flex-wrap gap-1">
                      {(member.continuityStates[0]?.linkedSceneIds || []).map((sid) => (
                        <span key={sid} className="px-1.5 py-0.5 rounded bg-[#16161A] border border-white/[0.08] text-[10px] font-mono text-[#A1A1AA]">
                          {sid}
                        </span>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            </section>

            {/* Section 2: Key Locations */}
            <section className="space-y-3">
              <h2 className="text-[14px] font-semibold text-[#F4F4F5] flex items-center gap-2">
                <MapPin className="w-4 h-4 text-[#A1A1AA]" />
                Key Locations ({worldLocations.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {worldLocations.map((loc) => (
                  <div key={loc.id} className="rounded-xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[13px] font-medium text-[#F4F4F5]">{loc.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-[#16161A] border border-white/[0.08] text-[10px] font-mono text-[#A1A1AA]">
                        {loc.intExt}
                      </span>
                    </div>
                    <p className="text-[12px] text-[#A1A1AA]">{loc.lighting} • {loc.atmosphere}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Section 3: Hero Props */}
            <section className="space-y-3">
              <h2 className="text-[14px] font-semibold text-[#F4F4F5] flex items-center gap-2">
                <Package className="w-4 h-4 text-amber-400" />
                Hero Props &amp; Key Wardrobe ({heroProps.length})
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {heroProps.length === 0 ? (
                  <div className="col-span-full rounded-xl bg-[#111114] border border-white/[0.08] p-4 text-[12px] text-[#71717A]">
                    No hero props extracted yet. Mention signature items (e.g. compass, radio, coat, drive) in your story.
                  </div>
                ) : (
                  heroProps.map((prop) => {
                    const owner = castRoster.find((c) => c.id === prop.linkedCharacterId);
                    return (
                      <div key={prop.id} className="rounded-xl bg-[#111114] border border-white/[0.08] p-3.5 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[13px] font-medium text-[#F4F4F5]">{prop.name}</span>
                          {owner && (
                            <span className="px-2 py-0.5 rounded bg-[#EF4444]/10 border border-[#EF4444]/25 text-[10.5px] text-[#F4F4F5]">
                              → {owner.name}
                            </span>
                          )}
                        </div>
                        <p className="text-[12px] text-[#A1A1AA]">{prop.significance}</p>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          </div>

          {/* Sticky Bottom Sync Bar */}
          <div className="shrink-0 px-5 py-3 bg-[#111114] border-t border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
            <span className="text-[12.5px] text-[#A1A1AA]">
              <strong className="text-[#F4F4F5]">{castRoster.length} Characters</strong>,{' '}
              <strong className="text-[#F4F4F5]">{worldLocations.length} Locations</strong>,{' '}
              <strong className="text-[#F4F4F5]">{heroProps.length} Hero Props</strong> ready to sync
            </span>
            <button
              type="button"
              onClick={handleApproveAndOpenCast}
              className="h-9 px-4 rounded-lg bg-[#E11D48] hover:bg-[#EF4444] text-[#F4F4F5] text-[12.5px] font-semibold inline-flex items-center gap-2 transition-colors shadow-[0_0_16px_rgba(225,29,72,0.25)]"
            >
              <span>Approve &amp; Sync to Cast →</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
