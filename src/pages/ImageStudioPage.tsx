import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Columns2,
  Copy,
  Download,
  History,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Lock,
  Maximize2,
  PanelLeft,
  PanelRight,
  Plus,
  RefreshCw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Video,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { ShotSyncBadge } from '../components/ui/ShotSyncBadge';
import {
  formatGenerationError,
  generateAIImage,
  inspectKeyframePairWithVLM,
  upscaleImageLocal,
  type FormattedGenerationError,
  type ImageReferenceInput,
  type KeyframePairVLMResult,
} from '../services/aiEngine';
import { GenerationErrorBanner } from '../components/ui/GenerationErrorBanner';
import { UPSCAYL_MODELS } from '../services/upscaylEngine';
import { evaluateStageValidation } from '../services/approvalEngine';
import { runPromptDoctorRepair, validatePromptRequest } from '../services/promptDoctor';
import { persistImageSourceToVault } from '../utils/mediaDb';
import { buildIndexedSceneMediaAsset } from '../utils/studioHelpers';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { QuickOptionSelect } from '../components/ui/QuickOptionSelect';
import { MediaLightboxModal } from '../components/ui/MediaLightboxModal';
import {
  buildInheritedShotPrompt,
  validatePairedKeyframes,
} from '../services/promptInheritance';
import type { FrameVersionItem, SceneItem, StudioProject } from '../types/studio';

type SlotKey = 'startFrame' | 'endFrame';
type StageMode = 'single' | 'compare' | 'gallery';
type AssetFilter = 'all' | 'generated' | 'uploaded' | 'approved' | 'draft';

const MODEL_OPTIONS = [
  'Studio Image AI (Auto)',
  'FLUX.1 Dev / Local ComfyUI',
  'Cinematic Photoreal v2',
  '3D Stylized Render',
];

export function ImageStudioPage() {
  const {
    project,
    selectedSceneId,
    selectedCharacterId,
    handoffContext,
    engineSettings,
    saveState,
    generationTasks,
    setSelectedSceneId,
    updateScene,
    appendSceneFrameVersion,
    addMediaAsset,
    addGenerationTask,
    updateGenerationTask,
    clearCompletedTasks,
    setStageApproval,
    handoffToPage,
  } = useStudioStore();

  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [paramDockOpen, setParamDockOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(252);
  const [rightWidth, setRightWidth] = useState(336);
  const [variationCount, setVariationCount] = useState<1 | 2 | 4>(1);
  const [steps, setSteps] = useState<number>(22);
  const [cfgScale, setCfgScale] = useState<number>(7);
  const [vlmChecking, setVlmChecking] = useState(false);
  const [vlmResult, setVlmResult] = useState<KeyframePairVLMResult | null>(null);

  const [activeSlot, setActiveSlot] = useState<SlotKey>('startFrame');
  const [stageMode, setStageMode] = useState<StageMode>('compare');
  const [assetFilter, setAssetFilter] = useState<AssetFilter>('all');
  const [charFilterId, setCharFilterId] = useState<string>('all');
  const [search, setSearch] = useState('');

  // Generation controls
  const [genMode, setGenMode] = useState<'t2i' | 'ref'>('ref');
  const [modelName, setModelName] = useState(MODEL_OPTIONS[0]);
  const [aspectRatio, setAspectRatio] = useState<StudioProject['aspectRatio']>(project.aspectRatio);
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 900000) + 100000);
  const [promptText, setPromptText] = useState('');
  const [negativePrompt, setNegativePrompt] = useState(
    'blurry, low quality, deformed hands, watermark, text overlay, inconsistent face'
  );
  const [selectedCharIds, setSelectedCharIds] = useState<string[]>([]);
  const [refWeight, setRefWeight] = useState<number>(0.85);
  const [handoffRefMediaIds, setHandoffRefMediaIds] = useState<string[]>([]);
  const abortRef = useRef<AbortController | null>(null);

  // Structured Prompt Builder fields (non-destructive helper)
  const [showBuilder, setShowBuilder] = useState(false);
  const [savedGalleryKey, setSavedGalleryKey] = useState<string | null>(null);
  const [bSubject, setBSubject] = useState('');
  const [bAction, setBAction] = useState('');
  const [bEnv, setBEnv] = useState('');
  const [bLighting, setBLighting] = useState('');
  const [bStyle, setBStyle] = useState('35mm anamorphic, natural film grain, cinematic depth');

  const [generating, setGenerating] = useState(false);
  const [batchBusy, setBatchBusy] = useState(false);
  const [fixingPrompt, setFixingPrompt] = useState(false);
  const [upscaling, setUpscaling] = useState(false);
  const [showUpscaleCompare, setShowUpscaleCompare] = useState(false);
  const [compareSplit, setCompareSplit] = useState(50);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [generationError, setGenerationError] = useState<FormattedGenerationError | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const selectedScene: SceneItem | null = useMemo(
    () => project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0] ?? null,
    [project.scenes, selectedSceneId]
  );

  useEffect(() => {
    if (!selectedScene) return;
    const slotData = selectedScene[activeSlot];
    setPromptText(slotData.prompt || selectedScene.visualPrompt || selectedScene.description || '');
    const initialChars = new Set(selectedScene.characterIds);
    if (handoffContext?.from === 'characters' && handoffContext.characterId) {
      initialChars.add(handoffContext.characterId);
      setGenMode('ref');
      if (handoffContext.referenceMediaIds?.length) {
        setHandoffRefMediaIds(handoffContext.referenceMediaIds);
      }
    } else if (selectedCharacterId && handoffContext?.from === 'characters') {
      initialChars.add(selectedCharacterId);
      setGenMode('ref');
    }
    setSelectedCharIds(Array.from(initialChars));
    setBSubject(selectedScene.title);
    setBAction(selectedScene.description);
    setBEnv(selectedScene.location || '');
    setBLighting(selectedScene.lighting || '');
    setShowUpscaleCompare(false);
  }, [selectedScene?.id, activeSlot, handoffContext?.timestamp]);

  const filteredScenes = useMemo(() => {
    const q = search.trim().toLowerCase();
    return project.scenes.filter((s) => {
      if (charFilterId !== 'all' && !s.characterIds.includes(charFilterId)) return false;
      const versions = s.frameVersions ?? [];
      if (assetFilter === 'approved' && s.approvalStatus !== 'approved') return false;
      if (assetFilter === 'draft' && s.approvalStatus === 'approved') return false;
      if (
        assetFilter === 'generated' &&
        !versions.some((v) => v.source === 'generated') &&
        !s.startFrame.imageUrl
      ) {
        return false;
      }
      if (assetFilter === 'uploaded' && !versions.some((v) => v.source === 'uploaded')) {
        return false;
      }
      if (!q) return true;
      return (
        s.title.toLowerCase().includes(q) ||
        s.visualPrompt.toLowerCase().includes(q) ||
        s.description.toLowerCase().includes(q)
      );
    });
  }, [project.scenes, assetFilter, charFilterId, search]);

  const slotVersions = useMemo(() => {
    if (!selectedScene) return [];
    return (selectedScene.frameVersions ?? []).filter((v) => v.slot === activeSlot);
  }, [selectedScene, activeSlot]);

  const queueStats = useMemo(() => {
    let waiting = 0;
    let processing = 0;
    let completed = 0;
    let failed = 0;
    generationTasks.forEach((t) => {
      if (t.status === 'queued') waiting++;
      else if (t.status === 'processing') processing++;
      else if (t.status === 'completed') completed++;
      else if (t.status === 'failed') failed++;
    });
    return { waiting, processing, completed, failed };
  }, [generationTasks]);

  const assemblePromptFromBuilder = () => {
    const parts = [bSubject, bAction, bEnv, bLighting, bStyle]
      .map((p) => p.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    setPromptText(parts.join('. '));
    flash('Assembled structured prompt into editable prompt box.');
  };

  const buildFinalPrompt = (basePrompt: string) => {
    const appList = project.sceneAppearances ?? [];
    const charRefs =
      genMode === 'ref'
        ? project.characters
            .filter((c) => selectedCharIds.includes(c.id) && !basePrompt.includes(c.name))
            .map((c) => {
              const lockTag = (c.lockLevel ?? 'hard') === 'hard' ? '[LOCKED IDENTITY]' : '';
              const sceneLook = selectedScene
                ? appList.find((a) => a.sceneId === selectedScene.id && a.characterId === c.id)
                : undefined;
              const wardrobe = sceneLook
                ? [sceneLook.outfit, sceneLook.clothingColorsAndMaterials, sceneLook.weatherOrDamageState]
                    .filter(Boolean)
                    .join(', ')
                : c.outfit;
              return `${lockTag} ${c.name}: ${c.appearance}, wearing ${wardrobe}${
                c.continuityRules ? ` (${c.continuityRules})` : ''
              }`;
            })
            .join('; ')
        : '';
    return [basePrompt.trim(), charRefs ? `Characters: ${charRefs}` : ''].filter(Boolean).join(' | ');
  };

  const activeVisualRefs = useMemo<ImageReferenceInput[]>(() => {
    if (genMode !== 'ref') return [];
    const refs: ImageReferenceInput[] = [];
    const selectedChars = project.characters.filter((c) => selectedCharIds.includes(c.id));

    for (const ch of selectedChars) {
      const charWeight =
        (ch.lockLevel ?? 'hard') === 'hard' ? refWeight : Math.max(0.45, refWeight - 0.18);
      const primaryMediaId = ch.upscaledMediaId || ch.referenceMediaId;
      const primaryUrl = ch.upscaledImageUrl || ch.referenceImageUrl;
      if (primaryMediaId || primaryUrl) {
        refs.push({
          mediaId: primaryMediaId,
          url: primaryUrl,
          role: 'character',
          weight: charWeight,
          label: `${ch.name} (Primary)`,
        });
      }
      const turnSlots: [string | undefined, string | undefined, string][] = [
        [ch.turnaround?.fullBodyMediaId, ch.turnaround?.fullBody, 'Full-Body'],
        [ch.turnaround?.frontMediaId, ch.turnaround?.front, 'Front'],
        [ch.turnaround?.threeQuarterMediaId, ch.turnaround?.threeQuarter, '3/4'],
        [ch.turnaround?.backMediaId, ch.turnaround?.back, 'Back'],
        [ch.turnaround?.sideMediaId, ch.turnaround?.side, 'Side'],
        [ch.turnaround?.expressionsMediaId, ch.turnaround?.expressions, 'Expressions'],
      ];
      for (const [mId, tUrl, tag] of turnSlots) {
        if ((mId && handoffRefMediaIds.includes(mId)) || (!primaryMediaId && !primaryUrl && (mId || tUrl))) {
          refs.push({
            mediaId: mId,
            url: tUrl,
            role: 'character',
            weight: charWeight,
            label: `${ch.name} (${tag})`,
          });
        }
      }
    }

    // Condition on CAST scene Environment / Angle plate when available
    if (selectedScene && (selectedScene.environmentRefMediaId || selectedScene.environmentRefUrl)) {
      refs.push({
        mediaId: selectedScene.environmentRefMediaId,
        url: selectedScene.environmentRefUrl,
        role: 'style',
        weight: 0.65,
        label: `${selectedScene.location || selectedScene.title} Env`,
      });
    }

    // When generating End Frame B and Start Frame A already exists, condition on Start Frame A for shot continuity
    if (
      activeSlot === 'endFrame' &&
      selectedScene &&
      (selectedScene.startFrame.mediaId || selectedScene.startFrame.imageUrl)
    ) {
      refs.push({
        mediaId: selectedScene.startFrame.upscaledMediaId || selectedScene.startFrame.mediaId,
        url: selectedScene.startFrame.upscaledUrl || selectedScene.startFrame.imageUrl,
        role: 'start_frame',
        weight: 0.65,
        label: 'Start Frame A',
      });
    }

    return refs;
  }, [genMode, project.characters, project.sceneAppearances, selectedCharIds, refWeight, handoffRefMediaIds, activeSlot, selectedScene]);

  const runGenerateForSlot = async (scene: SceneItem, slot: SlotKey, customPrompt?: string) => {
    const rawPrompt = (customPrompt ?? promptText).trim() || scene.visualPrompt || scene.title;
    const inherited = buildInheritedShotPrompt(project, scene, slot, rawPrompt);
    const fullPrompt = buildFinalPrompt(inherited.mergedPrompt);
    const refsForGen = [...activeVisualRefs];
    if (
      slot === 'endFrame' &&
      (scene.startFrame.mediaId || scene.startFrame.imageUrl) &&
      !refsForGen.some((r) => r.role === 'start_frame')
    ) {
      refsForGen.push({
        mediaId: scene.startFrame.upscaledMediaId || scene.startFrame.mediaId,
        url: scene.startFrame.upscaledUrl || scene.startFrame.imageUrl,
        role: 'start_frame',
        weight: 0.72,
        label: 'First Frame A',
      });
    }
    const controller = new AbortController();
    abortRef.current = controller;

    const taskId = addGenerationTask({
      workspace: 'images',
      label: `S${String(scene.order).padStart(2, '0')} ${slot === 'startFrame' ? 'Start A' : 'End B'}`,
      status: 'processing',
      model: modelName,
      promptSnapshot: fullPrompt.slice(0, 140),
    });
    updateScene(scene.id, {
      [slot]: { ...scene[slot], prompt: rawPrompt, status: 'generating' },
    });
    try {
      const count = customPrompt ? 1 : variationCount;
      let latestResult: { imageUrl: string; mediaId?: string; url: string; modelUsed: string; seedUsed: number } | null = null;
      for (let i = 0; i < count; i++) {
        const iterSeed = seed + i;
        const genRes = await generateAIImage(
          fullPrompt,
          {
            model: modelName,
            negativePrompt,
            referenceImages: refsForGen,
            seed: iterSeed,
            aspectRatio,
            steps,
            cfgScale,
            signal: controller.signal,
          },
          engineSettings
        );
        const { mediaId, url } = await persistImageSourceToVault(
          genRes.imageUrl,
          `scene-${scene.order}-${slot}-${genRes.seedUsed}.png`
        );
        appendSceneFrameVersion(scene.id, {
          slot,
          url,
          mediaId,
          prompt: rawPrompt,
          model: genRes.modelUsed,
          seed: genRes.seedUsed,
          source: 'generated',
        });
        latestResult = { imageUrl: genRes.imageUrl, mediaId, url, modelUsed: genRes.modelUsed, seedUsed: genRes.seedUsed };
      }
      if (latestResult) {
        setShowUpscaleCompare(false);
        updateScene(scene.id, {
          [slot]: {
            prompt: rawPrompt,
            imageUrl: latestResult.url,
            mediaId: latestResult.mediaId,
            upscaledUrl: undefined,
            upscaledMediaId: undefined,
            status: 'ready',
          },
        });
        updateGenerationTask(taskId, { status: 'completed', model: latestResult.modelUsed });
        setGenerationError(null);
        flash(
          `Generated ${count > 1 ? `${count} variations for ` : ''}${slot === 'startFrame' ? 'Start Frame A' : 'End Frame B'} via ${latestResult.modelUsed}.`
        );
      }
    } catch (err) {
      const isCancelled = (err as Error)?.name === 'AbortError';
      const formatted = isCancelled ? null : formatGenerationError(err);
      if (formatted) setGenerationError(formatted);
      updateScene(scene.id, {
        [slot]: { ...scene[slot], status: isCancelled ? 'idle' : 'error' },
      });
      updateGenerationTask(taskId, {
        status: isCancelled ? 'cancelled' : 'failed',
        error: isCancelled ? 'Cancelled by user' : formatted?.message || 'Generation failed',
      });
      flash(isCancelled ? 'Image generation cancelled.' : formatted?.title || 'Image generation failed.');
    } finally {
      abortRef.current = null;
    }
  };

  const handleGenerateActiveSlot = async () => {
    if (!selectedScene || generating) return;
    setGenerating(true);
    await runGenerateForSlot(selectedScene, activeSlot);
    setGenerating(false);
  };

  const handleGenerateBothFrames = async () => {
    if (!selectedScene || generating) return;
    setGenerating(true);
    await runGenerateForSlot(
      selectedScene,
      'startFrame',
      selectedScene.startFrame.prompt || `Opening beat: ${selectedScene.visualPrompt || selectedScene.description}`
    );
    await runGenerateForSlot(
      selectedScene,
      'endFrame',
      selectedScene.endFrame.prompt || `Closing beat: ${selectedScene.visualPrompt || selectedScene.description}`
    );
    setGenerating(false);
  };

  const handleBatchRenderMissing = async () => {
    const missing = project.scenes.filter((s) => !s.startFrame.imageUrl);
    if (missing.length === 0 || batchBusy || generating) {
      flash('All scenes already have Start Frame A keyframes.');
      return;
    }
    setBatchBusy(true);
    for (const sc of missing) {
      await runGenerateForSlot(
        sc,
        'startFrame',
        sc.startFrame.prompt || sc.visualPrompt || sc.description || sc.title
      );
    }
    setBatchBusy(false);
    flash(`Batch rendered ${missing.length} missing keyframe(s).`);
  };

  const handleQuickPromptDoctor = async () => {
    if (!selectedScene || fixingPrompt) return;
    setFixingPrompt(true);
    try {
      const linkedChars = project.characters.filter((c) => selectedCharIds.includes(c.id));
      const repair = await runPromptDoctorRepair({
        prompt: promptText,
        taskKind: 'image',
        project,
        scene: selectedScene,
        character: linkedChars[0],
        settings: engineSettings,
      });
      setPromptText(repair.correctedPrompt);
      updateScene(selectedScene.id, {
        [activeSlot]: { ...selectedScene[activeSlot], prompt: repair.correctedPrompt },
      });
      flash(`Prompt Doctor: ${repair.diagnosis}`);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Prompt Doctor failed.');
    } finally {
      setFixingPrompt(false);
    }
  };

  const handleUploadImage = async (file: File) => {
    if (!selectedScene) return;
    try {
      const { mediaId, url } = await persistImageSourceToVault(file, file.name);
      setShowUpscaleCompare(false);
      updateScene(selectedScene.id, {
        [activeSlot]: {
          ...selectedScene[activeSlot],
          imageUrl: url,
          mediaId,
          upscaledUrl: undefined,
          upscaledMediaId: undefined,
          status: 'ready',
        },
      });
      appendSceneFrameVersion(selectedScene.id, {
        slot: activeSlot,
        url,
        mediaId,
        prompt: promptText || selectedScene.title,
        model: 'Uploaded Asset',
        source: 'uploaded',
      });
      flash('Uploaded image to IndexedDB vault and appended to version history.');
    } catch {
      flash('Failed to store uploaded image in IndexedDB vault.');
    }
  };

  const handleUpscaleActive = async () => {
    if (!selectedScene) return;
    const currentUrl = selectedScene[activeSlot].imageUrl;
    if (!currentUrl || upscaling) return;
    setUpscaling(true);
    const taskId = addGenerationTask({
      workspace: 'images',
      label: `4x Upscale S${String(selectedScene.order).padStart(2, '0')}`,
      status: 'processing',
      model: 'RealESRGAN 4x',
      promptSnapshot: selectedScene.title,
    });
    try {
      const scale = engineSettings.upscaylScale ?? 4;
      const res = await upscaleImageLocal(currentUrl, engineSettings);
      const { mediaId, url } = await persistImageSourceToVault(
        res.upscaledUrl,
        `scene-${selectedScene.order}-${activeSlot}-${scale}x.png`
      );
      updateScene(selectedScene.id, {
        [activeSlot]: {
          ...selectedScene[activeSlot],
          upscaledUrl: url,
          upscaledMediaId: mediaId,
        },
      });
      appendSceneFrameVersion(selectedScene.id, {
        slot: activeSlot,
        url,
        mediaId,
        prompt: selectedScene[activeSlot].prompt,
        model: res.engine || `Upscayl ${scale}x`,
        source: 'upscaled',
      });
      updateGenerationTask(taskId, { status: 'completed' });
      setShowUpscaleCompare(true);
      flash(`${scale}x Upscale complete (${res.engine})! Toggle Before/After to inspect.`);
    } catch (err) {
      updateGenerationTask(taskId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'Upscale failed',
      });
      flash('4x Upscale failed. Check Local AI Bridge.');
    } finally {
      setUpscaling(false);
    }
  };

  // Non-destructive Restore preserves full generation tree by appending a restoration event
  const handleRestoreVersion = (ver: FrameVersionItem) => {
    if (!selectedScene) return;
    if (ver.source === 'upscaled') {
      updateScene(selectedScene.id, {
        [ver.slot]: {
          ...selectedScene[ver.slot],
          imageUrl: selectedScene[ver.slot].imageUrl || ver.url,
          upscaledUrl: ver.url,
          upscaledMediaId: ver.mediaId,
          prompt: ver.prompt,
          status: 'ready',
        },
      });
    } else {
      setShowUpscaleCompare(false);
      updateScene(selectedScene.id, {
        [ver.slot]: {
          ...selectedScene[ver.slot],
          imageUrl: ver.url,
          mediaId: ver.mediaId,
          upscaledUrl: undefined,
          upscaledMediaId: undefined,
          prompt: ver.prompt,
          status: 'ready',
        },
      });
    }
    appendSceneFrameVersion(selectedScene.id, {
      slot: ver.slot,
      url: ver.url,
      mediaId: ver.mediaId,
      prompt: ver.prompt,
      model: `Restored (${ver.model})`,
      seed: ver.seed,
      source: ver.source,
    });
    setPromptText(ver.prompt);
    flash(`Restored ${ver.model} cleanly as new active event.`);
  };

  const handleDownloadActive = () => {
    if (!selectedScene) return;
    const url = selectedScene[activeSlot].upscaledUrl || selectedScene[activeSlot].imageUrl;
    if (!url) return;
    const a = document.createElement('a');
    a.href = url;
    a.download = `${project.title.replace(/\s+/g, '_')}_S${selectedScene.order}_${activeSlot}.png`;
    a.click();
  };

  const activeAsset = selectedScene ? selectedScene[activeSlot] : null;
  const activeUrl = activeAsset?.upscaledUrl || activeAsset?.imageUrl;

  return (
    <div className="flex flex-col h-full w-full bg-transparent text-[#F4F4F5] overflow-hidden select-none">
      {/* STUDIO HEADER — Matte Charcoal + Restrained Crimson */}
      <header className="min-h-[52px] py-2 shrink-0 border-b border-[#303036] bg-[#101012] px-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle Asset Library"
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
              04
            </span>
            <h1 className="text-[20px] leading-tight font-semibold tracking-tight text-[#F4F4F5] truncate">
              Image Studio — Keyframes
            </h1>
            <span className="text-[#303036]">/</span>
            <span className="text-[12px] text-[#A1A1AA] truncate max-w-[180px]">
              {project.title}
            </span>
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
            <span className="hidden lg:inline-flex text-[11px] px-2.5 py-1 rounded-md bg-[#222222] border border-[#292929] text-[#FCA5A5] max-w-[260px] truncate">
              {notice}
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleBatchRenderMissing()}
            disabled={batchBusy || generating}
            className="h-8 px-3 rounded-[6px] border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 disabled:opacity-45 cursor-pointer"
          >
            {batchBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-[#F04B5B]" />}
            <span>{batchBusy ? 'Batching...' : 'Batch Missing'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              const report = evaluateStageValidation(project, 'images');
              if (report.signal === 'RED') {
                flash(`Blocked: ${report.blockers[0]?.title}`);
                return;
              }
              setStageApproval('images', true, 'Keyframes validated & approved');
              handoffToPage(
                'video',
                selectedScene
                  ? `Shot S${String(selectedScene.order).padStart(2, '0')} approved frames unlocked for Video & Sound`
                  : 'Approved keyframes unlocked in Video & Sound'
              );
            }}
            className="h-8 px-3.5 rounded-[6px] bg-[#F04B5B] hover:bg-[#E63850] text-[12px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Approve &amp; Open Video</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle Generation Panel"
            className={`p-1.5 rounded-[6px] border transition-colors cursor-pointer ${
              rightOpen
                ? 'border-[#303036] bg-[#1C1C20] text-[#F4F4F5]'
                : 'border-transparent text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C20]'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      <input
        ref={uploadInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadImage(f);
          e.target.value = '';
        }}
      />

      {/* 3-COLUMN WORKSPACE BODY */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT ASSET LIBRARY & FILTERS */}
        {leftOpen && (
          <>
            <aside
              style={{ width: leftWidth }}
              className="shrink-0 bg-[#1C1C1C] border-r border-[#292929] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="p-3 border-b border-[#292929] space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search shots & prompts..."
                    className="w-full h-8 pl-8 pr-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] placeholder:text-[#A1A1AA]/60 focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {(['all', 'generated', 'uploaded', 'approved', 'draft'] as AssetFilter[]).map(
                    (f) => (
                      <button
                        key={f}
                        onClick={() => setAssetFilter(f)}
                        className={`px-2 h-6 rounded text-[10px] capitalize border ${
                          assetFilter === f
                            ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                            : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                        }`}
                      >
                        {f}
                      </button>
                    )
                  )}
                </div>
                {project.characters.length > 0 && (
                  <select
                    value={charFilterId}
                    onChange={(e) => setCharFilterId(e.target.value)}
                    className="w-full h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#A1A1AA]"
                  >
                    <option value="all">All Characters</option>
                    {project.characters.map((c) => (
                      <option key={c.id} value={c.id}>
                        Filter: {c.name}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {filteredScenes.map((scene) => {
                  const active = selectedScene?.id === scene.id;
                  const readyCount =
                    (scene.startFrame.imageUrl ? 1 : 0) + (scene.endFrame.imageUrl ? 1 : 0);
                  return (
                    <div
                      key={scene.id}
                      onClick={() => setSelectedSceneId(scene.id)}
                      className={`p-2 rounded border cursor-pointer transition-colors space-y-1.5 ${
                        active
                          ? 'border-[#F04B5B] bg-[#222222]'
                          : 'border-[#292929] bg-[#1C1C1C] hover:bg-[#222222]/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-mono text-[#A1A1AA] inline-flex items-center gap-1">
                          S{String(scene.order).padStart(2, '0')}
                          <ShotSyncBadge shot={scene} compact />
                        </span>
                        <span
                          className={`text-[10px] font-mono ${
                            readyCount === 2 ? 'text-[#34D399]' : 'text-[#A1A1AA]'
                          }`}
                        >
                          {readyCount}/2 frames
                        </span>
                      </div>
                      <p className="text-[12px] font-medium text-[#F4F4F5] truncate">
                        {scene.title}
                      </p>
                      <div className="grid grid-cols-2 gap-1">
                        <div className="aspect-video rounded bg-[#121212] border border-[#292929] overflow-hidden flex items-center justify-center">
                          {scene.startFrame.imageUrl ? (
                            <img
                              src={scene.startFrame.imageUrl}
                              alt="Start A"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[9px] text-[#A1A1AA]/50">A</span>
                          )}
                        </div>
                        <div className="aspect-video rounded bg-[#121212] border border-[#292929] overflow-hidden flex items-center justify-center">
                          {scene.endFrame.imageUrl ? (
                            <img
                              src={scene.endFrame.imageUrl}
                              alt="End B"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[9px] text-[#A1A1AA]/50">B</span>
                          )}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </aside>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setLeftWidth((w) => Math.max(210, Math.min(350, w + dx)))}
            />
          </>
        )}

        {/* CENTER IMAGE VIEWER + NON-DESTRUCTIVE VERSION HISTORY */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0D0D10] overflow-hidden">
          {/* Mockup #5 IMAGE Sub-Header */}
          <div className="shrink-0 border-b border-white/[0.06] bg-[#101012] px-4 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                <span className="text-[#F04B5B] font-semibold">IMAGE</span>
                <span>Keyframe Generation Studio</span>
              </div>
              <div className="text-[14px] font-semibold text-white truncate">
                Image Studio — Keyframe Generation{' '}
                {selectedScene && (
                  <span className="text-zinc-400 font-mono text-[11px] ml-1">
                    // SH-{String(selectedScene.order).padStart(2, '0')}: {selectedScene.title}
                  </span>
                )}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleGenerateActiveSlot()}
                disabled={!selectedScene || generating}
                className="h-7 px-2.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3 h-3" />
                <span>New Keyframe</span>
              </button>
              <button
                type="button"
                onClick={() => void handleGenerateBothFrames()}
                disabled={!selectedScene || generating}
                className="h-7 px-2.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Sparkles className="w-3 h-3 text-[#F04B5B]" />
                <span>Batch Generate</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  const res = useStudioStore.getState().syncPipelineAcrossPages('image');
                  flash(`Synced Storyboard & Cast refs (+${res.syncedCharacters} cast, ${res.syncedScenes} shots).`);
                }}
                className="h-7 px-2.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <RefreshCw className="w-3 h-3" />
                <span>Sync from Storyboard</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setStageApproval('images', true, 'Keyframes reviewed & pushed to Video Studio.');
                  handoffToPage('video', `Keyframes ready for ${selectedScene?.title || 'scene'} motion generation.`);
                }}
                className="h-7 px-3 rounded-lg bg-[#18181D] hover:bg-[#F04B5B] border border-[#2E2E36] hover:border-[#F04B5B] text-[11px] font-medium text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Send to Video Page</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {/* Canvas Toolbar */}
          <div className="h-10 shrink-0 border-b border-[#292929] bg-[#141418] px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  setActiveSlot('startFrame');
                  setStageMode('single');
                }}
                className={`h-7 px-2.5 rounded text-[12px] border ${
                  stageMode === 'single' && activeSlot === 'startFrame'
                    ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                    : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                }`}
              >
                Start Frame A
              </button>
              <button
                onClick={() => {
                  setActiveSlot('endFrame');
                  setStageMode('single');
                }}
                className={`h-7 px-2.5 rounded text-[12px] border ${
                  stageMode === 'single' && activeSlot === 'endFrame'
                    ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                    : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                }`}
              >
                End Frame B
              </button>
              <button
                onClick={() => setStageMode('compare')}
                className={`h-7 px-2.5 rounded text-[12px] border inline-flex items-center gap-1 ${
                  stageMode === 'compare'
                    ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                    : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                Bridge A/B
              </button>
              <button
                onClick={() => setStageMode('gallery')}
                className={`h-7 px-2.5 rounded text-[12px] border inline-flex items-center gap-1 ${
                  stageMode === 'gallery'
                    ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                    : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Gallery
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => uploadInputRef.current?.click()}
                className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1"
              >
                <Upload className="w-3 h-3 text-[#A1A1AA]" />
                Upload
              </button>
              <select
                value={engineSettings.upscaylModel}
                onChange={(e) =>
                  useStudioStore.getState().updateEngineSettings({ upscaylModel: e.target.value })
                }
                title="Upscayl-NCNN AI Model"
                className="h-7 px-2 rounded-md bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5] max-w-[148px]"
              >
                {UPSCAYL_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                value={engineSettings.upscaylScale ?? 4}
                onChange={(e) =>
                  useStudioStore.getState().updateEngineSettings({
                    upscaylScale: Number(e.target.value) as 2 | 3 | 4,
                  })
                }
                title="Upscayl Scale Factor"
                className="h-7 px-1.5 rounded-md bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5] font-mono"
              >
                <option value={2}>2x</option>
                <option value={3}>3x</option>
                <option value={4}>4x</option>
              </select>
              <button
                onClick={handleUpscaleActive}
                disabled={!activeAsset?.imageUrl || upscaling}
                className="h-7 px-2.5 rounded-md bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                {upscaling ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Wand2 className="w-3.5 h-3.5 text-[#F04B5B]" />
                )}
                {engineSettings.upscaylScale ?? 4}x Upscayl
              </button>
              {activeAsset?.upscaledUrl && activeAsset.imageUrl && (
                <button
                  onClick={() => setShowUpscaleCompare((v) => !v)}
                  className={`h-7 px-2 rounded text-[11px] border ${
                    showUpscaleCompare
                      ? 'border-[#34D399] bg-[#34D399]/15 text-[#34D399]'
                      : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                  }`}
                >
                  Before/After
                </button>
              )}
              <button
                onClick={() => {
                  const snap = activeAsset?.prompt || promptText;
                  if (snap && navigator.clipboard) {
                    navigator.clipboard.writeText(snap).catch(() => {});
                    flash('Copied exact prompt snapshot to clipboard.');
                  }
                }}
                disabled={!promptText && !activeAsset?.prompt}
                title="Copy exact prompt snapshot"
                className="h-7 px-2 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-40"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <div className="inline-flex items-center rounded-md bg-[#222222] border border-[#292929] px-1">
                <button
                  onClick={() => setPreviewZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                  disabled={!activeUrl}
                  title="Zoom Out"
                  className="p-1 text-[#A1A1AA] hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <ZoomOut className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setPreviewZoom(1)}
                  disabled={!activeUrl}
                  title="Reset Zoom"
                  className="px-1.5 text-[10.5px] font-mono text-zinc-200 cursor-pointer"
                >
                  {Math.round(previewZoom * 100)}%
                </button>
                <button
                  onClick={() => setPreviewZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  disabled={!activeUrl}
                  title="Zoom In"
                  className="p-1 text-[#A1A1AA] hover:text-white disabled:opacity-40 cursor-pointer"
                >
                  <ZoomIn className="w-3.5 h-3.5" />
                </button>
              </div>
              <button
                onClick={() => void handleGenerateActiveSlot()}
                disabled={!selectedScene || generating}
                title="Regenerate Active Frame"
                className="h-7 px-2.5 rounded-md bg-[#F04B5B] hover:bg-[#e13c4d] text-[11px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                {generating ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                <span>{activeUrl ? 'Regenerate' : 'Generate'}</span>
              </button>
              <button
                onClick={() => setLightboxOpen(true)}
                disabled={!activeUrl}
                title="Full-Screen Zoom & Review"
                className="h-7 px-2.5 rounded bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Full Screen</span>
              </button>
              <button
                onClick={handleDownloadActive}
                disabled={!activeUrl}
                title="Download Active Image"
                className="h-7 px-2 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[#A1A1AA] hover:text-[#F4F4F5] disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Main Stage */}
          <div className="flex-1 overflow-auto p-4 flex flex-col gap-4">
            {generationError && (
              <GenerationErrorBanner
                error={generationError}
                onRetry={() => {
                  setGenerationError(null);
                  void handleGenerateActiveSlot();
                }}
                onDismiss={() => setGenerationError(null)}
              />
            )}
            {selectedScene && stageMode !== 'gallery' && (
              <>
                <div className="p-3 rounded-lg bg-[#1C1C1C] border border-[#292929] flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2 text-[11px] text-zinc-300 min-w-0">
                    <span className="font-semibold text-white">
                      S{String(selectedScene.order).padStart(2, '0')} · {selectedScene.title}
                    </span>
                    <span className="px-2 py-0.5 rounded bg-[#222222] border border-[#292929] font-mono text-[10px]">
                      {selectedScene.shotType || 'Wide Shot'} · {selectedScene.cameraAngle || 'Eye-Level'} · {selectedScene.durationSec}s
                    </span>
                    {selectedScene.location && (
                      <span className="px-2 py-0.5 rounded bg-[#222222] border border-[#292929] text-[10px] truncate max-w-[180px]">
                        Set: {selectedScene.location}
                      </span>
                    )}
                    {selectedScene.props && (
                      <span className="px-2 py-0.5 rounded bg-[#222222] border border-[#292929] text-[10px] truncate max-w-[180px]">
                        Props: {selectedScene.props}
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    <button
                      onClick={() => {
                        setActiveSlot('endFrame');
                        setStageMode('single');
                        const matchedPrompt =
                          selectedScene.endFrame.prompt?.trim() ||
                          `Matched ending pose & frame settlement keeping identical lighting, set, and subject identity from First Frame: ${selectedScene.startFrame.prompt || selectedScene.visualPrompt || selectedScene.title}`;
                        setPromptText(matchedPrompt);
                        void runGenerateForSlot(selectedScene, 'endFrame', matchedPrompt);
                      }}
                      disabled={generating}
                      className="h-7 px-2.5 rounded-md bg-[#F04B5B]/20 hover:bg-[#F04B5B]/30 border border-[#F04B5B]/45 text-[#FCA5A5] text-[10.5px] font-medium inline-flex items-center gap-1 disabled:opacity-45 cursor-pointer"
                      title="Generate Last Frame B matched to First Frame A lighting, cast & set"
                    >
                      <Sparkles className="w-3 h-3 text-[#F04B5B]" />
                      <span>Generate Matched Last Frame</span>
                    </button>
                    <button
                      onClick={() => {
                        const url = selectedScene[activeSlot].upscaledUrl || selectedScene[activeSlot].imageUrl;
                        if (!url) return;
                        addMediaAsset(
                          buildIndexedSceneMediaAsset(project, selectedScene, {
                            kind: 'image',
                            url,
                            mediaId: selectedScene[activeSlot].upscaledMediaId || selectedScene[activeSlot].mediaId,
                            frameType: activeSlot === 'startFrame' ? 'first' : 'last',
                            upscaleStatus: selectedScene[activeSlot].upscaledUrl ? '4x' : 'none',
                            promptMetadata:
                              selectedScene[activeSlot].prompt || selectedScene.visualPrompt || selectedScene.title,
                          })
                        );
                        const key = `${selectedScene.id}_${activeSlot}`;
                        setSavedGalleryKey(key);
                        window.setTimeout(() => setSavedGalleryKey((prev) => (prev === key ? null : prev)), 2400);
                        flash('Saved final frame to Media Gallery.');
                      }}
                      disabled={!activeUrl}
                      className="h-7 px-2.5 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-emerald-200 text-[10.5px] font-medium inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      <span>{savedGalleryKey === `${selectedScene.id}_${activeSlot}` ? 'Saved to Gallery!' : 'Save Final Frame'}</span>
                    </button>
                  </div>
                </div>

                {(selectedScene.frameVersions ?? []).length > 0 && (
                  <div className="px-3 py-2 rounded-lg bg-[#181818] border border-[#292929] flex items-center gap-2 overflow-x-auto">
                    <span className="text-[10px] font-mono uppercase text-[#A1A1AA] shrink-0">
                      Previous Versions ({(selectedScene.frameVersions ?? []).length}):
                    </span>
                    {(selectedScene.frameVersions ?? []).slice(0, 8).map((ver, idx) => (
                      <button
                        key={ver.id}
                        onClick={() => handleRestoreVersion(ver)}
                        className={`px-2 py-1 rounded border text-[10px] shrink-0 inline-flex items-center gap-1.5 cursor-pointer ${
                          (selectedScene[ver.slot].upscaledUrl || selectedScene[ver.slot].imageUrl) === ver.url
                            ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-white'
                            : 'border-[#292929] bg-[#222222] text-zinc-300 hover:border-white/30'
                        }`}
                        title={`Restore ${ver.slot === 'startFrame' ? 'First Frame A' : 'Last Frame B'} (${ver.model})`}
                      >
                        <img src={ver.url} alt="" className="w-6 h-4 rounded-sm object-cover" />
                        <span className="font-mono">
                          {ver.slot === 'startFrame' ? 'A' : 'B'}·v{(selectedScene.frameVersions ?? []).length - idx}
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}

            {!selectedScene ? (
              <div className="flex-1 flex items-center justify-center text-[#A1A1AA] text-[13px]">
                Select or create a scene first.
              </div>
            ) : stageMode === 'gallery' ? (
              <div className="grid grid-cols-2 lg:grid-cols-3 gap-3">
                {project.scenes.flatMap((sc) =>
                  (['startFrame', 'endFrame'] as SlotKey[]).map((slot) => {
                    const img = sc[slot].upscaledUrl || sc[slot].imageUrl;
                    return (
                      <div
                        key={`${sc.id}_${slot}`}
                        onClick={() => {
                          setSelectedSceneId(sc.id);
                          setActiveSlot(slot);
                          setStageMode('single');
                        }}
                        className="rounded bg-[#1C1C1C] border border-[#292929] hover:border-[#F04B5B] overflow-hidden cursor-pointer"
                      >
                        <div className="aspect-video bg-[#121212] flex items-center justify-center">
                          {img ? (
                            <img src={img} alt={sc.title} className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-[#A1A1AA]/40" />
                          )}
                        </div>
                        <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                          <span className="truncate font-medium">
                            S{String(sc.order).padStart(2, '0')} · {sc.title}
                          </span>
                          <span className="font-mono text-[#A1A1AA]">
                            {slot === 'startFrame' ? 'A' : 'B'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : stageMode === 'compare' ? (
              (() => {
                const startImg = selectedScene.startFrame.upscaledUrl || selectedScene.startFrame.imageUrl;
                const endImg = selectedScene.endFrame.upscaledUrl || selectedScene.endFrame.imageUrl;
                const kfCheck = validatePairedKeyframes(selectedScene);
                const endMotionPrompt =
                  selectedScene.endFrame.prompt ||
                  `Matched ending pose & frame settlement keeping identical lighting, set, and character identity from First Frame: ${selectedScene.startFrame.prompt || selectedScene.visualPrompt || selectedScene.title}`;
                return (
                  <div className="grid grid-cols-1 xl:grid-cols-[1fr_230px_1fr] gap-3.5 flex-1 items-stretch">
                    {/* LEFT: First Frame (Start State) */}
                    <div className="rounded-xl bg-[#131317] border border-[#27272E] overflow-hidden flex flex-col justify-between">
                      <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between text-[11.5px]">
                        <span className="font-semibold text-white inline-flex items-center gap-1.5">
                          <Lock className="w-3 h-3 text-emerald-400" />
                          First Frame (Start State)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSlot('startFrame');
                              setStageMode('single');
                            }}
                            className="px-2 py-0.5 rounded bg-[#1D1D24] border border-white/10 text-[10px] text-[#FCA5A5] hover:text-white cursor-pointer"
                          >
                            Edit A
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!startImg) return;
                              addMediaAsset(
                                buildIndexedSceneMediaAsset(project, selectedScene, {
                                  kind: 'image',
                                  url: startImg,
                                  mediaId: selectedScene.startFrame.upscaledMediaId || selectedScene.startFrame.mediaId,
                                  frameType: 'first',
                                  upscaleStatus: selectedScene.startFrame.upscaledUrl ? '4x' : 'none',
                                  promptMetadata: selectedScene.startFrame.prompt || selectedScene.visualPrompt,
                                })
                              );
                              flash('First Frame A saved to Media Gallery.');
                            }}
                            disabled={!startImg}
                            className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] text-emerald-200 disabled:opacity-40 cursor-pointer"
                          >
                            Save A
                          </button>
                        </div>
                      </div>
                      <div className="aspect-video bg-[#08080A] relative flex items-center justify-center">
                        {startImg ? (
                          <img src={startImg} alt="First Frame A" className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-[12px] text-[#A1A1AA]/50">Generate First Frame A first</span>
                        )}
                        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/75 border border-white/10 font-mono text-[9.5px] text-zinc-200">
                          {aspectRatio}
                        </span>
                      </div>
                      <div className="p-3 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-2 text-[10.5px]">
                        <div className="space-y-0.5 min-w-0">
                          <div className="font-mono text-white truncate">
                            SH-{String(selectedScene.order).padStart(2, '0')}_Start
                          </div>
                          <div className="text-zinc-400">
                            Status: <span className={startImg ? 'text-emerald-400' : 'text-zinc-500'}>{startImg ? 'Ready' : 'Idle'}</span> · Seed: {seed}
                          </div>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSlot('startFrame');
                              void runGenerateForSlot(selectedScene, 'startFrame', selectedScene.startFrame.prompt || promptText);
                            }}
                            disabled={generating}
                            className="h-7 px-2.5 rounded-lg bg-[#1C1C23] hover:bg-[#F04B5B] border border-[#2E2E38] text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer transition-colors"
                          >
                            <RefreshCw className="w-3 h-3" />
                            <span>Regenerate First Frame</span>
                          </button>
                        </div>
                      </div>
                    </div>

                    {/* CENTER: First-to-Last Frame Interpolation Flow Card */}
                    <div className="rounded-xl bg-[#131317] border border-[#27272E] p-3 space-y-2.5 self-center w-full">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                          First + Last Flow
                        </span>
                        <span
                          className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${
                            kfCheck.readinessStatus === 'upscaled_signed_off'
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : kfCheck.readinessStatus === 'paired'
                                ? 'border-cyan-500/40 bg-cyan-500/15 text-cyan-200'
                                : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          }`}
                        >
                          {kfCheck.readinessStatus === 'upscaled_signed_off'
                            ? 'Signed Off'
                            : kfCheck.readinessStatus === 'paired'
                              ? 'Pair Ready'
                              : 'Incomplete'}
                        </span>
                      </div>

                      <div className="p-2.5 rounded-lg bg-[#0B0B0E] border border-[#26262E] text-center space-y-1">
                        <div className="text-[11px] font-semibold text-white">
                          First-to-Last Frame Interpolation Flow
                        </div>
                        <div className="text-[10px] font-mono text-zinc-400">
                          Target Duration: {selectedScene.durationSec}s ({Math.round(selectedScene.durationSec * project.fps)} Frames)
                        </div>
                      </div>

                      <div className="flex flex-col gap-1 text-[10px]">
                        {kfCheck.checklist.slice(0, 4).map((item) => (
                          <div
                            key={item.id}
                            className="flex items-center justify-between px-2 py-1 rounded bg-[#0B0B0E] border border-[#262626]"
                          >
                            <span className="text-[#A1A1AA] truncate">{item.label}</span>
                            <span className={item.passed ? 'text-emerald-300 font-medium shrink-0' : 'text-amber-300 shrink-0'}>
                              {item.passed ? 'Yes' : 'No'}
                            </span>
                          </div>
                        ))}
                      </div>

                      {kfCheck.warnings.length > 0 && (
                        <div className="p-2 rounded bg-amber-500/10 border border-amber-500/30 text-[10px] text-amber-200 space-y-1">
                          {kfCheck.warnings.slice(0, 2).map((w, wi) => (
                            <div key={wi} className="flex items-start gap-1">
                              <AlertTriangle className="w-3 h-3 shrink-0 mt-0.5" />
                              <span>{w}</span>
                            </div>
                          ))}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={async () => {
                          if (vlmChecking) return;
                          setVlmChecking(true);
                          const res = await inspectKeyframePairWithVLM(
                            startImg,
                            endImg,
                            selectedScene.title,
                            engineSettings
                          );
                          setVlmResult(res);
                          setVlmChecking(false);
                        }}
                        disabled={vlmChecking || !startImg || !endImg}
                        className="w-full h-7 px-2 rounded bg-[#1C1C23] hover:bg-[#262630] border border-white/10 text-[10.5px] text-cyan-200 disabled:opacity-40 cursor-pointer"
                      >
                        {vlmChecking ? 'Inspecting via VLM...' : 'Inspect Continuity (VLM)'}
                      </button>

                      {vlmResult && (
                        <div
                          className={`p-2 rounded border text-[10px] whitespace-pre-wrap leading-relaxed max-h-28 overflow-y-auto ${
                            vlmResult.status === 'checked'
                              ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-100'
                              : 'bg-white/[0.04] border-white/10 text-zinc-300'
                          }`}
                        >
                          {vlmResult.summary}
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() =>
                          updateScene(selectedScene.id, {
                            keyframesSignedOff: !selectedScene.keyframesSignedOff,
                          })
                        }
                        className={`w-full h-7 px-2.5 rounded border text-[10.5px] font-medium inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                          selectedScene.keyframesSignedOff
                            ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-200'
                            : 'border-[#292929] bg-[#1C1C23] text-zinc-200 hover:border-white/25'
                        }`}
                      >
                        {selectedScene.keyframesSignedOff ? (
                          <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                        ) : (
                          <Unlock className="w-3.5 h-3.5 text-[#A1A1AA]" />
                        )}
                        <span>{selectedScene.keyframesSignedOff ? 'Pair Signed Off' : 'Sign Off Pair'}</span>
                      </button>

                      <button
                        type="button"
                        disabled={!kfCheck.readyForVideo}
                        onClick={() => {
                          setStageApproval('images', true, 'Paired A+B keyframes validated & signed off');
                          handoffToPage(
                            'video',
                            `Paired keyframes A+B ready for ${selectedScene.title} interpolation`
                          );
                        }}
                        className="w-full h-8 px-2.5 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] disabled:opacity-40 text-[10.5px] font-semibold text-white inline-flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Video className="w-3 h-3" />
                        <span>Send Paired A+B to Video</span>
                      </button>
                    </div>

                    {/* RIGHT: Last Frame (End State / Target) */}
                    <div className="rounded-xl bg-[#131317] border border-[#27272E] overflow-hidden flex flex-col justify-between">
                      <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between text-[11.5px]">
                        <span className="font-semibold text-white inline-flex items-center gap-1.5">
                          <Sparkles className="w-3 h-3 text-[#F04B5B]" />
                          Last Frame (End State / Target)
                        </span>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSlot('endFrame');
                              setStageMode('single');
                            }}
                            className="px-2 py-0.5 rounded bg-[#1D1D24] border border-white/10 text-[10px] text-[#FCA5A5] hover:text-white cursor-pointer"
                          >
                            Edit B
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (!endImg) return;
                              addMediaAsset(
                                buildIndexedSceneMediaAsset(project, selectedScene, {
                                  kind: 'image',
                                  url: endImg,
                                  mediaId: selectedScene.endFrame.upscaledMediaId || selectedScene.endFrame.mediaId,
                                  frameType: 'last',
                                  upscaleStatus: selectedScene.endFrame.upscaledUrl ? '4x' : 'none',
                                  promptMetadata: selectedScene.endFrame.prompt || endMotionPrompt,
                                })
                              );
                              flash('Last Frame B saved to Media Gallery.');
                            }}
                            disabled={!endImg}
                            className="px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-[10px] text-emerald-200 disabled:opacity-40 cursor-pointer"
                          >
                            Save B
                          </button>
                        </div>
                      </div>
                      <div className="aspect-video bg-[#08080A] relative flex items-center justify-center">
                        {endImg ? (
                          <img src={endImg} alt="Matched Last Frame B" className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-[12px] text-[#A1A1AA]/50">Not generated yet</span>
                        )}
                        <span className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/75 border border-white/10 font-mono text-[9.5px] text-zinc-200">
                          {aspectRatio}
                        </span>
                      </div>
                      <div className="p-3 border-t border-white/[0.06] space-y-2">
                        <textarea
                          rows={2}
                          value={selectedScene.endFrame.prompt || ''}
                          onChange={(e) =>
                            updateScene(selectedScene.id, {
                              endFrame: { ...selectedScene.endFrame, prompt: e.target.value },
                            })
                          }
                          placeholder={endMotionPrompt}
                          className="w-full px-2.5 py-1.5 rounded bg-[#0B0B0E] border border-white/10 text-[11px] text-[#F4F4F5] resize-none focus:outline-none focus:border-[#F04B5B]"
                        />
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] text-[#A1A1AA]">
                            Uses Start A as visual anchor
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              setActiveSlot('endFrame');
                              void runGenerateForSlot(selectedScene, 'endFrame', endMotionPrompt);
                            }}
                            disabled={generating}
                            className="h-7 px-2.5 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] text-[10.5px] font-medium text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer shrink-0"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>{endImg ? 'Regenerate Last Frame' : 'Generate Matched B'}</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })()
            ) : (
              /* SINGLE DETAIL VIEW + BEFORE/AFTER COMPARE */
              <div className="flex-1 flex flex-col items-center justify-center min-h-[260px]">
                <div className="w-full max-w-4xl rounded bg-[#1C1C1C] border border-[#292929] overflow-hidden">
                  <div className="aspect-video bg-[#121212] relative flex items-center justify-center overflow-hidden">
                    {showUpscaleCompare && activeAsset?.imageUrl && activeAsset?.upscaledUrl ? (
                      <div className="relative w-full h-full">
                        <img
                          src={activeAsset.upscaledUrl}
                          alt="4x Upscaled"
                          className="w-full h-full object-contain"
                        />
                        <div
                          className="absolute inset-0 overflow-hidden"
                          style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                        >
                          <img
                            src={activeAsset.imageUrl}
                            alt="Original"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div
                          className="absolute top-0 bottom-0 w-0.5 bg-[#F04B5B]"
                          style={{ left: `${compareSplit}%` }}
                        />
                        <input
                          type="range"
                          min={5}
                          max={95}
                          value={compareSplit}
                          onChange={(e) => setCompareSplit(Number(e.target.value))}
                          className="absolute bottom-3 left-1/2 -translate-x-1/2 w-56 accent-[#F04B5B]"
                        />
                        <span className="absolute top-2 left-2 text-[10px] px-1.5 py-0.5 rounded bg-[#121212]/85 border border-[#292929]">
                          Original
                        </span>
                        <span className="absolute top-2 right-2 text-[10px] px-1.5 py-0.5 rounded bg-[#121212]/85 border border-[#34D399]/50 text-[#34D399]">
                          4x Upscaled
                        </span>
                      </div>
                    ) : activeUrl ? (
                      <img
                        src={activeUrl}
                        alt={selectedScene.title}
                        onDoubleClick={() => setLightboxOpen(true)}
                        style={{ transform: `scale(${previewZoom})` }}
                        className="w-full h-full object-contain transition-transform duration-150 cursor-zoom-in"
                      />
                    ) : (
                      <div className="text-center space-y-2 text-[#A1A1AA]">
                        <ImageIcon className="w-8 h-8 mx-auto opacity-40" />
                        <p className="text-[13px]">
                          No {activeSlot === 'startFrame' ? 'Start Frame A' : 'End Frame B'} yet
                        </p>
                        <p className="text-[11px] opacity-75">
                          Use the Generation Panel on the right or Upload an image.
                        </p>
                      </div>
                    )}
                  </div>
                  <div className="px-3 py-2 border-t border-[#292929] flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 text-[#A1A1AA] min-w-0">
                      <span className="font-mono text-[#F4F4F5]">
                        S{String(selectedScene.order).padStart(2, '0')} ·{' '}
                        {activeSlot === 'startFrame' ? 'Start Frame A' : 'End Frame B'}
                      </span>
                      <span>·</span>
                      <span className="truncate">{selectedScene.title}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        onClick={() =>
                          updateScene(selectedScene.id, {
                            approvalStatus:
                              selectedScene.approvalStatus === 'approved' ? 'draft' : 'approved',
                          })
                        }
                        className={`h-7 px-2.5 rounded border text-[11px] inline-flex items-center gap-1 ${
                          selectedScene.approvalStatus === 'approved'
                            ? 'border-[#34D399]/40 bg-[#34D399]/15 text-[#34D399]'
                            : 'border-[#292929] bg-[#222222] text-[#F4F4F5]'
                        }`}
                      >
                        <CheckCircle2 className="w-3 h-3" />
                        {selectedScene.approvalStatus === 'approved' ? 'Approved' : 'Approve Shot'}
                      </button>
                      <button
                        onClick={() =>
                          handoffToPage(
                            'video',
                            `Shot S${String(selectedScene.order).padStart(2, '0')} ${
                              activeSlot === 'startFrame' ? 'Start Frame A' : 'End Frame B'
                            } ready as Video keyframe`
                          )
                        }
                        className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1"
                      >
                        <Video className="w-3 h-3 text-[#A1A1AA]" />
                        Send to Video
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Bottom Docked PARAMETER & PROMPT PANEL (INTELLIGENT UI) */}
            {selectedScene && stageMode !== 'gallery' && (
              <div className="shrink-0 rounded-xl bg-[#131317] border border-[#27272E] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-white">
                    PARAMETER &amp; PROMPT PANEL (INTELLIGENT UI)
                  </span>
                  <button
                    type="button"
                    onClick={() => setParamDockOpen((v) => !v)}
                    className="text-[10.5px] text-zinc-400 hover:text-white cursor-pointer"
                  >
                    {paramDockOpen ? 'Collapse' : 'Expand'}
                  </button>
                </div>

                {paramDockOpen && (
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-3.5 items-start">
                    {/* Base Prompt */}
                    <div className="lg:col-span-4 space-y-1">
                      <div className="flex items-center justify-between text-[10.5px] text-zinc-400">
                        <span className="font-medium text-zinc-200">Base Prompt ({activeSlot === 'startFrame' ? 'First A' : 'Last B'})</span>
                        <span className="font-mono text-[9.5px]">{promptText.length} chars</span>
                      </div>
                      <textarea
                        value={promptText}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPromptText(val);
                          updateScene(selectedScene.id, {
                            [activeSlot]: { ...selectedScene[activeSlot], prompt: val },
                          });
                        }}
                        rows={3}
                        placeholder="Describe keyframe composition, lighting, cast action, and lens details..."
                        className="w-full p-2.5 rounded-lg bg-[#0B0B0E] border border-white/10 text-[11px] leading-relaxed text-zinc-100 focus:outline-none focus:border-[#F04B5B] select-text"
                      />
                    </div>

                    {/* Visual Model + Consistency + Steps/CFG/Seed */}
                    <div className="lg:col-span-4 grid grid-cols-2 gap-2 text-[10.5px]">
                      <div>
                        <span className="text-zinc-500 block">Visual Model</span>
                        <select
                          value={modelName}
                          onChange={(e) => setModelName(e.target.value)}
                          className="w-full h-7 mt-0.5 px-2 rounded bg-[#0B0B0E] border border-white/10 text-zinc-100 text-[11px]"
                        >
                          {MODEL_OPTIONS.map((m) => (
                            <option key={m} value={m}>{m}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <span className="text-zinc-500 block">Consistency ({Math.round(refWeight * 100)}%)</span>
                        <input
                          type="range"
                          min={0.2}
                          max={1}
                          step={0.05}
                          value={refWeight}
                          onChange={(e) => setRefWeight(Number(e.target.value))}
                          className="w-full mt-2 accent-[#F04B5B]"
                        />
                      </div>
                      <div className="col-span-2 grid grid-cols-4 gap-1.5 pt-0.5">
                        <div>
                          <span className="text-zinc-500 block text-[9.5px]">Aspect</span>
                          <select
                            value={aspectRatio}
                            onChange={(e) => setAspectRatio(e.target.value as StudioProject['aspectRatio'])}
                            className="w-full h-7 px-1 rounded bg-[#0B0B0E] border border-white/10 font-mono text-[10.5px] text-zinc-200"
                          >
                            <option value="2.39:1">2.39:1</option>
                            <option value="16:9">16:9</option>
                            <option value="9:16">9:16</option>
                            <option value="1:1">1:1</option>
                          </select>
                        </div>
                        <div>
                          <span className="text-zinc-500 block text-[9.5px]">Steps</span>
                          <input
                            type="number"
                            min={10}
                            max={60}
                            value={steps}
                            onChange={(e) => setSteps(Math.max(10, Math.min(60, Number(e.target.value) || 22)))}
                            className="w-full h-7 px-1.5 rounded bg-[#0B0B0E] border border-white/10 font-mono text-[10.5px] text-zinc-200"
                          />
                        </div>
                        <div>
                          <span className="text-zinc-500 block text-[9.5px]">Guidance</span>
                          <input
                            type="number"
                            min={1}
                            max={20}
                            step={0.5}
                            value={cfgScale}
                            onChange={(e) => setCfgScale(Math.max(1, Math.min(20, Number(e.target.value) || 7)))}
                            className="w-full h-7 px-1.5 rounded bg-[#0B0B0E] border border-white/10 font-mono text-[10.5px] text-zinc-200"
                          />
                        </div>
                        <div>
                          <span className="text-zinc-500 block text-[9.5px]">Seed</span>
                          <input
                            type="number"
                            value={seed}
                            onChange={(e) => setSeed(Number(e.target.value) || 84920)}
                            className="w-full h-7 px-1.5 rounded bg-[#0B0B0E] border border-white/10 font-mono text-[10.5px] text-zinc-200"
                          />
                        </div>
                      </div>
                    </div>

                    {/* Version History Strip */}
                    <div className="lg:col-span-4 space-y-1.5">
                      <div className="flex items-center justify-between text-[10.5px]">
                        <span className="font-medium text-zinc-200 inline-flex items-center gap-1">
                          <History className="w-3.5 h-3.5 text-[#F04B5B]" />
                          <span>Version History ({slotVersions.length})</span>
                        </span>
                        <span className="text-[9.5px] text-zinc-500">Click to restore</span>
                      </div>
                      <div className="flex items-center gap-2 overflow-x-auto pb-1">
                        {slotVersions.map((ver, i) => (
                          <button
                            key={ver.id}
                            type="button"
                            onClick={() => handleRestoreVersion(ver)}
                            className={`w-24 shrink-0 rounded-lg bg-[#0B0B0E] border overflow-hidden text-left transition-colors cursor-pointer ${
                              activeUrl === ver.url
                                ? 'border-[#F04B5B]'
                                : 'border-[#292929] hover:border-zinc-500'
                            }`}
                          >
                            <div className="aspect-video bg-[#121216] overflow-hidden">
                              <img src={ver.url} alt={`v${slotVersions.length - i}`} className="w-full h-full object-cover" />
                            </div>
                            <div className="px-1.5 py-1 flex items-center justify-between text-[9.5px] font-mono text-zinc-300">
                              <span>v{slotVersions.length - i}</span>
                              {activeUrl === ver.url && <span className="text-[#F04B5B]">Active</span>}
                            </div>
                          </button>
                        ))}
                        <button
                          type="button"
                          onClick={() => {
                            setSeed(Math.floor(Math.random() * 900000) + 100000);
                            void handleGenerateActiveSlot();
                          }}
                          disabled={generating}
                          className="w-24 h-[72px] shrink-0 rounded-lg bg-[#0B0B0E] hover:bg-[#1A1A22] border border-dashed border-[#34343E] hover:border-[#F04B5B]/60 flex flex-col items-center justify-center gap-1 text-[10px] text-zinc-400 hover:text-white cursor-pointer disabled:opacity-40"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add Variation</span>
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </main>

        {/* RIGHT GENERATION PANEL */}
        {rightOpen && selectedScene && (
          <>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setRightWidth((w) => Math.max(270, Math.min(440, w - dx)))}
            />
            <aside
              style={{ width: rightWidth }}
              className="shrink-0 bg-[#1C1C1C] border-l border-[#292929] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="h-10 shrink-0 px-3 border-b border-[#292929] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Generation Controls
                </span>
                <span className="text-[10px] font-mono text-[#A1A1AA]">
                  {activeSlot === 'startFrame' ? 'START A' : 'END B'}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-3.5 select-text">
                {/* Mode */}
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    onClick={() => setGenMode('t2i')}
                    className={`h-8 rounded text-[11px] border ${
                      genMode === 't2i'
                        ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                        : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                    }`}
                  >
                    Text-to-Image
                  </button>
                  <button
                    onClick={() => setGenMode('ref')}
                    className={`h-8 rounded text-[11px] border ${
                      genMode === 'ref'
                        ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                        : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                    }`}
                  >
                    Reference-Guided
                  </button>
                </div>

                {/* Model & Aspect */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Model</label>
                    <select
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                      className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                    >
                      {MODEL_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Aspect Ratio</label>
                    <select
                      value={aspectRatio}
                      onChange={(e) =>
                        setAspectRatio(e.target.value as StudioProject['aspectRatio'])
                      }
                      className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                    >
                      <option value="16:9">16:9 Widescreen</option>
                      <option value="9:16">9:16 Vertical</option>
                      <option value="1:1">1:1 Square</option>
                      <option value="2.39:1">2.39:1 Anamorphic</option>
                    </select>
                  </div>
                </div>

                {/* Structured Prompt Builder (Non-destructive helper) */}
                <div className="rounded bg-[#222222] border border-[#292929] overflow-hidden">
                  <button
                    onClick={() => setShowBuilder((v) => !v)}
                    className="w-full px-2.5 py-2 flex items-center justify-between text-[11px] font-medium text-[#F4F4F5]"
                  >
                    <span>Structured Prompt Builder</span>
                    <span className="text-[#A1A1AA]">{showBuilder ? 'Hide' : 'Open'}</span>
                  </button>
                  {showBuilder && (
                    <div className="p-2.5 border-t border-[#292929] space-y-2 bg-[#1C1C1C]">
                      <input
                        value={bSubject}
                        onChange={(e) => setBSubject(e.target.value)}
                        placeholder="Subject..."
                        className="w-full h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      />
                      <input
                        value={bAction}
                        onChange={(e) => setBAction(e.target.value)}
                        placeholder="Action / Pose..."
                        className="w-full h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      />
                      <input
                        value={bEnv}
                        onChange={(e) => setBEnv(e.target.value)}
                        placeholder="Environment..."
                        className="w-full h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      />
                      <input
                        value={bLighting}
                        onChange={(e) => setBLighting(e.target.value)}
                        placeholder="Lighting..."
                        className="w-full h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      />
                      <input
                        value={bStyle}
                        onChange={(e) => setBStyle(e.target.value)}
                        placeholder="Camera / Style..."
                        className="w-full h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5]"
                      />
                      <button
                        onClick={assemblePromptFromBuilder}
                        className="w-full h-7 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#FCA5A5]"
                      >
                        Assemble into Prompt Box
                      </button>
                    </div>
                  )}
                </div>

                {/* Click-First Prompt Style & Lighting Enhancer Dropdowns */}
                <div className="grid grid-cols-2 gap-1.5">
                  <QuickOptionSelect
                    placeholder="+ Lighting / Mood..."
                    mode="append"
                    currentValue={promptText}
                    options={[
                      'dramatic rim lighting with soft volumetric fog',
                      'golden hour warm backlight & clean film bounce',
                      'neon cyan & crimson wet street reflections',
                      'soft moody chiaroscuro window key light',
                      'crisp commercial three-point softbox lighting',
                    ]}
                    onPick={(nextVal) => {
                      setPromptText(nextVal);
                      updateScene(selectedScene.id, {
                        [activeSlot]: { ...selectedScene[activeSlot], prompt: nextVal },
                      });
                    }}
                    className="h-7 text-[11px]"
                  />
                  <QuickOptionSelect
                    placeholder="+ Camera / Film Look..."
                    mode="append"
                    currentValue={promptText}
                    options={[
                      'shot on 35mm anamorphic lens, shallow depth of field',
                      '85mm f/1.4 crisp eye focus portrait bokeh',
                      '24mm wide establishing shot, architectural depth',
                      'Kodak 2383 cinema film grain, photoreal 8k RAW',
                      'clean high-detail studio look, zero text or artifacts',
                    ]}
                    onPick={(nextVal) => {
                      setPromptText(nextVal);
                      updateScene(selectedScene.id, {
                        [activeSlot]: { ...selectedScene[activeSlot], prompt: nextVal },
                      });
                    }}
                    className="h-7 text-[11px]"
                  />
                </div>

                {/* Editable Prompt + Live Pre-Flight Prompt Doctor Validation */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-[#A1A1AA]">
                      Editable Prompt
                    </label>
                    <button
                      onClick={() => void handleQuickPromptDoctor()}
                      disabled={fixingPrompt}
                      className="text-[10.5px] text-[#FCA5A5] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {fixingPrompt ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Wand2 className="w-3.5 h-3.5" />}
                      <span>Auto-Fix Prompt</span>
                    </button>
                  </div>
                  <textarea
                    value={promptText}
                    onChange={(e) => {
                      setPromptText(e.target.value);
                      updateScene(selectedScene.id, {
                        [activeSlot]: { ...selectedScene[activeSlot], prompt: e.target.value },
                      });
                    }}
                    rows={4}
                    className="w-full p-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                  {validatePromptRequest({
                    prompt: promptText,
                    taskKind: 'image',
                    model: modelName,
                    characters: project.characters.filter((c) => selectedCharIds.includes(c.id)),
                  }).issues.map((iss, idx) => (
                    <div
                      key={idx}
                      className={`text-[10px] px-2 py-1 rounded border ${
                        iss.severity === 'error'
                          ? 'bg-rose-500/10 border-rose-500/35 text-rose-200'
                          : 'bg-amber-500/10 border-amber-400/30 text-amber-200'
                      }`}
                    >
                      {iss.message}
                    </div>
                  ))}
                </div>

                {/* Negative Prompt */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-[11px] text-[#A1A1AA]">Negative Prompt</label>
                    <QuickOptionSelect
                      placeholder="Preset Negative..."
                      options={[
                        'blurry, watermark, text overlay, extra limbs, distorted face, low-res',
                        'plastic skin, oversaturated, CGI look, harsh clipping, noise',
                        'anime artifacts, broken hands, asymmetric eyes, frame border',
                      ]}
                      onPick={setNegativePrompt}
                      className="h-7 text-[11px] max-w-[160px]"
                    />
                  </div>
                  <textarea
                    value={negativePrompt}
                    onChange={(e) => setNegativePrompt(e.target.value)}
                    rows={2}
                    className="w-full p-2 rounded-lg bg-[#222222] border border-[#292929] text-[11px] text-[#A1A1AA] focus:outline-none focus:border-[#F04B5B]"
                  />
                </div>

                {/* Character Reference Injection */}
                {genMode === 'ref' && project.characters.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] text-[#A1A1AA]">
                        Character References ({selectedCharIds.length} active · {activeVisualRefs.length} visual ref(s))
                      </label>
                      <span className="text-[10px] font-mono text-[#FCA5A5]">
                        Wt {Math.round(refWeight * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0.35}
                      max={1}
                      step={0.05}
                      value={refWeight}
                      onChange={(e) => setRefWeight(Number(e.target.value))}
                      className="w-full accent-[#F04B5B]"
                      title="Reference Conditioning Strength"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      {project.characters.map((ch) => {
                        const active = selectedCharIds.includes(ch.id);
                        return (
                          <button
                            key={ch.id}
                            onClick={() =>
                              setSelectedCharIds((ids) =>
                                ids.includes(ch.id)
                                  ? ids.filter((id) => id !== ch.id)
                                  : [...ids, ch.id]
                              )
                            }
                            className={`px-2 py-1 rounded text-[11px] border inline-flex items-center gap-1 ${
                              active
                                ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                                : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                            }`}
                          >
                            {(ch.lockLevel ?? 'hard') === 'hard' && (
                              <Lock className="w-2.5 h-2.5 text-[#34D399]" />
                            )}
                            {ch.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Seed & Provider Parameters */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] text-[#A1A1AA]">Seed &amp; Batch Variations</label>
                    <button
                      type="button"
                      onClick={() => setSeed(Math.floor(Math.random() * 900000) + 100000)}
                      className="text-[10px] text-[#FCA5A5] hover:underline inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      Randomize
                    </button>
                  </div>
                  <div className="grid grid-cols-[1fr_auto] gap-1.5">
                    <input
                      type="number"
                      value={seed}
                      onChange={(e) => setSeed(Number(e.target.value) || 100000)}
                      className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] font-mono text-[#F4F4F5]"
                    />
                    <div className="flex items-center gap-1">
                      {([1, 2, 4] as const).map((cnt) => (
                        <button
                          type="button"
                          key={cnt}
                          onClick={() => setVariationCount(cnt)}
                          className={`h-8 px-2 rounded text-[11px] font-mono border cursor-pointer ${
                            variationCount === cnt
                              ? 'border-[#F04B5B] bg-[#F04B5B]/20 text-white'
                              : 'border-[#292929] bg-[#222222] text-zinc-400'
                          }`}
                        >
                          {cnt}x
                        </button>
                      ))}
                    </div>
                  </div>
                  {(engineSettings.mode !== 'web-free' || Boolean(engineSettings.huggingfaceToken.trim())) ? (
                    <div className="grid grid-cols-2 gap-2 pt-1">
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-[#A1A1AA]">
                          <span>Steps</span>
                          <span className="font-mono text-white">{steps}</span>
                        </div>
                        <input
                          type="range"
                          min={10}
                          max={50}
                          step={2}
                          value={steps}
                          onChange={(e) => setSteps(Number(e.target.value))}
                          className="w-full accent-[#F04B5B]"
                        />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-[10px] text-[#A1A1AA]">
                          <span>CFG Guidance</span>
                          <span className="font-mono text-white">{cfgScale.toFixed(1)}</span>
                        </div>
                        <input
                          type="range"
                          min={1}
                          max={15}
                          step={0.5}
                          value={cfgScale}
                          onChange={(e) => setCfgScale(Number(e.target.value))}
                          className="w-full accent-[#F04B5B]"
                        />
                      </div>
                    </div>
                  ) : (
                    <p className="text-[10px] text-zinc-500">
                      Steps &amp; CFG Guidance unlock with Local ComfyUI or Hugging Face provider keys.
                    </p>
                  )}
                </div>

                {/* Generate CTAs */}
                <div className="pt-2 border-t border-[#292929] space-y-2">
                  <button
                    onClick={handleGenerateActiveSlot}
                    disabled={generating}
                    className="w-full h-9 rounded bg-[#F04B5B] hover:bg-[#DC2626] disabled:opacity-50 text-[12px] font-medium text-white inline-flex items-center justify-center gap-1.5"
                  >
                    {generating ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>
                      {generating
                        ? 'Generating...'
                        : `Generate ${activeSlot === 'startFrame' ? 'Start Frame A' : 'End Frame B'}`}
                    </span>
                  </button>
                  {generating && (
                    <button
                      onClick={() => abortRef.current?.abort()}
                      className="w-full h-7 rounded bg-[#222222] hover:bg-[#292929] border border-[#F87171]/50 text-[11px] text-[#F87171] inline-flex items-center justify-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel Generation</span>
                    </button>
                  )}
                  <button
                    onClick={handleGenerateBothFrames}
                    disabled={generating}
                    className="w-full h-8 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] disabled:opacity-50 text-[12px] text-[#F4F4F5]"
                  >
                    Generate Both A &amp; B
                  </button>
                </div>
              </div>
            </aside>
          </>
        )}
      </div>

      {/* CONTEXTUAL FOOTER: Live Queue Bar (Spec 8.5) */}
      <footer className="h-10 shrink-0 border-t border-[#303036] bg-[#101012] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[11px] font-mono">
          <span className="text-[#A1A1AA]">Queue:</span>
          <span className="text-[#A1A1AA]">Waiting {queueStats.waiting}</span>
          <span className="text-[#FCA5A5]">Processing {queueStats.processing}</span>
          <span className="text-[#34D399]">Completed {queueStats.completed}</span>
          <span className={queueStats.failed > 0 ? 'text-[#F87171]' : 'text-[#A1A1AA]'}>
            Failed {queueStats.failed}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {(queueStats.completed > 0 || queueStats.failed > 0) && (
            <button
              type="button"
              onClick={clearCompletedTasks}
              className="h-7 px-2.5 rounded-[6px] bg-[#1C1C20] hover:bg-[#25252B] border border-[#303036] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1"
            >
              <Trash2 className="w-3 h-3" />
              Clear Finished
            </button>
          )}
        </div>
      </footer>

      {selectedScene && activeUrl && (
        <MediaLightboxModal
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          title={`S${String(selectedScene.order).padStart(2, '0')} · ${selectedScene.title} (${
            activeSlot === 'startFrame' ? 'Start A' : 'End B'
          })`}
          mediaType="image"
          mediaUrl={activeUrl}
          prompt={promptText}
          approved={selectedScene.approvalStatus === 'approved'}
          versions={slotVersions.map((v, i) => ({
            id: v.id,
            label: `v${slotVersions.length - i}`,
            url: v.url,
            prompt: v.prompt,
            model: v.model,
          }))}
          onPromptChange={(next) => {
            setPromptText(next);
            updateScene(selectedScene.id, {
              [activeSlot]: { ...selectedScene[activeSlot], prompt: next },
            });
          }}
          onSelectVersion={(ver) => {
            const match = slotVersions.find((v) => v.id === ver.id);
            if (match) handleRestoreVersion(match);
          }}
          onApprove={() => updateScene(selectedScene.id, { approvalStatus: 'approved' })}
          onReject={() => updateScene(selectedScene.id, { approvalStatus: 'draft' })}
          onRegenerate={async (nextPrompt) => {
            await runGenerateForSlot(selectedScene, activeSlot, nextPrompt);
          }}
        />
      )}
    </div>
  );
}
