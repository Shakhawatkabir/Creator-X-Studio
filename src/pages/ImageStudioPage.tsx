import { useEffect, useMemo, useRef, useState } from 'react';
import {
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
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  Video,
  Wand2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import {
  generateAIImage,
  upscaleImageLocal,
  type ImageReferenceInput,
} from '../services/aiEngine';
import { evaluateStageValidation } from '../services/approvalEngine';
import { runPromptDoctorRepair, validatePromptRequest } from '../services/promptDoctor';
import { persistImageSourceToVault } from '../utils/mediaDb';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { MediaLightboxModal } from '../components/ui/MediaLightboxModal';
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
    addGenerationTask,
    updateGenerationTask,
    clearCompletedTasks,
    setStageApproval,
    handoffToPage,
  } = useStudioStore();

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(252);
  const [rightWidth, setRightWidth] = useState(336);

  const [activeSlot, setActiveSlot] = useState<SlotKey>('startFrame');
  const [stageMode, setStageMode] = useState<StageMode>('single');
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
  const [lightboxOpen, setLightboxOpen] = useState(false);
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
            .filter((c) => selectedCharIds.includes(c.id))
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
    const fullPrompt = buildFinalPrompt(rawPrompt);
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
      const genRes = await generateAIImage(
        fullPrompt,
        {
          model: modelName,
          negativePrompt,
          referenceImages: activeVisualRefs,
          seed,
          aspectRatio,
          signal: controller.signal,
        },
        engineSettings
      );
      const { mediaId, url } = await persistImageSourceToVault(
        genRes.imageUrl,
        `scene-${scene.order}-${slot}-${genRes.seedUsed}.png`
      );
      setShowUpscaleCompare(false);
      updateScene(scene.id, {
        [slot]: {
          prompt: rawPrompt,
          imageUrl: url,
          mediaId,
          upscaledUrl: undefined,
          upscaledMediaId: undefined,
          status: 'ready',
        },
      });
      appendSceneFrameVersion(scene.id, {
        slot,
        url,
        mediaId,
        prompt: rawPrompt,
        model: genRes.modelUsed,
        seed: genRes.seedUsed,
        source: 'generated',
      });
      updateGenerationTask(taskId, { status: 'completed', model: genRes.modelUsed });
      flash(
        `Generated ${slot === 'startFrame' ? 'Start Frame A' : 'End Frame B'} via ${genRes.modelUsed}.`
      );
    } catch (err) {
      const isCancelled = (err as Error)?.name === 'AbortError';
      updateScene(scene.id, {
        [slot]: { ...scene[slot], status: isCancelled ? 'idle' : 'error' },
      });
      updateGenerationTask(taskId, {
        status: isCancelled ? 'cancelled' : 'failed',
        error: isCancelled ? 'Cancelled by user' : err instanceof Error ? err.message : 'Generation failed',
      });
      flash(isCancelled ? 'Image generation cancelled.' : 'Image generation failed. Check AI Engine settings.');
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
      const res = await upscaleImageLocal(currentUrl, engineSettings);
      const { mediaId, url } = await persistImageSourceToVault(
        res.upscaledUrl,
        `scene-${selectedScene.order}-${activeSlot}-4x.png`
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
        model: res.engine || '4x Upscaler',
        source: 'upscaled',
      });
      updateGenerationTask(taskId, { status: 'completed' });
      setShowUpscaleCompare(true);
      flash('4x Upscale complete! Toggle Before/After compare to inspect.');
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
    <div className="flex flex-col h-full w-full bg-transparent text-[#F8FAFC] overflow-hidden select-none">
      {/* SUB-HEADER */}
      <header className="h-12 shrink-0 border-b border-[#263252] bg-[#121A30] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle Asset Library"
            className={`p-1.5 rounded border transition-colors ${
              leftOpen
                ? 'border-[#263252] bg-[#1A2440] text-[#F8FAFC]'
                : 'border-transparent text-[#94A3B8] hover:text-[#F8FAFC]'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#1A2440] border border-[#263252] text-[#94A3B8]">
              04
            </span>
            <h1 className="text-[14px] font-semibold text-[#F8FAFC] truncate">Image</h1>
            <span className="text-[#263252]">/</span>
            <span className="text-[12px] text-[#94A3B8] truncate max-w-[200px]">
              {project.title}
            </span>
          </div>
          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[11px] ${
              saveState === 'error' ? 'text-[#F87171]' : 'text-[#34D399]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Save Failed' : 'Saved'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {notice && (
            <span className="hidden lg:inline-flex text-[11px] px-2.5 py-1 rounded bg-[#1A2440] border border-[#263252] text-[#7FB2FF]">
              {notice}
            </span>
          )}
          <button
            onClick={() => void handleBatchRenderMissing()}
            disabled={batchBusy || generating}
            className="h-8 px-2.5 rounded border border-[#263252] bg-[#1A2440] hover:bg-[#223052] text-[11px] text-[#F8FAFC] inline-flex items-center gap-1.5 disabled:opacity-45"
          >
            {batchBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#4F8CFF]" />}
            <span>{batchBusy ? 'Batching...' : 'Batch Missing'}</span>
          </button>
          <button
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
            className="h-8 px-3 rounded bg-[#4F8CFF] hover:bg-[#3B76E8] text-[12px] font-medium text-white inline-flex items-center gap-1.5"
          >
            <span>Approve &amp; Open Video</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle Generation Panel"
            className={`p-1.5 rounded border transition-colors ${
              rightOpen
                ? 'border-[#263252] bg-[#1A2440] text-[#F8FAFC]'
                : 'border-transparent text-[#94A3B8] hover:text-[#F8FAFC]'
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
              className="shrink-0 bg-[#121A30] border-r border-[#263252] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="p-3 border-b border-[#263252] space-y-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-[#94A3B8] absolute left-2.5 top-1/2 -translate-y-1/2" />
                  <input
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search shots & prompts..."
                    className="w-full h-8 pl-8 pr-2.5 rounded bg-[#1A2440] border border-[#263252] text-[12px] text-[#F8FAFC] placeholder:text-[#94A3B8]/60 focus:outline-none focus:border-[#4F8CFF]"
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
                            ? 'border-[#4F8CFF] bg-[#4F8CFF]/15 text-[#F8FAFC]'
                            : 'border-[#263252] bg-[#1A2440] text-[#94A3B8]'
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
                    className="w-full h-7 px-2 rounded bg-[#1A2440] border border-[#263252] text-[11px] text-[#94A3B8]"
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
                          ? 'border-[#4F8CFF] bg-[#1A2440]'
                          : 'border-[#263252] bg-[#121A30] hover:bg-[#1A2440]/70'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="text-[11px] font-mono text-[#94A3B8]">
                          S{String(scene.order).padStart(2, '0')}
                        </span>
                        <span
                          className={`text-[10px] font-mono ${
                            readyCount === 2 ? 'text-[#34D399]' : 'text-[#94A3B8]'
                          }`}
                        >
                          {readyCount}/2 frames
                        </span>
                      </div>
                      <p className="text-[12px] font-medium text-[#F8FAFC] truncate">
                        {scene.title}
                      </p>
                      <div className="grid grid-cols-2 gap-1">
                        <div className="aspect-video rounded bg-[#080D1C] border border-[#263252] overflow-hidden flex items-center justify-center">
                          {scene.startFrame.imageUrl ? (
                            <img
                              src={scene.startFrame.imageUrl}
                              alt="Start A"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[9px] text-[#94A3B8]/50">A</span>
                          )}
                        </div>
                        <div className="aspect-video rounded bg-[#080D1C] border border-[#263252] overflow-hidden flex items-center justify-center">
                          {scene.endFrame.imageUrl ? (
                            <img
                              src={scene.endFrame.imageUrl}
                              alt="End B"
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <span className="text-[9px] text-[#94A3B8]/50">B</span>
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
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#080D1C] overflow-hidden">
          {/* Canvas Toolbar */}
          <div className="h-10 shrink-0 border-b border-[#263252] bg-[#121A30] px-4 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => {
                  setActiveSlot('startFrame');
                  setStageMode('single');
                }}
                className={`h-7 px-2.5 rounded text-[12px] border ${
                  stageMode === 'single' && activeSlot === 'startFrame'
                    ? 'border-[#4F8CFF] bg-[#4F8CFF]/15 text-[#F8FAFC]'
                    : 'border-[#263252] bg-[#1A2440] text-[#94A3B8]'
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
                    ? 'border-[#4F8CFF] bg-[#4F8CFF]/15 text-[#F8FAFC]'
                    : 'border-[#263252] bg-[#1A2440] text-[#94A3B8]'
                }`}
              >
                End Frame B
              </button>
              <button
                onClick={() => setStageMode('compare')}
                className={`h-7 px-2.5 rounded text-[12px] border inline-flex items-center gap-1 ${
                  stageMode === 'compare'
                    ? 'border-[#4F8CFF] bg-[#4F8CFF]/15 text-[#F8FAFC]'
                    : 'border-[#263252] bg-[#1A2440] text-[#94A3B8]'
                }`}
              >
                <Columns2 className="w-3.5 h-3.5" />
                Compare A/B
              </button>
              <button
                onClick={() => setStageMode('gallery')}
                className={`h-7 px-2.5 rounded text-[12px] border inline-flex items-center gap-1 ${
                  stageMode === 'gallery'
                    ? 'border-[#4F8CFF] bg-[#4F8CFF]/15 text-[#F8FAFC]'
                    : 'border-[#263252] bg-[#1A2440] text-[#94A3B8]'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
                Gallery
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => uploadInputRef.current?.click()}
                className="h-7 px-2.5 rounded bg-[#1A2440] hover:bg-[#223052] border border-[#263252] text-[11px] text-[#F8FAFC] inline-flex items-center gap-1"
              >
                <Upload className="w-3 h-3 text-[#94A3B8]" />
                Upload
              </button>
              <button
                onClick={handleUpscaleActive}
                disabled={!activeAsset?.imageUrl || upscaling}
                className="h-7 px-2.5 rounded bg-[#1A2440] hover:bg-[#223052] border border-[#263252] text-[11px] text-[#F8FAFC] inline-flex items-center gap-1 disabled:opacity-40"
              >
                {upscaling ? (
                  <Loader2 className="w-3 h-3 animate-spin" />
                ) : (
                  <Wand2 className="w-3 h-3 text-[#94A3B8]" />
                )}
                4x Upscale
              </button>
              {activeAsset?.upscaledUrl && activeAsset.imageUrl && (
                <button
                  onClick={() => setShowUpscaleCompare((v) => !v)}
                  className={`h-7 px-2 rounded text-[11px] border ${
                    showUpscaleCompare
                      ? 'border-[#34D399] bg-[#34D399]/15 text-[#34D399]'
                      : 'border-[#263252] bg-[#1A2440] text-[#94A3B8]'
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
                className="h-7 px-2 rounded bg-[#1A2440] hover:bg-[#223052] border border-[#263252] text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-40"
              >
                <Copy className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setLightboxOpen(true)}
                disabled={!activeUrl}
                title="Full-Screen Zoom & Review"
                className="h-7 px-2.5 rounded bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Zoom</span>
              </button>
              <button
                onClick={handleDownloadActive}
                disabled={!activeUrl}
                title="Download Active Image"
                className="h-7 px-2 rounded bg-[#1A2440] hover:bg-[#223052] border border-[#263252] text-[#94A3B8] hover:text-[#F8FAFC] disabled:opacity-40"
              >
                <Download className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Main Stage */}
          <div className="flex-1 overflow-auto p-4 flex flex-col gap-4">
            {!selectedScene ? (
              <div className="flex-1 flex items-center justify-center text-[#94A3B8] text-[13px]">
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
                        className="rounded bg-[#121A30] border border-[#263252] hover:border-[#4F8CFF] overflow-hidden cursor-pointer"
                      >
                        <div className="aspect-video bg-[#080D1C] flex items-center justify-center">
                          {img ? (
                            <img src={img} alt={sc.title} className="w-full h-full object-cover" />
                          ) : (
                            <ImageIcon className="w-5 h-5 text-[#94A3B8]/40" />
                          )}
                        </div>
                        <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px]">
                          <span className="truncate font-medium">
                            S{String(sc.order).padStart(2, '0')} · {sc.title}
                          </span>
                          <span className="font-mono text-[#94A3B8]">
                            {slot === 'startFrame' ? 'A' : 'B'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : stageMode === 'compare' ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 flex-1 items-center">
                {(['startFrame', 'endFrame'] as SlotKey[]).map((slot) => {
                  const img = selectedScene[slot].upscaledUrl || selectedScene[slot].imageUrl;
                  return (
                    <div
                      key={slot}
                      className="rounded bg-[#121A30] border border-[#263252] overflow-hidden"
                    >
                      <div className="px-3 py-1.5 border-b border-[#263252] flex items-center justify-between text-[11px]">
                        <span className="font-medium">
                          {slot === 'startFrame' ? 'Start Frame A' : 'End Frame B'}
                        </span>
                        <button
                          onClick={() => {
                            setActiveSlot(slot);
                            setStageMode('single');
                          }}
                          className="text-[#7FB2FF] hover:underline"
                        >
                          Edit
                        </button>
                      </div>
                      <div className="aspect-video bg-[#080D1C] flex items-center justify-center">
                        {img ? (
                          <img src={img} alt={slot} className="w-full h-full object-contain" />
                        ) : (
                          <span className="text-[12px] text-[#94A3B8]/50">Not generated yet</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* SINGLE DETAIL VIEW + BEFORE/AFTER COMPARE */
              <div className="flex-1 flex flex-col items-center justify-center min-h-[260px]">
                <div className="w-full max-w-4xl rounded bg-[#121A30] border border-[#263252] overflow-hidden">
                  <div className="aspect-video bg-[#080D1C] relative flex items-center justify-center overflow-hidden">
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
                          className="absolute top-0 bottom-0 w-0.5 bg-[#4F8CFF]"
                          style={{ left: `${compareSplit}%` }}
                        />
                        <input
                          type="range"
                          min={5}
                          max={95}
                          value={compareSplit}
                          onChange={(e) => setCompareSplit(Number(e.target.value))}
                          className="absolute bottom-3 left-1/2 -translate-x-1/2 w-56 accent-[#4F8CFF]"
                        />
                        <span className="absolute top-2 left-2 text-[10px] px-1.5 py-0.5 rounded bg-[#080D1C]/85 border border-[#263252]">
                          Original
                        </span>
                        <span className="absolute top-2 right-2 text-[10px] px-1.5 py-0.5 rounded bg-[#080D1C]/85 border border-[#34D399]/50 text-[#34D399]">
                          4x Upscaled
                        </span>
                      </div>
                    ) : activeUrl ? (
                      <img
                        src={activeUrl}
                        alt={selectedScene.title}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="text-center space-y-2 text-[#94A3B8]">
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
                  <div className="px-3 py-2 border-t border-[#263252] flex items-center justify-between gap-2 text-[11px]">
                    <div className="flex items-center gap-2 text-[#94A3B8] min-w-0">
                      <span className="font-mono text-[#F8FAFC]">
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
                            : 'border-[#263252] bg-[#1A2440] text-[#F8FAFC]'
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
                        className="h-7 px-2.5 rounded bg-[#1A2440] hover:bg-[#223052] border border-[#263252] text-[11px] text-[#F8FAFC] inline-flex items-center gap-1"
                      >
                        <Video className="w-3 h-3 text-[#94A3B8]" />
                        Send to Video
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* Non-Destructive Version History Strip */}
            {selectedScene && stageMode !== 'gallery' && (
              <div className="shrink-0 p-3 rounded bg-[#121A30] border border-[#263252] space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold uppercase tracking-wider text-[#94A3B8] flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    Version History ({slotVersions.length}) — Non-Destructive Lineage
                  </span>
                  <span className="text-[#94A3B8]">Click any version to restore</span>
                </div>
                {slotVersions.length === 0 ? (
                  <p className="text-[11px] text-[#94A3B8]/75">
                    Every generation or upload creates a new version snapshot here without overwriting prior frames.
                  </p>
                ) : (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {slotVersions.map((ver, i) => (
                      <button
                        key={ver.id}
                        onClick={() => handleRestoreVersion(ver)}
                        className={`w-36 shrink-0 rounded bg-[#1A2440] border overflow-hidden text-left transition-colors ${
                          activeUrl === ver.url
                            ? 'border-[#4F8CFF]'
                            : 'border-[#263252] hover:border-[#94A3B8]/60'
                        }`}
                      >
                        <div className="aspect-video bg-[#080D1C] overflow-hidden">
                          <img src={ver.url} alt={`v${slotVersions.length - i}`} className="w-full h-full object-cover" />
                        </div>
                        <div className="p-1.5 space-y-0.5">
                          <div className="flex items-center justify-between text-[10px]">
                            <span className="font-mono text-[#F8FAFC]">
                              v{slotVersions.length - i}
                            </span>
                            <span className="text-[#94A3B8] truncate max-w-[80px]">{ver.model}</span>
                          </div>
                          {ver.seed && (
                            <div className="text-[9px] font-mono text-[#94A3B8]">
                              Seed {ver.seed}
                            </div>
                          )}
                        </div>
                      </button>
                    ))}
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
              className="shrink-0 bg-[#121A30] border-l border-[#263252] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="h-10 shrink-0 px-3 border-b border-[#263252] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#94A3B8]">
                  Generation Controls
                </span>
                <span className="text-[10px] font-mono text-[#94A3B8]">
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
                        ? 'border-[#4F8CFF] bg-[#4F8CFF]/15 text-[#F8FAFC]'
                        : 'border-[#263252] bg-[#1A2440] text-[#94A3B8]'
                    }`}
                  >
                    Text-to-Image
                  </button>
                  <button
                    onClick={() => setGenMode('ref')}
                    className={`h-8 rounded text-[11px] border ${
                      genMode === 'ref'
                        ? 'border-[#4F8CFF] bg-[#4F8CFF]/15 text-[#F8FAFC]'
                        : 'border-[#263252] bg-[#1A2440] text-[#94A3B8]'
                    }`}
                  >
                    Reference-Guided
                  </button>
                </div>

                {/* Model & Aspect */}
                <div className="grid grid-cols-2 gap-2">
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Model</label>
                    <select
                      value={modelName}
                      onChange={(e) => setModelName(e.target.value)}
                      className="w-full h-8 px-2 rounded bg-[#1A2440] border border-[#263252] text-[11px] text-[#F8FAFC]"
                    >
                      {MODEL_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#94A3B8]">Aspect Ratio</label>
                    <select
                      value={aspectRatio}
                      onChange={(e) =>
                        setAspectRatio(e.target.value as StudioProject['aspectRatio'])
                      }
                      className="w-full h-8 px-2 rounded bg-[#1A2440] border border-[#263252] text-[11px] text-[#F8FAFC]"
                    >
                      <option value="16:9">16:9 Widescreen</option>
                      <option value="9:16">9:16 Vertical</option>
                      <option value="1:1">1:1 Square</option>
                      <option value="2.39:1">2.39:1 Anamorphic</option>
                    </select>
                  </div>
                </div>

                {/* Structured Prompt Builder (Non-destructive helper) */}
                <div className="rounded bg-[#1A2440] border border-[#263252] overflow-hidden">
                  <button
                    onClick={() => setShowBuilder((v) => !v)}
                    className="w-full px-2.5 py-2 flex items-center justify-between text-[11px] font-medium text-[#F8FAFC]"
                  >
                    <span>Structured Prompt Builder</span>
                    <span className="text-[#94A3B8]">{showBuilder ? 'Hide' : 'Open'}</span>
                  </button>
                  {showBuilder && (
                    <div className="p-2.5 border-t border-[#263252] space-y-2 bg-[#121A30]">
                      <input
                        value={bSubject}
                        onChange={(e) => setBSubject(e.target.value)}
                        placeholder="Subject..."
                        className="w-full h-7 px-2 rounded bg-[#1A2440] border border-[#263252] text-[11px] text-[#F8FAFC]"
                      />
                      <input
                        value={bAction}
                        onChange={(e) => setBAction(e.target.value)}
                        placeholder="Action / Pose..."
                        className="w-full h-7 px-2 rounded bg-[#1A2440] border border-[#263252] text-[11px] text-[#F8FAFC]"
                      />
                      <input
                        value={bEnv}
                        onChange={(e) => setBEnv(e.target.value)}
                        placeholder="Environment..."
                        className="w-full h-7 px-2 rounded bg-[#1A2440] border border-[#263252] text-[11px] text-[#F8FAFC]"
                      />
                      <input
                        value={bLighting}
                        onChange={(e) => setBLighting(e.target.value)}
                        placeholder="Lighting..."
                        className="w-full h-7 px-2 rounded bg-[#1A2440] border border-[#263252] text-[11px] text-[#F8FAFC]"
                      />
                      <input
                        value={bStyle}
                        onChange={(e) => setBStyle(e.target.value)}
                        placeholder="Camera / Style..."
                        className="w-full h-7 px-2 rounded bg-[#1A2440] border border-[#263252] text-[11px] text-[#F8FAFC]"
                      />
                      <button
                        onClick={assemblePromptFromBuilder}
                        className="w-full h-7 rounded bg-[#1A2440] hover:bg-[#223052] border border-[#263252] text-[11px] text-[#7FB2FF]"
                      >
                        Assemble into Prompt Box
                      </button>
                    </div>
                  )}
                </div>

                {/* Editable Prompt + Live Pre-Flight Prompt Doctor Validation */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] font-medium text-[#94A3B8]">
                      Editable Prompt
                    </label>
                    <button
                      onClick={() => void handleQuickPromptDoctor()}
                      disabled={fixingPrompt}
                      className="text-[10px] text-[#7FB2FF] hover:underline inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      {fixingPrompt ? <Loader2 className="w-2.5 h-2.5 animate-spin" /> : <Wand2 className="w-2.5 h-2.5" />}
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
                    className="w-full p-2.5 rounded bg-[#1A2440] border border-[#263252] text-[12px] text-[#F8FAFC] focus:outline-none focus:border-[#4F8CFF]"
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
                  <label className="text-[11px] text-[#94A3B8]">Negative Prompt</label>
                  <textarea
                    value={negativePrompt}
                    onChange={(e) => setNegativePrompt(e.target.value)}
                    rows={2}
                    className="w-full p-2 rounded bg-[#1A2440] border border-[#263252] text-[11px] text-[#94A3B8] focus:outline-none focus:border-[#4F8CFF]"
                  />
                </div>

                {/* Character Reference Injection */}
                {genMode === 'ref' && project.characters.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] text-[#94A3B8]">
                        Character References ({selectedCharIds.length} active · {activeVisualRefs.length} visual ref(s))
                      </label>
                      <span className="text-[10px] font-mono text-[#7FB2FF]">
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
                      className="w-full accent-[#4F8CFF]"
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
                                ? 'border-[#4F8CFF] bg-[#4F8CFF]/15 text-[#F8FAFC]'
                                : 'border-[#263252] bg-[#1A2440] text-[#94A3B8]'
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

                {/* Seed */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] text-[#94A3B8]">Seed</label>
                    <button
                      onClick={() => setSeed(Math.floor(Math.random() * 900000) + 100000)}
                      className="text-[10px] text-[#7FB2FF] hover:underline inline-flex items-center gap-1"
                    >
                      <RefreshCw className="w-2.5 h-2.5" />
                      Randomize
                    </button>
                  </div>
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(Number(e.target.value) || 100000)}
                    className="w-full h-8 px-2.5 rounded bg-[#1A2440] border border-[#263252] text-[12px] font-mono text-[#F8FAFC]"
                  />
                </div>

                {/* Generate CTAs */}
                <div className="pt-2 border-t border-[#263252] space-y-2">
                  <button
                    onClick={handleGenerateActiveSlot}
                    disabled={generating}
                    className="w-full h-9 rounded bg-[#4F8CFF] hover:bg-[#3B76E8] disabled:opacity-50 text-[12px] font-medium text-white inline-flex items-center justify-center gap-1.5"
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
                      className="w-full h-7 rounded bg-[#1A2440] hover:bg-[#223052] border border-[#F87171]/50 text-[11px] text-[#F87171] inline-flex items-center justify-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel Generation</span>
                    </button>
                  )}
                  <button
                    onClick={handleGenerateBothFrames}
                    disabled={generating}
                    className="w-full h-8 rounded bg-[#1A2440] hover:bg-[#223052] border border-[#263252] disabled:opacity-50 text-[12px] text-[#F8FAFC]"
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
      <footer className="h-11 shrink-0 border-t border-[#263252] bg-[#121A30] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 text-[11px] font-mono">
          <span className="text-[#94A3B8]">Queue:</span>
          <span className="text-[#94A3B8]">Waiting {queueStats.waiting}</span>
          <span className="text-[#7FB2FF]">Processing {queueStats.processing}</span>
          <span className="text-[#34D399]">Completed {queueStats.completed}</span>
          <span className={queueStats.failed > 0 ? 'text-[#F87171]' : 'text-[#94A3B8]'}>
            Failed {queueStats.failed}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {(queueStats.completed > 0 || queueStats.failed > 0) && (
            <button
              onClick={clearCompletedTasks}
              className="h-7 px-2.5 rounded bg-[#1A2440] hover:bg-[#223052] border border-[#263252] text-[11px] text-[#94A3B8] hover:text-[#F8FAFC] inline-flex items-center gap-1"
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
