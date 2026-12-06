import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  Film,
  History,
  Image as ImageIcon,
  Link2,
  Loader2,
  Maximize2,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  RefreshCw,
  Repeat,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIVideo } from '../services/aiEngine';
import { saveMediaBlob } from '../utils/mediaDb';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { MediaLightboxModal } from '../components/ui/MediaLightboxModal';
import type { SceneItem, VideoVersionItem } from '../types/studio';

type SourceTab = 'scenes' | 'images' | 'clips' | 'queue';
type VideoMode = 'i2v' | 'first-last' | 't2v';
type MotionIntensity = 'low' | 'balanced' | 'high';

const VIDEO_MODELS = [
  'Wan 2.1 / 2.2 I2V (ComfyUI / HF)',
  'LTX-Video (ComfyUI / HF)',
  'Wan 2.1 First+Last Keyframe',
  'Offline Animatic Preview',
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

export function VideoStudioPage() {
  const {
    project,
    selectedSceneId,
    engineSettings,
    saveState,
    generationTasks,
    setSelectedSceneId,
    updateScene,
    addMediaAsset,
    appendSceneVideoVersion,
    addGenerationTask,
    updateGenerationTask,
    clearCompletedTasks,
    handoffToPage,
  } = useStudioStore();

  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [leftWidth, setLeftWidth] = useState(260);
  const [rightWidth, setRightWidth] = useState(336);

  const [sourceTab, setSourceTab] = useState<SourceTab>('scenes');
  const [approvedOnly, setApprovedOnly] = useState(false);

  // Player controls
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');

  // Video Generation settings
  const [genMode, setGenMode] = useState<VideoMode>('first-last');
  const [videoModel, setVideoModel] = useState(VIDEO_MODELS[0]);
  const [outputFps, setOutputFps] = useState<24 | 30 | 60>(project.fps);
  const [motionIntensity, setMotionIntensity] = useState<MotionIntensity>('balanced');
  const [seed, setSeed] = useState<number>(() => Math.floor(Math.random() * 900000) + 100000);

  // Structured Motion Prompt Composer (Guide Section 8.4)
  const [subjectAction, setSubjectAction] = useState('');
  const [envMotion, setEnvMotion] = useState('Subtle ambient atmosphere, rain/light particles');
  const [fixedElements, setFixedElements] = useState('Face identity, outfit, background architecture');
  const [endState, setEndState] = useState('Subject settles cleanly into target end framing');
  const [timingNote, setTimingNote] = useState('Smooth continuous pacing');
  const [showEditHandoff, setShowEditHandoff] = useState(false);
  const [lightboxOpen, setLightboxOpen] = useState(false);

  const [rendering, setRendering] = useState(false);
  const [progress, setProgress] = useState(0);
  const [renderStageLabel, setRenderStageLabel] = useState<string>('Generating Clip...');
  const [notice, setNotice] = useState<string | null>(null);
  const uploadVideoRef = useRef<HTMLInputElement | null>(null);
  const abortVideoRef = useRef<AbortController | null>(null);

  const flash = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const selectedScene: SceneItem | null = useMemo(
    () => project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0] ?? null,
    [project.scenes, selectedSceneId]
  );

  const selectedIndex = useMemo(
    () => (selectedScene ? project.scenes.findIndex((s) => s.id === selectedScene.id) : -1),
    [project.scenes, selectedScene]
  );

  const prevScene = selectedIndex > 0 ? project.scenes[selectedIndex - 1] : null;
  const prevCarryFrameUrl =
    prevScene?.endFrame.upscaledUrl ||
    prevScene?.endFrame.imageUrl ||
    prevScene?.startFrame.upscaledUrl ||
    prevScene?.startFrame.imageUrl ||
    null;
  const prevCarryMediaId =
    prevScene?.endFrame.upscaledMediaId ||
    prevScene?.endFrame.mediaId ||
    prevScene?.startFrame.upscaledMediaId ||
    prevScene?.startFrame.mediaId;

  useEffect(() => {
    if (!selectedScene) return;
    setSubjectAction(selectedScene.description || selectedScene.title);
    setIsPlaying(false);
  }, [selectedScene?.id]);

  const filteredScenes = useMemo(() => {
    if (!approvedOnly) return project.scenes;
    return project.scenes.filter((s) => s.approvalStatus === 'approved');
  }, [project.scenes, approvedOnly]);

  const availableImages = useMemo(() => {
    const items: { id: string; label: string; url: string; mediaId?: string; approved: boolean }[] = [];
    project.scenes.forEach((sc) => {
      if (approvedOnly && sc.approvalStatus !== 'approved') return;
      const startUrl = sc.startFrame.upscaledUrl || sc.startFrame.imageUrl;
      const startMediaId = sc.startFrame.upscaledMediaId || sc.startFrame.mediaId;
      const endUrl = sc.endFrame.upscaledUrl || sc.endFrame.imageUrl;
      const endMediaId = sc.endFrame.upscaledMediaId || sc.endFrame.mediaId;
      if (startUrl) {
        items.push({
          id: `${sc.id}_a`,
          label: `S${String(sc.order).padStart(2, '0')} Start A`,
          url: startUrl,
          mediaId: startMediaId,
          approved: sc.approvalStatus === 'approved',
        });
      }
      if (endUrl) {
        items.push({
          id: `${sc.id}_b`,
          label: `S${String(sc.order).padStart(2, '0')} End B`,
          url: endUrl,
          mediaId: endMediaId,
          approved: sc.approvalStatus === 'approved',
        });
      }
    });
    return items;
  }, [project.scenes, approvedOnly]);

  const readyClips = useMemo(
    () => project.scenes.filter((s) => Boolean(s.videoUrl)),
    [project.scenes]
  );

  const composedMotionPrompt = useMemo(() => {
    if (!selectedScene) return '';
    return [
      subjectAction.trim(),
      envMotion.trim(),
      `Camera: ${selectedScene.cameraMove}`,
      fixedElements.trim() ? `Keep Fixed: ${fixedElements.trim()}` : '',
      endState.trim() ? `End State: ${endState.trim()}` : '',
      `Intensity: ${motionIntensity}`,
      timingNote.trim(),
    ]
      .filter(Boolean)
      .join(' · ');
  }, [selectedScene, subjectAction, envMotion, fixedElements, endState, motionIntensity, timingNote]);

  // Task 2.4: Track changes to BOTH `startFrame` AND `endFrame` against the active clip version
  const sourceChangeDetail = useMemo<string | null>(() => {
    const latestVer = selectedScene?.videoVersions?.[0];
    if (!selectedScene || !latestVer) return null;

    const curStartKey =
      selectedScene.startFrame.upscaledMediaId ||
      selectedScene.startFrame.mediaId ||
      selectedScene.startFrame.upscaledUrl ||
      selectedScene.startFrame.imageUrl ||
      '';
    const prevStartKey = latestVer.sourceStartMediaId || latestVer.sourceStartUrl || '';
    const startChanged = Boolean(prevStartKey && curStartKey && prevStartKey !== curStartKey);

    const curEndKey =
      selectedScene.endFrame.upscaledMediaId ||
      selectedScene.endFrame.mediaId ||
      selectedScene.endFrame.upscaledUrl ||
      selectedScene.endFrame.imageUrl ||
      '';
    const prevEndKey = latestVer.sourceEndMediaId || latestVer.sourceEndUrl || '';
    const endChanged =
      (Boolean(prevEndKey) && prevEndKey !== curEndKey) ||
      (!prevEndKey && Boolean(curEndKey) && genMode === 'first-last');

    if (startChanged && endChanged) return 'First & Last frames';
    if (startChanged) return 'First Frame (Start A)';
    if (endChanged) return 'Last Frame (End B)';
    return null;
  }, [selectedScene, genMode]);

  const sourceFrameChanged = Boolean(sourceChangeDetail);

  const totalReadyDuration = useMemo(
    () => Math.round(readyClips.reduce((acc, s) => acc + s.durationSec, 0)),
    [readyClips]
  );

  const handleUsePreviousLastFrame = () => {
    if (!selectedScene || !prevScene || !prevCarryFrameUrl) return;
    updateScene(selectedScene.id, {
      startFrame: {
        ...selectedScene.startFrame,
        imageUrl: prevCarryFrameUrl,
        mediaId: prevCarryMediaId,
        upscaledUrl: undefined,
        upscaledMediaId: undefined,
        status: 'ready',
      },
    });
    flash(
      `Carried S${String(prevScene.order).padStart(2, '0')} last frame → S${String(
        selectedScene.order
      ).padStart(2, '0')} First Frame.`
    );
  };

  const handleAssignImageToSlot = (
    url: string,
    slot: 'startFrame' | 'endFrame',
    mediaId?: string
  ) => {
    if (!selectedScene) return;
    updateScene(selectedScene.id, {
      [slot]: {
        ...selectedScene[slot],
        imageUrl: url,
        mediaId,
        upscaledUrl: undefined,
        upscaledMediaId: undefined,
        status: 'ready',
      },
    });
    flash(`Assigned image to ${slot === 'startFrame' ? 'First Frame' : 'Last Frame (Target)'}.`);
  };

  const handleUploadLocalVideo = async (file?: File) => {
    if (!selectedScene || !file) return;
    const { mediaId, objectUrl } = await saveMediaBlob(file, file.name);
    addMediaAsset({
      name: file.name,
      kind: 'video',
      url: objectUrl,
      mediaId,
      bin: 'Uploaded',
    });
    updateScene(selectedScene.id, {
      videoUrl: objectUrl,
      videoMediaId: mediaId,
      videoStatus: 'ready',
    });
    appendSceneVideoVersion(selectedScene.id, {
      url: objectUrl,
      mediaId,
      prompt: `Uploaded: ${file.name}`,
      model: 'Uploaded Clip',
      durationSec: selectedScene.durationSec,
      fps: outputFps,
    });
    flash(`Uploaded "${file.name}" as new clip version.`);
  };

  const renderClipForScene = async (sc: SceneItem) => {
    const controller = new AbortController();
    abortVideoRef.current = controller;

    const startMediaId = sc.startFrame.upscaledMediaId || sc.startFrame.mediaId;
    const startUrl = sc.startFrame.upscaledUrl || sc.startFrame.imageUrl;
    const endMediaId = sc.endFrame.upscaledMediaId || sc.endFrame.mediaId;
    const endUrl = sc.endFrame.upscaledUrl || sc.endFrame.imageUrl;

    const taskId = addGenerationTask({
      workspace: 'video',
      label: `Clip S${String(sc.order).padStart(2, '0')} · ${sc.title}`,
      status: 'processing',
      model: videoModel,
      promptSnapshot: composedMotionPrompt.slice(0, 140),
    });
    updateScene(sc.id, { videoStatus: 'generating' });

    try {
      const videoRes = await generateAIVideo(
        {
          project,
          scene: sc,
          model: videoModel,
          genMode,
          prompt: composedMotionPrompt,
          negativePrompt: 'flicker, morphing, distorted limbs, watermark, text, jumpy cut',
          motionIntensity,
          durationSec: sc.durationSec,
          fps: outputFps,
          aspectRatio: project.aspectRatio,
          seed,
          startFrame:
            genMode !== 't2v' && (startMediaId || startUrl)
              ? { mediaId: startMediaId, url: startUrl }
              : undefined,
          endFrame:
            genMode === 'first-last' && (endMediaId || endUrl)
              ? { mediaId: endMediaId, url: endUrl }
              : undefined,
          signal: controller.signal,
          onProgress: (pct, label) => {
            setProgress(pct);
            if (label) setRenderStageLabel(label);
          },
        },
        engineSettings
      );

      const ext = videoRes.blob.type.includes('mp4') ? 'mp4' : 'webm';
      const { mediaId, objectUrl } = await saveMediaBlob(
        videoRes.blob,
        `scene-${sc.order}-${videoRes.seedUsed}.${ext}`
      );
      const generationKind = videoRes.isAnimaticFallback ? 'animatic' : 'ai';

      updateScene(sc.id, {
        videoUrl: objectUrl,
        videoMediaId: mediaId,
        videoGenerationKind: generationKind,
        videoStatus: 'ready',
      });
      appendSceneVideoVersion(sc.id, {
        url: objectUrl,
        mediaId,
        prompt: composedMotionPrompt,
        model: videoRes.modelUsed,
        durationSec: sc.durationSec,
        fps: outputFps,
        seed: videoRes.seedUsed,
        generationKind,
        sourceStartUrl: startUrl,
        sourceStartMediaId: startMediaId,
        sourceEndUrl: genMode === 'first-last' ? endUrl : undefined,
        sourceEndMediaId: genMode === 'first-last' ? endMediaId : undefined,
      });
      updateGenerationTask(taskId, { status: 'completed', model: videoRes.modelUsed });
      flash(
        videoRes.isAnimaticFallback
          ? `Rendered Animatic Preview for S${String(sc.order).padStart(2, '0')} (${outputFps}fps).`
          : `Generated AI Video Clip for S${String(sc.order).padStart(2, '0')} via ${videoRes.modelUsed}!`
      );
    } catch (err) {
      const isCancelled = (err as Error)?.name === 'AbortError';
      updateScene(sc.id, { videoStatus: isCancelled ? 'idle' : 'error' });
      updateGenerationTask(taskId, {
        status: isCancelled ? 'cancelled' : 'failed',
        error: isCancelled
          ? 'Cancelled by user'
          : err instanceof Error
          ? err.message
          : 'Clip generation failed',
      });
      flash(isCancelled ? 'Video generation cancelled.' : 'Video clip generation failed.');
    } finally {
      abortVideoRef.current = null;
    }
  };

  const handleGenerateClip = async () => {
    if (!selectedScene || rendering) return;
    setRendering(true);
    setProgress(5);
    await renderClipForScene(selectedScene);
    setRendering(false);
    setProgress(0);
  };

  const handleGenerateMissingClips = async () => {
    if (rendering) return;
    const missing = project.scenes.filter((s) => !s.videoUrl);
    if (missing.length === 0) {
      flash('All scenes already have rendered video clips.');
      return;
    }
    setRendering(true);
    for (const sc of missing) {
      await renderClipForScene(sc);
    }
    setRendering(false);
    setProgress(0);
    flash(`Generated ${missing.length} missing video clips.`);
  };

  const handleRestoreVideoVersion = (ver: VideoVersionItem) => {
    if (!selectedScene || !ver.url) return;
    updateScene(selectedScene.id, {
      videoUrl: ver.url,
      videoMediaId: ver.mediaId,
      videoGenerationKind: ver.generationKind,
      videoStatus: 'ready',
    });
    flash(`Switched to clip version (${ver.model}).`);
  };

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      v.play().catch(() => {});
      setIsPlaying(true);
    } else {
      v.pause();
      setIsPlaying(false);
    }
  };

  const handleDownloadClip = () => {
    if (!selectedScene?.videoUrl) return;
    const a = document.createElement('a');
    a.href = selectedScene.videoUrl;
    a.download = `${project.title.replace(/\s+/g, '_')}_S${selectedScene.order}.webm`;
    a.click();
  };

  const clipVersions = selectedScene?.videoVersions ?? [];

  return (
    <div className="flex flex-col h-full w-full bg-[#101216] text-[#F2F4F7] overflow-hidden select-none">
      {/* SUB-HEADER */}
      <header className="h-12 shrink-0 border-b border-[#30353E] bg-[#191C21] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <button
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle Source Panel"
            className={`p-1.5 rounded border transition-colors ${
              leftOpen
                ? 'border-[#30353E] bg-[#22262D] text-[#F2F4F7]'
                : 'border-transparent text-[#A6ADB8] hover:text-[#F2F4F7]'
            }`}
          >
            <PanelLeft className="w-4 h-4" />
          </button>
          <div className="flex items-center gap-2 min-w-0">
            <span className="text-[11px] font-mono uppercase px-1.5 py-0.5 rounded bg-[#22262D] border border-[#30353E] text-[#A6ADB8]">
              05
            </span>
            <h1 className="text-[14px] font-semibold text-[#F2F4F7] truncate">Video</h1>
            <span className="text-[#30353E]">/</span>
            <span className="text-[12px] text-[#A6ADB8] truncate max-w-[200px]">
              {project.title}
            </span>
          </div>
          <span
            className={`hidden sm:inline-flex items-center gap-1 text-[11px] ${
              saveState === 'error' ? 'text-[#E65A62]' : 'text-[#35B779]'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            {saveState === 'saving' ? 'Saving...' : saveState === 'error' ? 'Save Failed' : 'Saved'}
          </span>
        </div>

        <div className="flex items-center gap-2">
          {notice && (
            <span className="hidden lg:inline-flex text-[11px] px-2.5 py-1 rounded bg-[#22262D] border border-[#30353E] text-[#69A9E8]">
              {notice}
            </span>
          )}
          <button
            onClick={() => setShowEditHandoff((v) => !v)}
            className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] text-[12px] font-medium text-white inline-flex items-center gap-1.5"
          >
            <span>Send Approved Clips to Edit</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle Video Settings"
            className={`p-1.5 rounded border transition-colors ${
              rightOpen
                ? 'border-[#30353E] bg-[#22262D] text-[#F2F4F7]'
                : 'border-transparent text-[#A6ADB8] hover:text-[#F2F4F7]'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>
      </header>

      <input
        ref={uploadVideoRef}
        type="file"
        accept="video/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleUploadLocalVideo(f);
          e.target.value = '';
        }}
      />

      {/* 3-COLUMN WORKSPACE BODY */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT SOURCE PANEL (Scenes | Images | Clips | Queue) */}
        {leftOpen && (
          <>
            <aside
              style={{ width: leftWidth }}
              className="shrink-0 bg-[#191C21] border-r border-[#30353E] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="p-2.5 border-b border-[#30353E] space-y-2">
                <div className="grid grid-cols-4 gap-1">
                  {(
                    [
                      { id: 'scenes', label: 'Scenes' },
                      { id: 'images', label: 'Images' },
                      { id: 'clips', label: 'Clips' },
                      { id: 'queue', label: 'Queue' },
                    ] as { id: SourceTab; label: string }[]
                  ).map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setSourceTab(t.id)}
                      className={`h-7 rounded text-[10px] font-medium border ${
                        sourceTab === t.id
                          ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                          : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {(sourceTab === 'scenes' || sourceTab === 'images') && (
                  <label className="flex items-center justify-between text-[11px] text-[#A6ADB8] cursor-pointer px-1">
                    <span>Approved only</span>
                    <input
                      type="checkbox"
                      checked={approvedOnly}
                      onChange={(e) => setApprovedOnly(e.target.checked)}
                      className="accent-[#F04B5B]"
                    />
                  </label>
                )}
              </div>

              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {sourceTab === 'scenes' &&
                  filteredScenes.map((sc) => {
                    const active = selectedScene?.id === sc.id;
                    return (
                      <div
                        key={sc.id}
                        onClick={() => setSelectedSceneId(sc.id)}
                        className={`p-2 rounded border cursor-pointer flex items-center gap-2 ${
                          active
                            ? 'border-[#F04B5B] bg-[#22262D]'
                            : 'border-[#30353E] bg-[#191C21] hover:bg-[#22262D]/70'
                        }`}
                      >
                        <div className="w-12 h-7 rounded bg-[#101216] border border-[#30353E] overflow-hidden shrink-0 flex items-center justify-center">
                          {sc.startFrame.imageUrl ? (
                            <img
                              src={sc.startFrame.imageUrl}
                              alt={sc.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Film className="w-3 h-3 text-[#A6ADB8]/40" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span className="text-[#A6ADB8]">
                              S{String(sc.order).padStart(2, '0')} · {sc.durationSec}s
                            </span>
                            <span
                              className={
                                sc.videoUrl ? 'text-[#35B779]' : 'text-[#A6ADB8]/70'
                              }
                            >
                              {sc.videoUrl ? 'Clip Ready' : 'No Clip'}
                            </span>
                          </div>
                          <p className="text-[12px] font-medium text-[#F2F4F7] truncate">
                            {sc.title}
                          </p>
                        </div>
                      </div>
                    );
                  })}

                {sourceTab === 'images' &&
                  (availableImages.length === 0 ? (
                    <p className="p-3 text-[11px] text-[#A6ADB8]">
                      No images available yet. Generate frames in Images studio first.
                    </p>
                  ) : (
                    availableImages.map((img) => (
                      <div
                        key={img.id}
                        className="p-2 rounded bg-[#22262D] border border-[#30353E] space-y-1.5"
                      >
                        <div className="aspect-video rounded bg-[#101216] overflow-hidden">
                          <img src={img.url} alt={img.label} className="w-full h-full object-cover" />
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="truncate font-medium">{img.label}</span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleAssignImageToSlot(img.url, 'startFrame', img.mediaId)}
                              className="px-1.5 py-0.5 rounded bg-[#191C21] border border-[#30353E] text-[10px] hover:border-[#F04B5B]"
                            >
                              Set First
                            </button>
                            <button
                              onClick={() => handleAssignImageToSlot(img.url, 'endFrame', img.mediaId)}
                              className="px-1.5 py-0.5 rounded bg-[#191C21] border border-[#30353E] text-[10px] hover:border-[#F04B5B]"
                            >
                              Set Last
                            </button>
                          </div>
                        </div>
                      </div>
                    ))
                  ))}

                {sourceTab === 'clips' &&
                  (readyClips.length === 0 ? (
                    <p className="p-3 text-[11px] text-[#A6ADB8]">
                      No video clips rendered yet. Click &quot;Generate Motion Clip&quot; on the right.
                    </p>
                  ) : (
                    readyClips.map((sc) => (
                      <button
                        key={sc.id}
                        onClick={() => setSelectedSceneId(sc.id)}
                        className={`w-full text-left p-2.5 rounded border flex items-center justify-between ${
                          selectedScene?.id === sc.id
                            ? 'border-[#F04B5B] bg-[#22262D]'
                            : 'border-[#30353E] bg-[#191C21]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium truncate">
                            S{String(sc.order).padStart(2, '0')} · {sc.title}
                          </div>
                          <div className="text-[10px] text-[#35B779] font-mono">
                            {sc.durationSec}s · {(sc.videoVersions ?? []).length || 1} take(s)
                          </div>
                        </div>
                        <Video className="w-4 h-4 text-[#35B779] shrink-0" />
                      </button>
                    ))
                  ))}

                {sourceTab === 'queue' && (
                  <div className="space-y-1.5">
                    {generationTasks.length === 0 ? (
                      <p className="p-3 text-[11px] text-[#A6ADB8]">No generation tasks yet.</p>
                    ) : (
                      <>
                        <div className="flex justify-end px-1">
                          <button
                            onClick={clearCompletedTasks}
                            className="text-[10px] text-[#A6ADB8] hover:text-[#F2F4F7] inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Clear Finished
                          </button>
                        </div>
                        {generationTasks.map((t) => (
                          <div
                            key={t.id}
                            className="p-2 rounded bg-[#22262D] border border-[#30353E] space-y-1"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-medium truncate">{t.label}</span>
                              <span
                                className={`text-[10px] capitalize ${
                                  t.status === 'completed'
                                    ? 'text-[#35B779]'
                                    : t.status === 'failed'
                                    ? 'text-[#E65A62]'
                                    : 'text-[#69A9E8]'
                                }`}
                              >
                                {t.status}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#A6ADB8] truncate">{t.model}</div>
                          </div>
                        ))}
                      </>
                    )}
                  </div>
                )}
              </div>
            </aside>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setLeftWidth((w) => Math.max(210, Math.min(360, w + dx)))}
            />
          </>
        )}

        {/* CENTER VIDEO STAGE + FIRST→LAST KEYFRAME CONTINUITY */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#101216] overflow-y-auto p-4 gap-4">
          {!selectedScene ? (
            <div className="flex-1 flex items-center justify-center text-[#A6ADB8] text-[13px]">
              No scene selected.
            </div>
          ) : (
            <div className="max-w-5xl w-full mx-auto space-y-4">
              {/* Send to Edit Handoff Preview Bar (Guide Section 8.8) */}
              {showEditHandoff && (
                <div className="p-3 rounded bg-[#191C21] border border-[#F04B5B]/50 flex flex-wrap items-center justify-between gap-3 text-[12px]">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[#F2F4F7]">
                      Edit Handoff Package Preview (Non-Destructive)
                    </div>
                    <div className="text-[11px] text-[#A6ADB8]">
                      {readyClips.length}/{project.scenes.length} rendered clips ({totalReadyDuration}s ready) ·{' '}
                      {project.aspectRatio} · {outputFps}fps — Video originals remain untouched.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowEditHandoff(false)}
                      className="h-7 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#A6ADB8] hover:text-[#F2F4F7]"
                    >
                      Cancel
                    </button>
                    <button
                      onClick={() => {
                        setShowEditHandoff(false);
                        handoffToPage(
                          'edit',
                          `${readyClips.length} video clip(s) (${totalReadyDuration}s · ${project.aspectRatio}) linked to Edit timeline`
                        );
                      }}
                      className="h-7 px-3 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] text-[11px] font-medium text-white inline-flex items-center gap-1"
                    >
                      <span>Confirm &amp; Open Edit</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {/* Source-Version-Changed Warning (Guide Section 8.2 & 8.9) */}
              {sourceFrameChanged && (
                <div className="p-2.5 rounded bg-[#E7A33E]/10 border border-[#E7A33E]/35 flex items-center justify-between gap-2 text-[11px] text-[#E7A33E]">
                  <span className="inline-flex items-center gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                    <strong>Source version changed:</strong> This shot&apos;s {sourceChangeDetail} was updated after the active clip was generated. Regenerate to sync.
                  </span>
                  <button
                    onClick={handleGenerateClip}
                    disabled={rendering}
                    className="h-6 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[#F2F4F7] shrink-0 disabled:opacity-40"
                  >
                    Re-render Clip
                  </button>
                </div>
              )}

              {/* Ordered First Frame -> Last Frame Keyframe Bar (Spec 9.3 & Rule 9.6 #21) */}
              <section className="p-3 rounded bg-[#191C21] border border-[#30353E] space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A6ADB8]">
                    Keyframe Continuity · S{String(selectedScene.order).padStart(2, '0')}
                  </div>
                  <button
                    onClick={handleUsePreviousLastFrame}
                    disabled={!prevCarryFrameUrl}
                    title={
                      prevCarryFrameUrl
                        ? `Copy S${prevScene?.order} last frame into this shot's First Frame`
                        : 'Previous shot has no frame to carry over'
                    }
                    className="h-7 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[11px] text-[#F2F4F7] inline-flex items-center gap-1.5 disabled:opacity-40"
                  >
                    <Link2 className="w-3.5 h-3.5 text-[#69A9E8]" />
                    <span>Use Previous Shot&apos;s Last Frame as First Frame</span>
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3">
                  {/* First Frame */}
                  <div className="p-2 rounded bg-[#22262D] border border-[#30353E] flex items-center gap-3">
                    <div className="w-24 aspect-video rounded bg-[#101216] border border-[#30353E] overflow-hidden shrink-0 flex items-center justify-center">
                      {selectedScene.startFrame.imageUrl ? (
                        <img
                          src={selectedScene.startFrame.upscaledUrl || selectedScene.startFrame.imageUrl}
                          alt="First Frame"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-[#A6ADB8]/40" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[#F2F4F7]">First Frame</div>
                      <div className="text-[10px] text-[#A6ADB8]">Opening anchor frame (Start A)</div>
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-[#A6ADB8] mx-auto hidden sm:block" />

                  {/* Last Frame — Explicitly labeled "Target frame guidance" */}
                  <div className="p-2 rounded bg-[#22262D] border border-[#30353E] flex items-center gap-3">
                    <div className="w-24 aspect-video rounded bg-[#101216] border border-[#30353E] overflow-hidden shrink-0 flex items-center justify-center">
                      {selectedScene.endFrame.imageUrl ? (
                        <img
                          src={selectedScene.endFrame.upscaledUrl || selectedScene.endFrame.imageUrl}
                          alt="Last Frame"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-[#A6ADB8]/40" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[#F2F4F7]">Last Frame</div>
                      <div className="text-[10px] text-[#69A9E8]">Target frame guidance</div>
                    </div>
                  </div>
                </div>
              </section>

              {/* Video Preview Player */}
              <section className="rounded bg-[#191C21] border border-[#30353E] overflow-hidden">
                <div className="aspect-video bg-[#101216] relative flex items-center justify-center overflow-hidden">
                  {selectedScene.videoUrl ? (
                    <video
                      ref={videoRef}
                      src={selectedScene.videoUrl}
                      loop={loopEnabled}
                      playsInline
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                      className={`w-full h-full ${
                        fitMode === 'cover' ? 'object-cover' : 'object-contain'
                      }`}
                    />
                  ) : selectedScene.startFrame.imageUrl ? (
                    <div className="relative w-full h-full flex items-center justify-center">
                      <img
                        src={selectedScene.startFrame.upscaledUrl || selectedScene.startFrame.imageUrl}
                        alt={selectedScene.title}
                        className="w-full h-full object-contain opacity-65"
                      />
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#101216]/45 gap-2">
                        <span className="text-[12px] px-3 py-1 rounded bg-[#191C21] border border-[#30353E] text-[#F2F4F7]">
                          Keyframe Ready — Click Generate Motion Clip
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center space-y-2 text-[#A6ADB8]">
                      <Video className="w-9 h-9 mx-auto opacity-40" />
                      <p className="text-[13px]">No video clip generated for this shot yet</p>
                    </div>
                  )}

                  {rendering && (
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded bg-[#191C21]/95 border border-[#30353E] text-[11px] font-mono text-[#F2F4F7] flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F04B5B]" />
                      <span>{renderStageLabel} {Math.round(progress)}%</span>
                    </div>
                  )}

                  {selectedScene.videoUrl && (
                    <span
                      className={`absolute top-2.5 left-2.5 text-[10px] font-medium px-2 py-0.5 rounded border ${
                        selectedScene.videoGenerationKind === 'ai'
                          ? 'bg-[#35B779]/15 border-[#35B779]/40 text-[#35B779]'
                          : 'bg-[#E7A33E]/15 border-[#E7A33E]/40 text-[#E7A33E]'
                      }`}
                    >
                      {selectedScene.videoGenerationKind === 'ai'
                        ? 'AI Generated'
                        : 'Animatic Preview'}
                    </span>
                  )}

                  <span className="absolute top-2.5 right-2.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#101216]/85 border border-[#30353E] text-[#A6ADB8]">
                    {project.aspectRatio} · {outputFps}fps
                  </span>
                </div>

                {/* Player Transport Bar */}
                <div className="h-10 px-3 border-t border-[#30353E] flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={togglePlay}
                      disabled={!selectedScene.videoUrl}
                      className="h-7 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[11px] text-[#F2F4F7] inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      onClick={() => setLoopEnabled((v) => !v)}
                      title="Toggle Loop"
                      className={`h-7 px-2 rounded border text-[11px] inline-flex items-center gap-1 ${
                        loopEnabled
                          ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                          : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
                      }`}
                    >
                      <Repeat className="w-3 h-3" />
                      Loop
                    </button>
                    <button
                      onClick={() => setFitMode((m) => (m === 'contain' ? 'cover' : 'contain'))}
                      className="h-7 px-2 rounded bg-[#22262D] border border-[#30353E] text-[11px] text-[#A6ADB8] hover:text-[#F2F4F7] inline-flex items-center gap-1"
                    >
                      <Maximize2 className="w-3 h-3" />
                      {fitMode === 'contain' ? 'Fit' : 'Fill'}
                    </button>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => setLightboxOpen(true)}
                      disabled={!selectedScene.videoUrl}
                      title="Full-Screen Zoom & Review Clip"
                      className="h-7 px-2.5 rounded bg-white/10 hover:bg-white/15 border border-white/15 text-[11px] text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Maximize2 className="w-3 h-3" />
                      <span>Full Screen</span>
                    </button>
                    <button
                      onClick={() => uploadVideoRef.current?.click()}
                      className="h-7 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[11px] text-[#F2F4F7] inline-flex items-center gap-1"
                    >
                      <Upload className="w-3 h-3 text-[#A6ADB8]" />
                      Upload Clip
                    </button>
                    <button
                      onClick={handleDownloadClip}
                      disabled={!selectedScene.videoUrl}
                      className="h-7 px-2.5 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[11px] text-[#F2F4F7] inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Download className="w-3 h-3 text-[#A6ADB8]" />
                      Download
                    </button>
                  </div>
                </div>
              </section>

              {/* Non-Destructive Clip Version Switcher */}
              <section className="p-3 rounded bg-[#191C21] border border-[#30353E] space-y-2">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-semibold uppercase tracking-wider text-[#A6ADB8] flex items-center gap-1.5">
                    <History className="w-3.5 h-3.5" />
                    Clip Takes / Version History ({clipVersions.length})
                  </span>
                  <span className="text-[#A6ADB8]">Non-destructive — prior takes preserved</span>
                </div>
                {clipVersions.length === 0 ? (
                  <p className="text-[11px] text-[#A6ADB8]/75">
                    Generate or upload a motion clip to record versioned takes for this shot.
                  </p>
                ) : (
                  <div className="flex items-center gap-2 overflow-x-auto pb-1">
                    {clipVersions.map((ver, i) => (
                      <button
                        key={ver.id}
                        onClick={() => handleRestoreVideoVersion(ver)}
                        disabled={!ver.url}
                        className={`px-3 py-2 rounded bg-[#22262D] border text-left shrink-0 transition-colors disabled:opacity-40 ${
                          selectedScene.videoUrl === ver.url
                            ? 'border-[#F04B5B]'
                            : 'border-[#30353E] hover:border-[#A6ADB8]/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 text-[11px] font-mono text-[#F2F4F7]">
                          <span>
                            Take v{clipVersions.length - i} · {ver.durationSec}s
                          </span>
                          <span
                            className={`text-[9px] px-1 rounded ${
                              ver.generationKind === 'ai'
                                ? 'bg-[#35B779]/15 text-[#35B779]'
                                : 'bg-[#E7A33E]/15 text-[#E7A33E]'
                            }`}
                          >
                            {ver.generationKind === 'ai' ? 'AI' : 'Animatic'}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#A6ADB8] truncate max-w-[180px]">
                          {ver.model}
                        </div>
                        {ver.seed && (
                          <div className="text-[9px] font-mono text-[#A6ADB8]/80">
                            Seed {ver.seed} · {ver.fps ?? outputFps}fps
                          </div>
                        )}
                      </button>
                    ))}
                  </div>
                )}
              </section>
            </div>
          )}
        </main>

        {/* RIGHT VIDEO SETTINGS PANEL */}
        {rightOpen && selectedScene && (
          <>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setRightWidth((w) => Math.max(270, Math.min(440, w - dx)))}
            />
            <aside
              style={{ width: rightWidth }}
              className="shrink-0 bg-[#191C21] border-l border-[#30353E] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="h-10 shrink-0 px-3 border-b border-[#30353E] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A6ADB8]">
                  Motion &amp; Render Settings
                </span>
                <span className="text-[10px] font-mono text-[#A6ADB8]">
                  S{String(selectedScene.order).padStart(2, '0')}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-3.5 select-text">
                {/* Generation Mode */}
                <div className="space-y-1">
                  <label className="text-[11px] text-[#A6ADB8]">Generation Mode</label>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        { id: 'i2v', label: 'Image-to-Vid' },
                        { id: 'first-last', label: 'First + Last' },
                        { id: 't2v', label: 'Text-to-Vid' },
                      ] as { id: VideoMode; label: string }[]
                    ).map((m) => (
                      <button
                        key={m.id}
                        onClick={() => setGenMode(m.id)}
                        className={`h-7 rounded text-[10px] border ${
                          genMode === m.id
                            ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                            : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Video Model */}
                <div className="space-y-1">
                  <label className="text-[11px] text-[#A6ADB8]">Engine / Model</label>
                  <select
                    value={videoModel}
                    onChange={(e) => setVideoModel(e.target.value)}
                    className="w-full h-8 px-2 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                  >
                    {VIDEO_MODELS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Structured Motion Prompt Composer (Spec 9.4) */}
                <div className="pt-2 border-t border-[#30353E] space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wider text-[#A6ADB8]">
                    Motion Prompt Composer
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6ADB8]">Subject Action</label>
                    <textarea
                      value={subjectAction}
                      onChange={(e) => setSubjectAction(e.target.value)}
                      rows={2}
                      className="w-full p-2 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6ADB8]">Environment Motion</label>
                    <input
                      value={envMotion}
                      onChange={(e) => setEnvMotion(e.target.value)}
                      className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6ADB8]">Camera Movement</label>
                    <select
                      value={selectedScene.cameraMove}
                      onChange={(e) =>
                        updateScene(selectedScene.id, { cameraMove: e.target.value })
                      }
                      className="w-full h-8 px-2 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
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
                    <label className="text-[11px] text-[#A6ADB8]">What Must Stay Fixed</label>
                    <input
                      value={fixedElements}
                      onChange={(e) => setFixedElements(e.target.value)}
                      placeholder="Face identity, outfit, background..."
                      className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6ADB8]">Target End State</label>
                    <input
                      value={endState}
                      onChange={(e) => setEndState(e.target.value)}
                      placeholder="Where subject/camera settles at clip end..."
                      className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6ADB8]">Timing &amp; Pacing</label>
                    <input
                      value={timingNote}
                      onChange={(e) => setTimingNote(e.target.value)}
                      className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] text-[#F2F4F7]"
                    />
                  </div>
                </div>

                {/* Duration, FPS, Intensity, Seed */}
                <div className="pt-2 border-t border-[#30353E] space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A6ADB8]">Duration (s)</label>
                      <input
                        type="number"
                        min={1}
                        max={20}
                        value={selectedScene.durationSec}
                        onChange={(e) =>
                          updateScene(selectedScene.id, {
                            durationSec: Math.max(1, Number(e.target.value) || 4),
                          })
                        }
                        className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] font-mono text-[#F2F4F7]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A6ADB8]">FPS</label>
                      <select
                        value={outputFps}
                        onChange={(e) => setOutputFps(Number(e.target.value) as 24 | 30 | 60)}
                        className="w-full h-8 px-2 rounded bg-[#22262D] border border-[#30353E] text-[12px] font-mono text-[#F2F4F7]"
                      >
                        <option value={24}>24 fps</option>
                        <option value={30}>30 fps</option>
                        <option value={60}>60 fps</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A6ADB8]">Motion Intensity</label>
                    <div className="grid grid-cols-3 gap-1">
                      {(['low', 'balanced', 'high'] as MotionIntensity[]).map((lvl) => (
                        <button
                          key={lvl}
                          onClick={() => setMotionIntensity(lvl)}
                          className={`h-7 rounded text-[11px] capitalize border ${
                            motionIntensity === lvl
                              ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                              : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] text-[#A6ADB8]">Seed</label>
                      <button
                        onClick={() => setSeed(Math.floor(Math.random() * 900000) + 100000)}
                        className="text-[10px] text-[#69A9E8] hover:underline inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-2.5 h-2.5" />
                        Randomize
                      </button>
                    </div>
                    <input
                      type="number"
                      value={seed}
                      onChange={(e) => setSeed(Number(e.target.value) || 100000)}
                      className="w-full h-8 px-2.5 rounded bg-[#22262D] border border-[#30353E] text-[12px] font-mono text-[#F2F4F7]"
                    />
                  </div>
                </div>

                {/* Generate CTAs */}
                <div className="pt-2 border-t border-[#30353E] space-y-2">
                  <button
                    onClick={handleGenerateClip}
                    disabled={rendering}
                    className="w-full h-9 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] disabled:opacity-50 text-[12px] font-medium text-white inline-flex items-center justify-center gap-1.5"
                  >
                    {rendering ? (
                      <Loader2 className="w-4 h-4 animate-spin" />
                    ) : (
                      <Sparkles className="w-4 h-4" />
                    )}
                    <span>{rendering ? 'Rendering Motion Clip...' : 'Generate Motion Clip'}</span>
                  </button>
                  {rendering && (
                    <button
                      onClick={() => abortVideoRef.current?.abort()}
                      className="w-full h-7 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#E65A62]/50 text-[11px] text-[#E65A62] inline-flex items-center justify-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel Clip Generation</span>
                    </button>
                  )}
                  <button
                    onClick={handleGenerateMissingClips}
                    disabled={rendering}
                    className="w-full h-8 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] disabled:opacity-50 text-[12px] text-[#F2F4F7]"
                  >
                    Generate All Missing Clips
                  </button>
                </div>
              </div>
            </aside>
          </>
        )}
      </div>

      {/* CONTEXTUAL FOOTER: Ordered Clip Strip (Spec 9.5) */}
      <footer className="h-12 shrink-0 border-t border-[#30353E] bg-[#191C21] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto py-1 min-w-0">
          <span className="text-[11px] font-medium text-[#A6ADB8] shrink-0 mr-1">
            Clip Strip ({readyClips.length}/{project.scenes.length}):
          </span>
          {project.scenes.map((sc) => {
            const active = selectedScene?.id === sc.id;
            const ready = Boolean(sc.videoUrl);
            return (
              <button
                key={sc.id}
                onClick={() => setSelectedSceneId(sc.id)}
                className={`h-7 px-2 rounded text-[11px] font-mono border shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F2F4F7]'
                    : ready
                    ? 'border-[#35B779]/40 bg-[#35B779]/10 text-[#35B779]'
                    : 'border-[#30353E] bg-[#22262D] text-[#A6ADB8]'
                }`}
              >
                <span>S{String(sc.order).padStart(2, '0')}</span>
                <span className="text-[10px] opacity-80">{sc.durationSec}s</span>
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setShowEditHandoff(true)}
          className="h-7 px-3 rounded bg-[#F04B5B] hover:bg-[#DC3D4D] text-[12px] font-medium text-white shrink-0 inline-flex items-center gap-1.5"
        >
          <span>Open in Edit</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </footer>

      {selectedScene?.videoUrl && (
        <MediaLightboxModal
          open={lightboxOpen}
          onClose={() => setLightboxOpen(false)}
          title={`S${String(selectedScene.order).padStart(2, '0')} · ${selectedScene.title} (Video Clip)`}
          mediaType="video"
          mediaUrl={selectedScene.videoUrl}
          prompt={composedMotionPrompt}
          approved={selectedScene.approvalStatus === 'approved'}
          versions={clipVersions
            .filter((v) => Boolean(v.url))
            .map((v, i, arr) => ({
              id: v.id,
              label: `v${arr.length - i}`,
              url: v.url!,
              prompt: v.prompt,
              model: v.model,
            }))}
          onPromptChange={(next) => setSubjectAction(next)}
          onSelectVersion={(ver) => {
            const match = clipVersions.find((v) => v.id === ver.id);
            if (match) handleRestoreVideoVersion(match);
          }}
          onApprove={() => updateScene(selectedScene.id, { approvalStatus: 'approved' })}
          onReject={() => updateScene(selectedScene.id, { approvalStatus: 'draft' })}
          onRegenerate={async () => {
            await handleGenerateClip();
          }}
        />
      )}
    </div>
  );
}
