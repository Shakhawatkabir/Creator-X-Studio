import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  Camera,
  CheckCircle2,
  Clapperboard,
  Copy,
  Eye,
  Film,
  Image as ImageIcon,
  Layers,
  Loader2,
  Palette,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { runStudioAgent } from '../../services/agentOrchestrator';
import {
  analyzeShotCoverageGaps,
  buildDefaultDirectorsVision,
  synthesizeBlueprintFromLegacyProject,
} from '../../services/flowPipeline';
import type {
  BlueprintShotPlan,
  ColorSwatch,
  LookbookCategory,
  ProductionBlueprint,
} from '../../types/studio';

type VisionSubView = 'treatment' | 'lookbook' | 'shotlist';

const LOOKBOOK_CATEGORIES: { id: LookbookCategory | 'all'; label: string }[] = [
  { id: 'all', label: 'All Refs' },
  { id: 'lighting', label: 'Lighting' },
  { id: 'framing', label: 'Framing' },
  { id: 'palette', label: 'Color Palette' },
  { id: 'texture', label: 'Texture / Grain' },
  { id: 'wardrobe', label: 'Wardrobe' },
  { id: 'reference', label: 'Film Ref' },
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

const SHOT_TYPE_OPTIONS = [
  'Establishing Wide',
  'Wide Shot',
  'Medium Wide',
  'Medium Shot',
  'Medium Close-Up',
  'Close-Up',
  'Extreme Close-Up',
  'Over-The-Shoulder',
  'Insert / Detail',
  'POV',
  'Two-Shot',
];

const CAMERA_ANGLE_OPTIONS = [
  'Eye-Level',
  'Low Angle',
  'High Angle',
  'Dutch Tilt',
  'Overhead / Birdseye',
  'Worm-Eye',
];

const LENS_OPTIONS = [
  '18mm Ultra-Wide',
  '24mm Wide',
  '35mm Anamorphic',
  '50mm Standard Prime',
  '85mm Portrait Tele',
  '100mm Macro',
];

const MOVEMENT_OPTIONS = [
  'Static / Locked',
  'Slow Dolly In',
  'Slow Dolly Out',
  'Steadicam Follow',
  'Handheld Intimate',
  'Lateral Track',
  'Pan / Tilt Reveal',
  'Crane / Jib Rise',
];

const CUT_TYPES: BlueprintShotPlan['plannedCutType'][] = [
  'Hard Cut',
  'Match Cut',
  'J-Cut / L-Cut',
  'Dissolve',
  'Smash Cut',
];

const uid = (prefix: string) => `${prefix}_${Math.random().toString(36).slice(2, 8)}`;

export function DirectorsVisionWorkspace({
  onNotify,
}: {
  onNotify: (msg: string) => void;
}) {
  const {
    project,
    engineSettings,
    updateProjectMeta,
    updateProductionBlueprint,
    updateDirectorsVision,
    addLookbookItem,
    deleteLookbookItem,
    upsertSceneDirection,
    addBlueprintShotPlan,
    updateBlueprintShotPlan,
    deleteBlueprintShotPlan,
    reorderBlueprintShotPlan,
    syncShotPlansToScenes,
    handoffToPage,
    addGenerationTask,
    updateGenerationTask,
  } = useStudioStore();

  const [subView, setSubView] = useState<VisionSubView>('shotlist');
  const [aiBusy, setAiBusy] = useState<'treatment' | 'lookbook' | 'shotlist' | null>(null);

  // Lookbook state
  const [lookbookCategoryFilter, setLookbookCategoryFilter] = useState<LookbookCategory | 'all'>('all');
  const [newLookTitle, setNewLookTitle] = useState('');
  const [newLookCategory, setNewLookCategory] = useState<LookbookCategory>('lighting');
  const [newLookFilmRef, setNewLookFilmRef] = useState('');
  const [newLookKeywords, setNewLookKeywords] = useState('');
  const [newLookDesc, setNewLookDesc] = useState('');
  const [newLookMediaId, setNewLookMediaId] = useState('');

  // Color swatch quick add
  const [newSwatchName, setNewSwatchName] = useState('');
  const [newSwatchHex, setNewSwatchHex] = useState('#3b82f6'); // Cyan accent color
  const [newSwatchRole, setNewSwatchRole] = useState('Accent Highlight');

  // Shot list state
  const [sceneFilter, setSceneFilter] = useState<string>('all');
  const [shotSearch, setShotSearch] = useState('');
  const [showGapDetails, setShowGapDetails] = useState(true);
  const [newShotSceneId, setNewShotSceneId] = useState('');
  const [newShotType, setNewShotType] = useState('Medium Shot');
  const [newShotAngle, setNewShotAngle] = useState('Eye-Level');
  const [newShotLens, setNewShotLens] = useState('35mm Anamorphic');
  const [newShotMove, setNewShotMove] = useState('Slow Dolly In');
  const [newShotDur, setNewShotDur] = useState(4);
  const [newShotCut, setNewShotCut] = useState<BlueprintShotPlan['plannedCutType']>('Hard Cut');
  const [newShotAction, setNewShotAction] = useState('');

  const vision = useMemo(() => buildDefaultDirectorsVision(project), [project]);

  const bp: ProductionBlueprint | null = useMemo(
    () =>
      project.productionBlueprint ??
      (project.scenes.length > 0 ? synthesizeBlueprintFromLegacyProject(project) : null),
    [project]
  );

  const coverageReport = useMemo(
    () => (bp ? analyzeShotCoverageGaps(bp) : null),
    [bp]
  );

  const ensurePersistedBp = (): ProductionBlueprint | null => {
    if (project.productionBlueprint) return project.productionBlueprint;
    if (!bp) return null;
    updateProjectMeta({ productionBlueprint: bp });
    return bp;
  };

  const handleInitBlueprintFromScenes = () => {
    if (project.productionBlueprint) return;
    if (project.scenes.length > 0) {
      const synth = synthesizeBlueprintFromLegacyProject(project);
      updateProjectMeta({ productionBlueprint: synth });
      onNotify(`Initialized Shot List (${synth.shotPlans.length} shots) from project scenes.`);
      return;
    }
    const blankSceneId = uid('sp');
    const blankShotId = uid('sh');
    const synth = synthesizeBlueprintFromLegacyProject({
      ...project,
      scenes: [
        {
          id: blankSceneId,
          order: 1,
          title: 'Opening Scene',
          description: project.ideaNotes || project.logline || 'Opening narrative setup',
          shotType: 'Establishing Wide',
          cameraAngle: 'Eye-Level',
          cameraMove: 'Slow Dolly In',
          lighting: 'Motivated natural contrast',
          atmosphere: 'Cinematic',
          visualPrompt: '',
          durationSec: 5,
          characterIds: [],
          dialogue: '',
          voiceoverText: '',
          sfxCues: '',
          musicMood: '',
          startFrame: { prompt: '', status: 'idle' },
          endFrame: { prompt: '', status: 'idle' },
          videoStatus: 'idle',
          transition: 'cut',
          trimStartSec: 0,
          trimEndSec: 5,
          approvalStatus: 'draft',
          sourceScenePlanId: blankSceneId,
          sourceShotPlanId: blankShotId,
        },
      ],
    });
    updateProjectMeta({ productionBlueprint: synth });
    onNotify('Created initial Scene 1 & Opening Shot in Shot List.');
  };

  const handleGenerateTreatment = async () => {
    if (aiBusy) return;
    setAiBusy('treatment');
    const taskId = addGenerationTask({
      label: "Director's Treatment & Visual Bible",
      workspace: 'brainstorm',
      status: 'processing',
      model: engineSettings.openrouterTaskModels?.story || engineSettings.ollamaModel || 'AI Director',
      promptSnapshot: `${project.title} treatment`,
    });
    try {
      const prompt = [
        `Write a concise, production-ready Director's Treatment (3 short paragraphs) for "${project.title}" (${project.genre}, aspect ${project.aspectRatio}).`,
        `Logline: ${project.logline || project.ideaNotes}`,
        `Tone: ${project.creativeBrief?.toneTags?.join(', ') || 'Cinematic'}`,
        `Return JSON: {"treatment": "...", "visualApproach": "...", "lightingPhilosophy": "..."}`,
      ].join('\n');

      const res = await runStudioAgent({
        agentId: 'master-creative-director',
        skill: 'directors-treatment',
        prompt,
        settings: engineSettings,
        systemOverride: "You are a Film Director & Cinematographer. Return clean JSON only.",
      });

      const match = res.text.match(/\{[\s\S]*\}/);
      if (match) {
        const parsed = JSON.parse(match[0]) as {
          treatment?: string;
          visualApproach?: string;
          lightingPhilosophy?: string;
        };
        updateDirectorsVision({
          treatment: parsed.treatment || res.text,
          visualApproach: parsed.visualApproach || vision.visualApproach,
          lightingPhilosophy: parsed.lightingPhilosophy || vision.lightingPhilosophy,
          provenance: 'ai_suggested',
        });
      } else {
        updateDirectorsVision({
          treatment: res.text.trim(),
          provenance: 'ai_suggested',
        });
      }
      updateGenerationTask(taskId, { status: 'completed' });
      onNotify("Generated Director's Treatment & Lighting Philosophy.");
    } catch {
      const fallbackTreatment = `Visualizing "${project.title}" (${project.genre}) through grounded ${project.aspectRatio} composition. The camera remains patient during character stillness and accelerates only when emotional stakes shift. Contrast between practical warm sources and deep ambient shadows carries the narrative tension without over-explaining.`;
      updateDirectorsVision({
        treatment: fallbackTreatment,
        provenance: 'ai_suggested',
      });
      updateGenerationTask(taskId, { status: 'completed' });
      onNotify("Drafted Director's Treatment (offline smart fallback).");
    } finally {
      setAiBusy(null);
    }
  };

  const handleSuggestLookbook = async () => {
    if (aiBusy) return;
    setAiBusy('lookbook');
    const taskId = addGenerationTask({
      label: 'Suggest Visual Lookbook Cards',
      workspace: 'brainstorm',
      status: 'processing',
      model: engineSettings.openrouterTaskModels?.visual || engineSettings.ollamaModel || 'AI Director',
      promptSnapshot: `${project.title} lookbook`,
    });
    try {
      const prompt = [
        `Propose 3 distinct Visual Lookbook reference cards for "${project.title}" (${project.genre}).`,
        `Tone: ${project.creativeBrief?.toneTags?.join(', ') || 'Cinematic'}, Style: ${vision.treatment || project.ideaNotes}`,
        `Return JSON array: [{"title":"...","category":"lighting|framing|palette|texture|wardrobe|reference","filmReference":"...","moodKeywords":["..."],"description":"..."}]`,
      ].join('\n');
      const res = await runStudioAgent({
        agentId: 'visual-prompt',
        skill: 'lookbook-curation',
        prompt,
        settings: engineSettings,
      });
      const match = res.text.match(/\[[\s\S]*\]/);
      if (match) {
        const arr = JSON.parse(match[0]) as Array<{
          title?: string;
          category?: LookbookCategory;
          filmReference?: string;
          moodKeywords?: string[];
          description?: string;
        }>;
        arr.slice(0, 4).forEach((item) => {
          addLookbookItem({
            title: item.title || 'Visual Reference',
            category: item.category || 'lighting',
            filmReference: item.filmReference || '',
            moodKeywords: Array.isArray(item.moodKeywords) ? item.moodKeywords : ['cinematic'],
            description: item.description || 'Lookbook direction card',
            linkedSceneIds: bp?.scenePlans.slice(0, 1).map((s) => s.id) ?? [],
            provenance: 'ai_suggested',
          });
        });
        updateGenerationTask(taskId, { status: 'completed' });
        onNotify(`Added ${Math.min(4, arr.length)} AI Lookbook cards.`);
      } else {
        throw new Error('No JSON array returned');
      }
    } catch {
      addLookbookItem({
        title: `${project.genre} Key Contrast Study`,
        category: 'lighting',
        filmReference: 'Motivated Practical Key + Cool Shadow Fill',
        moodKeywords: ['motivated key', 'negative fill', '35mm halation'],
        description: `Establish a 4:1 key-to-fill lighting ratio across ${project.aspectRatio} frames with soft atmospheric depth.`,
        linkedSceneIds: bp?.scenePlans.slice(0, 1).map((s) => s.id) ?? [],
        provenance: 'ai_suggested',
      });
      addLookbookItem({
        title: 'Anamorphic Depth & Framing Grammar',
        category: 'framing',
        filmReference: 'Foreground Layering / Clean Negative Space',
        moodKeywords: ['foreground occlusion', 'eye-level', '35mm'],
        description: 'Frame characters off-center with foreground architectural elements to emphasize isolation and momentum.',
        linkedSceneIds: bp?.scenePlans.slice(0, 1).map((s) => s.id) ?? [],
        provenance: 'ai_suggested',
      });
      updateGenerationTask(taskId, { status: 'completed' });
      onNotify('Added 2 Lookbook reference cards (smart fallback).');
    } finally {
      setAiBusy(null);
    }
  };

  const handleAddLookbookCard = () => {
    if (!newLookTitle.trim()) {
      onNotify('Enter a title for the Lookbook card.');
      return;
    }
    const media = (project.mediaLibrary ?? []).find((m) => m.id === newLookMediaId);
    addLookbookItem({
      title: newLookTitle.trim(),
      category: newLookCategory,
      filmReference: newLookFilmRef.trim() || undefined,
      moodKeywords: newLookKeywords
        .split(',')
        .map((k) => k.trim())
        .filter(Boolean),
      description: newLookDesc.trim() || 'Director visual reference note.',
      mediaId: media?.id,
      imageUrl: media?.url,
      linkedSceneIds: [],
      provenance: 'user_provided',
    });
    setNewLookTitle('');
    setNewLookFilmRef('');
    setNewLookKeywords('');
    setNewLookDesc('');
    setNewLookMediaId('');
    onNotify('Added Lookbook reference card.');
  };

  const handleAddSwatch = () => {
    if (!newSwatchName.trim()) return;
    const next: ColorSwatch[] = [
      ...vision.colorPalette,
      {
        id: uid('sw'),
        name: newSwatchName.trim(),
        hex: newSwatchHex,
        role: newSwatchRole.trim() || 'Accent',
      },
    ];
    updateDirectorsVision({ colorPalette: next, provenance: 'user_provided' });
    setNewSwatchName('');
    onNotify(`Added color swatch "${newSwatchName.trim()}".`);
  };

  const handleAddShot = () => {
    const activeBp = ensurePersistedBp();
    if (!activeBp || activeBp.scenePlans.length === 0) {
      handleInitBlueprintFromScenes();
      return;
    }
    const targetSceneId = newShotSceneId || activeBp.scenePlans[0].id;
    const targetScene = activeBp.scenePlans.find((s) => s.id === targetSceneId) ?? activeBp.scenePlans[0];
    const created = addBlueprintShotPlan({
      scenePlanId: targetScene.id,
      shotType: newShotType,
      cameraAngle: newShotAngle,
      lens: newShotLens,
      focalPerspective: 'Balanced spatial depth',
      cameraMovement: newShotMove,
      characterBlocking: 'Subject positioned in primary key light',
      subjectAction: newShotAction.trim() || `Dramatic beat in ${targetScene.title}`,
      composition: 'Rule of thirds with clean headroom',
      durationSec: Math.max(1, Number(newShotDur) || 4),
      transition: 'cut',
      plannedCutType: newShotCut,
      dialogue: '',
      voiceoverCue: '',
      musicCue: activeBp.audioPlan.musicDirection,
      sfxCue: '',
      visualContinuityRefs: [targetScene.location, targetScene.timeOfDay].filter(Boolean),
      characterIds: targetScene.requiredCharacterIds,
      continuityRequirements: targetScene.continuityRequirements,
      coverageStatus: 'planned',
      priority: 'coverage',
    });
    if (created) {
      setNewShotAction('');
      onNotify(`Added Shot ${created.shotCode || created.shotOrder} (${created.shotType}) to ${targetScene.title}.`);
    }
  };

  const handleAutoAddMissingCoverage = () => {
    const activeBp = ensurePersistedBp();
    if (!activeBp || !coverageReport) return;
    let addedCount = 0;
    for (const gap of coverageReport.gaps) {
      if (gap.kind === 'no_shots' || gap.kind === 'missing_establishing') {
        addBlueprintShotPlan({
          scenePlanId: gap.scenePlanId,
          shotType: 'Establishing Wide',
          cameraAngle: 'Eye-Level',
          lens: '24mm Wide',
          focalPerspective: 'Wide environmental geography',
          cameraMovement: 'Slow Dolly In',
          characterBlocking: 'Full environment and subject entry',
          subjectAction: `Establish geography and mood for ${gap.sceneTitle}`,
          composition: 'Layered foreground, midground, and horizon',
          durationSec: 4,
          transition: 'cut',
          plannedCutType: 'Hard Cut',
          dialogue: '',
          voiceoverCue: '',
          musicCue: activeBp.audioPlan.musicDirection,
          sfxCue: 'Room tone / ambient bed',
          visualContinuityRefs: [],
          characterIds: [],
          continuityRequirements: 'Preserve spatial orientation and key light direction',
          coverageStatus: 'planned',
          priority: 'essential',
        });
        addedCount += 1;
      } else if (gap.kind === 'missing_closeup') {
        addBlueprintShotPlan({
          scenePlanId: gap.scenePlanId,
          shotType: 'Close-Up',
          cameraAngle: 'Eye-Level',
          lens: '85mm Portrait Tele',
          focalPerspective: 'Shallow depth emotional isolation',
          cameraMovement: 'Static / Locked',
          characterBlocking: 'Tight eyeline reaction',
          subjectAction: `Emotional reaction / detail beat in ${gap.sceneTitle}`,
          composition: 'Tight single framing on eyes',
          durationSec: 3,
          transition: 'cut',
          plannedCutType: 'J-Cut / L-Cut',
          dialogue: '',
          voiceoverCue: '',
          musicCue: activeBp.audioPlan.musicDirection,
          sfxCue: '',
          visualContinuityRefs: [],
          characterIds: [],
          continuityRequirements: 'Match eyeline & skin highlight direction from master shot',
          coverageStatus: 'planned',
          priority: 'coverage',
        });
        addedCount += 1;
      }
    }
    if (addedCount > 0) {
      onNotify(`Added ${addedCount} coverage shot(s) to resolve scene gaps.`);
    } else {
      onNotify('All scenes already have balanced Establishing + Close-Up coverage.');
    }
  };

  const handleReconcileTimings = () => {
    const activeBp = ensurePersistedBp();
    if (!activeBp || activeBp.shotPlans.length === 0) return;
    const target = activeBp.creativeDirection.targetDurationSec || 30;
    const sum = activeBp.shotPlans.reduce((a, s) => a + Math.max(1, s.durationSec), 0);
    const factor = target / Math.max(1, sum);
    const updatedShots = activeBp.shotPlans.map((sh) => ({
      ...sh,
      durationSec: Math.max(2, Math.round(sh.durationSec * factor)),
    }));
    const nextSum = updatedShots.reduce((a, s) => a + s.durationSec, 0);
    updateProductionBlueprint(
      {
        shotPlans: updatedShots,
        technicalSettings: {
          ...activeBp.technicalSettings,
          shotDurationSumSec: nextSum,
          expectedEditorialCuts: updatedShots.length,
        },
      },
      'Reconciled Shot List Timings'
    );
    onNotify(`Reconciled ${updatedShots.length} shot timings to ${nextSum}s (target ${target}s).`);
  };

  const filteredLookbook = useMemo(() => {
    if (lookbookCategoryFilter === 'all') return vision.lookbookItems;
    return vision.lookbookItems.filter((item) => item.category === lookbookCategoryFilter);
  }, [vision.lookbookItems, lookbookCategoryFilter]);

  const filteredShots = useMemo(() => {
    if (!bp) return [];
    const q = shotSearch.trim().toLowerCase();
    return bp.shotPlans.filter((sh) => {
      if (sceneFilter !== 'all' && sh.scenePlanId !== sceneFilter) return false;
      if (!q) return true;
      const hay = `${sh.shotCode || ''} ${sh.shotType} ${sh.cameraAngle} ${sh.lens} ${sh.subjectAction} ${sh.characterBlocking}`.toLowerCase();
      return hay.includes(q);
    });
  }, [bp, sceneFilter, shotSearch]);

  return (
    <div className="max-w-6xl mx-auto space-y-4 text-xs">
      {/* Header & Sub-View Switcher */}
      <div className="p-4 rounded-xl bg-[#121215] border border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-bold text-white flex items-center gap-2">
            <Clapperboard className="w-4 h-4 text-[#F04B5B]" />
            <span>Director&apos;s Vision, Lookbook &amp; Master Shot List</span>
          </h2>
          <p className="text-[11px] text-zinc-400 mt-0.5">
            Define visual treatment, color palette, lookbook references, per-scene blocking, and shot coverage synced to Board &amp; Image.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5 bg-[#09090B] p-1 rounded-lg border border-white/[0.08]">
          {(
            [
              { id: 'shotlist', label: `Shot List (${bp?.shotPlans.length ?? 0})`, icon: Camera },
              { id: 'treatment', label: 'Treatment & Color Bible', icon: Palette },
              { id: 'lookbook', label: `Lookbook (${vision.lookbookItems.length})`, icon: ImageIcon },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`h-7 px-3 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
                  active
                    ? 'bg-[#F04B5B]/25 text-white border border-[#F04B5B]/50'
                    : 'text-zinc-400 hover:text-zinc-200 hover:bg-white/[0.04] border border-transparent'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-VIEW 1: TREATMENT, COLOR BIBLE & SCENE DIRECTION SHEETS */}
      {subView === 'treatment' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[#121215] border border-white/[0.08] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-white text-[13px]">Director&apos;s Treatment &amp; Cinematography</span>
                <span className="px-2 py-0.5 rounded bg-cyan-500/10 border border-cyan-500/30 text-[10px] font-mono text-cyan-300">
                  {vision.provenance}
                </span>
              </div>
              <button
                type="button"
                onClick={() => void handleGenerateTreatment()}
                disabled={aiBusy !== null}
                className="h-7 px-3 rounded-lg bg-[#F04B5B]/20 hover:bg-[#F04B5B]/35 border border-[#F04B5B]/45 text-[#FCA5A5] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {aiBusy === 'treatment' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>AI Draft Treatment</span>
              </button>
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-zinc-400 font-medium">Director&apos;s Treatment / Creative Statement</label>
              <textarea
                value={vision.treatment}
                onChange={(e) => updateDirectorsVision({ treatment: e.target.value, provenance: 'user_provided' })}
                rows={4}
                placeholder="Describe visual grammar, emotional arc, camera restraint vs momentum, and aesthetic voice..."
                className="w-full p-3 rounded-lg bg-[#09090B] border border-white/10 text-[12px] leading-relaxed text-zinc-100 focus:outline-none focus:border-[#F04B5B]"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-[11px] text-zinc-400 font-medium">Visual &amp; Lens Approach</label>
                <input
                  value={vision.visualApproach}
                  onChange={(e) => updateDirectorsVision({ visualApproach: e.target.value, provenance: 'user_provided' })}
                  placeholder="e.g., 35mm Anamorphic, shallow focus isolation, grounded eye-level..."
                  className={`w-full h-9 px-3 rounded-lg ${THEME.inputBg} text-[12px] text-zinc-100 focus:outline-none focus:border-${THEME.accent.replace('text-', 'border-')}`}
                />
              </div>
              <div className="space-y-1">
                <label className="text-[11px] text-zinc-400 font-medium">Lighting &amp; Atmosphere Philosophy</label>
                <input
                  value={vision.lightingPhilosophy}
                  onChange={(e) => updateDirectorsVision({ lightingPhilosophy: e.target.value, provenance: 'user_provided' })}
                  placeholder="e.g., Motivated practical tungsten vs cool sodium night fill..."
                  className={`w-full h-9 px-3 rounded-lg ${THEME.inputBg} text-[12px] text-zinc-100 focus:outline-none focus:border-${THEME.accent.replace('text-', 'border-')}`}
                />
              </div>
            </div>
          </div>

          {/* Color Palette Bible */}
          <div className={`p-4 rounded-xl ${THEME.bgCard} border ${THEME.borderPrimary} space-y-3`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-white text-[13px] flex items-center gap-1.5">
                <Palette className="w-4 h-4 text-cyan-400" />
                <span>Color Bible &amp; Palette Swatches ({vision.colorPalette.length})</span>
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
              {vision.colorPalette.map((sw) => (
                <div
                  key={sw.id}
                  className={`p-2.5 rounded-lg ${THEME.inputBg} border ${THEME.borderPrimary} flex items-center gap-2.5`}
                >
                  <input
                    type="color"
                    value={sw.hex}
                    onChange={(e) => {
                      const next = vision.colorPalette.map((item) =>
                        item.id === sw.id ? { ...item, hex: e.target.value } : item
                      );
                      updateDirectorsVision({ colorPalette: next, provenance: 'user_provided' });
                    }}
                    className="w-8 h-8 rounded border border-white/15 bg-transparent cursor-pointer shrink-0"
                    title="Pick swatch color"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-white text-[11.5px] truncate">{sw.name}</div>
                    <div className="text-[10px] text-zinc-400 truncate">{sw.role} · {sw.hex.toUpperCase()}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const next = vision.colorPalette.filter((item) => item.id !== sw.id);
                      updateDirectorsVision({ colorPalette: next, provenance: 'user_provided' });
                    }}
                    className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer"
                    title="Remove swatch"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <input
                type="color"
                value={newSwatchHex}
                onChange={(e) => setNewSwatchHex(e.target.value)}
                className="w-8 h-8 rounded border border-white/15 bg-transparent cursor-pointer"
              />
              <input
                value={newSwatchName}
                onChange={(e) => setNewSwatchName(e.target.value)}
                placeholder="Swatch name (e.g., Neon Rim)"
                className={`h-8 px-2.5 rounded-lg ${THEME.inputBg} text-[11px] text-white w-44`}
              />
              <input
                value={newSwatchRole}
                onChange={(e) => setNewSwatchRole(e.target.value)}
                placeholder="Role (e.g., Rim highlight)"
                className={`h-8 px-2.5 rounded-lg ${THEME.inputBg} text-[11px] text-white w-44`}
              />
              <button
                type="button"
                onClick={handleAddSwatch}
                className="h-8 px-3 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] text-white inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Swatch</span>
              </button>
            </div>
          </div>

          {/* Scene Direction Sheets */}
          <div className={`p-4 rounded-xl ${THEME.bgCard} border ${THEME.borderPrimary} space-y-3`}>
            <div className="font-semibold text-white text-[13px] flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-cyan-400" />
              <span>Scene Direction Sheets ({bp?.scenePlans.length ?? 0} Scenes)</span>
            </div>
            {!bp || bp.scenePlans.length === 0 ? (
              <div className={`p-5 rounded-lg ${THEME.inputBg} border border-dashed ${THEME.borderPrimary} text-center text-[11px] text-zinc-400`}>
                No scenes in Blueprint yet. Switch to Shot List or build Blueprint to annotate per-scene blocking &amp; screen direction.
              </div>
            ) : (
              <div className="space-y-2.5">
                {bp.scenePlans.map((sp) => {
                  const note = vision.sceneDirections[sp.id];
                  return (
                    <div key={sp.id} className={`p-3 rounded-lg ${THEME.inputBg} border ${THEME.borderPrimary} space-y-2`}>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-white text-[12px]">
                          Scene {sp.order}: {sp.title}
                        </span>
                        <span className="text-[10px] font-mono text-zinc-400">
                          {sp.location} · {sp.timeOfDay} · {sp.shotIds.length} shots
                        </span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                        <input
                          value={note?.blockingNotes ?? ''}
                          onChange={(e) => upsertSceneDirection(sp.id, { blockingNotes: e.target.value })}
                          placeholder="Actor blocking & staging..."
                          className={`h-8 px-2.5 rounded ${THEME.bgCard} border ${THEME.borderPrimary} text-[11px] text-zinc-100`}
                        />
                        <input
                          value={note?.screenDirection ?? ''}
                          onChange={(e) => upsertSceneDirection(sp.id, { screenDirection: e.target.value })}
                          placeholder="Screen direction (e.g., L -> R axis)"
                          className={`h-8 px-2.5 rounded ${THEME.bgCard} border ${THEME.borderPrimary} text-[11px] text-zinc-100`}
                        />
                        <input
                          value={note?.cameraIntent ?? ''}
                          onChange={(e) => upsertSceneDirection(sp.id, { cameraIntent: e.target.value })}
                          placeholder="Camera emotional intent..."
                          className={`h-8 px-2.5 rounded ${THEME.bgCard} border ${THEME.borderPrimary} text-[11px] text-zinc-100`}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-VIEW 2: VISUAL LOOKBOOK */}
      {subView === 'lookbook' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl bg-[#121215] border border-white/[0.08] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {LOOKBOOK_CATEGORIES.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setLookbookCategoryFilter(cat.id)}
                    className={`h-7 px-2.5 rounded-lg text-[11px] border cursor-pointer ${
                      lookbookCategoryFilter === cat.id
                        ? 'bg-[#F04B5B]/20 border-[#F04B5B]/50 text-white'
                        : 'bg-[#09090B] border-white/10 text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {cat.label}
                  </button>
                ))}
              </div>
              <button
                type="button"
                onClick={() => void handleSuggestLookbook()}
                disabled={aiBusy !== null}
                className="h-7 px-3 rounded-lg bg-[#F04B5B]/20 hover:bg-[#F04B5B]/35 border border-[#F04B5B]/45 text-[#FCA5A5] text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
              >
                {aiBusy === 'lookbook' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                <span>AI Suggest Lookbook Cards</span>
              </button>
            </div>

            {/* Add Lookbook Card */}
            <div className="p-3 rounded-lg bg-[#09090B] border border-white/[0.08] grid grid-cols-1 md:grid-cols-6 gap-2">
              <input
                value={newLookTitle}
                onChange={(e) => setNewLookTitle(e.target.value)}
                placeholder="Reference title..."
                className="md:col-span-2 h-8 px-2.5 rounded bg-[#151519] border border-white/10 text-[11px] text-white"
              />
              <select
                value={newLookCategory}
                onChange={(e) => setNewLookCategory(e.target.value as LookbookCategory)}
                className="h-8 px-2 rounded bg-[#151519] border border-white/10 text-[11px] text-white"
              >
                {LOOKBOOK_CATEGORIES.filter((c) => c.id !== 'all').map((c) => (
                  <option key={c.id} value={c.id}>{c.label}</option>
                ))}
              </select>
              <input
                value={newLookFilmRef}
                onChange={(e) => setNewLookFilmRef(e.target.value)}
                placeholder="Film / DP reference..."
                className="h-8 px-2.5 rounded bg-[#151519] border border-white/10 text-[11px] text-white"
              />
              <input
                value={newLookKeywords}
                onChange={(e) => setNewLookKeywords(e.target.value)}
                placeholder="Keywords (comma separated)"
                className="h-8 px-2.5 rounded bg-[#151519] border border-white/10 text-[11px] text-white"
              />
              <select
                value={newLookMediaId}
                onChange={(e) => setNewLookMediaId(e.target.value)}
                className="h-8 px-2 rounded bg-[#151519] border border-white/10 text-[11px] text-white"
              >
                <option value="">No Vault Image</option>
                {(project.mediaLibrary ?? [])
                  .filter((m) => m.kind === 'image')
                  .map((m) => (
                    <option key={m.id} value={m.id}>{m.name}</option>
                  ))}
              </select>
              <input
                value={newLookDesc}
                onChange={(e) => setNewLookDesc(e.target.value)}
                placeholder="Visual note: lighting motivation, lens texture, atmosphere..."
                className="md:col-span-5 h-8 px-2.5 rounded bg-[#151519] border border-white/10 text-[11px] text-white"
              />
              <button
                type="button"
                onClick={handleAddLookbookCard}
                className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Card</span>
              </button>
            </div>
          </div>

          {filteredLookbook.length === 0 ? (
            <div className="p-8 rounded-xl bg-[#121215] border border-dashed border-white/[0.1] text-center space-y-1.5">
              <Eye className="w-6 h-6 text-zinc-500 mx-auto" />
              <div className="text-[12.5px] font-medium text-zinc-200">No Lookbook references yet</div>
              <p className="text-[11px] text-zinc-500">
                Add lighting, framing, texture, or film references above, or click AI Suggest Lookbook Cards.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {filteredLookbook.map((item) => (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl bg-[#121215] border border-white/[0.08] flex flex-col justify-between gap-2.5"
                >
                  <div className="space-y-2">
                    {item.imageUrl && (
                      <div className="h-32 rounded-lg overflow-hidden bg-black/50 border border-white/10">
                        <img src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
                      </div>
                    )}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <span className="px-1.5 py-0.5 rounded bg-white/[0.06] border border-white/10 text-[9.5px] uppercase font-mono text-zinc-300">
                          {item.category}
                        </span>
                        <h3 className="font-semibold text-white text-[12.5px] mt-1">{item.title}</h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => deleteLookbookItem(item.id)}
                        className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer"
                        title="Delete lookbook card"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    {item.filmReference && (
                      <div className="text-[10.5px] text-amber-300/90 font-mono">Ref: {item.filmReference}</div>
                    )}
                    <p className="text-[11px] text-zinc-300 leading-relaxed">{item.description}</p>
                    {item.moodKeywords.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {item.moodKeywords.map((kw, idx) => (
                          <span key={`${kw}_${idx}`} className="px-1.5 py-0.5 rounded bg-[#09090B] border border-white/10 text-[9.5px] text-zinc-400">
                            #{kw}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center justify-between text-[9.5px] text-zinc-500 pt-1 border-t border-white/[0.06]">
                    <span>{item.provenance}</span>
                    <span>{new Date(item.updatedAt).toLocaleDateString()}</span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* SUB-VIEW 3: MASTER SHOT LIST EDITOR & COVERAGE INTELLIGENCE */}
      {subView === 'shotlist' && (
        <div className="space-y-4">
          {!bp ? (
            <div className="p-8 rounded-xl bg-[#121215] border border-dashed border-white/[0.12] text-center space-y-3">
              <Camera className="w-7 h-7 text-[#F04B5B] mx-auto" />
              <div className="text-[13px] font-semibold text-white">No Blueprint or Scene Structure Initialized</div>
              <p className="text-[11px] text-zinc-400 max-w-md mx-auto">
                Initialize the Shot List workspace to plan shots, camera lenses, movement, blocking, and coverage intelligence.
              </p>
              <button
                type="button"
                onClick={handleInitBlueprintFromScenes}
                className="h-8 px-4 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] text-white font-semibold text-[11.5px] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Initialize Shot List</span>
              </button>
            </div>
          ) : (
            <>
              {/* Coverage Intelligence Summary */}
              {coverageReport && (
                <div className="p-3.5 rounded-xl bg-[#121215] border border-white/[0.08] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="px-2.5 py-1 rounded-lg bg-[#09090B] border border-white/10 font-mono text-[11px] text-white">
                        Coverage: {coverageReport.coveredScenes}/{coverageReport.totalScenes} Scenes
                      </span>
                      <span className="px-2.5 py-1 rounded-lg bg-[#09090B] border border-white/10 font-mono text-[11px] text-zinc-200">
                        {coverageReport.totalShots} Shots
                      </span>
                      <span
                        className={`px-2.5 py-1 rounded-lg bg-[#09090B] border font-mono text-[11px] ${
                          Math.abs(coverageReport.runtimeDriftSec) > 5
                            ? 'border-amber-400/40 text-amber-300'
                            : 'border-emerald-500/40 text-emerald-300'
                        }`}
                      >
                        Runtime: {coverageReport.totalDurationSec}s / {coverageReport.targetDurationSec}s
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      {Math.abs(coverageReport.runtimeDriftSec) > 5 && (
                        <button
                          type="button"
                          onClick={handleReconcileTimings}
                          className="h-7 px-2.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/40 text-amber-200 text-[10.5px] font-medium cursor-pointer"
                        >
                          Reconcile Timings
                        </button>
                      )}
                      {coverageReport.gaps.some((g) => g.kind !== 'missing_continuity') && (
                        <button
                          type="button"
                          onClick={handleAutoAddMissingCoverage}
                          className="h-7 px-2.5 rounded-lg bg-[#F04B5B]/20 hover:bg-[#F04B5B]/35 border border-[#F04B5B]/45 text-[#FCA5A5] text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>Fill Coverage Gaps</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          ensurePersistedBp();
                          const res = syncShotPlansToScenes();
                          onNotify(`Synced Shot List to Board (+${res.added} new, ${res.updated} updated shots).`);
                        }}
                        className="h-7 px-2.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-emerald-200 text-[10.5px] font-medium inline-flex items-center gap-1 cursor-pointer"
                      >
                        <RefreshCw className="w-3 h-3" />
                        <span>Sync to Board</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handoffToPage('storyboard', 'Shot List handed off to Storyboard.')}
                        className="h-7 px-2.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 text-[10.5px] font-medium cursor-pointer"
                      >
                        Open Board
                      </button>
                    </div>
                  </div>

                  {coverageReport.gaps.length > 0 ? (
                    <div className="space-y-1">
                      <button
                        type="button"
                        onClick={() => setShowGapDetails((v) => !v)}
                        className="text-[10.5px] text-amber-300 flex items-center gap-1.5 cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>
                          {coverageReport.gaps.length} Coverage Advisory Item(s) — {showGapDetails ? 'Hide' : 'Show'}
                        </span>
                      </button>
                      {showGapDetails && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-1.5 pt-1">
                          {coverageReport.gaps.map((g, i) => (
                            <div
                              key={`${g.scenePlanId}_${g.kind}_${i}`}
                              className={`px-2.5 py-1.5 rounded-lg border text-[10.5px] ${
                                g.severity === 'critical'
                                  ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                                  : g.severity === 'warning'
                                    ? 'bg-amber-500/10 border-amber-500/35 text-amber-200'
                                    : 'bg-white/[0.03] border-white/10 text-zinc-300'
                              }`}
                            >
                              {g.message}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="flex items-center gap-1.5 text-[11px] text-emerald-300">
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>All scenes have Establishing, Close-Up, and Continuity coverage.</span>
                    </div>
                  )}
                </div>
              )}

              {/* Filter + Add Shot Toolbar */}
              <div className="p-3.5 rounded-xl bg-[#121215] border border-white/[0.08] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={sceneFilter}
                      onChange={(e) => setSceneFilter(e.target.value)}
                      className="h-8 px-2.5 rounded-lg bg-[#09090B] border border-white/10 text-[11px] text-white"
                    >
                      <option value="all">All Scenes ({bp.scenePlans.length})</option>
                      {bp.scenePlans.map((sp) => (
                        <option key={sp.id} value={sp.id}>
                          Scene {sp.order}: {sp.title} ({sp.shotIds.length})
                        </option>
                      ))}
                    </select>
                    <input
                      value={shotSearch}
                      onChange={(e) => setShotSearch(e.target.value)}
                      placeholder="Filter shots by lens, angle, action..."
                      className="h-8 px-2.5 rounded-lg bg-[#09090B] border border-white/10 text-[11px] text-white w-56"
                    />
                  </div>
                  <div className="text-[10.5px] text-zinc-400 font-mono">
                    Showing {filteredShots.length} of {bp.shotPlans.length} shots
                  </div>
                </div>

                {/* Add Shot Form */}
                <div className="pt-2 border-t border-white/[0.06] grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-2">
                  <select
                    value={newShotSceneId || bp.scenePlans[0]?.id || ''}
                    onChange={(e) => setNewShotSceneId(e.target.value)}
                    className="h-8 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                  >
                    {bp.scenePlans.map((sp) => (
                      <option key={sp.id} value={sp.id}>S{sp.order} · {sp.title}</option>
                    ))}
                  </select>
                  <select
                    value={newShotType}
                    onChange={(e) => setNewShotType(e.target.value)}
                    className="h-8 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                  >
                    {SHOT_TYPE_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <select
                    value={newShotAngle}
                    onChange={(e) => setNewShotAngle(e.target.value)}
                    className="h-8 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                  >
                    {CAMERA_ANGLE_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <select
                    value={newShotLens}
                    onChange={(e) => setNewShotLens(e.target.value)}
                    className="h-8 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                  >
                    {LENS_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <select
                    value={newShotMove}
                    onChange={(e) => setNewShotMove(e.target.value)}
                    className="h-8 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                  >
                    {MOVEMENT_OPTIONS.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <select
                    value={newShotCut}
                    onChange={(e) => setNewShotCut(e.target.value as BlueprintShotPlan['plannedCutType'])}
                    className="h-8 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                  >
                    {CUT_TYPES.map((opt) => <option key={opt} value={opt}>{opt}</option>)}
                  </select>
                  <input
                    type="number"
                    min={1}
                    max={60}
                    value={newShotDur}
                    onChange={(e) => setNewShotDur(Math.max(1, Number(e.target.value) || 4))}
                    className="h-8 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] font-mono text-white text-center"
                    title="Duration (seconds)"
                  />
                  <button
                    type="button"
                    onClick={handleAddShot}
                    className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-white font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    <span>Add Shot</span>
                  </button>
                  <input
                    value={newShotAction}
                    onChange={(e) => setNewShotAction(e.target.value)}
                    placeholder="Subject action / visual beat description for the new shot..."
                    className="col-span-2 sm:col-span-4 lg:col-span-8 h-8 px-2.5 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                  />
                </div>
              </div>

              {/* Shot List Cards */}
              <div className="space-y-2">
                {filteredShots.map((sh) => {
                  const parentScene = bp.scenePlans.find((sp) => sp.id === sh.scenePlanId);
                  return (
                    <div
                      key={sh.id}
                      className="p-3 rounded-xl bg-[#121215] border border-white/[0.08] space-y-2 hover:border-white/15"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="px-2 py-0.5 rounded bg-[#F04B5B]/20 border border-[#F04B5B]/40 font-mono text-[10.5px] font-bold text-[#FCA5A5]">
                            {sh.shotCode || `#${sh.shotOrder}`}
                          </span>
                          <span className="font-semibold text-white text-[12px] flex items-center gap-1.5">
                            <Film className="w-3.5 h-3.5 text-zinc-400" />
                            <span>
                              Scene {parentScene?.order ?? '?'} · {parentScene?.title || 'Scene'}
                            </span>
                          </span>
                          <select
                            value={sh.coverageStatus ?? 'planned'}
                            onChange={(e) => {
                              ensurePersistedBp();
                              updateBlueprintShotPlan(sh.id, {
                                coverageStatus: e.target.value as BlueprintShotPlan['coverageStatus'],
                              });
                            }}
                            className="h-6 px-1.5 rounded bg-[#09090B] border border-white/10 text-[10px] text-zinc-300"
                          >
                            <option value="planned">Planned</option>
                            <option value="covered">Covered</option>
                            <option value="missing">Needs Coverage</option>
                          </select>
                          <select
                            value={sh.priority ?? 'coverage'}
                            onChange={(e) => {
                              ensurePersistedBp();
                              updateBlueprintShotPlan(sh.id, {
                                priority: e.target.value as BlueprintShotPlan['priority'],
                              });
                            }}
                            className="h-6 px-1.5 rounded bg-[#09090B] border border-white/10 text-[10px] text-zinc-300"
                          >
                            <option value="essential">Essential</option>
                            <option value="coverage">Coverage</option>
                            <option value="insert">Insert</option>
                          </select>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              ensurePersistedBp();
                              reorderBlueprintShotPlan(sh.id, 'up');
                            }}
                            className="h-6 w-6 rounded bg-[#09090B] border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
                            title="Move shot up"
                          >
                            <ArrowUp className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              ensurePersistedBp();
                              reorderBlueprintShotPlan(sh.id, 'down');
                            }}
                            className="h-6 w-6 rounded bg-[#09090B] border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
                            title="Move shot down"
                          >
                            <ArrowDown className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              ensurePersistedBp();
                              const { id: _id, shotOrder: _order, shotCode: _code, ...rest } = sh;
                              addBlueprintShotPlan(rest);
                              onNotify(`Duplicated shot ${sh.shotCode || sh.shotOrder}.`);
                            }}
                            className="h-6 w-6 rounded bg-[#09090B] border border-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
                            title="Duplicate shot"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              ensurePersistedBp();
                              deleteBlueprintShotPlan(sh.id);
                              onNotify(`Removed shot ${sh.shotCode || sh.shotOrder}.`);
                            }}
                            className="h-6 w-6 rounded bg-[#09090B] border border-white/10 text-zinc-400 hover:text-rose-400 flex items-center justify-center cursor-pointer"
                            title="Delete shot"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        </div>
                      </div>

                      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
                        <input
                          value={sh.shotType}
                          onChange={(e) => {
                            ensurePersistedBp();
                            updateBlueprintShotPlan(sh.id, { shotType: e.target.value });
                          }}
                          placeholder="Shot Type"
                          className="h-7 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                        />
                        <input
                          value={sh.cameraAngle}
                          onChange={(e) => {
                            ensurePersistedBp();
                            updateBlueprintShotPlan(sh.id, { cameraAngle: e.target.value });
                          }}
                          placeholder="Camera Angle"
                          className="h-7 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                        />
                        <input
                          value={sh.lens}
                          onChange={(e) => {
                            ensurePersistedBp();
                            updateBlueprintShotPlan(sh.id, { lens: e.target.value });
                          }}
                          placeholder="Lens"
                          className="h-7 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                        />
                        <input
                          value={sh.cameraMovement}
                          onChange={(e) => {
                            ensurePersistedBp();
                            updateBlueprintShotPlan(sh.id, { cameraMovement: e.target.value });
                          }}
                          placeholder="Movement"
                          className="h-7 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                        />
                        <select
                          value={sh.plannedCutType}
                          onChange={(e) => {
                            ensurePersistedBp();
                            updateBlueprintShotPlan(sh.id, {
                              plannedCutType: e.target.value as BlueprintShotPlan['plannedCutType'],
                            });
                          }}
                          className="h-7 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] text-white"
                        >
                          {CUT_TYPES.map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                        <div className="flex items-center gap-1">
                          <input
                            type="number"
                            min={1}
                            max={120}
                            value={sh.durationSec}
                            onChange={(e) => {
                              ensurePersistedBp();
                              updateBlueprintShotPlan(sh.id, {
                                durationSec: Math.max(1, Number(e.target.value) || 1),
                              });
                            }}
                            className="w-full h-7 px-2 rounded bg-[#09090B] border border-white/10 text-[11px] font-mono text-amber-300 text-center"
                          />
                          <span className="text-[10px] text-zinc-500">s</span>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                        <input
                          value={sh.subjectAction}
                          onChange={(e) => {
                            ensurePersistedBp();
                            updateBlueprintShotPlan(sh.id, { subjectAction: e.target.value });
                          }}
                          placeholder="Subject action & visual beat..."
                          className="h-7 px-2.5 rounded bg-[#09090B] border border-white/10 text-[11px] text-zinc-200"
                        />
                        <input
                          value={sh.continuityRequirements ?? ''}
                          onChange={(e) => {
                            ensurePersistedBp();
                            updateBlueprintShotPlan(sh.id, { continuityRequirements: e.target.value });
                          }}
                          placeholder="Continuity / eyeline / prop note..."
                          className="h-7 px-2.5 rounded bg-[#09090B] border border-white/10 text-[11px] text-zinc-300"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>

              {bp.shotPlans.length > 0 && (
                <div className="flex items-center justify-between p-3 rounded-xl bg-[#121215] border border-white/[0.08] text-[11px] text-zinc-400">
                  <span className="flex items-center gap-1.5 text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>Edits to Shot List stay linked to Blueprint &amp; push cleanly to Board.</span>
                  </span>
                </div>
              )}
            </>
          )}
        </div>
      )}
    </div>
  );
}
