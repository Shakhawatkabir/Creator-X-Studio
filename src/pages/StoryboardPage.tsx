import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowRight,
  ArrowUp,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Copy,
  Download,
  Edit3,
  Film,
  GripVertical,
  History,
  Image as ImageIcon,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  Maximize2,
  MoreVertical,
  PanelLeft,
  PanelRight,
  Plus,
  Presentation,
  RefreshCw,
  RotateCcw,
  Rows3,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Video,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { ShotSyncBadge } from '../components/ui/ShotSyncBadge';
import { StudioModal } from '../design';
import {
  formatGenerationError,
  generateAIImage,
  generateAIText,
  upscaleImageLocal,
  type FormattedGenerationError,
  type ImageReferenceInput,
} from '../services/aiEngine';
import { synthesizeBlueprintFromLegacyProject } from '../services/flowPipeline';
import { evaluateStageValidation } from '../services/approvalEngine';
import { persistImageSourceToVault } from '../utils/mediaDb';
import { exportStoryboardCsv } from '../utils/exporters';
import { buildIndexedSceneMediaAsset } from '../utils/studioHelpers';
import { sceneGraphId, shotGraphId } from '../services/projectGraph';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { QuickOptionSelect } from '../components/ui/QuickOptionSelect';
import { MediaLightboxModal } from '../components/ui/MediaLightboxModal';
import { GenerationErrorBanner } from '../components/ui/GenerationErrorBanner';
import { buildInheritedShotPrompt } from '../services/promptInheritance';
import type { BlueprintScenePlan, SceneItem } from '../types/studio';

type ViewMode = 'accordion' | 'grid' | 'strip' | 'list' | 'presentation';
type FilterMode = 'all' | 'incomplete' | 'no-frames' | 'approved';

const SHOT_TYPES = [
  'Establishing Wide',
  'Wide Shot',
  'Medium Shot',
  'Medium Close-Up',
  'Close-Up',
  'Extreme Close-Up',
  'Over-the-Shoulder',
  'POV',
];

const CAMERA_ANGLES = [
  'Eye-Level',
  'Low Angle',
  'High Angle',
  'Dutch Tilt',
  'Top-Down / Birdseye',
];

const CAMERA_MOVES = [
  'Static / Locked',
  'Slow Dolly In',
  'Slow Dolly Out',
  'Lateral Tracking Shot',
  'Crane Down',
  'Handheld Micro-Drift',
  'Drone Orbit',
  'Whip Pan',
];

const TIME_OF_DAY = ['Dawn', 'Day', 'Golden Hour', 'Blue Hour / Dusk', 'Night', 'Interior Neutral'];

function getStatusBadge(status?: SceneItem['approvalStatus']) {
  if (status === 'approved') {
    return {
      label: 'Approved',
      cls: 'border-[#34D399]/40 bg-[#34D399]/10 text-[#34D399]',
    };
  }
  if (status === 'in_review') {
    return {
      label: 'In Review',
      cls: 'border-[#E7A33E]/40 bg-[#E7A33E]/10 text-[#E7A33E]',
    };
  }
  return {
    label: 'Draft',
    cls: 'border-[#292929] bg-[#222222] text-[#A1A1AA]',
  };
}

export function StoryboardPage() {
  const {
    project,
    selectedSceneId,
    engineSettings,
    saveState,
    setSelectedSceneId,
    addScene,
    addCameraAngleShot,
    syncPipelineAcrossPages,
    updateScene,
    saveShotPromptRevision,
    updateProjectMeta,
    updateProductionBlueprint,
    duplicateScene,
    deleteScene,
    reorderScenes,
    batchUpdateScenes,
    appendSceneFrameVersion,
    addMediaAsset,
    addGenerationTask,
    updateGenerationTask,
    setStageApproval,
    handoffToPage,
  } = useStudioStore();

  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [stripMenuShotId, setStripMenuShotId] = useState<string | null>(null);
  const [showInspectorRuleOfThirds, setShowInspectorRuleOfThirds] = useState(true);
  const [stripInspectorOpen, setStripInspectorOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(256);
  const [rightWidth, setRightWidth] = useState(320);
  const [selectedPlanId, setSelectedPlanId] = useState<string | null>(null);
  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);
  const [confirmDeletePlanId, setConfirmDeletePlanId] = useState<string | null>(null);
  const [pushOverrideOpen, setPushOverrideOpen] = useState(false);
  const [coverageOpen, setCoverageOpen] = useState(false);
  const [coverageNote, setCoverageNote] = useState<string | null>(null);
  const [coverageBusy, setCoverageBusy] = useState(false);

  const [viewMode, setViewMode] = useState<ViewMode>('strip');
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [filterMode, setFilterMode] = useState<FilterMode>('all');
  const [search, setSearch] = useState('');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [generatingIds, setGeneratingIds] = useState<Record<string, boolean>>({});
  const [upscalingSceneId, setUpscalingSceneId] = useState<string | null>(null);
  const [savedGallerySceneId, setSavedGallerySceneId] = useState<string | null>(null);
  const [batchGenerating, setBatchGenerating] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [generationError, setGenerationError] = useState<FormattedGenerationError | null>(null);
  const retrySceneRef = useRef<(() => void) | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const selectedScene = useMemo(
    () => project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0] ?? null,
    [project.scenes, selectedSceneId]
  );

  const filteredScenes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return project.scenes.filter((s) => {
      if (filterMode === 'approved' && s.approvalStatus !== 'approved') return false;
      if (filterMode === 'no-frames' && s.startFrame.imageUrl) return false;
      if (
        filterMode === 'incomplete' &&
        Boolean(s.startFrame.imageUrl && s.description.trim() && s.approvalStatus === 'approved')
      ) {
        return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q) ||
        s.cameraMove.toLowerCase().includes(q)
      );
    });
  }, [project.scenes, filterMode, search]);

  const totalDuration = useMemo(
    () => Math.round(project.scenes.reduce((a, s) => a + s.durationSec, 0)),
    [project.scenes]
  );

  const approvedCount = useMemo(
    () => project.scenes.filter((s) => s.approvalStatus === 'approved').length,
    [project.scenes]
  );

  const continuityWarnings = useMemo(() => {
    const warnings: { sceneId: string; order: number; message: string }[] = [];
    project.scenes.forEach((s, idx) => {
      if (!s.startFrame.imageUrl) {
        warnings.push({
          sceneId: s.id,
          order: idx + 1,
          message: `S${String(idx + 1).padStart(2, '0')} "${s.title}" has no start frame.`,
        });
      } else if (
        s.videoVersions?.[0]?.sourceStartUrl &&
        s.startFrame.imageUrl &&
        s.videoVersions[0].sourceStartUrl !== s.startFrame.imageUrl
      ) {
        warnings.push({
          sceneId: s.id,
          order: idx + 1,
          message: `S${String(idx + 1).padStart(2, '0')} "${s.title}": Source frame changed after clip render — review in Video.`,
        });
      } else if (project.characters.length > 0 && s.characterIds.length === 0) {
        warnings.push({
          sceneId: s.id,
          order: idx + 1,
          message: `S${String(idx + 1).padStart(2, '0')} "${s.title}" has no linked character.`,
        });
      }
    });
    return warnings;
  }, [project.scenes, project.characters.length]);

  const handleGenerateFrame = async (scene: SceneItem) => {
    if (generatingIds[scene.id]) return;
    setGenerationError(null);
    retrySceneRef.current = () => {
      void handleGenerateFrame(scene);
    };
    setGeneratingIds((m) => ({ ...m, [scene.id]: true }));
    const sceneAppearanceList = project.sceneAppearances ?? [];
    const linkedChars = project.characters
      .filter((c) => scene.characterIds.includes(c.id))
      .map((c) => {
        const look = sceneAppearanceList.find(
          (a) => a.sceneId === scene.id && a.characterId === c.id
        );
        const wardrobe = look
          ? [look.outfit, look.clothingColorsAndMaterials, look.accessories, look.weatherOrDamageState]
              .filter(Boolean)
              .join(', ')
          : c.outfit;
        return `${c.name} (${c.appearance}, ${wardrobe})`;
      })
      .join('; ');
    const prompt = [
      scene.shotType || 'Cinematic shot',
      scene.cameraAngle ? `${scene.cameraAngle} angle` : '',
      scene.focalPerspective ? `${scene.focalPerspective} perspective` : '',
      scene.visualPrompt || scene.description || scene.title,
      linkedChars ? `Characters: ${linkedChars}` : '',
      scene.characterBlocking ? `Blocking: ${scene.characterBlocking}` : '',
      scene.subjectAction ? `Action: ${scene.subjectAction}` : '',
      scene.location ? `Location: ${scene.location}` : '',
      scene.timeOfDay ? `Time: ${scene.timeOfDay}` : '',
      scene.lighting ? `Lighting: ${scene.lighting}` : '',
      scene.props ? `Props: ${scene.props}` : '',
    ]
      .filter(Boolean)
      .join('. ');

    const taskId = addGenerationTask({
      workspace: 'storyboard',
      label: `Frame S${String(scene.order).padStart(2, '0')} · ${scene.title}`,
      status: 'processing',
      model: engineSettings.mode === 'local' ? 'ComfyUI' : 'Studio Image AI',
      promptSnapshot: prompt.slice(0, 140),
    });

    updateScene(scene.id, {
      startFrame: { ...scene.startFrame, status: 'generating', prompt },
    });

    try {
      const seed = Math.floor(Math.random() * 900000) + 100000;
      const charRefs: ImageReferenceInput[] = project.characters
        .filter((c) => scene.characterIds.includes(c.id))
        .flatMap((c) => {
          const mediaId =
            c.upscaledMediaId ||
            c.referenceMediaId ||
            c.turnaround?.frontMediaId ||
            c.turnaround?.threeQuarterMediaId ||
            c.turnaround?.backMediaId;
          const url =
            c.upscaledImageUrl ||
            c.referenceImageUrl ||
            c.turnaround?.front ||
            c.turnaround?.threeQuarter ||
            c.turnaround?.back;
          if (!mediaId && !url) return [];
          return [
            {
              mediaId,
              url,
              role: 'character' as const,
              weight: (c.lockLevel ?? 'hard') === 'hard' ? 0.9 : 0.72,
              label: c.name,
            },
          ];
        });

      const sceneRefs: ImageReferenceInput[] = [
        ...charRefs,
        ...(scene.environmentRefMediaId || scene.environmentRefUrl
          ? [
              {
                mediaId: scene.environmentRefMediaId,
                url: scene.environmentRefUrl,
                role: 'style' as const,
                weight: 0.72,
                label: `${scene.location || scene.title} Env/Angle`,
              },
            ]
          : []),
      ];

      const inherited = buildInheritedShotPrompt(project, scene, 'startFrame', prompt);
      const genRes = await generateAIImage(
        inherited.mergedPrompt,
        {
          model: 'Cinematic Photoreal v2',
          negativePrompt: 'blurry, low quality, deformed anatomy, watermark, text overlay, inconsistent face',
          referenceImages: sceneRefs,
          aspectRatio: project.aspectRatio,
          seed: inherited.lockedCharacterSeeds[0] ?? seed,
        },
        engineSettings
      );
      const { mediaId, url } = await persistImageSourceToVault(
        genRes.imageUrl,
        `storyboard-s${scene.order}-${genRes.seedUsed}.png`
      );
      updateScene(scene.id, {
        startFrame: {
          prompt,
          imageUrl: url,
          mediaId,
          upscaledUrl: undefined,
          upscaledMediaId: undefined,
          status: 'ready',
        },
        stale: false,
        staleReason: undefined,
      });
      appendSceneFrameVersion(scene.id, {
        slot: 'startFrame',
        url,
        mediaId,
        prompt,
        model: genRes.modelUsed,
        seed: genRes.seedUsed,
        source: 'generated',
      });
      updateGenerationTask(taskId, { status: 'completed' });
      flash(`Generated frame for S${String(scene.order).padStart(2, '0')} (version saved).`);
    } catch (err) {
      const formatted = formatGenerationError(err);
      setGenerationError(formatted);
      updateScene(scene.id, {
        startFrame: { ...scene.startFrame, status: 'error' },
      });
      updateGenerationTask(taskId, {
        status: 'failed',
        error: formatted.message,
      });
      flash(`${formatted.title}: ${formatted.message}`);
    } finally {
      setGeneratingIds((m) => ({ ...m, [scene.id]: false }));
    }
  };

  const handleUpscaleStartFrame = async (scene: SceneItem, scaleOverride?: 2 | 4) => {
    const srcUrl = scene.startFrame.imageUrl;
    if (!srcUrl || upscalingSceneId) return;
    setUpscalingSceneId(scene.id);
    const scale = scaleOverride ?? (engineSettings.upscaylScale === 2 ? 2 : 4);
    const taskId = addGenerationTask({
      workspace: 'storyboard',
      label: `Upscale S${String(scene.order).padStart(2, '0')} (${scale}x)`,
      status: 'processing',
      model: engineSettings.upscaylModel || `RealESRGAN ${scale}x`,
      promptSnapshot: scene.title,
    });
    try {
      const res = await upscaleImageLocal(srcUrl, engineSettings, { scale });
      const { mediaId, url } = await persistImageSourceToVault(
        res.upscaledUrl,
        `storyboard-s${scene.order}-${scale}x.png`
      );
      updateScene(scene.id, {
        startFrame: {
          ...scene.startFrame,
          upscaledUrl: url,
          upscaledMediaId: mediaId,
        },
      });
      appendSceneFrameVersion(scene.id, {
        slot: 'startFrame',
        url,
        mediaId,
        prompt: scene.startFrame.prompt || scene.visualPrompt,
        model: res.engine || `Upscayl ${scale}x`,
        source: 'upscaled',
      });
      updateGenerationTask(taskId, { status: 'completed' });
      flash(`Upscaled S${String(scene.order).padStart(2, '0')} first frame (${scale}x) for video production.`);
    } catch (err) {
      updateGenerationTask(taskId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Upscale failed',
      });
      flash('Storyboard frame upscale failed.');
    } finally {
      setUpscalingSceneId(null);
    }
  };

  const handleSaveFrameToGallery = (scene: SceneItem) => {
    const url = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;
    if (!url) return;
    const mediaId = scene.startFrame.upscaledMediaId || scene.startFrame.mediaId;
    addMediaAsset(
      buildIndexedSceneMediaAsset(project, scene, {
        kind: 'image',
        url,
        mediaId,
        frameType: 'first',
        upscaleStatus: scene.startFrame.upscaledUrl ? '4x' : 'none',
        nameOverride: `S${String(scene.order).padStart(2, '0')} ${scene.title} (${scene.cameraAngle || 'Eye-Level'})`,
        promptMetadata: scene.startFrame.prompt || scene.visualPrompt || scene.description,
      })
    );
    setSavedGallerySceneId(scene.id);
    window.setTimeout(() => setSavedGallerySceneId((prev) => (prev === scene.id ? null : prev)), 2500);
    flash(`Saved S${String(scene.order).padStart(2, '0')} final frame to Unified Media Gallery.`);
  };

  const handleGenerateMissingFrames = async () => {
    const missing = project.scenes.filter((s) => !s.startFrame.imageUrl);
    if (missing.length === 0) {
      flash('All shots already have start frames.');
      return;
    }
    setBatchGenerating(true);
    for (const sc of missing) {
      await handleGenerateFrame(sc);
    }
    setBatchGenerating(false);
    flash(`Finished generating ${missing.length} missing frames.`);
  };

  const staleScenes = useMemo(() => project.scenes.filter((s) => s.stale), [project.scenes]);

  const handleRegenerateStaleShots = async () => {
    if (staleScenes.length === 0 || batchGenerating) return;
    setBatchGenerating(true);
    for (const sc of staleScenes) {
      await handleGenerateFrame(sc);
    }
    setBatchGenerating(false);
    flash(`Regenerated ${staleScenes.length} stale shot(s) with updated CAST/IDEA refs.`);
  };

  const handleUploadFrame = async (file: File) => {
    if (!selectedScene) return;
    try {
      const { mediaId, url } = await persistImageSourceToVault(file, file.name);
      updateScene(selectedScene.id, {
        startFrame: {
          ...selectedScene.startFrame,
          imageUrl: url,
          mediaId,
          upscaledUrl: undefined,
          upscaledMediaId: undefined,
          status: 'ready',
        },
      });
      appendSceneFrameVersion(selectedScene.id, {
        slot: 'startFrame',
        url,
        mediaId,
        prompt: selectedScene.visualPrompt || selectedScene.title,
        model: 'Uploaded File',
        source: 'uploaded',
      });
      flash(`Uploaded frame to S${String(selectedScene.order).padStart(2, '0')} (IndexedDB).`);
    } catch {
      flash('Failed to persist uploaded frame to IndexedDB.');
    }
  };

  const toggleCharacterLink = (scene: SceneItem, charId: string) => {
    const exists = scene.characterIds.includes(charId);
    const next = exists
      ? scene.characterIds.filter((id) => id !== charId)
      : [...scene.characterIds, charId];
    updateScene(scene.id, { characterIds: next });
  };

  const handleApproveStoryboard = () => {
    batchUpdateScenes(
      project.scenes.map((s) => s.id),
      { approvalStatus: 'approved' }
    );
    const report = evaluateStageValidation(project, 'storyboard');
    if (report.signal !== 'RED') {
      setStageApproval('storyboard', true, 'All storyboard shots approved & ordered');
      flash('All storyboard shots & Stage 03 Board approved — Stage 04 Image Studio unlocked.');
    } else {
      flash(`Shots marked approved, fix blocker to unlock Images: ${report.blockers[0]?.title}`);
    }
  };

  const selectedIndex = selectedScene
    ? project.scenes.findIndex((s) => s.id === selectedScene.id)
    : -1;

  return (
    <div className="flex flex-col h-full w-full bg-transparent text-[#F4F4F5] overflow-hidden select-none">
      {/* STUDIO HEADER — Matte Charcoal + Restrained Crimson */}
      <header className="min-h-[52px] py-2 shrink-0 border-b border-[#303036] bg-[#101012] px-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle Scene Navigator"
            className={`p-1.5 rounded-[6px] border transition-colors cursor-pointer ${
              leftOpen
                ? 'border-[#303036] bg-[#1C1C20] text-[#F4F4F5]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C20]'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded-[6px] bg-[#1C1C20] border border-[#303036] text-[#F04B5B] shrink-0">
              03
            </span>
            <h1 className="text-[20px] leading-tight font-semibold tracking-tight text-[#F4F4F5] truncate">
              Storyboard — Shot Sequencer
            </h1>
            <span className="text-[#303036]">/</span>
            <span className="text-[12px] text-[#A1A1AA] truncate max-w-[180px]">{project.title}</span>
          </div>
          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[11px] shrink-0 ${
              saveState === 'error' ? 'text-[#F87171]' : 'text-[#34D399]'
            }`}
          >
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            {saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Save Failed' : 'Saved'}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {notice && (
            <span className="hidden lg:inline-flex items-center gap-1.5 text-[11px] px-2.5 py-1 rounded-md bg-[#222222] border border-[#292929] text-[#FCA5A5] max-w-[260px] truncate">
              <span className="truncate">{notice}</span>
            </span>
          )}
          <button
            type="button"
            onClick={() => exportStoryboardCsv(project)}
            className="h-8 px-3 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Download className="w-4 h-4 text-[#A1A1AA]" />
            <span>CSV</span>
          </button>
          <button
            type="button"
            onClick={handleGenerateMissingFrames}
            disabled={batchGenerating}
            title="Auto-generate the storyboard frame-by-frame from the story + Idea camera angles"
            className="h-8 px-3 rounded-[6px] border border-[#F04B5B]/60 bg-[#F04B5B]/15 hover:bg-[#F04B5B]/25 text-[12px] font-medium text-[#F4F4F5] inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
          >
            {batchGenerating ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Sparkles className="w-4 h-4" />
            )}
            <span>{batchGenerating ? 'Building Board...' : 'Auto-Generate Board'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (project.scenes.length === 0) {
                flash('Add at least one shot before pushing to Image Studio.');
                return;
              }
              const incomplete = project.scenes.filter(
                (s) =>
                  !s.visualPrompt.trim() ||
                  !s.startFrame.imageUrl ||
                  (project.characters.length > 0 && s.characterIds.length === 0)
              );
              if (incomplete.length > 0) {
                setPushOverrideOpen(true);
                return;
              }
              const report = evaluateStageValidation(project, 'storyboard');
              if (report.signal === 'RED') {
                flash(`Blocked: ${report.blockers[0]?.title}`);
                return;
              }
              setStageApproval('storyboard', true, 'Approved from Storyboard');
              handoffToPage(
                'images',
                `${project.scenes.length} storyboard shots & camera angles approved for Image Studio`
              );
            }}
            className="cx-btn-primary h-8 px-3.5 text-[12px] inline-flex items-center gap-1.5"
          >
            <span>Approve &amp; Open Images</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle Shot Inspector"
            className={`p-1.5 rounded-[6px] border transition-colors cursor-pointer ${
              rightOpen
                ? 'border-[#303036] bg-[#1C1C20] text-[#F4F4F5]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C20]'
            }`}
          >
            <PanelRight className="w-[18px] h-[18px]" />
          </button>
        </div>
      </header>

      {/* 3-COLUMN WORKSPACE BODY */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT SCENE NAVIGATOR */}
        {leftOpen && (
          <>
            <aside
              style={{ width: leftWidth }}
              className="shrink-0 bg-[#151518] border-r border-[#303036] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="p-3 border-b border-[#292929] space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Filter shots..."
                    className="w-full h-8 pl-8 pr-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/60 focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'all', label: 'All' },
                      { id: 'incomplete', label: 'Todo' },
                      { id: 'no-frames', label: 'No Img' },
                      { id: 'approved', label: 'Done' },
                    ] as { id: FilterMode; label: string }[]
                  ).map((f) => (
                    <button
                      key={f.id}
                      onClick={() => setFilterMode(f.id)}
                      className={`h-6 rounded text-[10px] font-medium border transition-colors ${
                        filterMode === f.id
                          ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                          : 'border-[#292929] bg-[#222222] text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {filteredScenes.map((scene) => {
                  const realIndex = project.scenes.findIndex((s) => s.id === scene.id);
                  const active = selectedScene?.id === scene.id;
                  const badge = getStatusBadge(scene.approvalStatus);
                  return (
                    <div
                      key={scene.id}
                      draggable
                      onDragStart={() => setDragIndex(realIndex)}
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={() => {
                        if (dragIndex !== null && dragIndex !== realIndex) {
                          reorderScenes(dragIndex, realIndex);
                        }
                        setDragIndex(null);
                      }}
                      onClick={() => setSelectedSceneId(scene.id)}
                      className={`p-2 rounded border cursor-pointer transition-colors flex items-center gap-2 ${
                        active
                          ? 'border-[#F04B5B] bg-[#222222]'
                          : 'border-[#292929] bg-[#1C1C1C] hover:bg-[#222222]/70'
                      }`}
                    >
                      <GripVertical className="w-3.5 h-3.5 text-[#A1A1AA]/50 shrink-0 cursor-grab" />
                      <div className="w-16 aspect-video rounded bg-[#121212] border border-[#292929] overflow-hidden relative shrink-0 flex items-center justify-center">
                        {scene.startFrame.imageUrl ? (
                          <img
                            src={scene.startFrame.imageUrl}
                            alt={scene.title}
                            title="Double-click for Fullscreen Zoom"
                            onDoubleClick={(e) => {
                              e.stopPropagation();
                              setSelectedSceneId(scene.id);
                              setLightboxOpen(true);
                            }}
                            className="w-full h-full object-cover cursor-zoom-in"
                          />
                        ) : (
                          <ImageIcon className="w-3 h-3 text-[#A1A1AA]/40" />
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-[11px] font-mono text-[#A1A1AA]">
                            S{String(scene.order).padStart(2, '0')}
                          </span>
                          <span className="text-[10px] font-mono text-[#A1A1AA]">
                            {scene.durationSec}s
                          </span>
                        </div>
                        <p className="text-[12px] font-medium text-[#F4F4F5] truncate">
                          {scene.title}
                        </p>
                        <div className="flex items-center justify-between gap-1 mt-1">
                          <span
                            className={`inline-flex items-center gap-1 text-[9px] px-1.5 py-0.5 rounded border ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          <div className="flex items-center gap-0.5">
                            <button
                              disabled={realIndex === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                reorderScenes(realIndex, realIndex - 1);
                              }}
                              title="Move shot up"
                              aria-label="Move shot up"
                              className="p-0.5 rounded text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-25"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              disabled={realIndex === project.scenes.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                reorderScenes(realIndex, realIndex + 1);
                              }}
                              title="Move shot down"
                              aria-label="Move shot down"
                              className="p-0.5 rounded text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-25"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="p-2.5 border-t border-[#292929]">
                <button
                  onClick={() => addScene()}
                  className="w-full h-8 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[12px] font-medium text-[#F4F4F5] inline-flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Shot</span>
                </button>
              </div>
            </aside>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setLeftWidth((w) => Math.max(210, Math.min(360, w + dx)))}
            />
          </>
        )}

        {/* MAIN CANVAS */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0D0D10] overflow-hidden">
          {/* Mockup #3 BOARD Sequencer Sub-Header */}
          <div className="shrink-0 border-b border-white/[0.06] bg-[#101012] px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                <span className="text-[#F04B5B] font-semibold">BOARD</span>
                <span>— Storyboard &amp; Shot Sequencer</span>
              </div>
              <div className="text-[14px] font-semibold text-white truncate">
                {project.title || 'Active Sequence'} <span className="text-zinc-400 font-mono text-[11px] ml-1.5">// {filteredScenes.length} Shots in Sequence</span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  addScene({ title: `Shot ${project.scenes.length + 1}` });
                  flash('Added new shot to sequence.');
                }}
                className="h-7 px-2.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>Add Shot</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!selectedScene) return;
                  const idx = project.scenes.findIndex((s) => s.id === selectedScene.id);
                  if (idx > 0) {
                    reorderScenes(idx, idx - 1);
                    flash(`Moved ${shotGraphId(selectedScene)} earlier in sequence.`);
                  } else if (idx === 0 && project.scenes.length > 1) {
                    reorderScenes(0, 1);
                    flash(`Moved ${shotGraphId(selectedScene)} forward in sequence.`);
                  }
                }}
                disabled={project.scenes.length < 2}
                className="h-7 px-2.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Rows3 className="w-3 h-3" />
                <span>Reorder Sequence</span>
              </button>
              <button
                type="button"
                onClick={() => void handleGenerateMissingFrames()}
                disabled={batchGenerating}
                className="h-7 px-2.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Sparkles className="w-3 h-3 text-[#F04B5B]" />
                <span>Generate Shot Layout</span>
              </button>
              <button
                type="button"
                onClick={handleApproveStoryboard}
                className="h-7 px-3 rounded-lg bg-[#18181D] hover:bg-[#F04B5B] border border-[#2E2E36] hover:border-[#F04B5B] text-[11px] font-medium text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Push All to Image Page</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* View Mode Bar */}
          <div className="h-10 shrink-0 border-b border-[#303036] bg-[#101012] px-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-1">
              {(
                [
                  { id: 'strip', label: 'Filmstrip', icon: Rows3 },
                  { id: 'accordion', label: 'Scene Sections', icon: Layers },
                  { id: 'grid', label: 'Grid View', icon: LayoutGrid },
                  { id: 'list', label: 'List View', icon: List },
                  { id: 'presentation', label: 'Presentation', icon: Presentation },
                ] as { id: ViewMode; label: string; icon: typeof LayoutGrid }[]
              ).map((v) => {
                const Icon = v.icon;
                const active = viewMode === v.id;
                return (
                  <button
                    key={v.id}
                    onClick={() => setViewMode(v.id)}
                    className={`h-7 px-2.5 rounded text-[12px] inline-flex items-center gap-1.5 border transition-colors ${
                      active
                        ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                        : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{v.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2 text-[11px] text-[#A1A1AA] font-mono">
              <button
                onClick={() => {
                  const res = syncPipelineAcrossPages('storyboard');
                  flash(`Synced Idea & Cast: +${res.syncedCharacters} cast, ${res.syncedScenes} shots updated.`);
                }}
                className="h-7 px-2.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[#FCA5A5] font-sans inline-flex items-center gap-1 cursor-pointer"
                title="Sync Idea & Cast requirements into Storyboard"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Sync Idea &amp; Cast</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!selectedScene) return;
                  const newId = addCameraAngleShot(selectedScene.id);
                  if (newId) flash(`Added new linked camera angle shot after S${String(selectedScene.order).padStart(2, '0')}.`);
                }}
                disabled={!selectedScene}
                className="h-7 px-2.5 rounded-md bg-[#F04B5B]/15 hover:bg-[#F04B5B]/25 border border-[#F04B5B]/45 text-white font-sans inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                title="Add another camera angle / shot sharing consistent background, props & cast"
              >
                <Plus className="w-3 h-3 text-[#F04B5B]" />
                <span>Add Camera Angle</span>
              </button>
              <button
                type="button"
                onClick={() => setCoverageOpen(true)}
                className="h-7 px-2.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 font-sans inline-flex items-center gap-1 cursor-pointer"
                title="Inspect camera scale variety, pacing, and AI Director coverage critique"
              >
                <ShieldCheck className="w-3 h-3 text-cyan-300" />
                <span>Review Coverage</span>
              </button>
              <span className="hidden md:inline">
                Showing {filteredScenes.length}/{project.scenes.length} shots
              </span>
            </div>
          </div>

          {/* Scene-Level CRUD Bar (BlueprintScenePlans SCN-01..N synced to Shots SH-01..N) */}
          {(() => {
            const plans = project.productionBlueprint?.scenePlans ?? [];
            const ensureBp = () =>
              project.productionBlueprint ?? synthesizeBlueprintFromLegacyProject(project);
            const activePlan =
              plans.find((p) => p.id === selectedPlanId) ??
              plans.find((p) => p.id === selectedScene?.sourceScenePlanId) ??
              plans[0] ??
              null;

            const handleAddScenePlan = () => {
              const bp = ensureBp();
              const nextOrder = bp.scenePlans.length + 1;
              const newPlanId = `sceneplan_${Date.now().toString(36)}`;
              const newPlan: BlueprintScenePlan = {
                id: newPlanId,
                order: nextOrder,
                title: `Scene ${nextOrder}`,
                narrativePurpose: 'Story progression beat',
                description: 'Describe key dramatic action in this scene.',
                location: selectedScene?.location || 'Exterior Location',
                timeOfDay: selectedScene?.timeOfDay || 'Day',
                durationSec: 4,
                requiredCharacterIds: project.characters[0] ? [project.characters[0].id] : [],
                environment: selectedScene?.environmentDetails || 'Natural atmospheric set',
                props: [],
                lighting: selectedScene?.lighting || 'Natural Motivated Key',
                narrativeBeat: 'Setup',
                continuityRequirements: 'Preserve character wardrobe & lighting tone.',
                transition: 'cut',
                shotIds: [],
              };
              updateProjectMeta({
                productionBlueprint: { ...bp, scenePlans: [...bp.scenePlans, newPlan] },
              });
              addScene({
                title: `${newPlan.title} · Establishing Shot`,
                sourceScenePlanId: newPlanId,
                location: newPlan.location,
                timeOfDay: newPlan.timeOfDay,
                characterIds: newPlan.requiredCharacterIds,
              });
              setSelectedPlanId(newPlanId);
              flash(`Created ${newPlan.title} + starter shot.`);
            };

            const handleDuplicateScenePlan = (plan: BlueprintScenePlan) => {
              const bp = ensureBp();
              const dupId = `sceneplan_${Date.now().toString(36)}`;
              const dupPlan: BlueprintScenePlan = {
                ...plan,
                id: dupId,
                order: bp.scenePlans.length + 1,
                title: `${plan.title} (Copy)`,
                shotIds: [],
              };
              updateProjectMeta({
                productionBlueprint: { ...bp, scenePlans: [...bp.scenePlans, dupPlan] },
              });
              const groupShots = project.scenes.filter((s) => s.sourceScenePlanId === plan.id);
              if (groupShots.length > 0) {
                groupShots.forEach((sc) =>
                  addScene({
                    title: `${sc.title} (Copy)`,
                    description: sc.description,
                    visualPrompt: sc.visualPrompt,
                    cameraMove: sc.cameraMove,
                    lighting: sc.lighting,
                    durationSec: sc.durationSec,
                    characterIds: [...sc.characterIds],
                    location: sc.location,
                    timeOfDay: sc.timeOfDay,
                    sourceScenePlanId: dupId,
                  })
                );
              } else {
                addScene({
                  title: `${dupPlan.title} · Shot 1`,
                  sourceScenePlanId: dupId,
                  location: dupPlan.location,
                  timeOfDay: dupPlan.timeOfDay,
                });
              }
              setSelectedPlanId(dupId);
              flash(`Duplicated ${plan.title}.`);
            };

            const handleMoveScenePlan = (planId: string, dir: -1 | 1) => {
              const bp = ensureBp();
              const idx = bp.scenePlans.findIndex((p) => p.id === planId);
              const nextIdx = idx + dir;
              if (idx < 0 || nextIdx < 0 || nextIdx >= bp.scenePlans.length) return;
              const reorderedPlans = [...bp.scenePlans];
              const [moved] = reorderedPlans.splice(idx, 1);
              reorderedPlans.splice(nextIdx, 0, moved);
              const normalizedPlans = reorderedPlans.map((p, i) => ({ ...p, order: i + 1 }));
              const planOrderMap = new Map(normalizedPlans.map((p) => [p.id, p.order]));
              const nextScenes = [...project.scenes]
                .sort((a, b) => {
                  const oa = a.sourceScenePlanId ? planOrderMap.get(a.sourceScenePlanId) ?? 999 : 999;
                  const ob = b.sourceScenePlanId ? planOrderMap.get(b.sourceScenePlanId) ?? 999 : 999;
                  return oa !== ob ? oa - ob : a.order - b.order;
                })
                .map((s, i) => ({ ...s, order: i + 1 }));
              updateProjectMeta({
                productionBlueprint: { ...bp, scenePlans: normalizedPlans },
                scenes: nextScenes,
              });
              flash(`Moved scene to SCN-${String(nextIdx + 1).padStart(2, '0')} preserving all shot links.`);
            };

            const handleDeleteScenePlan = (planId: string) => {
              const bp = ensureBp();
              const remainingPlans = bp.scenePlans
                .filter((p) => p.id !== planId)
                .map((p, i) => ({ ...p, order: i + 1 }));
              const remainingScenes = project.scenes
                .filter((s) => s.sourceScenePlanId !== planId)
                .map((s, i) => ({ ...s, order: i + 1 }));
              updateProjectMeta({
                productionBlueprint: { ...bp, scenePlans: remainingPlans },
                scenes: remainingScenes,
              });
              setConfirmDeletePlanId(null);
              setSelectedPlanId(remainingPlans[0]?.id ?? null);
              flash('Deleted scene group and its shots (undoable via Ctrl+Z).');
            };

            return (
              <div className="shrink-0 px-4 py-1.5 border-b border-white/[0.06] bg-[#16161B]/80 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                <div className="flex items-center gap-1.5 overflow-x-auto min-w-0 flex-1 py-0.5">
                  <span className="text-[10px] font-mono uppercase text-zinc-500 shrink-0">
                    Scenes ({plans.length}):
                  </span>
                  {plans.map((pl, idx) => {
                    const shotCount = project.scenes.filter((s) => s.sourceScenePlanId === pl.id).length;
                    const isSel = activePlan?.id === pl.id;
                    return (
                      <button
                        type="button"
                        key={pl.id}
                        onClick={() => {
                          setSelectedPlanId(pl.id);
                          const firstShot = project.scenes.find((s) => s.sourceScenePlanId === pl.id);
                          if (firstShot) setSelectedSceneId(firstShot.id);
                        }}
                        className={`px-2 py-0.5 rounded-md border text-[10.5px] whitespace-nowrap inline-flex items-center gap-1 cursor-pointer ${
                          isSel
                            ? 'bg-[#F04B5B]/15 border-[#F04B5B]/45 text-white'
                            : 'bg-white/[0.03] border-white/[0.08] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        <span className="font-mono text-[#FCA5A5]">
                          SCN-{String(idx + 1).padStart(2, '0')}
                        </span>
                        <span className="truncate max-w-[110px]">{pl.title}</span>
                        <span className="text-[9.5px] font-mono text-zinc-500">({shotCount})</span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={handleAddScenePlan}
                    className="px-2 py-0.5 rounded-md bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[10.5px] text-zinc-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                  >
                    <Plus className="w-3 h-3 text-[#F04B5B]" />
                    <span>New Scene</span>
                  </button>
                </div>

                {activePlan && (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() =>
                        setEditingPlanId((prev) => (prev === activePlan.id ? null : activePlan.id))
                      }
                      title="Edit Active Scene Metadata"
                      className="h-6 px-2 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Edit3 className="w-3 h-3" />
                      <span>Edit</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDuplicateScenePlan(activePlan)}
                      title="Duplicate Active Scene & Shots"
                      className="h-6 px-2 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveScenePlan(activePlan.id, -1)}
                      disabled={plans[0]?.id === activePlan.id}
                      title="Move Scene Earlier"
                      className="h-6 w-6 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                    >
                      <ArrowUp className="w-3 h-3" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveScenePlan(activePlan.id, 1)}
                      disabled={plans[plans.length - 1]?.id === activePlan.id}
                      title="Move Scene Later"
                      className="h-6 w-6 rounded bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-zinc-300 disabled:opacity-35 inline-flex items-center justify-center cursor-pointer"
                    >
                      <ArrowDown className="w-3 h-3" />
                    </button>
                    {confirmDeletePlanId === activePlan.id ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteScenePlan(activePlan.id)}
                        className="h-6 px-2 rounded bg-rose-600 hover:bg-rose-500 text-white text-[10px] font-medium cursor-pointer"
                      >
                        Confirm Delete
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeletePlanId(activePlan.id)}
                        title="Delete Active Scene"
                        className="h-6 w-6 rounded bg-white/[0.05] hover:bg-rose-500/20 border border-white/10 text-zinc-300 hover:text-rose-300 inline-flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}

                {activePlan && editingPlanId === activePlan.id && (
                  <div className="w-full pt-1.5 border-t border-white/[0.06] grid grid-cols-1 sm:grid-cols-3 gap-2">
                    <input
                      value={activePlan.title}
                      onChange={(e) => {
                        const title = e.target.value;
                        updateProductionBlueprint(
                          {
                            scenePlans: plans.map((p) =>
                              p.id === activePlan.id ? { ...p, title } : p
                            ),
                          },
                          `Edit Scene ${activePlan.order}`
                        );
                      }}
                      placeholder="Scene Title"
                      className="h-7 px-2 rounded bg-[#09090B] border border-white/10 text-white text-[11px]"
                    />
                    <input
                      value={activePlan.location}
                      onChange={(e) => {
                        const location = e.target.value;
                        updateProductionBlueprint(
                          {
                            scenePlans: plans.map((p) =>
                              p.id === activePlan.id ? { ...p, location } : p
                            ),
                          },
                          `Scene ${activePlan.order} Location`
                        );
                        project.scenes
                          .filter((s) => s.sourceScenePlanId === activePlan.id)
                          .forEach((sc) => updateScene(sc.id, { location }));
                      }}
                      placeholder="Shared Scene Location"
                      className="h-7 px-2 rounded bg-[#09090B] border border-white/10 text-white text-[11px]"
                    />
                    <input
                      value={activePlan.timeOfDay}
                      onChange={(e) => {
                        const timeOfDay = e.target.value;
                        updateProductionBlueprint(
                          {
                            scenePlans: plans.map((p) =>
                              p.id === activePlan.id ? { ...p, timeOfDay } : p
                            ),
                          },
                          `Scene ${activePlan.order} Time`
                        );
                        project.scenes
                          .filter((s) => s.sourceScenePlanId === activePlan.id)
                          .forEach((sc) => updateScene(sc.id, { timeOfDay }));
                      }}
                      placeholder="Time of Day (Day / Night)"
                      className="h-7 px-2 rounded bg-[#09090B] border border-white/10 text-white text-[11px]"
                    />
                  </div>
                )}
              </div>
            );
          })()}

          {/* Stale Upstream Dependency Alert Strip */}
          {staleScenes.length > 0 && (
            <div className="shrink-0 px-4 py-2 bg-[#FF9F0A]/15 border-b border-[#FF9F0A]/35 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[11px] text-amber-200 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0 text-amber-300" />
                <span className="truncate">
                  <strong>{staleScenes.length} Shot(s) Out of Sync:</strong>{' '}
                  {staleScenes[0].staleReason || 'Upstream CAST or IDEA changes affected only these dependent shots.'}
                </span>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => updateScene(staleScenes[0].id, { stale: false, staleReason: undefined })}
                  className="text-[11px] text-[#A1A1AA] hover:text-white cursor-pointer"
                >
                  Mark Reviewed
                </button>
                <button
                  onClick={() => void handleRegenerateStaleShots()}
                  disabled={batchGenerating}
                  className="h-6 px-2.5 rounded-full bg-amber-400 hover:bg-amber-300 text-black font-semibold text-[11px] disabled:opacity-50 cursor-pointer"
                >
                  {batchGenerating ? 'Syncing…' : `Regenerate ${staleScenes.length} Stale Shot(s)`}
                </button>
              </div>
            </div>
          )}

          {/* Continuity Warning Strip */}
          {continuityWarnings.length > 0 && (
            <div className="shrink-0 px-4 py-2 bg-[#E7A33E]/10 border-b border-[#E7A33E]/30 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 text-[11px] text-[#E7A33E] min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span className="truncate">
                  <strong>Continuity Check ({continuityWarnings.length}):</strong>{' '}
                  {continuityWarnings[0].message}
                </span>
              </div>
              <button
                onClick={() => setSelectedSceneId(continuityWarnings[0].sceneId)}
                className="text-[11px] font-medium text-[#F4F4F5] hover:underline shrink-0"
              >
                Inspect Shot →
              </button>
            </div>
          )}

          {/* Canvas Body */}
          <div className="flex-1 overflow-auto p-4 space-y-3">
            {generationError && (
              <GenerationErrorBanner
                error={generationError}
                onRetry={() => retrySceneRef.current?.()}
                onDismiss={() => setGenerationError(null)}
              />
            )}
            {filteredScenes.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center space-y-2">
                <Film className="w-7 h-7 text-[#A1A1AA]" />
                <p className="text-[13px] text-[#F4F4F5]">No shots match this filter</p>
                <button
                  onClick={() => {
                    setFilterMode('all');
                    setSearch('');
                  }}
                  className="text-[12px] text-[#FCA5A5] hover:underline"
                >
                  Reset filters
                </button>
              </div>
            ) : viewMode === 'accordion' ? (
              <div className="space-y-4">
                {Array.from(
                  filteredScenes.reduce((acc, sc) => {
                    const key = sc.sourceScenePlanId || sc.id;
                    const arr = acc.get(key) ?? [];
                    arr.push(sc);
                    acc.set(key, arr);
                    return acc;
                  }, new Map<string, SceneItem[]>())
                ).map(([groupKey, shots], grpIdx) => {
                  const collapsed = Boolean(collapsedGroups[groupKey]);
                  const lead = shots[0];
                  const stageOutdated = (project.syncMeta?.outdatedStages ?? []).includes('storyboard');
                  return (
                    <section
                      key={groupKey}
                      className="rounded-xl border border-white/[0.08] bg-[#18181B] overflow-hidden"
                    >
                      <div
                        onClick={() =>
                          setCollapsedGroups((prev) => ({ ...prev, [groupKey]: !prev[groupKey] }))
                        }
                        className="px-4 py-2.5 bg-white/[0.03] border-b border-white/[0.06] flex flex-wrap items-center justify-between gap-2 cursor-pointer"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <ChevronDown
                            className={`w-4 h-4 text-zinc-400 transition-transform ${
                              collapsed ? '-rotate-90' : ''
                            }`}
                          />
                          <span className="px-2 py-0.5 rounded bg-[#F04B5B]/20 border border-[#F04B5B]/45 font-mono text-[10.5px] text-[#FCA5A5]">
                            Scene {grpIdx + 1}
                          </span>
                          <span className="font-semibold text-[13px] text-white truncate">
                            {lead.title.replace(/\s*·\s*Angle \d+.*$/i, '')}
                          </span>
                          <span className="text-[10.5px] font-mono text-zinc-400">
                            {shots.length} shot(s) · {shots.reduce((a, s) => a + s.durationSec, 0)}s · {project.aspectRatio}
                          </span>
                          {lead.location && (
                            <span className="hidden sm:inline px-2 py-0.5 rounded bg-black/45 border border-white/10 text-[10px] text-zinc-300 truncate max-w-[200px]">
                              Set: {lead.location}
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            addCameraAngleShot(lead.id);
                            flash(`Added new camera angle inside Scene ${grpIdx + 1}.`);
                          }}
                          className="h-7 px-2.5 rounded-md bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Plus className="w-3 h-3 text-[#F04B5B]" />
                          <span>Add Shot / Angle</span>
                        </button>
                      </div>

                      {!collapsed && (
                        <div className="p-3.5 grid grid-cols-1 lg:grid-cols-2 2xl:grid-cols-3 gap-3.5">
                          {shots.map((scene) => {
                            const active = selectedScene?.id === scene.id;
                            const badge = getStatusBadge(scene.approvalStatus);
                            const busy = Boolean(generatingIds[scene.id]);
                            const imgUrl = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;
                            return (
                              <div
                                key={scene.id}
                                onClick={() => setSelectedSceneId(scene.id)}
                                className={`rounded-lg bg-[#141416] border overflow-hidden flex flex-col cursor-pointer transition-colors ${
                                  active ? 'border-[#F04B5B]' : 'border-[#292929] hover:border-white/25'
                                }`}
                              >
                                <div className="aspect-video bg-black relative overflow-hidden border-b border-[#292929]">
                                  {imgUrl ? (
                                    <img
                                      src={imgUrl}
                                      alt={scene.title}
                                      onDoubleClick={(e) => {
                                        e.stopPropagation();
                                        setSelectedSceneId(scene.id);
                                        setLightboxOpen(true);
                                      }}
                                      className="w-full h-full object-cover"
                                    />
                                  ) : (
                                    <div className="w-full h-full flex flex-col items-center justify-center text-zinc-500 text-[11px] gap-1">
                                      <ImageIcon className="w-5 h-5 opacity-40" />
                                      <span>Click Generate Frame</span>
                                    </div>
                                  )}
                                  <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                                    <span className="px-1.5 py-0.5 rounded bg-black/80 border border-white/15 font-mono text-[10px] text-white">
                                      Shot #{scene.order} · {scene.durationSec}s · {project.aspectRatio}
                                    </span>
                                    {(scene.stale || stageOutdated) && (
                                      <span className="px-1.5 py-0.5 rounded bg-amber-500/85 text-black font-semibold text-[9.5px]">
                                        Outdated
                                      </span>
                                    )}
                                    <ShotSyncBadge shot={scene} />
                                  </div>
                                  <span className={`absolute top-2 right-2 text-[9.5px] px-1.5 py-0.5 rounded border ${badge.cls}`}>
                                    {badge.label}
                                  </span>
                                  {scene.startFrame.upscaledUrl && (
                                    <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-emerald-500/85 text-black font-mono font-semibold text-[9.5px]">
                                      HD Upscaled
                                    </span>
                                  )}
                                </div>

                                <div className="p-3 space-y-2 flex-1 flex flex-col justify-between">
                                  <div className="space-y-1.5">
                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                      <span className="font-semibold text-white truncate">{scene.title}</span>
                                      <span className="font-mono text-[10px] text-[#FCA5A5] shrink-0">
                                        {scene.cameraAngle || 'Eye-Level'}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap gap-1 text-[9.5px]">
                                      <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-zinc-300">
                                        {scene.shotType || 'Wide Shot'}
                                      </span>
                                      <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-zinc-300">
                                        {scene.characterIds.length} Cast
                                      </span>
                                      {scene.props && (
                                        <span className="px-1.5 py-0.5 rounded bg-white/[0.05] border border-white/[0.08] text-zinc-300 truncate max-w-[140px]">
                                          {scene.props}
                                        </span>
                                      )}
                                    </div>
                                    <textarea
                                      value={scene.visualPrompt}
                                      onClick={(e) => e.stopPropagation()}
                                      onChange={(e) =>
                                        updateScene(scene.id, {
                                          visualPrompt: e.target.value,
                                          startFrame: { ...scene.startFrame, prompt: e.target.value },
                                        })
                                      }
                                      rows={2}
                                      placeholder="Inline First-Frame prompt..."
                                      className="w-full p-1.5 rounded bg-[#1C1C20] border border-white/[0.08] text-[10.5px] text-zinc-200 focus:outline-none focus:border-[#F04B5B]"
                                    />
                                  </div>

                                  <div className="pt-2 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-1">
                                    <button
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleGenerateFrame(scene);
                                      }}
                                      disabled={busy}
                                      className="h-6 px-2 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-white text-[10px] font-semibold inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                                    >
                                      {busy ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <RefreshCw className="w-2.5 h-2.5" />}
                                      <span>{imgUrl ? 'Regenerate' : 'Generate'}</span>
                                    </button>
                                    <div className="flex items-center gap-1">
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleUpscaleStartFrame(scene, 2);
                                        }}
                                        disabled={!imgUrl || upscalingSceneId === scene.id}
                                        className="h-6 px-1.5 rounded bg-white/10 hover:bg-white/20 text-[10px] text-zinc-200 disabled:opacity-35 cursor-pointer"
                                      >
                                        2x
                                      </button>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          void handleUpscaleStartFrame(scene, 4);
                                        }}
                                        disabled={!imgUrl || upscalingSceneId === scene.id}
                                        className="h-6 px-1.5 rounded bg-white/10 hover:bg-white/20 text-[10px] text-zinc-200 disabled:opacity-35 cursor-pointer"
                                      >
                                        4x
                                      </button>
                                      <button
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          handleSaveFrameToGallery(scene);
                                        }}
                                        disabled={!imgUrl}
                                        className="h-6 px-2 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 text-[10px] inline-flex items-center gap-1 disabled:opacity-35 cursor-pointer"
                                      >
                                        <Save className="w-2.5 h-2.5" />
                                        <span>{savedGallerySceneId === scene.id ? 'Saved' : 'Gallery'}</span>
                                      </button>
                                    </div>
                                  </div>
                                </div>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </section>
                  );
                })}
              </div>
            ) : viewMode === 'grid' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                {filteredScenes.map((scene) => {
                  const active = selectedScene?.id === scene.id;
                  const badge = getStatusBadge(scene.approvalStatus);
                  const busy = Boolean(generatingIds[scene.id]);
                  return (
                    <div
                      key={scene.id}
                      onClick={() => setSelectedSceneId(scene.id)}
                      className={`rounded bg-[#1C1C1C] border overflow-hidden cursor-pointer transition-colors flex flex-col ${
                        active ? 'border-[#F04B5B]' : 'border-[#292929] hover:border-[#A1A1AA]/50'
                      }`}
                    >
                      <div className="aspect-video bg-[#121212] relative overflow-hidden border-b border-[#292929]">
                        {scene.startFrame.imageUrl ? (
                          <>
                            <img
                              src={scene.startFrame.imageUrl}
                              alt={scene.title}
                              onDoubleClick={(e) => {
                                e.stopPropagation();
                                setSelectedSceneId(scene.id);
                                setLightboxOpen(true);
                              }}
                              className="w-full h-full object-cover"
                            />
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedSceneId(scene.id);
                                setLightboxOpen(true);
                              }}
                              title="Full-Screen Zoom & Review"
                              className="absolute bottom-2 right-2 p-1.5 rounded-full bg-black/60 backdrop-blur-md border border-white/15 text-white hover:bg-black/80 cursor-pointer"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-[#A1A1AA]/50 gap-1.5">
                            <ImageIcon className="w-6 h-6" />
                            <span className="text-[11px]">No start frame yet</span>
                          </div>
                        )}
                        <div className="absolute top-2 left-2 flex items-center gap-1.5">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#121212]/85 border border-[#292929] text-[#F4F4F5]">
                            S{String(scene.order).padStart(2, '0')}
                          </span>
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#121212]/85 border border-[#292929] text-[#A1A1AA]">
                            {scene.durationSec}s
                          </span>
                          {scene.stale && (
                            <span
                              title={scene.staleReason || 'Affected by upstream CAST/IDEA change'}
                              className="text-[9px] font-mono px-1.5 py-0.5 rounded bg-amber-400 text-black font-bold"
                            >
                              STALE
                            </span>
                          )}
                          <ShotSyncBadge shot={scene} compact />
                        </div>
                        <span
                          className={`absolute top-2 right-2 text-[10px] px-1.5 py-0.5 rounded border bg-[#121212]/90 ${badge.cls}`}
                        >
                          {badge.label}
                        </span>
                      </div>

                      <div className="p-3 space-y-2 flex-1 flex flex-col">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="text-[13px] font-semibold text-[#F4F4F5] leading-snug">
                            {scene.title}
                          </h3>
                        </div>
                        <p className="text-[12px] text-[#A1A1AA] line-clamp-2 flex-1">
                          {scene.description}
                        </p>
                        <div className="flex flex-wrap gap-1 pt-1">
                          {scene.shotType && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#222222] border border-[#292929] text-[#A1A1AA]">
                              {scene.shotType}
                            </span>
                          )}
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#222222] border border-[#292929] text-[#A1A1AA]">
                            {scene.cameraMove}
                          </span>
                          {scene.characterIds.length > 0 && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#222222] border border-[#292929] text-[#FCA5A5] inline-flex items-center gap-1">
                              <Users className="w-2.5 h-2.5" />
                              {scene.characterIds.length}
                            </span>
                          )}
                        </div>
                        <div className="pt-2 border-t border-[#292929] flex items-center justify-between gap-1.5">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleGenerateFrame(scene);
                            }}
                            disabled={busy}
                            className="h-7 px-2 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1 disabled:opacity-50"
                          >
                            {busy ? (
                              <Loader2 className="w-3 h-3 animate-spin" />
                            ) : scene.startFrame.imageUrl ? (
                              <RefreshCw className="w-3 h-3 text-[#F04B5B]" />
                            ) : (
                              <Sparkles className="w-3 h-3 text-[#F04B5B]" />
                            )}
                            <span>
                              {busy ? 'Generating...' : scene.startFrame.imageUrl ? 'Regenerate' : 'Generate Frame'}
                            </span>
                          </button>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setSelectedSceneId(scene.id);
                                handoffToPage(
                                  'images',
                                  `Shot S${String(scene.order).padStart(2, '0')} "${scene.title}" preloaded with camera & cast context`
                                );
                              }}
                              className="h-7 px-2 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5]"
                            >
                              Images
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                updateScene(scene.id, {
                                  approvalStatus:
                                    scene.approvalStatus === 'approved' ? 'draft' : 'approved',
                                });
                              }}
                              className={`h-7 px-2 rounded border text-[11px] ${
                                scene.approvalStatus === 'approved'
                                  ? 'border-[#34D399]/40 bg-[#34D399]/15 text-[#34D399]'
                                  : 'border-[#292929] bg-[#222222] text-[#A1A1AA] hover:text-[#F4F4F5]'
                              }`}
                            >
                              {scene.approvalStatus === 'approved' ? 'Approved' : 'Approve'}
                            </button>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : viewMode === 'strip' ? (
              <div className="flex flex-col gap-4 h-full min-h-0">
                {/* Perforated Filmstrip Sequencer Rail */}
                <div className="rounded-xl bg-[#09090C] border border-[#27272E] overflow-hidden shrink-0">
                  {/* Top Sprocket Perforations */}
                  <div className="h-4 px-2 bg-[#121216] border-b border-white/[0.06] flex items-center gap-3 overflow-hidden" aria-hidden="true">
                    {Array.from({ length: 48 }).map((_, idx) => (
                      <span key={idx} className="w-2.5 h-1.5 rounded-[2px] bg-[#24242C] shrink-0" />
                    ))}
                  </div>

                  {/* Horizontal Shot Cards Strip */}
                  <div className="flex items-stretch gap-3 overflow-x-auto p-3">
                    {filteredScenes.map((scene) => {
                      const active = selectedScene?.id === scene.id;
                      const busy = Boolean(generatingIds[scene.id]);
                      const menuOpen = stripMenuShotId === scene.id;
                      const castNames = project.characters
                        .filter((c) => scene.characterIds.includes(c.id))
                        .map((c) => `${c.name} (v${c.version ?? 1})`);

                      return (
                        <div
                          key={scene.id}
                          onClick={() => {
                            setSelectedSceneId(scene.id);
                            setStripInspectorOpen(true);
                          }}
                          className={`relative w-[248px] shrink-0 rounded-xl border transition-all cursor-pointer flex flex-col justify-between p-2.5 space-y-2 ${
                            active
                              ? 'bg-[#171316] border-[#F04B5B] shadow-[0_0_0_1px_rgba(240,75,91,0.22)]'
                              : 'bg-[#131317] border-[#26262E] hover:border-[#3A3A44]'
                          }`}
                        >
                          <div className="space-y-2">
                            {/* Card Header: SH-XX + Context Menu */}
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-[11px] font-semibold text-white">
                                {shotGraphId(scene)}
                              </span>
                              <div className="relative">
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setStripMenuShotId(menuOpen ? null : scene.id);
                                  }}
                                  className="w-6 h-6 rounded hover:bg-white/10 text-zinc-400 hover:text-white flex items-center justify-center cursor-pointer"
                                  title="Shot actions"
                                >
                                  <MoreVertical className="w-3.5 h-3.5" />
                                </button>
                                {menuOpen && (
                                  <div
                                    onClick={(e) => e.stopPropagation()}
                                    className="absolute right-0 top-7 z-30 w-44 p-1 rounded-lg bg-[#1A1A20] border border-[#34343E] shadow-2xl text-[11px] space-y-0.5"
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        updateScene(scene.id, {
                                          approvalStatus: scene.approvalStatus === 'approved' ? 'draft' : 'approved',
                                        });
                                        setStripMenuShotId(null);
                                      }}
                                      className="w-full px-2 py-1.5 rounded hover:bg-white/[0.08] text-left text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <CheckCircle2 className="w-3.5 h-3.5" />
                                      <span>{scene.approvalStatus === 'approved' ? 'Mark Draft' : 'Approved'}</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedSceneId(scene.id);
                                        setStripInspectorOpen(true);
                                        setStripMenuShotId(null);
                                      }}
                                      className="w-full px-2 py-1.5 rounded hover:bg-white/[0.08] text-left text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <Edit3 className="w-3.5 h-3.5" />
                                      <span>Edit Prompt</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setStripMenuShotId(null);
                                        void handleGenerateFrame(scene);
                                      }}
                                      className="w-full px-2 py-1.5 rounded hover:bg-white/[0.08] text-left text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <RefreshCw className="w-3.5 h-3.5" />
                                      <span>Regenerate Frame</span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setSelectedSceneId(scene.id);
                                        setStripMenuShotId(null);
                                        handoffToPage('images', `Pushed ${shotGraphId(scene)} to Image Keyframes.`);
                                      }}
                                      className="w-full px-2 py-1.5 rounded hover:bg-white/[0.08] text-left text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                                    >
                                      <ArrowRight className="w-3.5 h-3.5 text-[#F04B5B]" />
                                      <span>Send to Image Keyframes</span>
                                    </button>
                                  </div>
                                )}
                              </div>
                            </div>

                            {/* Frame Thumbnail */}
                            <div className="aspect-video rounded-lg bg-[#09090B] border border-white/[0.08] overflow-hidden relative flex items-center justify-center">
                              {scene.startFrame.imageUrl ? (
                                <img
                                  src={scene.startFrame.imageUrl}
                                  alt={scene.title}
                                  onDoubleClick={(e) => {
                                    e.stopPropagation();
                                    setSelectedSceneId(scene.id);
                                    setLightboxOpen(true);
                                  }}
                                  className="w-full h-full object-cover cursor-zoom-in"
                                />
                              ) : (
                                <ImageIcon className="w-6 h-6 text-zinc-600" />
                              )}
                              {busy && (
                                <div className="absolute inset-0 bg-black/60 flex items-center justify-center">
                                  <Loader2 className="w-5 h-5 animate-spin text-[#F04B5B]" />
                                </div>
                              )}
                              <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 border border-white/10 font-mono text-[9px] text-zinc-200">
                                {project.aspectRatio}
                              </span>
                            </div>

                            {/* Shot Details */}
                            <div>
                              <div className="text-[12.5px] font-semibold text-white truncate">{scene.title}</div>
                              <p className="text-[10.5px] text-zinc-400 line-clamp-2 mt-0.5 leading-snug">
                                {scene.description || scene.subjectAction || 'Planned storyboard frame'}
                              </p>
                            </div>
                          </div>

                          <div className="pt-1.5 border-t border-white/[0.06] space-y-1 text-[10px] text-zinc-400">
                            <div className="truncate">
                              <span className="text-zinc-500">Camera:</span>{' '}
                              <span className="text-zinc-200">{scene.shotType || 'Medium'} · {scene.cameraMove}</span>
                            </div>
                            <div className="truncate">
                              <span className="text-zinc-500">Cast:</span>{' '}
                              <span className="text-zinc-200">{castNames.join(' + ') || 'Unassigned'}</span>
                            </div>
                            <div className="flex items-center justify-between pt-0.5">
                              <span className="text-[9.5px] text-zinc-500 font-mono">
                                {scene.sourceScenePlanId ? 'Idea' : 'Board'} · {scene.durationSec}s
                              </span>
                              <span
                                className={`text-[9.5px] font-mono ${
                                  scene.approvalStatus === 'approved' ? 'text-emerald-400' : 'text-zinc-500'
                                }`}
                              >
                                {scene.approvalStatus === 'approved' ? 'Approved' : 'Draft'}
                              </span>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {/* Bottom Sprocket Perforations */}
                  <div className="h-4 px-2 bg-[#121216] border-t border-white/[0.06] flex items-center gap-3 overflow-hidden" aria-hidden="true">
                    {Array.from({ length: 48 }).map((_, idx) => (
                      <span key={idx} className="w-2.5 h-1.5 rounded-[2px] bg-[#24242C] shrink-0" />
                    ))}
                  </div>
                </div>

                {/* Bottom Docked Selected Shot Inspector (Mockup #3) */}
                {selectedScene && stripInspectorOpen && (
                  <section className="rounded-xl bg-[#131317] border border-[#27272E] p-3.5 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-[12.5px] font-semibold text-white">
                          Selected Shot Inspector {shotGraphId(selectedScene)}
                        </span>
                        <ShotSyncBadge shot={selectedScene} />
                      </div>
                      <button
                        type="button"
                        onClick={() => setStripInspectorOpen(false)}
                        className="text-[11px] text-zinc-400 hover:text-white cursor-pointer"
                      >
                        Hide
                      </button>
                    </div>

                    <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr_240px] gap-3.5 items-center">
                      {/* Large Preview with Rule-of-Thirds Overlay */}
                      <div className="aspect-video rounded-lg bg-[#09090B] border border-white/10 overflow-hidden relative flex items-center justify-center">
                        {selectedScene.startFrame.imageUrl ? (
                          <img
                            src={selectedScene.startFrame.imageUrl}
                            alt={selectedScene.title}
                            onDoubleClick={() => setLightboxOpen(true)}
                            className="w-full h-full object-cover cursor-zoom-in"
                          />
                        ) : (
                          <ImageIcon className="w-6 h-6 text-zinc-600" />
                        )}
                        {showInspectorRuleOfThirds && (
                          <div className="pointer-events-none absolute inset-0 grid grid-cols-3 grid-rows-3">
                            {Array.from({ length: 9 }).map((_, idx) => (
                              <div key={idx} className="border border-white/10" />
                            ))}
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowInspectorRuleOfThirds((v) => !v)}
                          className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[9px] text-zinc-200 cursor-pointer"
                        >
                          Grid
                        </button>
                      </div>

                      {/* Prompt Editor & Live Metadata */}
                      <div className="space-y-2 min-w-0">
                        <div className="flex items-center justify-between">
                          <span className="text-[11px] font-semibold text-zinc-200">Prompt Editor</span>
                          <span className="text-[10px] font-mono text-zinc-500">
                            {selectedScene.promptRevisions?.length ?? 0} saved revisions
                          </span>
                        </div>
                        <textarea
                          value={selectedScene.visualPrompt || selectedScene.description}
                          onChange={(e) => updateScene(selectedScene.id, { visualPrompt: e.target.value })}
                          rows={3}
                          placeholder="Edit shot visual prompt, framing, lighting, and character action..."
                          className="w-full p-2.5 rounded-lg bg-[#0B0B0E] border border-white/10 text-[11.5px] leading-relaxed text-zinc-100 focus:outline-none focus:border-[#F04B5B] select-text"
                        />
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[10.5px] text-zinc-400">
                          <span>
                            Camera: <strong className="text-zinc-200">{selectedScene.shotType || 'Medium'} · {selectedScene.cameraMove}</strong>
                          </span>
                          <span>
                            Duration: <strong className="text-zinc-200">{selectedScene.durationSec}s</strong>
                          </span>
                          <span>
                            Continuity:{' '}
                            <strong className={selectedScene.continuityNotes ? 'text-emerald-400' : 'text-zinc-300'}>
                              {selectedScene.continuityNotes ? 'Tracked' : 'Standard'}
                            </strong>
                          </span>
                        </div>
                      </div>

                      {/* Right Push & Generate CTAs */}
                      <div className="space-y-2">
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedSceneId(selectedScene.id);
                            handoffToPage('images', `Pushed ${shotGraphId(selectedScene)} (${selectedScene.title}) to Keyframe Studio.`);
                          }}
                          className="w-full h-10 px-3 rounded-lg bg-[#1A1A20] hover:bg-[#F04B5B] border border-[#2E2E36] hover:border-[#F04B5B] text-[11.5px] font-medium text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                        >
                          <span>Push Selected to Image / Keyframe Page</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleGenerateFrame(selectedScene)}
                          disabled={Boolean(generatingIds[selectedScene.id])}
                          className="w-full h-9 px-3 rounded-lg bg-[#141418] hover:bg-[#1E1E24] border border-[#282830] text-[11.5px] font-medium text-zinc-200 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          {generatingIds[selectedScene.id] ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F04B5B]" />
                          ) : (
                            <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />
                          )}
                          <span>Generate First &amp; Last Frame</span>
                        </button>
                      </div>
                    </div>
                  </section>
                )}
              </div>
            ) : viewMode === 'list' ? (
              <div className="rounded bg-white/[0.03] border border-white/[0.07] overflow-hidden">
                <table className="w-full text-left border-collapse text-[12px]">
                  <thead>
                    <tr className="border-b border-[#292929] bg-[#222222] text-[11px] uppercase tracking-wider text-[#A1A1AA]">
                      <th className="py-2 px-3">Shot</th>
                      <th className="py-2 px-3">Frame</th>
                      <th className="py-2 px-3">Title & Action</th>
                      <th className="py-2 px-3">Camera</th>
                      <th className="py-2 px-3">Dur</th>
                      <th className="py-2 px-3">Status</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredScenes.map((scene) => {
                      const active = selectedScene?.id === scene.id;
                      const badge = getStatusBadge(scene.approvalStatus);
                      return (
                        <tr
                          key={scene.id}
                          onClick={() => setSelectedSceneId(scene.id)}
                          className={`border-b border-[#292929]/70 cursor-pointer ${
                            active ? 'bg-[#F04B5B]/10' : 'hover:bg-[#222222]/50'
                          }`}
                        >
                          <td className="py-2 px-3 font-mono text-[#A1A1AA]">
                            S{String(scene.order).padStart(2, '0')}
                          </td>
                          <td className="py-2 px-3">
                            <div className="w-16 h-9 rounded bg-[#121212] border border-[#292929] overflow-hidden flex items-center justify-center">
                              {scene.startFrame.imageUrl ? (
                                <img
                                  src={scene.startFrame.imageUrl}
                                  alt={scene.title}
                                  className="w-full h-full object-cover"
                                />
                              ) : (
                                <ImageIcon className="w-3.5 h-3.5 text-[#A1A1AA]/40" />
                              )}
                            </div>
                          </td>
                          <td className="py-2 px-3 max-w-md">
                            <div className="font-medium text-[#F4F4F5]">{scene.title}</div>
                            <div className="text-[11px] text-[#A1A1AA] truncate">
                              {scene.description}
                            </div>
                          </td>
                          <td className="py-2 px-3 text-[11px] text-[#A1A1AA]">
                            {scene.shotType ? `${scene.shotType} · ` : ''}
                            {scene.cameraMove}
                          </td>
                          <td className="py-2 px-3 font-mono text-[#A1A1AA]">
                            {scene.durationSec}s
                          </td>
                          <td className="py-2 px-3">
                            <span className={`text-[10px] px-1.5 py-0.5 rounded border ${badge.cls}`}>
                              {badge.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              /* PRESENTATION VIEW */
              selectedScene && (
                <div className="max-w-4xl mx-auto h-full flex flex-col justify-center gap-4">
                  <div className="aspect-video w-full rounded bg-white/[0.03] border border-white/[0.07] overflow-hidden relative flex items-center justify-center">
                    {selectedScene.startFrame.imageUrl ? (
                      <img
                        src={selectedScene.startFrame.imageUrl}
                        alt={selectedScene.title}
                        className="w-full h-full object-contain bg-[#121212]"
                      />
                    ) : (
                      <div className="text-center space-y-2 text-[#A1A1AA]">
                        <ImageIcon className="w-10 h-10 mx-auto opacity-40" />
                        <p className="text-[13px]">No visual frame generated for this shot</p>
                      </div>
                    )}
                    <div className="absolute bottom-0 inset-x-0 bg-[#121212]/85 border-t border-[#292929] px-4 py-3">
                      <div className="flex items-center justify-between text-[11px] text-[#A1A1AA] font-mono mb-1">
                        <span>
                          S{String(selectedScene.order).padStart(2, '0')} · {selectedScene.title}
                        </span>
                        <span>
                          {selectedScene.cameraMove} · {selectedScene.durationSec}s
                        </span>
                      </div>
                      <p className="text-[13px] text-[#F4F4F5]">
                        {selectedScene.voiceoverText || selectedScene.dialogue || selectedScene.description}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between">
                    <button
                      disabled={selectedIndex <= 0}
                      onClick={() =>
                        setSelectedSceneId(project.scenes[Math.max(0, selectedIndex - 1)].id)
                      }
                      className="h-8 px-3 rounded bg-[#222222] border border-[#292929] text-[12px] inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <ChevronLeft className="w-4 h-4" />
                      Previous Shot
                    </button>
                    <span className="text-[12px] font-mono text-[#A1A1AA]">
                      Shot {selectedIndex + 1} of {project.scenes.length}
                    </span>
                    <button
                      disabled={selectedIndex >= project.scenes.length - 1}
                      onClick={() =>
                        setSelectedSceneId(
                          project.scenes[Math.min(project.scenes.length - 1, selectedIndex + 1)].id
                        )
                      }
                      className="h-8 px-3 rounded bg-[#222222] border border-[#292929] text-[12px] inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      Next Shot
                      <ChevronRight className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )
            )}
          </div>
        </main>

        {/* RIGHT SHOT INSPECTOR */}
        {rightOpen && selectedScene && (
          <>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setRightWidth((w) => Math.max(260, Math.min(420, w - dx)))}
            />
            <aside
              style={{ width: rightWidth }}
              className="shrink-0 bg-[#151518] border-l border-[#303036] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="h-10 shrink-0 px-3 border-b border-[#303036] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Shot Inspector · S{String(selectedScene.order).padStart(2, '0')}
                </span>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => duplicateScene(selectedScene.id)}
                    title="Duplicate Shot"
                    className="p-1 rounded text-[#A1A1AA] hover:text-[#F4F4F5]"
                  >
                    <Copy className="w-3.5 h-3.5" />
                  </button>
                  {confirmDeleteId === selectedScene.id ? (
                    <button
                      onClick={() => {
                        deleteScene(selectedScene.id);
                        setConfirmDeleteId(null);
                      }}
                      className="px-1.5 py-0.5 rounded bg-[#F87171] text-white text-[10px] font-medium"
                    >
                      Delete?
                    </button>
                  ) : (
                    <button
                      onClick={() => setConfirmDeleteId(selectedScene.id)}
                      title="Delete Shot"
                      className="p-1 rounded text-[#A1A1AA] hover:text-[#F87171]"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-4 select-text">
                {/* Approval Gate */}
                <div className="space-y-1.5">
                  <label className="text-[11px] font-medium text-[#A1A1AA]">Approval Status</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['draft', 'in_review', 'approved'] as const).map((st) => (
                      <button
                        key={st}
                        onClick={() => updateScene(selectedScene.id, { approvalStatus: st })}
                        className={`h-7 rounded text-[11px] border capitalize ${
                          (selectedScene.approvalStatus ?? 'draft') === st
                            ? st === 'approved'
                              ? 'border-[#34D399] bg-[#34D399]/15 text-[#34D399]'
                              : st === 'in_review'
                              ? 'border-[#E7A33E] bg-[#E7A33E]/15 text-[#E7A33E]'
                              : 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                            : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                        }`}
                      >
                        {st === 'in_review' ? 'In Review' : st}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Shot Details */}
                <div className="space-y-2">
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#A1A1AA]">Shot Title</label>
                    <input
                      value={selectedScene.title}
                      onChange={(e) => updateScene(selectedScene.id, { title: e.target.value })}
                      className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#A1A1AA]">Visual Action</label>
                    <textarea
                      value={selectedScene.description}
                      onChange={(e) =>
                        updateScene(selectedScene.id, { description: e.target.value })
                      }
                      rows={3}
                      className="w-full p-2 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-medium text-[#A1A1AA]">First-Frame Visual Prompt</label>
                      <div className="flex items-center gap-1">
                        <button
                          onClick={() => void handleGenerateFrame(selectedScene)}
                          disabled={Boolean(generatingIds[selectedScene.id])}
                          className="h-6 px-2 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[10px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                        >
                          <RefreshCw className={`w-2.5 h-2.5 ${generatingIds[selectedScene.id] ? 'animate-spin' : ''}`} />
                          <span>{selectedScene.startFrame.imageUrl ? 'Regenerate' : 'Generate'}</span>
                        </button>
                        <button
                          onClick={() => void handleUpscaleStartFrame(selectedScene)}
                          disabled={!selectedScene.startFrame.imageUrl || upscalingSceneId === selectedScene.id}
                          className="h-6 px-2 rounded bg-white/10 hover:bg-white/20 text-[10px] text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                          title="4x Upscale First Frame for Video Production"
                        >
                          <Sparkles className={`w-2.5 h-2.5 text-amber-300 ${upscalingSceneId === selectedScene.id ? 'animate-spin' : ''}`} />
                          <span>{upscalingSceneId === selectedScene.id ? 'Upscaling...' : 'Upscale 4x'}</span>
                        </button>
                        <button
                          onClick={() => handleSaveFrameToGallery(selectedScene)}
                          disabled={!selectedScene.startFrame.imageUrl}
                          className="h-6 px-2 rounded bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[10px] text-emerald-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                          title="Save Final Frame to Project Media Gallery"
                        >
                          <Save className="w-2.5 h-2.5" />
                          <span>{savedGallerySceneId === selectedScene.id ? 'Saved!' : 'Save Gallery'}</span>
                        </button>
                      </div>
                    </div>
                    <textarea
                      value={selectedScene.visualPrompt}
                      onChange={(e) =>
                        updateScene(selectedScene.id, {
                          visualPrompt: e.target.value,
                          startFrame: { ...selectedScene.startFrame, prompt: e.target.value },
                        })
                      }
                      rows={2}
                      placeholder="Edit camera angle, subject, lighting & composition prompt..."
                      className="w-full p-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                    <div className="pt-1 flex items-center justify-between gap-2 text-[10px]">
                      <span className="font-mono text-zinc-400 inline-flex items-center gap-1">
                        <History className="w-3 h-3 text-cyan-300" />
                        Revisions ({(selectedScene.promptRevisions ?? []).length})
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          saveShotPromptRevision(selectedScene.id);
                          flash(`Saved prompt revision for ${shotGraphId(selectedScene)}.`);
                        }}
                        disabled={!selectedScene.visualPrompt.trim()}
                        className="px-2 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-zinc-200 disabled:opacity-40 cursor-pointer"
                      >
                        + Snapshot Prompt
                      </button>
                    </div>
                    {(selectedScene.promptRevisions ?? []).length > 0 && (
                      <div className="max-h-24 overflow-y-auto space-y-1 pt-0.5">
                        {(selectedScene.promptRevisions ?? []).map((rev) => (
                          <div
                            key={rev.id}
                            className="p-1.5 rounded bg-[#141418] border border-white/[0.07] flex items-center justify-between gap-2 text-[10px]"
                          >
                            <div className="min-w-0">
                              <div className="text-zinc-300 truncate">{rev.prompt}</div>
                              <div className="text-[9px] font-mono text-zinc-500">
                                {rev.label || 'Revision'} {rev.approvedAtApproval ? '· Approved' : ''} · {new Date(rev.createdAt).toLocaleTimeString()}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => {
                                updateScene(selectedScene.id, {
                                  visualPrompt: rev.prompt,
                                  startFrame: { ...selectedScene.startFrame, prompt: rev.prompt },
                                });
                                flash(`Restored prior prompt revision onto ${shotGraphId(selectedScene)}.`);
                              }}
                              className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.14] text-cyan-300 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                            >
                              <RotateCcw className="w-2.5 h-2.5" />
                              <span>Restore</span>
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#A1A1AA]">Consistent Background / Set</label>
                      <input
                        value={selectedScene.location ?? ''}
                        onChange={(e) => updateScene(selectedScene.id, { location: e.target.value })}
                        placeholder="Shared set/location..."
                        className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#A1A1AA]">Consistent Elements / Props</label>
                      <input
                        value={selectedScene.props ?? ''}
                        onChange={(e) => updateScene(selectedScene.id, { props: e.target.value })}
                        placeholder="Shared props & objects..."
                        className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#A1A1AA]">Duration (s)</label>
                      <input
                        type="number"
                        min={1}
                        max={60}
                        value={selectedScene.durationSec}
                        onChange={(e) =>
                          updateScene(selectedScene.id, {
                            durationSec: Math.max(1, Number(e.target.value) || 4),
                          })
                        }
                        className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] font-mono text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] font-medium text-[#A1A1AA]">Time of Day</label>
                      <select
                        value={selectedScene.timeOfDay ?? 'Night'}
                        onChange={(e) =>
                          updateScene(selectedScene.id, { timeOfDay: e.target.value })
                        }
                        className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                      >
                        {TIME_OF_DAY.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </div>

                {/* Camera Controls */}
                <div className="pt-2 border-t border-[#292929] space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Camera & Visual Direction
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A1A1AA]">Shot Type</label>
                      <select
                        value={selectedScene.shotType ?? 'Wide Shot'}
                        onChange={(e) =>
                          updateScene(selectedScene.id, { shotType: e.target.value })
                        }
                        className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                      >
                        {SHOT_TYPES.map((t) => (
                          <option key={t} value={t}>
                            {t}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A1A1AA]">Angle</label>
                      <select
                        value={selectedScene.cameraAngle ?? 'Eye-Level'}
                        onChange={(e) =>
                          updateScene(selectedScene.id, { cameraAngle: e.target.value })
                        }
                        className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                      >
                        {CAMERA_ANGLES.map((a) => (
                          <option key={a} value={a}>
                            {a}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Camera Movement</label>
                    <select
                      value={selectedScene.cameraMove}
                      onChange={(e) =>
                        updateScene(selectedScene.id, { cameraMove: e.target.value })
                      }
                      className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                    >
                      {!CAMERA_MOVES.includes(selectedScene.cameraMove) && (
                        <option value={selectedScene.cameraMove}>{selectedScene.cameraMove}</option>
                      )}
                      {CAMERA_MOVES.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Location</label>
                    <QuickOptionSelect
                      placeholder="Pick Location Preset..."
                      options={[
                        'Rainy Dhaka rooftop overlooking neon skyline',
                        'Wet neon cyberpunk back-alley at midnight',
                        'Sunlit wooden café interior by rain window',
                        'Sleek minimalist glass corridor with soft bounce',
                        'Empty concrete metro station platform',
                      ]}
                      onPick={(val) => updateScene(selectedScene.id, { location: val })}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={selectedScene.location ?? ''}
                      onChange={(e) => updateScene(selectedScene.id, { location: e.target.value })}
                      placeholder="e.g. Rainy Dhaka rooftop..."
                      className="w-full h-8 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] font-medium text-[#A1A1AA]">Lighting</label>
                    <QuickOptionSelect
                      placeholder="Pick Lighting Rig..."
                      options={[
                        'Cyan & crimson neon rim light with wet pavement reflection',
                        'Warm golden hour backlight with soft volumetric bounce',
                        'Moody low-key chiaroscuro single key light',
                        'Soft overcast natural diffused daylight',
                        'Clean commercial 3-point softbox key & hair rim',
                      ]}
                      onPick={(val) => updateScene(selectedScene.id, { lighting: val })}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={selectedScene.lighting}
                      onChange={(e) => updateScene(selectedScene.id, { lighting: e.target.value })}
                      className="w-full h-8 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A1A1AA]">Lens &amp; Composition</label>
                      <QuickOptionSelect
                        placeholder="Lens..."
                        options={[
                          '24mm wide symmetrical architectural depth',
                          '35mm anamorphic rule-of-thirds',
                          '50mm natural eye-line over-shoulder',
                          '85mm f/1.4 shallow portrait bokeh',
                        ]}
                        onPick={(val) => updateScene(selectedScene.id, { lensComposition: val })}
                        className="w-full h-7 text-[11px]"
                      />
                      <input
                        value={selectedScene.lensComposition ?? ''}
                        onChange={(e) => updateScene(selectedScene.id, { lensComposition: e.target.value })}
                        placeholder="35mm anamorphic, rule of thirds"
                        className="w-full h-8 px-2 rounded-lg bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A1A1AA]">Atmosphere</label>
                      <QuickOptionSelect
                        placeholder="Atmosphere..."
                        options={[
                          'Rain mist & neon haze',
                          'Warm dusty sunbeams',
                          'Crisp studio air',
                          'Dense smoky fog',
                        ]}
                        onPick={(val) => updateScene(selectedScene.id, { atmosphere: val })}
                        className="w-full h-7 text-[11px]"
                      />
                      <input
                        value={selectedScene.atmosphere ?? ''}
                        onChange={(e) => updateScene(selectedScene.id, { atmosphere: e.target.value })}
                        placeholder="Rain mist, neon haze"
                        className="w-full h-8 px-2 rounded-lg bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A1A1AA]">Narrative Purpose</label>
                      <QuickOptionSelect
                        placeholder="Beat..."
                        options={[
                          'Establish world & stakes',
                          'Inciting discovery / turn',
                          'Escalating tension beat',
                          'Emotional climax & reveal',
                          'Lingering resolution image',
                        ]}
                        onPick={(val) => updateScene(selectedScene.id, { narrativePurpose: val })}
                        className="w-full h-7 text-[11px]"
                      />
                      <input
                        value={selectedScene.narrativePurpose ?? ''}
                        onChange={(e) => updateScene(selectedScene.id, { narrativePurpose: e.target.value })}
                        placeholder="Establish stakes / turning point"
                        className="w-full h-8 px-2 rounded-lg bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      />
                    </div>
                    <div className="space-y-1 flex flex-col justify-end">
                      <label className="text-[11px] text-[#A1A1AA]">Transition</label>
                      <select
                        value={selectedScene.transition}
                        onChange={(e) =>
                          updateScene(selectedScene.id, { transition: e.target.value as SceneItem['transition'] })
                        }
                        className="w-full h-8 px-2 rounded-lg bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      >
                        <option value="cut">Hard Cut</option>
                        <option value="crossfade">Crossfade</option>
                        <option value="fade-black">Fade Black</option>
                        <option value="whip-pan">Whip Pan</option>
                      </select>
                    </div>
                  </div>
                </div>

                {/* Start / End Frame Prompts & Audio Cues */}
                <div className="pt-2 border-t border-[#292929] space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Keyframe Descriptions &amp; Audio Cues
                  </div>
                  <input
                    value={selectedScene.startFrame.prompt}
                    onChange={(e) =>
                      updateScene(selectedScene.id, {
                        startFrame: { ...selectedScene.startFrame, prompt: e.target.value },
                      })
                    }
                    placeholder="Start Frame A description..."
                    className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                  />
                  <input
                    value={selectedScene.endFrame.prompt}
                    onChange={(e) =>
                      updateScene(selectedScene.id, {
                        endFrame: { ...selectedScene.endFrame, prompt: e.target.value },
                      })
                    }
                    placeholder="End Frame B description..."
                    className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                  />
                  <input
                    value={selectedScene.voiceoverText}
                    onChange={(e) => updateScene(selectedScene.id, { voiceoverText: e.target.value })}
                    placeholder="Voiceover cue..."
                    className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <QuickOptionSelect
                        placeholder="Music Cue..."
                        options={['Dark Synth Pulse 95BPM', 'Uplifting Piano Strings', 'Silent Ambient Room', 'Dramatic Trailer Percussion']}
                        onPick={(val) => updateScene(selectedScene.id, { musicMood: val })}
                        className="w-full h-7 text-[11px]"
                      />
                      <input
                        value={selectedScene.musicMood}
                        onChange={(e) => updateScene(selectedScene.id, { musicMood: e.target.value })}
                        placeholder="Music cue..."
                        className="w-full h-8 px-2 rounded-lg bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      />
                    </div>
                    <div className="space-y-1">
                      <QuickOptionSelect
                        placeholder="SFX Cues..."
                        options={['Heavy rain & distant thunder', 'Footsteps on wet concrete + coat rustle', 'Sub-bass impact + crisp shutter click', 'Distant city traffic hum & soft wind']}
                        onPick={(val) => updateScene(selectedScene.id, { sfxCues: val })}
                        className="w-full h-7 text-[11px]"
                      />
                      <input
                        value={selectedScene.sfxCues}
                        onChange={(e) => updateScene(selectedScene.id, { sfxCues: e.target.value })}
                        placeholder="SFX cues..."
                        className="w-full h-8 px-2 rounded-lg bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      />
                    </div>
                  </div>
                </div>

                {/* Linked Characters */}
                <div className="pt-2 border-t border-[#292929] space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Linked Characters
                  </label>
                  {project.characters.length === 0 ? (
                    <p className="text-[11px] text-[#A1A1AA]">
                      No characters created yet. Add cast in Characters workspace.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {project.characters.map((ch) => {
                        const linked = selectedScene.characterIds.includes(ch.id);
                        return (
                          <button
                            key={ch.id}
                            onClick={() => toggleCharacterLink(selectedScene, ch.id)}
                            className={`px-2 py-1 rounded text-[11px] border transition-colors ${
                              linked
                                ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                                : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                            }`}
                          >
                            {ch.name}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {/* Continuity Notes */}
                <div className="pt-2 border-t border-[#292929] space-y-1.5">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                    Continuity Notes
                  </label>
                  <textarea
                    value={selectedScene.continuityNotes ?? ''}
                    onChange={(e) =>
                      updateScene(selectedScene.id, { continuityNotes: e.target.value })
                    }
                    rows={2}
                    placeholder="Keep wet trench coat, cyan collar light on left side..."
                    className="w-full p-2 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/50 focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>

                {/* Actions */}
                <div className="pt-2 border-t border-[#292929] space-y-2">
                  <input
                    ref={uploadInputRef}
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) void handleUploadFrame(f);
                      e.target.value = '';
                    }}
                  />
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => handleGenerateFrame(selectedScene)}
                      disabled={Boolean(generatingIds[selectedScene.id])}
                      className="h-8 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-medium text-white inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                    >
                      {generatingIds[selectedScene.id] ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Sparkles className="w-3.5 h-3.5" />
                      )}
                      <span>Generate Frame</span>
                    </button>
                    <button
                      onClick={() => uploadInputRef.current?.click()}
                      className="h-8 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[12px] text-[#F4F4F5] inline-flex items-center justify-center gap-1.5"
                    >
                      <Upload className="w-3.5 h-3.5 text-[#A1A1AA]" />
                      <span>Upload Frame</span>
                    </button>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() =>
                        handoffToPage(
                          'images',
                          `Shot S${String(selectedScene.order).padStart(2, '0')} "${selectedScene.title}" sent to Image Studio`
                        )
                      }
                      className="h-8 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center justify-center gap-1.5"
                    >
                      <ImageIcon className="w-3.5 h-3.5 text-[#A1A1AA]" />
                      <span>Send to Images</span>
                    </button>
                    <button
                      onClick={() =>
                        handoffToPage(
                          'video',
                          `Shot S${String(selectedScene.order).padStart(2, '0')} "${selectedScene.title}" sent to Video Motion`
                        )
                      }
                      className="h-8 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center justify-center gap-1.5"
                    >
                      <Video className="w-3.5 h-3.5 text-[#A1A1AA]" />
                      <span>Send to Video</span>
                    </button>
                  </div>
                </div>
              </div>
            </aside>
          </>
        )}
      </div>

      {/* CONTEXTUAL FOOTER */}
      <footer className="h-10 shrink-0 border-t border-[#303036] bg-[#101012] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[11px] text-[#A1A1AA]">
          <span className="inline-flex items-center gap-1 font-mono text-[#F4F4F5]">
            <Clock className="w-3.5 h-3.5 text-[#A1A1AA]" />
            {totalDuration}s Total
          </span>
          <span>·</span>
          <span>
            {approvedCount}/{project.scenes.length} Approved
          </span>
          {selectedScene && (
            <>
              <span>·</span>
              <span className="truncate max-w-[260px]">
                Selected: S{String(selectedScene.order).padStart(2, '0')} {selectedScene.title}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleGenerateMissingFrames}
            disabled={batchGenerating}
            className="h-7 px-3 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 disabled:opacity-50"
          >
            {batchGenerating ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />
            )}
            <span>{batchGenerating ? 'Generating Scene by Scene...' : 'Generate All Missing Frames'}</span>
          </button>
          <button
            onClick={handleApproveStoryboard}
            className="h-7 px-3 rounded bg-[#34D399]/15 hover:bg-[#34D399]/25 border border-[#34D399]/40 text-[12px] font-medium text-[#34D399] inline-flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Approve Storyboard</span>
          </button>
        </div>
      </footer>

      {selectedScene?.startFrame.imageUrl && (
        <MediaLightboxModal
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          title={`S${String(selectedScene.order).padStart(2, '0')} · ${selectedScene.title}`}
          mediaType="image"
          mediaUrl={selectedScene.startFrame.upscaledUrl || selectedScene.startFrame.imageUrl}
          prompt={selectedScene.startFrame.prompt || selectedScene.visualPrompt || selectedScene.description}
          approved={selectedScene.approvalStatus === 'approved'}
          versions={(selectedScene.frameVersions ?? [])
            .filter((v) => v.slot === 'startFrame')
            .map((v, i, arr) => ({
              id: v.id,
              label: `v${arr.length - i}`,
              url: v.url,
              prompt: v.prompt,
              model: v.model,
            }))}
          onPromptChange={(next) =>
            updateScene(selectedScene.id, {
              visualPrompt: next,
              startFrame: { ...selectedScene.startFrame, prompt: next },
            })
          }
          onSelectVersion={(ver) => {
            const match = (selectedScene.frameVersions ?? []).find((fv) => fv.id === ver.id);
            updateScene(selectedScene.id, {
              startFrame: {
                ...selectedScene.startFrame,
                imageUrl: ver.url,
                mediaId: match?.mediaId,
                upscaledUrl: undefined,
                upscaledMediaId: undefined,
                status: 'ready',
              },
            });
          }}
          onApprove={() => updateScene(selectedScene.id, { approvalStatus: 'approved' })}
          onReject={() => updateScene(selectedScene.id, { approvalStatus: 'draft' })}
          onRegenerate={async (nextPrompt) => {
            updateScene(selectedScene.id, {
              visualPrompt: nextPrompt,
              startFrame: { ...selectedScene.startFrame, prompt: nextPrompt },
            });
            await handleGenerateFrame({
              ...selectedScene,
              visualPrompt: nextPrompt,
              startFrame: { ...selectedScene.startFrame, prompt: nextPrompt },
            });
          }}
        />
      )}

      {/* Incomplete-Shot Push Guard Modal */}
      {pushOverrideOpen && (() => {
        const incompleteShots = project.scenes.filter(
          (s) =>
            !s.visualPrompt.trim() ||
            !s.startFrame.imageUrl ||
            (project.characters.length > 0 && s.characterIds.length === 0)
        );
        return (
          <StudioModal
            open={true}
            onClose={() => setPushOverrideOpen(false)}
            title="Incomplete Shots Detected Before Image Studio Push"
            maxWidthClass="max-w-xl"
            footer={
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    if (incompleteShots[0]) setSelectedSceneId(incompleteShots[0].id);
                    setPushOverrideOpen(false);
                  }}
                  className="h-8 px-3 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[12px] text-zinc-200 cursor-pointer"
                >
                  Inspect First Incomplete Shot
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setStageApproval(
                      'storyboard',
                      true,
                      `Authorized override push with ${incompleteShots.length} incomplete shot(s)`
                    );
                    setPushOverrideOpen(false);
                    handoffToPage(
                      'images',
                      `Storyboard pushed to Image Studio (authorized override for ${incompleteShots.length} incomplete shot(s))`
                    );
                  }}
                  className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-medium text-white cursor-pointer"
                >
                  Authorize Push Override
                </button>
              </div>
            }
          >
            <div className="space-y-3 text-[12px]">
              <p className="text-zinc-300">
                {incompleteShots.length} shot(s) still lack a storyboard frame, visual prompt, or Cast link. Fix them first or explicitly authorize a push override into Image Studio.
              </p>
              <div className="max-h-56 overflow-y-auto space-y-1.5">
                {incompleteShots.map((sc) => {
                  const gaps: string[] = [];
                  if (!sc.visualPrompt.trim()) gaps.push('Missing Visual Prompt');
                  if (!sc.startFrame.imageUrl) gaps.push('Missing Storyboard Frame');
                  if (project.characters.length > 0 && sc.characterIds.length === 0) gaps.push('No Cast Assigned');
                  return (
                    <div
                      key={sc.id}
                      className="p-2 rounded bg-[#09090B] border border-amber-400/30 flex items-center justify-between gap-2 text-[11px]"
                    >
                      <span className="font-medium text-white truncate">
                        {sceneGraphId(project, sc)} · {shotGraphId(sc)} — {sc.title}
                      </span>
                      <span className="text-amber-300 shrink-0">{gaps.join(' · ')}</span>
                    </div>
                  );
                })}
              </div>
            </div>
          </StudioModal>
        );
      })()}

      {/* Board Coverage & Continuity Review Modal */}
      {coverageOpen && (() => {
        const shots = project.scenes;
        const wideCount = shots.filter((s) => /wide|establish|extreme/i.test(`${s.shotType ?? ''} ${s.title}`)).length;
        const mediumCount = shots.filter((s) => /medium|two|cowboy|over/i.test(`${s.shotType ?? ''} ${s.title}`)).length;
        const closeCount = shots.filter((s) => /close|macro|insert|ecu/i.test(`${s.shotType ?? ''} ${s.title}`)).length;
        const dynamicMoveCount = shots.filter((s) => s.cameraMove && !/static|locked/i.test(s.cameraMove)).length;
        const missingLocation = shots.filter((s) => !s.location?.trim());
        const totalSec = shots.reduce((sum, s) => sum + (s.durationSec || 0), 0);

        const handleRunAiCoverage = async () => {
          if (coverageBusy) return;
          setCoverageBusy(true);
          try {
            const summary = shots
              .map((s) => `${shotGraphId(s)} (${s.shotType || 'Medium'}, ${s.cameraMove}, ${s.durationSec}s): ${s.title} @ ${s.location || 'Unspecified'}`)
              .join('\n');
            const reply = await generateAIText(
              `Audit this film storyboard shot list for coverage variety (Wide/Medium/Close-Up balance), 180-degree continuity, pacing (${totalSec}s total), and missing transition cutaways. Return 3 concise actionable notes:\n\n${summary}`,
              'You are a senior Director of Photography and Continuity Supervisor.',
              engineSettings,
              'chat'
            );
            setCoverageNote(reply);
          } catch (err) {
            setCoverageNote(
              err instanceof Error ? err.message : 'Unable to reach AI text provider. Local deterministic diagnostics remain shown above.'
            );
          } finally {
            setCoverageBusy(false);
          }
        };

        return (
          <StudioModal
            open={true}
            onClose={() => setCoverageOpen(false)}
            title="Board Coverage & Continuity Review"
            maxWidthClass="max-w-2xl"
            footer={
              <div className="flex items-center justify-between w-full gap-2">
                <button
                  type="button"
                  onClick={() => void handleRunAiCoverage()}
                  disabled={coverageBusy || shots.length === 0}
                  className="h-8 px-3 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[12px] text-cyan-200 inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                >
                  {coverageBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />}
                  <span>Run AI Director Critique</span>
                </button>
                <div className="flex items-center gap-2">
                  {selectedScene && (
                    <button
                      type="button"
                      onClick={() => {
                        addCameraAngleShot(selectedScene.id);
                        flash(`Added Close-Up / Cutaway shot after ${shotGraphId(selectedScene)}.`);
                      }}
                      className="h-8 px-3 rounded bg-[#F04B5B]/20 hover:bg-[#F04B5B]/35 border border-[#F04B5B]/45 text-[12px] text-[#FCA5A5] cursor-pointer"
                    >
                      + Insert Coverage Cutaway
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setCoverageOpen(false)}
                    className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-medium text-white cursor-pointer"
                  >
                    Done
                  </button>
                </div>
              </div>
            }
          >
            <div className="space-y-3 text-[12px]">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/[0.08]">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Wide / Est.</div>
                  <div className="text-[16px] font-semibold text-white">{wideCount}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/[0.08]">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Medium / Two</div>
                  <div className="text-[16px] font-semibold text-white">{mediumCount}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/[0.08]">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Close / Insert</div>
                  <div className="text-[16px] font-semibold text-white">{closeCount}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/[0.08]">
                  <div className="text-[10px] font-mono uppercase text-zinc-500">Dynamic Moves</div>
                  <div className="text-[16px] font-semibold text-white">{dynamicMoveCount}/{shots.length}</div>
                </div>
              </div>
              <div className="p-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] space-y-1 text-[11px] text-zinc-300">
                <div><strong>Total Board Runtime:</strong> {totalSec}s across {shots.length} shot(s)</div>
                <div><strong>Unanchored Locations:</strong> {missingLocation.length} shot(s) missing consistent set location</div>
                {closeCount === 0 && shots.length >= 3 && (
                  <div className="text-amber-300">Notice: No Close-Up / Insert coverage detected — consider adding reaction or detail inserts.</div>
                )}
              </div>
              {coverageNote && (
                <div className="p-3 rounded-lg bg-[#141418] border border-cyan-500/30 text-[11.5px] text-zinc-200 whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto">
                  {coverageNote}
                </div>
              )}
            </div>
          </StudioModal>
        );
      })()}
    </div>
  );
}
