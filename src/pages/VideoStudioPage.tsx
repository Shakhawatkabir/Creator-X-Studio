import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Film,
  History,
  Image as ImageIcon,
  Link2,
  Loader2,
  Maximize,
  Maximize2,
  PanelLeft,
  PanelRight,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Repeat,
  Save,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  Video,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { ShotSyncBadge } from '../components/ui/ShotSyncBadge';
import {
  formatGenerationError,
  generateAIVideo,
  generateAIText,
  upscaleImageLocal,
  type FormattedGenerationError,
} from '../services/aiEngine';
import { GenerationErrorBanner } from '../components/ui/GenerationErrorBanner';
import {
  generateStageMusicTrack,
  generateStageSfxTrack,
  generateStageVoiceover,
} from '../services/stageAudioEngine';
import { runStudioAgent } from '../services/agentOrchestrator';
import { evaluateStageValidation } from '../services/approvalEngine';
import { validatePairedKeyframes } from '../services/promptInheritance';
import { persistImageSourceToVault, saveMediaBlob } from '../utils/mediaDb';
import { buildIndexedSceneMediaAsset } from '../utils/studioHelpers';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { QuickOptionSelect } from '../components/ui/QuickOptionSelect';
import { MediaLightboxModal } from '../components/ui/MediaLightboxModal';
import type { AudioClipItem, SceneItem, VideoVersionItem } from '../types/studio';

type SourceTab = 'scenes' | 'images' | 'clips' | 'queue';
type Stage05Section = 'video' | 'voiceover' | 'music' | 'sfx' | 'continuity';
type VideoMode = 'i2v' | 'first-last' | 't2v';
type MotionIntensity = 'low' | 'balanced' | 'high';

const VIDEO_MODELS = [
  'Wan 2.1 / 2.2 I2V (ComfyUI / HF)',
  'LTX-Video (ComfyUI / HF)',
  'Wan 2.1 First+Last Keyframe',
  'Offline Animatic Preview',
];

async function captureVideoFinalFrame(videoUrl: string): Promise<Blob | null> {
  if (typeof document === 'undefined' || !videoUrl) return null;
  return await new Promise<Blob | null>((resolve) => {
    const v = document.createElement('video');
    v.crossOrigin = 'anonymous';
    v.muted = true;
    v.playsInline = true;
    v.preload = 'auto';

    let settled = false;
    const finish = (blob: Blob | null) => {
      if (settled) return;
      settled = true;
      v.removeAttribute('src');
      v.load();
      resolve(blob);
    };

    const timer = window.setTimeout(() => finish(null), 5000);
    v.onerror = () => {
      window.clearTimeout(timer);
      finish(null);
    };
    v.onloadedmetadata = () => {
      const targetSec = Number.isFinite(v.duration) && v.duration > 0.08 ? v.duration - 0.04 : 0;
      v.currentTime = targetSec;
    };
    v.onseeked = () => {
      try {
        const w = v.videoWidth || 1280;
        const h = v.videoHeight || 720;
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          window.clearTimeout(timer);
          finish(null);
          return;
        }
        ctx.drawImage(v, 0, 0, w, h);
        canvas.toBlob(
          (blob) => {
            window.clearTimeout(timer);
            finish(blob);
          },
          'image/png'
        );
      } catch {
        window.clearTimeout(timer);
        finish(null);
      }
    };
    v.src = videoUrl;
  });
}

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
    localBridgeOnline,
    saveState,
    generationTasks,
    setSelectedSceneId,
    updateScene,
    addAudioClip,
    updateAudioClip,
    appendAudioClipVersion,
    addMediaAsset,
    appendSceneFrameVersion,
    appendSceneVideoVersion,
    addGenerationTask,
    updateGenerationTask,
    clearCompletedTasks,
    setOptionalAssetSkip,
    setStageApproval,
    handoffToPage,
  } = useStudioStore();

  const [leftOpen, setLeftOpen] = useState(false);
  const [rightOpen, setRightOpen] = useState(false);
  const [clipActionsMenuOpen, setClipActionsMenuOpen] = useState(false);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [videoTimeSec, setVideoTimeSec] = useState(0);
  const [videoDurationSec, setVideoDurationSec] = useState(0);
  const [aiMotionBusy, setAiMotionBusy] = useState(false);
  const playerContainerRef = useRef<HTMLDivElement | null>(null);
  const [leftWidth, setLeftWidth] = useState(260);
  const [rightWidth, setRightWidth] = useState(336);

  const [sourceTab, setSourceTab] = useState<SourceTab>('scenes');
  const [stageSection, setStageSection] = useState<Stage05Section>('video');
  const [approvedOnly, setApprovedOnly] = useState(false);

  // Audio Stage 05 Controls
  const [voVoice, setVoVoice] = useState('Narrator (Deep Cinema Baritone)');
  const [voLanguage, setVoLanguage] = useState('English / Bengali');
  const [voRate, setVoRate] = useState(1.0);
  const [voEmotion, setVoEmotion] = useState<'neutral' | 'intense' | 'calm' | 'urgent'>('intense');
  const [musicBpm, setMusicBpm] = useState(95);
  const [musicIntensity, setMusicIntensity] = useState<'low' | 'medium' | 'high'>('medium');
  const [musicDuration, setMusicDuration] = useState(10);
  const [sfxDuration, setSfxDuration] = useState(3);
  const [audioBusy, setAudioBusy] = useState<'vo' | 'music' | 'sfx' | null>(null);
  const [audioLightboxClip, setAudioLightboxClip] = useState<AudioClipItem | null>(null);
  const [continuityReportText, setContinuityReportText] = useState<string | null>(null);
  const [checkingContinuity, setCheckingContinuity] = useState(false);
  const [skipReasons, setSkipReasons] = useState({
    voiceover: project.optionalSkips?.voiceover?.reason || 'Visual-only / silent scene cut',
    music: project.optionalSkips?.music?.reason || 'Natural ambience only, no underscore',
    sfx: project.optionalSkips?.sfx?.reason || 'Clean dialogue mix without SFX layer',
  });
  const syncVoRef = useRef<HTMLAudioElement | null>(null);
  const syncMusRef = useRef<HTMLAudioElement | null>(null);
  const syncSfxRef = useRef<HTMLAudioElement | null>(null);

  // Player controls
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loopEnabled, setLoopEnabled] = useState(true);
  const [fitMode, setFitMode] = useState<'contain' | 'cover'>('contain');
  const [previewZoom, setPreviewZoom] = useState(1);
  const [generationError, setGenerationError] = useState<FormattedGenerationError | null>(null);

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
  const [upscalingVideo, setUpscalingVideo] = useState(false);
  const [savedGalleryVideoId, setSavedGalleryVideoId] = useState<string | null>(null);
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

  // Filter video models strictly by active configured providers
  const availableVideoModels = useMemo(() => {
    const hasLocalBridge =
      engineSettings.mode !== 'web-free' &&
      Boolean(engineSettings.comfyUiUrl.trim() || engineSettings.localBridgeUrl.trim());
    const hasHf = Boolean(engineSettings.huggingfaceToken.trim());
    const list: string[] = [];
    if (hasLocalBridge || hasHf) {
      list.push(
        'Wan 2.1 / 2.2 I2V (ComfyUI / HF)',
        'LTX-Video (ComfyUI / HF)',
        'Wan 2.1 First+Last Keyframe'
      );
    }
    list.push('Offline Animatic Preview');
    return list;
  }, [engineSettings.mode, engineSettings.comfyUiUrl, engineSettings.localBridgeUrl, engineSettings.huggingfaceToken]);

  useEffect(() => {
    if (!availableVideoModels.includes(videoModel)) {
      setVideoModel(availableVideoModels[0]);
    }
  }, [availableVideoModels, videoModel]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = playbackRate;
    }
  }, [playbackRate, selectedScene?.videoUrl]);

  const stepVideoFrame = (deltaFrames: number) => {
    const v = videoRef.current;
    if (!v) return;
    v.pause();
    setIsPlaying(false);
    const frameStep = 1 / Math.max(12, outputFps || 24);
    const nextTime = Math.max(0, Math.min(v.duration || 30, v.currentTime + deltaFrames * frameStep));
    v.currentTime = nextTime;
    setVideoTimeSec(nextTime);
  };

  const toggleFullscreenPlayer = () => {
    const container = playerContainerRef.current ?? videoRef.current;
    if (!container) return;
    if (document.fullscreenElement) {
      void document.exitFullscreen?.();
    } else {
      void container.requestFullscreen?.().catch(() => {});
    }
  };

  const renderClipForScene = async (
    sc: SceneItem,
    startOverride?: { mediaId?: string; url?: string }
  ) => {
    const controller = new AbortController();
    abortVideoRef.current = controller;

    const startMediaId = startOverride?.mediaId ?? (sc.startFrame.upscaledMediaId || sc.startFrame.mediaId);
    const startUrl = startOverride?.url ?? (sc.startFrame.upscaledUrl || sc.startFrame.imageUrl);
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
      setGenerationError(null);
      flash(
        videoRes.isAnimaticFallback
          ? `Rendered Animatic Preview for S${String(sc.order).padStart(2, '0')} (${outputFps}fps).`
          : `Generated AI Video Clip for S${String(sc.order).padStart(2, '0')} via ${videoRes.modelUsed}!`
      );
    } catch (err) {
      const isCancelled = (err as Error)?.name === 'AbortError';
      const formatted = isCancelled ? null : formatGenerationError(err);
      if (formatted) setGenerationError(formatted);
      updateScene(sc.id, { videoStatus: isCancelled ? 'idle' : 'error' });
      updateGenerationTask(taskId, {
        status: isCancelled ? 'cancelled' : 'failed',
        error: isCancelled
          ? 'Cancelled by user'
          : formatted?.message || 'Clip generation failed',
      });
      flash(isCancelled ? 'Video generation cancelled.' : formatted?.title || 'Video clip generation failed.');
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

  const handleExtendClip = async (extraSec: number) => {
    if (!selectedScene || rendering) return;
    const nextDuration = Math.min(30, Math.max(2, Math.round(selectedScene.durationSec + extraSec)));
    setRendering(true);
    setProgress(5);
    setRenderStageLabel(`Capturing final frame & extending +${extraSec}s (${nextDuration}s)...`);

    let continuationStart: { mediaId?: string; url?: string } | undefined;
    if (selectedScene.videoUrl) {
      const capturedBlob = await captureVideoFinalFrame(selectedScene.videoUrl);
      if (capturedBlob) {
        const savedFrame = await persistImageSourceToVault(
          capturedBlob,
          `scene-${selectedScene.order}-extend-anchor-${Date.now().toString(36)}.png`
        );
        continuationStart = { mediaId: savedFrame.mediaId, url: savedFrame.url };
        appendSceneFrameVersion(selectedScene.id, {
          slot: 'startFrame',
          url: savedFrame.url,
          mediaId: savedFrame.mediaId,
          prompt: `Extracted Final Frame anchor from S${String(selectedScene.order).padStart(2, '0')} video`,
          model: 'Canvas Final Frame Capture',
          seed,
          source: 'uploaded',
        });
      }
    }

    const extendedScene: SceneItem = {
      ...selectedScene,
      durationSec: nextDuration,
      trimEndSec: nextDuration,
    };
    updateScene(selectedScene.id, { durationSec: nextDuration, trimEndSec: nextDuration });
    await renderClipForScene(extendedScene, continuationStart);
    setRendering(false);
    setProgress(0);
    if (continuationStart) {
      flash(`Extended S${String(selectedScene.order).padStart(2, '0')} from captured final video frame (+${extraSec}s).`);
    }
  };

  const handleUpscaleVideoFramesAndRender = async () => {
    if (!selectedScene || rendering || upscalingVideo) return;
    setUpscalingVideo(true);
    setRendering(true);
    setProgress(10);
    setRenderStageLabel('Upscaling keyframes (4x) for HD video...');
    try {
      let nextStart = selectedScene.startFrame;
      let nextEnd = selectedScene.endFrame;
      if (selectedScene.startFrame.imageUrl && !selectedScene.startFrame.upscaledUrl) {
        const upA = await upscaleImageLocal(selectedScene.startFrame.imageUrl, engineSettings);
        const savedA = await persistImageSourceToVault(
          upA.upscaledUrl,
          `video-s${selectedScene.order}-start-4x.png`
        );
        nextStart = { ...selectedScene.startFrame, upscaledUrl: savedA.url, upscaledMediaId: savedA.mediaId };
      }
      if (selectedScene.endFrame.imageUrl && !selectedScene.endFrame.upscaledUrl) {
        const upB = await upscaleImageLocal(selectedScene.endFrame.imageUrl, engineSettings);
        const savedB = await persistImageSourceToVault(
          upB.upscaledUrl,
          `video-s${selectedScene.order}-end-4x.png`
        );
        nextEnd = { ...selectedScene.endFrame, upscaledUrl: savedB.url, upscaledMediaId: savedB.mediaId };
      }
      const nextScene: SceneItem = { ...selectedScene, startFrame: nextStart, endFrame: nextEnd };
      updateScene(selectedScene.id, { startFrame: nextStart, endFrame: nextEnd });
      setProgress(35);
      setRenderStageLabel('Rendering upscaled motion clip...');
      await renderClipForScene(nextScene);
    } catch (err) {
      flash(err instanceof Error ? err.message : 'Video upscale failed.');
    } finally {
      setUpscalingVideo(false);
      setRendering(false);
      setProgress(0);
    }
  };

  const handleSaveVideoToGallery = () => {
    if (!selectedScene?.videoUrl) return;
    addMediaAsset(
      buildIndexedSceneMediaAsset(project, selectedScene, {
        kind: 'video',
        url: selectedScene.videoUrl,
        mediaId: selectedScene.videoMediaId,
        frameType: 'video',
        upscaleStatus: selectedScene.startFrame.upscaledUrl ? '4x' : 'none',
        promptMetadata: composedMotionPrompt || selectedScene.visualPrompt || selectedScene.title,
      })
    );
    setSavedGalleryVideoId(selectedScene.id);
    window.setTimeout(() => setSavedGalleryVideoId((prev) => (prev === selectedScene.id ? null : prev)), 2500);
    flash(`Saved S${String(selectedScene.order).padStart(2, '0')} video to Media Gallery.`);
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

  const upsertStageAudioClip = (
    type: 'voiceover' | 'music' | 'sfx',
    sceneId: string | undefined,
    name: string,
    promptOrText: string,
    res: { audioUrl: string; mediaId: string; waveformPeaks: number[]; durationSec: number; modelUsed: string },
    extra: Partial<AudioClipItem> = {}
  ) => {
    const existing = project.audioClips.find(
      (a) => a.type === type && (sceneId ? a.sceneId === sceneId : !a.sceneId)
    );
    if (existing) {
      updateAudioClip(existing.id, {
        audioUrl: res.audioUrl,
        audioMediaId: res.mediaId,
        waveformPeaks: res.waveformPeaks,
        durationSec: res.durationSec,
        promptOrText,
        ...extra,
      });
      appendAudioClipVersion(existing.id, {
        url: res.audioUrl,
        mediaId: res.mediaId,
        promptOrText,
        model: res.modelUsed,
        durationSec: res.durationSec,
      });
    } else {
      addAudioClip({
        name,
        type,
        sceneId,
        promptOrText,
        audioUrl: res.audioUrl,
        audioMediaId: res.mediaId,
        waveformPeaks: res.waveformPeaks,
        startTimeSec: 0,
        durationSec: res.durationSec,
        volume: type === 'voiceover' ? 92 : type === 'music' ? 70 : 78,
        muted: false,
        solo: false,
        versions: [
          {
            id: `aver_${Date.now()}`,
            url: res.audioUrl,
            mediaId: res.mediaId,
            promptOrText,
            model: res.modelUsed,
            durationSec: res.durationSec,
            createdAt: new Date().toISOString(),
          },
        ],
        ...extra,
      });
    }
  };

  const handleGenerateSceneVoiceover = async () => {
    if (!selectedScene || audioBusy) return;
    const scriptText = (selectedScene.voiceoverText || selectedScene.dialogue || '').trim();
    if (!scriptText) {
      flash('Enter Voiceover or Dialogue text for this scene first.');
      return;
    }
    setAudioBusy('vo');
    const taskId = addGenerationTask({
      workspace: 'video',
      label: `VO S${String(selectedScene.order).padStart(2, '0')} · ${selectedScene.title}`,
      status: 'processing',
      model: localBridgeOnline ? 'Local TTS Bridge' : 'Offline Formant WAV',
      promptSnapshot: scriptText.slice(0, 120),
    });
    try {
      const res = await generateStageVoiceover({
        text: scriptText,
        voiceProfile: voVoice,
        languageAccent: voLanguage,
        speakingRate: voRate,
        emotion: voEmotion,
        targetDurationSec: selectedScene.durationSec,
        settings: engineSettings,
        bridgeOnline: localBridgeOnline,
      });
      upsertStageAudioClip(
        'voiceover',
        selectedScene.id,
        `VO S${String(selectedScene.order).padStart(2, '0')} · ${selectedScene.title}`,
        scriptText,
        res,
        { voiceProfile: voVoice, languageAccent: voLanguage, speakingRate: voRate, emotion: voEmotion }
      );
      updateGenerationTask(taskId, { status: 'completed', model: res.modelUsed });
      flash(`Generated Voiceover WAV (${res.durationSec}s via ${res.modelUsed}).`);
    } catch (err) {
      updateGenerationTask(taskId, {
        status: 'failed',
        error: err instanceof Error ? err.message : 'VO generation failed',
      });
      flash('Voiceover generation failed.');
    } finally {
      setAudioBusy(null);
    }
  };

  const handleGenerateSceneMusic = async () => {
    if (!selectedScene || audioBusy) return;
    const moodPrompt =
      selectedScene.musicMood?.trim() ||
      project.creativeBrief?.musicDirection ||
      `${project.genre} atmospheric score`;
    setAudioBusy('music');
    const taskId = addGenerationTask({
      workspace: 'video',
      label: `Music S${String(selectedScene.order).padStart(2, '0')} (${musicBpm} BPM)`,
      status: 'processing',
      model: 'Underscore Synth',
      promptSnapshot: moodPrompt.slice(0, 120),
    });
    try {
      const res = await generateStageMusicTrack({
        prompt: moodPrompt,
        bpm: musicBpm,
        durationSec: musicDuration,
        intensity: musicIntensity,
      });
      upsertStageAudioClip(
        'music',
        selectedScene.id,
        `Music S${String(selectedScene.order).padStart(2, '0')} · ${moodPrompt.slice(0, 28)}`,
        moodPrompt,
        res,
        { tempoBpm: musicBpm, emotion: musicIntensity }
      );
      updateGenerationTask(taskId, { status: 'completed', model: res.modelUsed });
      flash(`Generated ${musicDuration}s Music Underscore WAV (${musicBpm} BPM).`);
    } catch {
      updateGenerationTask(taskId, { status: 'failed', error: 'Music generation failed' });
      flash('Music generation failed.');
    } finally {
      setAudioBusy(null);
    }
  };

  const handleGenerateSceneSfx = async () => {
    if (!selectedScene || audioBusy) return;
    const cueText = selectedScene.sfxCues?.trim() || 'Atmospheric rain and subtle mechanical room tone';
    setAudioBusy('sfx');
    const taskId = addGenerationTask({
      workspace: 'video',
      label: `SFX S${String(selectedScene.order).padStart(2, '0')}`,
      status: 'processing',
      model: 'Procedural SFX',
      promptSnapshot: cueText.slice(0, 120),
    });
    try {
      const res = await generateStageSfxTrack({
        cue: cueText,
        durationSec: sfxDuration,
      });
      upsertStageAudioClip(
        'sfx',
        selectedScene.id,
        `SFX S${String(selectedScene.order).padStart(2, '0')} · ${cueText.slice(0, 28)}`,
        cueText,
        res
      );
      updateGenerationTask(taskId, { status: 'completed', model: res.modelUsed });
      flash(`Generated Sound Effect WAV (${res.durationSec}s via ${res.modelUsed}).`);
    } catch {
      updateGenerationTask(taskId, { status: 'failed', error: 'SFX generation failed' });
      flash('SFX generation failed.');
    } finally {
      setAudioBusy(null);
    }
  };

  const handleRunAvContinuityAudit = async () => {
    if (checkingContinuity) return;
    setCheckingContinuity(true);
    try {
      const res = await runStudioAgent({
        agentId: 'av-continuity-inspector',
        skill: 'audio-visual-sync',
        prompt: `Audit audio-visual continuity & pacing for ${project.title} (${project.scenes.length} scenes):\n${project.scenes
          .map(
            (s) =>
              `S${s.order} (${s.durationSec}s, transition=${s.transition}, video=${Boolean(s.videoUrl)}, VO="${s.voiceoverText.slice(0, 60)}", Music="${s.musicMood}", SFX="${s.sfxCues}")`
          )
          .join('\n')}`,
        settings: engineSettings,
      });
      setContinuityReportText(res.text);
    } catch {
      setContinuityReportText(
        `Local AV Sync Summary: ${readyClips.length}/${project.scenes.length} video clips ready; ${
          project.audioClips.filter((a) => Boolean(a.audioUrl)).length
        } audio track(s) rendered.`
      );
    } finally {
      setCheckingContinuity(false);
    }
  };

  const handlePlaySynchronizedAv = () => {
    const startEl = (el: HTMLAudioElement | null, delaySec = 0) => {
      if (!el) return;
      el.currentTime = 0;
      setTimeout(() => {
        el.play().catch(() => {});
      }, delaySec * 1000);
    };
    if (videoRef.current) {
      videoRef.current.currentTime = 0;
      videoRef.current.play().catch(() => {});
      setIsPlaying(true);
    }
    startEl(syncVoRef.current, 0.15);
    startEl(syncMusRef.current, 0);
    startEl(syncSfxRef.current, 0);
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
    <div className="flex flex-col h-full w-full bg-transparent text-[#F4F4F5] overflow-hidden select-none">
      {/* STUDIO HEADER — Matte Charcoal + Restrained Crimson */}
      <header className="min-h-[52px] py-2 shrink-0 border-b border-[#303036] bg-[#101012] px-4 flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={() => setLeftOpen((v) => !v)}
            title="Toggle Source Panel"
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
              05
            </span>
            <h1 className="text-[20px] leading-tight font-semibold tracking-tight text-[#F4F4F5] truncate">
              Video Studio — Motion &amp; Audio
            </h1>
            <span className="text-[#303036]">/</span>
            <span className="text-[12px] text-[#A1A1AA] truncate max-w-[160px]">
              {project.title}
            </span>
          </div>

          {/* Stage 05 Contextual Sections */}
          <div className="flex flex-wrap items-center gap-1 bg-[#09090B] border border-[#303036] rounded-[6px] p-1">
            {(
              [
                ['video', 'Video'],
                ['voiceover', 'Voiceover'],
                ['music', 'Music'],
                ['sfx', 'Sound Effects'],
                ['continuity', 'Continuity & Preview'],
              ] as [Stage05Section, string][]
            ).map(([id, label]) => (
              <button
                type="button"
                key={id}
                onClick={() => setStageSection(id)}
                className={`h-7 px-3 rounded-[5px] text-[11.5px] font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  stageSection === id
                    ? 'bg-[#F04B5B] text-white'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5]'
                }`}
              >
                {label}
              </button>
            ))}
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
            onClick={() => setShowEditHandoff((v) => !v)}
            className="h-8 px-3.5 rounded-[6px] bg-[#F04B5B] hover:bg-[#E63850] text-[12px] font-semibold text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <span>Send Approved Clips to Edit</span>
            <ArrowRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setRightOpen((v) => !v)}
            title="Toggle Video Settings"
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
              className="shrink-0 bg-[#1C1C1C] border-r border-[#292929] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="p-2.5 border-b border-[#292929] space-y-2">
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
                          ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                          : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                      }`}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                {(sourceTab === 'scenes' || sourceTab === 'images') && (
                  <label className="flex items-center justify-between text-[11px] text-[#A1A1AA] cursor-pointer px-1">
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
                            ? 'border-[#F04B5B] bg-[#222222]'
                            : 'border-[#292929] bg-[#1C1C1C] hover:bg-[#222222]/70'
                        }`}
                      >
                        <div className="w-12 h-7 rounded bg-[#121212] border border-[#292929] overflow-hidden shrink-0 flex items-center justify-center">
                          {sc.startFrame.imageUrl ? (
                            <img
                              src={sc.startFrame.imageUrl}
                              alt={sc.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Film className="w-3 h-3 text-[#A1A1AA]/40" />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between text-[10px] font-mono">
                            <span className="text-[#A1A1AA] inline-flex items-center gap-1">
                              S{String(sc.order).padStart(2, '0')} · {sc.durationSec}s
                              <ShotSyncBadge shot={sc} asClip compact />
                            </span>
                            <span
                              className={
                                sc.videoUrl ? 'text-[#34D399]' : 'text-[#A1A1AA]/70'
                              }
                            >
                              {sc.videoUrl ? 'Clip Ready' : 'No Clip'}
                            </span>
                          </div>
                          <p className="text-[12px] font-medium text-[#F4F4F5] truncate">
                            {sc.title}
                          </p>
                        </div>
                      </div>
                    );
                  })}

                {sourceTab === 'images' &&
                  (availableImages.length === 0 ? (
                    <p className="p-3 text-[11px] text-[#A1A1AA]">
                      No images available yet. Generate frames in Images studio first.
                    </p>
                  ) : (
                    availableImages.map((img) => (
                      <div
                        key={img.id}
                        className="p-2 rounded bg-[#222222] border border-[#292929] space-y-1.5"
                      >
                        <div className="aspect-video rounded bg-[#121212] overflow-hidden">
                          <img src={img.url} alt={img.label} className="w-full h-full object-cover" />
                        </div>
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="truncate font-medium">{img.label}</span>
                          <div className="flex items-center gap-1">
                            <button
                              onClick={() => handleAssignImageToSlot(img.url, 'startFrame', img.mediaId)}
                              className="px-1.5 py-0.5 rounded bg-[#1C1C1C] border border-[#292929] text-[10px] hover:border-[#F04B5B]"
                            >
                              Set First
                            </button>
                            <button
                              onClick={() => handleAssignImageToSlot(img.url, 'endFrame', img.mediaId)}
                              className="px-1.5 py-0.5 rounded bg-[#1C1C1C] border border-[#292929] text-[10px] hover:border-[#F04B5B]"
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
                    <p className="p-3 text-[11px] text-[#A1A1AA]">
                      No video clips rendered yet. Click &quot;Generate Motion Clip&quot; on the right.
                    </p>
                  ) : (
                    readyClips.map((sc) => (
                      <button
                        key={sc.id}
                        onClick={() => setSelectedSceneId(sc.id)}
                        className={`w-full text-left p-2.5 rounded border flex items-center justify-between ${
                          selectedScene?.id === sc.id
                            ? 'border-[#F04B5B] bg-[#222222]'
                            : 'border-[#292929] bg-[#1C1C1C]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="text-[12px] font-medium truncate">
                            S{String(sc.order).padStart(2, '0')} · {sc.title}
                          </div>
                          <div className="text-[10px] text-[#34D399] font-mono">
                            {sc.durationSec}s · {(sc.videoVersions ?? []).length || 1} take(s)
                          </div>
                        </div>
                        <Video className="w-4 h-4 text-[#34D399] shrink-0" />
                      </button>
                    ))
                  ))}

                {sourceTab === 'queue' && (
                  <div className="space-y-1.5">
                    {generationTasks.length === 0 ? (
                      <p className="p-3 text-[11px] text-[#A1A1AA]">No generation tasks yet.</p>
                    ) : (
                      <>
                        <div className="flex justify-end px-1">
                          <button
                            onClick={clearCompletedTasks}
                            className="text-[10px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1"
                          >
                            <Trash2 className="w-3 h-3" /> Clear Finished
                          </button>
                        </div>
                        {generationTasks.map((t) => (
                          <div
                            key={t.id}
                            className="p-2 rounded bg-[#222222] border border-[#292929] space-y-1"
                          >
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-medium truncate">{t.label}</span>
                              <span
                                className={`text-[10px] capitalize ${
                                  t.status === 'completed'
                                    ? 'text-[#34D399]'
                                    : t.status === 'failed'
                                    ? 'text-[#F87171]'
                                    : 'text-[#FCA5A5]'
                                }`}
                              >
                                {t.status}
                              </span>
                            </div>
                            <div className="text-[10px] text-[#A1A1AA] truncate">{t.model}</div>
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

        {/* CENTER STAGE 05 WORKSPACE */}
        <main className="flex-1 flex flex-col min-w-0 min-h-0 bg-[#0D0D10] overflow-y-auto p-4 gap-3.5">
          {/* Mockup #4 VIDEO Studio Sub-Header */}
          <div className="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-white/[0.06]">
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                <span className="text-[#F04B5B] font-semibold">VIDEO</span>
                <span>Motion Generation Studio</span>
              </div>
              <div className="text-[14px] font-semibold text-white truncate">
                Video Studio — Motion Generation &amp; Extension{' '}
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
                onClick={() => void handleGenerateClip()}
                disabled={!selectedScene || rendering}
                className="h-7 px-2.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Plus className="w-3 h-3" />
                <span>Generate Motion</span>
              </button>
              <button
                type="button"
                onClick={() => void handleExtendClip(4)}
                disabled={!selectedScene || rendering}
                className="h-7 px-2.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <RefreshCw className="w-3 h-3 text-cyan-300" />
                <span>Extend Clip +4s</span>
              </button>
              <button
                type="button"
                onClick={() => void handleUpscaleVideoFramesAndRender()}
                disabled={!selectedScene || rendering || upscalingVideo || !selectedScene?.startFrame.imageUrl}
                className="h-7 px-2.5 rounded-lg bg-[#18181D] hover:bg-[#222229] border border-[#2E2E36] text-[11px] font-medium text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Sparkles className="w-3 h-3 text-amber-300" />
                <span>Upscale 4K</span>
              </button>
              <button
                type="button"
                onClick={() => setShowEditHandoff((v) => !v)}
                className="h-7 px-3 rounded-lg bg-[#18181D] hover:bg-[#F04B5B] border border-[#2E2E36] hover:border-[#F04B5B] text-[11px] font-medium text-white inline-flex items-center gap-1 cursor-pointer transition-colors"
              >
                <span>Send to Edit Timeline</span>
                <ArrowRight className="w-3 h-3" />
              </button>
            </div>
          </div>

          {selectedScene && stageSection === 'video' && (
            <div className="max-w-6xl w-full mx-auto px-3 py-1.5 rounded-lg bg-[#131317] border border-[#27272E] flex flex-wrap items-center justify-between gap-2 text-[10.5px] font-mono text-zinc-300">
              <span>
                Shot {String(selectedScene.order).padStart(2, '0')}: {selectedScene.title}{' '}
                <span className="text-zinc-500">//</span> Target Duration: {selectedScene.durationSec}s ({Math.round(selectedScene.durationSec * outputFps)} Frames){' '}
                <span className="text-zinc-500">//</span> {outputFps} FPS{' '}
                <span className="text-zinc-500">//</span> Motion Style: {motionIntensity}{' '}
                <span className="text-zinc-500">//</span> Camera: {selectedScene.cameraMove}
              </span>
              <span className={selectedScene.videoUrl ? 'text-emerald-400' : 'text-zinc-500'}>
                {selectedScene.videoUrl ? 'Clip Ready' : 'Awaiting Render'}
              </span>
            </div>
          )}
          {generationError && (
            <GenerationErrorBanner
              error={generationError}
              onRetry={() => {
                setGenerationError(null);
                void handleGenerateClip();
              }}
              onDismiss={() => setGenerationError(null)}
            />
          )}
          {/* Responsive Section Tabs for compact viewports */}
          <div className="xl:hidden flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                ['video', 'Video'],
                ['voiceover', 'Voiceover'],
                ['music', 'Music'],
                ['sfx', 'Sound Effects'],
                ['continuity', 'Continuity & Preview'],
              ] as [Stage05Section, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setStageSection(id)}
                className={`h-7 px-3 rounded-full text-[11px] border shrink-0 ${
                  stageSection === id
                    ? 'border-[#F04B5B] bg-[#F04B5B]/20 text-white'
                    : 'border-[#292929] bg-[#1C1C1C] text-[#A1A1AA]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {!selectedScene ? (
            <div className="flex-1 flex items-center justify-center text-[#A1A1AA] text-[13px]">
              No scene selected.
            </div>
          ) : stageSection === 'voiceover' ? (
            <div className="max-w-4xl w-full mx-auto space-y-4 select-text">
              {(() => {
                const voClips = project.audioClips.filter((a) => a.type === 'voiceover');
                const sceneVoClip = voClips.find((a) => a.sceneId === selectedScene.id) ?? voClips[0];
                const voSkipped = Boolean(project.optionalSkips?.voiceover?.skipped);
                return (
                  <section className="p-4 rounded bg-[#1C1C1C] border border-[#292929] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#292929] pb-3">
                      <div>
                        <h2 className="text-sm font-semibold text-white">
                          Voiceover Synthesis · S{String(selectedScene.order).padStart(2, '0')} ({selectedScene.title})
                        </h2>
                        <p className="text-[11px] text-[#A1A1AA]">
                          Renders playable 16-bit PCM WAV voiceover via Local TTS Bridge (or offline cadence formant guide).
                        </p>
                      </div>
                      <button
                        onClick={() =>
                          setOptionalAssetSkip('voiceover', !voSkipped, skipReasons.voiceover)
                        }
                        className={`h-7 px-3 rounded-full text-[11px] border cursor-pointer ${
                          voSkipped
                            ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                            : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                        }`}
                      >
                        {voSkipped ? 'Voiceover Marked Not Required ✓' : 'Mark Not Required'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
                      <label className="space-y-1 text-[11px] text-[#A1A1AA]">
                        <span>Voice Profile</span>
                        <select
                          value={voVoice}
                          onChange={(e) => setVoVoice(e.target.value)}
                          className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-white"
                        >
                          <option value="Narrator (Deep Cinema Baritone)">Narrator Baritone</option>
                          <option value="Female Lead (Warm Soprano)">Female Lead Warm</option>
                          {project.characters.map((c) => (
                            <option key={c.id} value={`${c.name} (${c.voiceStyle || 'Default'})`}>
                              {c.name}: {c.voiceStyle || 'Character'}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="space-y-1 text-[11px] text-[#A1A1AA]">
                        <span>Language / Accent</span>
                        <input
                          value={voLanguage}
                          onChange={(e) => setVoLanguage(e.target.value)}
                          className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-white"
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-[#A1A1AA]">
                        <span>Speaking Speed ({voRate}x)</span>
                        <input
                          type="range"
                          min={0.75}
                          max={1.35}
                          step={0.05}
                          value={voRate}
                          onChange={(e) => setVoRate(Number(e.target.value))}
                          className="w-full accent-[#F04B5B] mt-2"
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-[#A1A1AA]">
                        <span>Emotional Delivery</span>
                        <select
                          value={voEmotion}
                          onChange={(e) => setVoEmotion(e.target.value as typeof voEmotion)}
                          className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-white"
                        >
                          <option value="neutral">Neutral / Documentary</option>
                          <option value="intense">Intense / Noir</option>
                          <option value="calm">Calm / Reflective</option>
                          <option value="urgent">Urgent / Action</option>
                        </select>
                      </label>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A1A1AA]">Scene Narration / Dialogue Script</label>
                      <textarea
                        value={selectedScene.voiceoverText || selectedScene.dialogue}
                        onChange={(e) =>
                          updateScene(selectedScene.id, { voiceoverText: e.target.value })
                        }
                        rows={3}
                        placeholder="Write spoken dialogue or narrator VO for this shot..."
                        className="w-full p-2.5 rounded bg-[#222222] border border-[#292929] text-xs text-white"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        value={skipReasons.voiceover}
                        onChange={(e) => setSkipReasons((r) => ({ ...r, voiceover: e.target.value }))}
                        placeholder="Optional skip reason (if not required)..."
                        className="flex-1 min-w-[200px] h-8 px-2.5 rounded bg-[#171717] border border-[#292929] text-[11px] text-white/80"
                      />
                      <button
                        onClick={() => void handleGenerateSceneVoiceover()}
                        disabled={audioBusy !== null}
                        className="h-8 px-4 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {audioBusy === 'vo' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        <span>{audioBusy === 'vo' ? 'Synthesizing VO...' : 'Generate Scene Voiceover WAV'}</span>
                      </button>
                    </div>

                    {sceneVoClip?.audioUrl && (
                      <div className="p-3 rounded bg-[#171717] border border-[#292929] space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-emerald-300">{sceneVoClip.name}</span>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => setAudioLightboxClip(sceneVoClip)}
                              className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-[11px] text-white cursor-pointer"
                            >
                              Inspect Waveform &amp; Versions ({sceneVoClip.versions?.length ?? 1})
                            </button>
                            <a
                              href={sceneVoClip.audioUrl}
                              download={`${sceneVoClip.name.replace(/\s+/g, '_')}.wav`}
                              className="px-2.5 py-1 rounded bg-[#222222] text-[11px] text-white/80"
                            >
                              Download WAV
                            </a>
                          </div>
                        </div>
                        <audio src={sceneVoClip.audioUrl} controls className="w-full" />
                      </div>
                    )}
                  </section>
                );
              })()}
            </div>
          ) : stageSection === 'music' ? (
            <div className="max-w-4xl w-full mx-auto space-y-4 select-text">
              {(() => {
                const musClips = project.audioClips.filter((a) => a.type === 'music');
                const sceneMusClip = musClips.find((a) => a.sceneId === selectedScene.id) ?? musClips[0];
                const musSkipped = Boolean(project.optionalSkips?.music?.skipped);
                return (
                  <section className="p-4 rounded bg-[#1C1C1C] border border-[#292929] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#292929] pb-3">
                      <div>
                        <h2 className="text-sm font-semibold text-white">
                          Cinematic Music Generation · S{String(selectedScene.order).padStart(2, '0')}
                        </h2>
                        <p className="text-[11px] text-[#A1A1AA]">
                          Synthesizes multi-layered ambient score WAV matched to BPM, intensity, and scene duration.
                        </p>
                      </div>
                      <button
                        onClick={() => setOptionalAssetSkip('music', !musSkipped, skipReasons.music)}
                        className={`h-7 px-3 rounded-full text-[11px] border cursor-pointer ${
                          musSkipped
                            ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                            : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                        }`}
                      >
                        {musSkipped ? 'Music Marked Not Required ✓' : 'Mark Not Required'}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                      <label className="space-y-1 text-[11px] text-[#A1A1AA]">
                        <span>Tempo ({musicBpm} BPM)</span>
                        <input
                          type="range"
                          min={60}
                          max={165}
                          value={musicBpm}
                          onChange={(e) => setMusicBpm(Number(e.target.value))}
                          className="w-full accent-[#F04B5B] mt-2"
                        />
                      </label>
                      <label className="space-y-1 text-[11px] text-[#A1A1AA]">
                        <span>Emotional Intensity</span>
                        <select
                          value={musicIntensity}
                          onChange={(e) => setMusicIntensity(e.target.value as typeof musicIntensity)}
                          className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-white"
                        >
                          <option value="low">Low (Sparse Ambient Pad)</option>
                          <option value="medium">Medium (Cinematic Pulse)</option>
                          <option value="high">High (Driving Percussion + Sub)</option>
                        </select>
                      </label>
                      <label className="space-y-1 text-[11px] text-[#A1A1AA]">
                        <span>Duration ({musicDuration}s)</span>
                        <input
                          type="number"
                          min={3}
                          max={30}
                          value={musicDuration}
                          onChange={(e) => setMusicDuration(Math.max(3, Math.min(30, Number(e.target.value) || 10)))}
                          className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-white font-mono"
                        />
                      </label>
                    </div>

                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A1A1AA]">Music Direction &amp; Mood</label>
                      <input
                        value={selectedScene.musicMood}
                        onChange={(e) => updateScene(selectedScene.id, { musicMood: e.target.value })}
                        placeholder="e.g. Dark cyberpunk noir synth pad, rising tension..."
                        className="w-full h-9 px-3 rounded bg-[#222222] border border-[#292929] text-xs text-white"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        value={skipReasons.music}
                        onChange={(e) => setSkipReasons((r) => ({ ...r, music: e.target.value }))}
                        placeholder="Optional skip reason..."
                        className="flex-1 min-w-[200px] h-8 px-2.5 rounded bg-[#171717] border border-[#292929] text-[11px] text-white/80"
                      />
                      <button
                        onClick={() => void handleGenerateSceneMusic()}
                        disabled={audioBusy !== null}
                        className="h-8 px-4 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {audioBusy === 'music' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        <span>{audioBusy === 'music' ? 'Composing WAV...' : 'Generate Music Underscore WAV'}</span>
                      </button>
                    </div>

                    {sceneMusClip?.audioUrl && (
                      <div className="p-3 rounded bg-[#171717] border border-[#292929] space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-emerald-300">{sceneMusClip.name}</span>
                          <button
                            onClick={() => setAudioLightboxClip(sceneMusClip)}
                            className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-[11px] text-white cursor-pointer"
                          >
                            Waveform &amp; Versions ({sceneMusClip.versions?.length ?? 1})
                          </button>
                        </div>
                        <audio src={sceneMusClip.audioUrl} controls className="w-full" />
                      </div>
                    )}
                  </section>
                );
              })()}
            </div>
          ) : stageSection === 'sfx' ? (
            <div className="max-w-4xl w-full mx-auto space-y-4 select-text">
              {(() => {
                const sfxClips = project.audioClips.filter((a) => a.type === 'sfx');
                const sceneSfxClip = sfxClips.find((a) => a.sceneId === selectedScene.id) ?? sfxClips[0];
                const sfxSkipped = Boolean(project.optionalSkips?.sfx?.skipped);
                return (
                  <section className="p-4 rounded bg-[#1C1C1C] border border-[#292929] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#292929] pb-3">
                      <div>
                        <h2 className="text-sm font-semibold text-white">
                          Sound Effects &amp; Foley · S{String(selectedScene.order).padStart(2, '0')}
                        </h2>
                        <p className="text-[11px] text-[#A1A1AA]">
                          Synthesizes environmental ambience, impacts, transitions, and foley WAV tracks.
                        </p>
                      </div>
                      <button
                        onClick={() => setOptionalAssetSkip('sfx', !sfxSkipped, skipReasons.sfx)}
                        className={`h-7 px-3 rounded-full text-[11px] border cursor-pointer ${
                          sfxSkipped
                            ? 'border-amber-400/40 bg-amber-500/15 text-amber-200'
                            : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                        }`}
                      >
                        {sfxSkipped ? 'SFX Marked Not Required ✓' : 'Mark Not Required'}
                      </button>
                    </div>

                    <div className="flex flex-wrap gap-1.5">
                      {[
                        'Heavy monsoon rain & thunder ambience',
                        'Sub-bass cinematic boom impact',
                        'Fast transition whoosh sweep',
                        'Crisp mechanical click & digital boot chime',
                        'Low sci-fi rooftop drone hum',
                      ].map((preset) => (
                        <button
                          key={preset}
                          onClick={() => updateScene(selectedScene.id, { sfxCues: preset })}
                          className="h-7 px-2.5 rounded-full bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#A1A1AA] hover:text-white cursor-pointer"
                        >
                          {preset}
                        </button>
                      ))}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-[1fr_140px] gap-2.5">
                      <input
                        value={selectedScene.sfxCues}
                        onChange={(e) => updateScene(selectedScene.id, { sfxCues: e.target.value })}
                        placeholder="Describe environmental, foley, impact, or transition SFX..."
                        className="h-9 px-3 rounded bg-[#222222] border border-[#292929] text-xs text-white"
                      />
                      <input
                        type="number"
                        min={1}
                        max={12}
                        value={sfxDuration}
                        onChange={(e) => setSfxDuration(Math.max(1, Math.min(12, Number(e.target.value) || 3)))}
                        className="h-9 px-2.5 rounded bg-[#222222] border border-[#292929] text-xs font-mono text-white"
                        title="SFX Duration (s)"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <input
                        value={skipReasons.sfx}
                        onChange={(e) => setSkipReasons((r) => ({ ...r, sfx: e.target.value }))}
                        placeholder="Optional skip reason..."
                        className="flex-1 min-w-[200px] h-8 px-2.5 rounded bg-[#171717] border border-[#292929] text-[11px] text-white/80"
                      />
                      <button
                        onClick={() => void handleGenerateSceneSfx()}
                        disabled={audioBusy !== null}
                        className="h-8 px-4 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-white text-xs font-medium inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                      >
                        {audioBusy === 'sfx' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        <span>{audioBusy === 'sfx' ? 'Synthesizing SFX...' : 'Generate Scene SFX WAV'}</span>
                      </button>
                    </div>

                    {sceneSfxClip?.audioUrl && (
                      <div className="p-3 rounded bg-[#171717] border border-[#292929] space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="font-medium text-emerald-300">{sceneSfxClip.name}</span>
                          <button
                            onClick={() => setAudioLightboxClip(sceneSfxClip)}
                            className="px-2.5 py-1 rounded bg-white/10 hover:bg-white/15 text-[11px] text-white cursor-pointer"
                          >
                            Waveform &amp; Versions ({sceneSfxClip.versions?.length ?? 1})
                          </button>
                        </div>
                        <audio src={sceneSfxClip.audioUrl} controls className="w-full" />
                      </div>
                    )}
                  </section>
                );
              })()}
            </div>
          ) : stageSection === 'continuity' ? (
            <div className="max-w-4xl w-full mx-auto space-y-4 select-text">
              {(() => {
                const voClip = project.audioClips.find((a) => a.type === 'voiceover' && a.sceneId === selectedScene.id)
                  ?? project.audioClips.find((a) => a.type === 'voiceover');
                const musClip = project.audioClips.find((a) => a.type === 'music' && a.sceneId === selectedScene.id)
                  ?? project.audioClips.find((a) => a.type === 'music');
                const sfxClip = project.audioClips.find((a) => a.type === 'sfx' && a.sceneId === selectedScene.id)
                  ?? project.audioClips.find((a) => a.type === 'sfx');
                const stageReport = evaluateStageValidation(project, 'video', generationTasks);
                return (
                  <section className="p-4 rounded bg-[#1C1C1C] border border-[#292929] space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#292929] pb-3">
                      <div>
                        <h2 className="text-sm font-semibold text-white">
                          Audio-Visual Continuity &amp; Synchronized Production Preview
                        </h2>
                        <p className="text-[11px] text-[#A1A1AA]">
                          Plays scene video locked to Voiceover, Music, and SFX + verifies Stage 05 readiness before Edit.
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={handlePlaySynchronizedAv}
                          disabled={!selectedScene.videoUrl}
                          className="h-8 px-3.5 rounded bg-white text-black font-semibold text-xs inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Play Synchronized AV</span>
                        </button>
                        <button
                          onClick={() => void handleRunAvContinuityAudit()}
                          disabled={checkingContinuity}
                          className="h-8 px-3 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-xs text-white inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          {checkingContinuity && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                          <span>Run AV Continuity Inspector</span>
                        </button>
                      </div>
                    </div>

                    {selectedScene.videoUrl && (
                      <div className="aspect-video rounded bg-black overflow-hidden border border-[#292929]">
                        <video ref={videoRef} src={selectedScene.videoUrl} controls playsInline className="w-full h-full object-contain" />
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5 text-[11px]">
                      <div className="p-2.5 rounded bg-[#171717] border border-[#292929] space-y-1.5">
                        <div className="font-semibold text-white">Voiceover Track</div>
                        {voClip?.audioUrl ? (
                          <audio ref={syncVoRef} src={voClip.audioUrl} controls className="w-full h-8" />
                        ) : (
                          <span className="text-amber-300">
                            {project.optionalSkips?.voiceover?.skipped ? 'Marked Optional ✓' : 'Not generated yet'}
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 rounded bg-[#171717] border border-[#292929] space-y-1.5">
                        <div className="font-semibold text-white">Music Underscore</div>
                        {musClip?.audioUrl ? (
                          <audio ref={syncMusRef} src={musClip.audioUrl} controls className="w-full h-8" />
                        ) : (
                          <span className="text-amber-300">
                            {project.optionalSkips?.music?.skipped ? 'Marked Optional ✓' : 'Not generated yet'}
                          </span>
                        )}
                      </div>
                      <div className="p-2.5 rounded bg-[#171717] border border-[#292929] space-y-1.5">
                        <div className="font-semibold text-white">Sound Effects</div>
                        {sfxClip?.audioUrl ? (
                          <audio ref={syncSfxRef} src={sfxClip.audioUrl} controls className="w-full h-8" />
                        ) : (
                          <span className="text-amber-300">
                            {project.optionalSkips?.sfx?.skipped ? 'Marked Optional ✓' : 'Not generated yet'}
                          </span>
                        )}
                      </div>
                    </div>

                    {continuityReportText && (
                      <div className="p-3 rounded bg-[#171717] border border-emerald-500/35 text-xs text-emerald-100 whitespace-pre-wrap">
                        {continuityReportText}
                      </div>
                    )}

                    <div className="p-3 rounded bg-[#171717] border border-[#292929] flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs text-[#A1A1AA]">
                        Stage 05 Validation Score: <strong className="text-white">{stageReport.score}%</strong> ·{' '}
                        {stageReport.blockers.length} critical blocker(s)
                      </span>
                      <button
                        onClick={() => {
                          if (stageReport.signal === 'RED') {
                            flash(`Blocked: ${stageReport.blockers[0]?.title}`);
                            return;
                          }
                          setStageApproval('video', true, 'Stage 05 Video & Sound approved for Post-Production');
                          handoffToPage('edit', 'Stage 05 approved — unlocked Edit & Post-Production workspaces');
                        }}
                        className="h-8 px-4 rounded-full bg-[#34D399] hover:bg-[#28BD4D] text-black font-semibold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Approve Stage 05 &amp; Unlock Post-Production</span>
                      </button>
                    </div>
                  </section>
                );
              })()}
            </div>
          ) : (
            <div className="max-w-5xl w-full mx-auto space-y-4">
              {/* Send to Edit Handoff Preview Bar (Guide Section 8.8) */}
              {showEditHandoff && (
                <div className="p-3 rounded bg-[#1C1C1C] border border-[#F04B5B]/50 flex flex-wrap items-center justify-between gap-3 text-[12px]">
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[#F4F4F5]">
                      Edit Handoff Package Preview (Non-Destructive)
                    </div>
                    <div className="text-[11px] text-[#A1A1AA]">
                      {readyClips.length}/{project.scenes.length} rendered clips ({totalReadyDuration}s ready) ·{' '}
                      {project.aspectRatio} · {outputFps}fps — Video originals remain untouched.
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => setShowEditHandoff(false)}
                      className="h-7 px-2.5 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5]"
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
                      className="h-7 px-3 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[11px] font-medium text-white inline-flex items-center gap-1"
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
                    className="h-6 px-2.5 rounded bg-[#222222] border border-[#292929] text-[#F4F4F5] shrink-0 disabled:opacity-40"
                  >
                    Re-render Clip
                  </button>
                </div>
              )}

              {/* Ordered First Frame -> Last Frame Keyframe Bar (Spec 9.3 & Rule 9.6 #21) */}
              <section className="p-3 rounded bg-[#1C1C1C] border border-[#292929] space-y-2.5">
                {(() => {
                  const kfGate = validatePairedKeyframes(selectedScene);
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                          Keyframe Continuity · S{String(selectedScene.order).padStart(2, '0')}
                        </span>
                        <span
                          className={`text-[10px] font-mono px-2 py-0.5 rounded border inline-flex items-center gap-1 ${
                            kfGate.readyForVideo
                              ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                              : 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          }`}
                          title={kfGate.warnings.join(' | ') || 'First + Last Keyframes paired & verified'}
                        >
                          {kfGate.readyForVideo ? (
                            <ShieldCheck className="w-3 h-3" />
                          ) : (
                            <AlertTriangle className="w-3 h-3" />
                          )}
                          <span>
                            {kfGate.readyForVideo
                              ? `Paired Gate Ready · ${kfGate.checklist.filter((c) => c.passed).length}/${kfGate.checklist.length} checks`
                              : `Gate Warning · ${kfGate.checklist.filter((c) => c.passed).length}/${kfGate.checklist.length} checks`}
                          </span>
                        </span>
                      </div>
                      <button
                        onClick={handleUsePreviousLastFrame}
                        disabled={!prevCarryFrameUrl}
                        title={
                          prevCarryFrameUrl
                            ? `Copy S${prevScene?.order} last frame into this shot's First Frame`
                            : 'Previous shot has no frame to carry over'
                        }
                        className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1.5 disabled:opacity-40"
                      >
                        <Link2 className="w-3.5 h-3.5 text-[#FCA5A5]" />
                        <span>Use Previous Shot&apos;s Last Frame as First Frame</span>
                      </button>
                    </div>
                  );
                })()}

                <div className="grid grid-cols-1 sm:grid-cols-[1fr_auto_1fr] items-center gap-3">
                  {/* First Frame */}
                  <div className="p-2 rounded bg-[#222222] border border-[#292929] flex items-center gap-3">
                    <div className="w-24 aspect-video rounded bg-[#121212] border border-[#292929] overflow-hidden shrink-0 flex items-center justify-center">
                      {selectedScene.startFrame.imageUrl ? (
                        <img
                          src={selectedScene.startFrame.upscaledUrl || selectedScene.startFrame.imageUrl}
                          alt="First Frame"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-[#A1A1AA]/40" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[#F4F4F5]">First Frame</div>
                      <div className="text-[10px] text-[#A1A1AA]">Opening anchor frame (Start A)</div>
                    </div>
                  </div>

                  <ArrowRight className="w-4 h-4 text-[#A1A1AA] mx-auto hidden sm:block" />

                  {/* Last Frame — Explicitly labeled "Target frame guidance" */}
                  <div className="p-2 rounded bg-[#222222] border border-[#292929] flex items-center gap-3">
                    <div className="w-24 aspect-video rounded bg-[#121212] border border-[#292929] overflow-hidden shrink-0 flex items-center justify-center">
                      {selectedScene.endFrame.imageUrl ? (
                        <img
                          src={selectedScene.endFrame.upscaledUrl || selectedScene.endFrame.imageUrl}
                          alt="Last Frame"
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <ImageIcon className="w-4 h-4 text-[#A1A1AA]/40" />
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="text-[12px] font-medium text-[#F4F4F5]">Last Frame</div>
                      <div className="text-[10px] text-[#FCA5A5]">Target frame guidance</div>
                    </div>
                  </div>
                </div>

                {/* Inline Video / Motion Prompt Editor synced with Video Generation */}
                <div className="pt-2 border-t border-[#292929] flex flex-wrap items-center gap-2">
                  <input
                    value={subjectAction}
                    onChange={(e) => setSubjectAction(e.target.value)}
                    placeholder="Edit motion action / transition from First Frame to Last Frame..."
                    className="flex-1 min-w-[220px] h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                  />
                  <span className="text-[10.5px] font-mono text-[#A1A1AA]">
                    {selectedScene.durationSec}s · {outputFps}fps · {selectedScene.shotType || 'Wide Shot'} · {selectedScene.cameraAngle || 'Eye-Level'}
                  </span>
                </div>
              </section>

              {/* Video Preview Player */}
              <section
                ref={playerContainerRef}
                className="rounded bg-[#1C1C1C] border border-[#292929] overflow-hidden"
              >
                <div className="aspect-video bg-[#121212] relative flex items-center justify-center overflow-hidden">
                  {selectedScene.videoUrl ? (
                    <video
                      ref={videoRef}
                      src={selectedScene.videoUrl}
                      loop={loopEnabled}
                      playsInline
                      onDoubleClick={() => setLightboxOpen(true)}
                      onLoadedMetadata={(e) => {
                        setVideoDurationSec(e.currentTarget.duration || 0);
                        e.currentTarget.playbackRate = playbackRate;
                      }}
                      onTimeUpdate={(e) => setVideoTimeSec(e.currentTarget.currentTime || 0)}
                      onPlay={() => setIsPlaying(true)}
                      onPause={() => setIsPlaying(false)}
                      style={{ transform: `scale(${previewZoom})` }}
                      className={`w-full h-full transition-transform duration-150 cursor-zoom-in ${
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
                      <div className="absolute inset-0 flex flex-col items-center justify-center bg-[#121212]/45 gap-2">
                        <span className="text-[12px] px-3 py-1 rounded bg-[#1C1C1C] border border-[#292929] text-[#F4F4F5]">
                          Keyframe Ready — Click Generate Motion Clip
                        </span>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center space-y-2 text-[#A1A1AA]">
                      <Video className="w-9 h-9 mx-auto opacity-40" />
                      <p className="text-[13px]">No video clip generated for this shot yet</p>
                    </div>
                  )}

                  {rendering && (
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded bg-[#1C1C1C]/95 border border-[#292929] text-[11px] font-mono text-[#F4F4F5] flex items-center gap-2">
                      <Loader2 className="w-3.5 h-3.5 animate-spin text-[#F04B5B]" />
                      <span>{renderStageLabel} {Math.round(progress)}%</span>
                    </div>
                  )}

                  {selectedScene.videoUrl && (
                    <span
                      className={`absolute top-2.5 left-2.5 text-[10px] font-medium px-2 py-0.5 rounded border ${
                        selectedScene.videoGenerationKind === 'ai'
                          ? 'bg-[#34D399]/15 border-[#34D399]/40 text-[#34D399]'
                          : 'bg-[#E7A33E]/15 border-[#E7A33E]/40 text-[#E7A33E]'
                      }`}
                    >
                      {selectedScene.videoGenerationKind === 'ai'
                        ? 'AI Generated'
                        : 'Animatic Preview'}
                    </span>
                  )}

                  <span className="absolute top-2.5 right-2.5 text-[10px] font-mono px-1.5 py-0.5 rounded bg-[#121212]/85 border border-[#292929] text-[#A1A1AA]">
                    {project.aspectRatio} · {outputFps}fps
                  </span>
                </div>

                {/* Player Transport Bar */}
                <div className="min-h-[42px] py-1.5 px-3 border-t border-[#292929] flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={togglePlay}
                      disabled={!selectedScene.videoUrl}
                      className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                      <span>{isPlaying ? 'Pause' : 'Play'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => stepVideoFrame(-1)}
                      disabled={!selectedScene.videoUrl}
                      title="Step Backward 1 Frame"
                      className="h-7 px-2 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[10.5px] font-mono text-zinc-200 inline-flex items-center gap-0.5 disabled:opacity-40 cursor-pointer"
                    >
                      <ChevronLeft className="w-3 h-3" />
                      <span>1f</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => stepVideoFrame(1)}
                      disabled={!selectedScene.videoUrl}
                      title="Step Forward 1 Frame"
                      className="h-7 px-2 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[10.5px] font-mono text-zinc-200 inline-flex items-center gap-0.5 disabled:opacity-40 cursor-pointer"
                    >
                      <span>1f</span>
                      <ChevronRight className="w-3 h-3" />
                    </button>
                    <select
                      aria-label="Playback Speed"
                      value={playbackRate}
                      onChange={(e) => setPlaybackRate(Number(e.target.value))}
                      disabled={!selectedScene.videoUrl}
                      className="h-7 px-1.5 rounded bg-[#222222] border border-[#292929] text-[10.5px] font-mono text-zinc-200 disabled:opacity-40 cursor-pointer"
                    >
                      <option value={0.5}>0.5x</option>
                      <option value={1}>1x</option>
                      <option value={1.5}>1.5x</option>
                      <option value={2}>2x</option>
                    </select>
                    <button
                      type="button"
                      onClick={() => setLoopEnabled((v) => !v)}
                      title="Toggle Loop"
                      className={`h-7 px-2 rounded border text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                        loopEnabled
                          ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                          : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                      }`}
                    >
                      <Repeat className="w-3 h-3" />
                      Loop
                    </button>
                    <button
                      type="button"
                      onClick={() => setFitMode((m) => (m === 'contain' ? 'cover' : 'contain'))}
                      className="h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Maximize2 className="w-3 h-3" />
                      {fitMode === 'contain' ? 'Fit' : 'Fill'}
                    </button>
                    <button
                      type="button"
                      onClick={toggleFullscreenPlayer}
                      disabled={!selectedScene.videoUrl}
                      title="Toggle Fullscreen Video Player"
                      className="h-7 px-2 rounded bg-[#222222] border border-[#292929] text-[11px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Maximize className="w-3 h-3" />
                    </button>
                  </div>

                  {selectedScene.videoUrl && (
                    <div className="w-full order-last flex items-center gap-2 pt-1 border-t border-white/[0.06]">
                      <span className="text-[10px] font-mono text-zinc-400 shrink-0">
                        {videoTimeSec.toFixed(2)}s / {(videoDurationSec || selectedScene.durationSec).toFixed(2)}s
                      </span>
                      <input
                        aria-label="Video Timeline Scrub"
                        type="range"
                        min={0}
                        max={Math.max(0.1, videoDurationSec || selectedScene.durationSec)}
                        step={0.02}
                        value={Math.min(videoTimeSec, Math.max(0.1, videoDurationSec || selectedScene.durationSec))}
                        onChange={(e) => {
                          const t = Number(e.target.value);
                          setVideoTimeSec(t);
                          if (videoRef.current) videoRef.current.currentTime = t;
                        }}
                        className="flex-1 accent-[#F04B5B] cursor-pointer"
                      />
                    </div>
                  )}

                  <div className="flex flex-wrap items-center gap-1.5">
                    <div className="inline-flex items-center rounded-md bg-[#222222] border border-[#292929] px-1">
                      <button
                        onClick={() => setPreviewZoom((z) => Math.max(0.75, Number((z - 0.25).toFixed(2))))}
                        disabled={!selectedScene.videoUrl}
                        title="Zoom Out Video"
                        className="p-1 text-[#A1A1AA] hover:text-white disabled:opacity-40 cursor-pointer"
                      >
                        <ZoomOut className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => setPreviewZoom(1)}
                        disabled={!selectedScene.videoUrl}
                        title="Reset Video Zoom"
                        className="px-1.5 text-[10.5px] font-mono text-zinc-200 cursor-pointer"
                      >
                        {Math.round(previewZoom * 100)}%
                      </button>
                      <button
                        onClick={() => setPreviewZoom((z) => Math.min(2.5, Number((z + 0.25).toFixed(2))))}
                        disabled={!selectedScene.videoUrl}
                        title="Zoom In Video"
                        className="p-1 text-[#A1A1AA] hover:text-white disabled:opacity-40 cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" />
                      </button>
                    </div>
                    <button
                      onClick={() => void handleGenerateClip()}
                      disabled={rendering}
                      title="Regenerate Motion Clip"
                      className="h-7 px-2.5 rounded-md bg-[#F04B5B] hover:bg-[#e13c4d] text-[11px] font-semibold text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      {rendering ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <RefreshCw className="w-3.5 h-3.5" />}
                      <span>{selectedScene.videoUrl ? 'Regenerate' : 'Generate'}</span>
                    </button>
                    <button
                      onClick={() => void handleExtendClip(4)}
                      disabled={rendering}
                      title="Extend Video by +4s from First to Last Frame"
                      className="h-7 px-2 rounded-md bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[10.5px] font-medium text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-cyan-300" />
                      <span>Extend +4s</span>
                    </button>
                    <button
                      onClick={() => void handleExtendClip(5)}
                      disabled={rendering}
                      title="Extend Video by +5s from First to Last Frame"
                      className="h-7 px-2 rounded-md bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[10.5px] font-medium text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Plus className="w-3 h-3 text-cyan-300" />
                      <span>Extend +5s</span>
                    </button>
                    <button
                      onClick={() => void handleUpscaleVideoFramesAndRender()}
                      disabled={rendering || upscalingVideo || !selectedScene.startFrame.imageUrl}
                      title="Upscale source keyframes (4x) & re-render crisp HD video"
                      className="h-7 px-2 rounded-md bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[10.5px] font-medium text-white inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Sparkles className={`w-3 h-3 text-amber-300 ${upscalingVideo ? 'animate-spin' : ''}`} />
                      <span>{upscalingVideo ? 'Upscaling...' : 'Upscale Video'}</span>
                    </button>
                    <button
                      onClick={handleSaveVideoToGallery}
                      disabled={!selectedScene.videoUrl}
                      title="Save Final Video to Media Gallery"
                      className="h-7 px-2 rounded-md bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/35 text-[10.5px] font-medium text-emerald-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Save className="w-3 h-3" />
                      <span>{savedGalleryVideoId === selectedScene.id ? 'Saved!' : 'Save Gallery'}</span>
                    </button>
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
                      className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1"
                    >
                      <Upload className="w-3 h-3 text-[#A1A1AA]" />
                      Upload Clip
                    </button>
                    <button
                      onClick={handleDownloadClip}
                      disabled={!selectedScene.videoUrl}
                      className="h-7 px-2.5 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] text-[11px] text-[#F4F4F5] inline-flex items-center gap-1 disabled:opacity-40"
                    >
                      <Download className="w-3 h-3 text-[#A1A1AA]" />
                      Download
                    </button>
                  </div>
                </div>
              </section>

              {/* Frame-Indexed Scrubber Strip + Quick Clip Actions (Mockup #4) */}
              <section className="rounded-xl bg-[#131317] border border-[#27272E] p-2.5 space-y-2 relative">
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-400">
                  <span>Frame-Indexed Scrub Strip ({Math.round((videoDurationSec || selectedScene.durationSec) * outputFps)} Frames)</span>
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setClipActionsMenuOpen((v) => !v)}
                      className="px-2 py-0.5 rounded bg-[#1C1C23] hover:bg-[#262630] border border-white/10 text-zinc-200 cursor-pointer"
                    >
                      Clip Actions ▾
                    </button>
                    {clipActionsMenuOpen && (
                      <div className="absolute right-0 bottom-7 z-30 w-48 p-1 rounded-lg bg-[#1A1A20] border border-[#34343E] shadow-2xl text-[11px] font-sans space-y-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            updateScene(selectedScene.id, {
                              approvalStatus: selectedScene.approvalStatus === 'approved' ? 'draft' : 'approved',
                            });
                            setClipActionsMenuOpen(false);
                          }}
                          className="w-full px-2.5 py-1.5 rounded hover:bg-white/[0.08] text-left text-emerald-300 flex items-center gap-1.5 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{selectedScene.approvalStatus === 'approved' ? 'Mark Draft' : 'Approve Clip'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setClipActionsMenuOpen(false);
                            void handleGenerateClip();
                          }}
                          className="w-full px-2.5 py-1.5 rounded hover:bg-white/[0.08] text-left text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>Regenerate Motion</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setClipActionsMenuOpen(false);
                            void handleExtendClip(4);
                          }}
                          className="w-full px-2.5 py-1.5 rounded hover:bg-white/[0.08] text-left text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                        >
                          <ArrowRight className="w-3.5 h-3.5 text-cyan-300" />
                          <span>Extend Video (+4.0s)</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="grid grid-cols-6 gap-1.5">
                  {[0, 0.2, 0.4, 0.6, 0.8, 1].map((frac, idx) => {
                    const totalFrames = Math.max(24, Math.round((videoDurationSec || selectedScene.durationSec) * outputFps));
                    const frameNo = Math.round(totalFrames * frac);
                    const thumbUrl =
                      frac > 0.5
                        ? selectedScene.endFrame.imageUrl || selectedScene.startFrame.imageUrl
                        : selectedScene.startFrame.imageUrl || selectedScene.endFrame.imageUrl;
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => {
                          const targetT = (videoDurationSec || selectedScene.durationSec) * frac;
                          setVideoTimeSec(targetT);
                          if (videoRef.current) videoRef.current.currentTime = targetT;
                        }}
                        className="relative aspect-video rounded-md bg-[#08080A] border border-white/10 hover:border-[#F04B5B] overflow-hidden cursor-pointer group"
                        title={`Seek to frame ${frameNo}`}
                      >
                        {thumbUrl ? (
                          <img src={thumbUrl} alt={`Frame ${frameNo}`} className="w-full h-full object-cover opacity-85 group-hover:opacity-100" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center text-[9px] text-zinc-600">
                            {frameNo}f
                          </div>
                        )}
                        <span className="absolute bottom-1 right-1 px-1 rounded bg-black/75 font-mono text-[9px] text-zinc-200">
                          {frameNo}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* Bottom 2-Column Dock: MOTION PARAMETERS & VERSION CONTROL | Clip Versions */}
              <section className="grid grid-cols-1 lg:grid-cols-12 gap-3.5">
                <div className="lg:col-span-7 rounded-xl bg-[#131317] border border-[#27272E] p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-mono uppercase tracking-wider font-semibold text-white">
                      MOTION PARAMETERS &amp; VERSION CONTROL
                    </span>
                    <button
                      type="button"
                      onClick={() => setRightOpen((v) => !v)}
                      className="text-[10.5px] text-[#FCA5A5] hover:underline cursor-pointer"
                    >
                      {rightOpen ? 'Hide Full Drawer' : 'Full Parameters'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-[11px]">
                    <div className="space-y-1">
                      <span className="text-[10px] text-zinc-400 block">Motion Model</span>
                      <select
                        value={videoModel}
                        onChange={(e) => setVideoModel(e.target.value)}
                        className="w-full h-7 px-2 rounded bg-[#0B0B0E] border border-white/10 text-zinc-100 text-[11px]"
                      >
                        {availableVideoModels.map((m) => (
                          <option key={m} value={m}>{m}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-zinc-400 block">Motion Intensity</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(['low', 'balanced', 'high'] as MotionIntensity[]).map((lvl) => (
                          <button
                            key={lvl}
                            type="button"
                            onClick={() => setMotionIntensity(lvl)}
                            className={`h-7 rounded text-[10.5px] capitalize border cursor-pointer ${
                              motionIntensity === lvl
                                ? 'bg-[#F04B5B]/20 border-[#F04B5B]/60 text-white'
                                : 'bg-[#0B0B0E] border-white/10 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {lvl}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-zinc-400 block">Generation Flow</span>
                      <div className="grid grid-cols-3 gap-1">
                        {(
                          [
                            ['i2v', 'I2V'],
                            ['first-last', 'First+Last'],
                            ['t2v', 'T2V'],
                          ] as [VideoMode, string][]
                        ).map(([m, label]) => (
                          <button
                            key={m}
                            type="button"
                            onClick={() => setGenMode(m)}
                            className={`h-7 rounded text-[10.5px] border cursor-pointer ${
                              genMode === m
                                ? 'bg-[#F04B5B]/20 border-[#F04B5B]/60 text-white'
                                : 'bg-[#0B0B0E] border-white/10 text-zinc-400 hover:text-white'
                            }`}
                          >
                            {label}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="space-y-1">
                      <span className="text-[10px] text-zinc-400 block">Camera &amp; Enhancements</span>
                      <div className="h-7 px-2 rounded bg-[#0B0B0E] border border-white/10 flex items-center justify-between text-zinc-300 truncate">
                        <span className="truncate">{selectedScene.cameraMove}</span>
                        <span className="font-mono text-[9.5px] text-zinc-500">Seed {seed}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Right: Clip Versions Radio List */}
                <div className="lg:col-span-5 rounded-xl bg-[#131317] border border-[#27272E] p-3.5 flex flex-col justify-between gap-2.5">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[12px] font-semibold text-white">Clip Versions ({clipVersions.length})</span>
                      <button
                        type="button"
                        onClick={() => {
                          setSeed(Math.floor(Math.random() * 900000) + 100000);
                          void handleGenerateClip();
                        }}
                        disabled={rendering}
                        className="text-[10.5px] text-zinc-300 hover:text-white inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Plus className="w-3 h-3" />
                        <span>Generate Variation</span>
                      </button>
                    </div>
                    {clipVersions.length === 0 ? (
                      <p className="text-[11px] text-zinc-500">
                        Generate or upload a motion clip to record versioned takes here.
                      </p>
                    ) : (
                      <div className="space-y-1.5 max-h-28 overflow-y-auto pr-1">
                        {clipVersions.map((ver, i) => {
                          const isActive = selectedScene.videoUrl === ver.url;
                          return (
                            <button
                              key={ver.id}
                              type="button"
                              onClick={() => handleRestoreVideoVersion(ver)}
                              disabled={!ver.url}
                              className={`w-full px-2.5 py-1.5 rounded-lg border text-left flex items-center justify-between gap-2 cursor-pointer disabled:opacity-40 ${
                                isActive
                                  ? 'bg-[#1A1316] border-[#F04B5B]/60 text-white'
                                  : 'bg-[#0B0B0E] border-white/10 text-zinc-300 hover:border-white/25'
                              }`}
                            >
                              <span className="flex items-center gap-2 text-[11px] font-mono truncate">
                                <span className={`w-2.5 h-2.5 rounded-full border ${isActive ? 'bg-[#F04B5B] border-[#F04B5B]' : 'border-zinc-500'}`} />
                                <span>v{clipVersions.length - i}.0 ({ver.generationKind === 'ai' ? 'AI' : 'Animatic'}) · {ver.durationSec}s</span>
                              </span>
                              {isActive && (
                                <span className="px-1.5 py-0.5 rounded bg-[#F04B5B] text-[9.5px] font-semibold text-white shrink-0">
                                  Active
                                </span>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowEditHandoff(true)}
                    className="w-full h-8 px-3 rounded-lg bg-[#1A1A20] hover:bg-[#F04B5B] border border-[#2E2E36] hover:border-[#F04B5B] text-[11.5px] font-medium text-white inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <span>Send Approved Clip to Edit Page</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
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
              className="shrink-0 bg-[#1C1C1C] border-l border-[#292929] flex flex-col min-h-0 overflow-hidden"
            >
              <div className="h-10 shrink-0 px-3 border-b border-[#292929] flex items-center justify-between">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                  Motion &amp; Render Settings
                </span>
                <span className="text-[10px] font-mono text-[#A1A1AA]">
                  S{String(selectedScene.order).padStart(2, '0')}
                </span>
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-3.5 select-text">
                {/* Generation Mode */}
                <div className="space-y-1">
                  <label className="text-[11px] text-[#A1A1AA]">Generation Mode</label>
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
                            ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                            : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Video Model (Filtered by Active Provider Capability) */}
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <label className="text-[11px] text-[#A1A1AA]">Engine / Model</label>
                    <span className="text-[9.5px] font-mono text-zinc-400">
                      {availableVideoModels.length > 1 ? 'AI + Animatic Ready' : 'Offline Animatic Only'}
                    </span>
                  </div>
                  <select
                    value={videoModel}
                    onChange={(e) => setVideoModel(e.target.value)}
                    className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                  >
                    {availableVideoModels.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                  {availableVideoModels.length === 1 && (
                    <p className="text-[10px] text-amber-300/85">
                      Configure Local ComfyUI Bridge or Hugging Face token in Settings to unlock Wan / LTX neural video engines.
                    </p>
                  )}
                </div>

                {/* Structured Motion Prompt Composer (Spec 9.4) */}
                <div className="pt-2 border-t border-[#292929] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-[#A1A1AA]">
                      Motion Prompt Composer
                    </span>
                    <button
                      type="button"
                      disabled={aiMotionBusy}
                      onClick={async () => {
                        if (!selectedScene || aiMotionBusy) return;
                        setAiMotionBusy(true);
                        try {
                          const suggestion = await generateAIText(
                            `Shot "${selectedScene.title}" (${selectedScene.cameraMove}, ${selectedScene.durationSec}s): ${selectedScene.visualPrompt || selectedScene.description}. Suggest concise physical motion direction (1-2 sentences) with natural secondary ambient motion.`,
                            'You are an AI Video Motion Director.',
                            engineSettings,
                            'chat'
                          );
                          setSubjectAction(suggestion.trim());
                          flash('AI Video Agent drafted shot motion direction.');
                        } catch {
                          setSubjectAction(
                            `${selectedScene.cameraMove} reveals subtle breathing, jacket movement, and balanced eye focus toward key light.`
                          );
                          flash('Applied local deterministic motion template (AI text offline).');
                        } finally {
                          setAiMotionBusy(false);
                        }
                      }}
                      className="h-6 px-2 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[10px] text-cyan-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                    >
                      <Sparkles className="w-2.5 h-2.5 text-[#F04B5B]" />
                      <span>{aiMotionBusy ? 'Drafting...' : 'AI Motion Assist'}</span>
                    </button>
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Subject Action</label>
                    <QuickOptionSelect
                      placeholder="Pick Subject Motion..."
                      options={[
                        'Subtle breathing, natural blink & slow head turn toward camera',
                        'Walking purposefully forward through light mist & rain',
                        'Raising object slowly into warm key light',
                        'Running dynamically across street corner looking back',
                        'Intense focused expression, shoulders rising slightly',
                      ]}
                      onPick={setSubjectAction}
                      className="w-full h-7 text-[11px]"
                    />
                    <textarea
                      value={subjectAction}
                      onChange={(e) => setSubjectAction(e.target.value)}
                      rows={2}
                      className="w-full p-2 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Environment Motion</label>
                    <QuickOptionSelect
                      placeholder="Pick Environment Motion..."
                      options={[
                        'Falling raindrops catching neon highlights & gentle street puddles',
                        'Drifting atmospheric haze & subtle backlit dust motes',
                        'Gentle breeze rippling fabric coat and foliage',
                        'Crisp studio calm, subtle soft specular light shimmer',
                      ]}
                      onPick={setEnvMotion}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={envMotion}
                      onChange={(e) => setEnvMotion(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Camera Movement</label>
                    <select
                      value={selectedScene.cameraMove}
                      onChange={(e) =>
                        updateScene(selectedScene.id, { cameraMove: e.target.value })
                      }
                      className="w-full h-8 px-2 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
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
                    <label className="text-[11px] text-[#A1A1AA]">What Must Stay Fixed</label>
                    <QuickOptionSelect
                      placeholder="Pick Identity Anchor..."
                      options={[
                        'Character face likeness, wardrobe coat & background geometry locked',
                        'Zero morphing on logo/product geometry and hand anatomy',
                        'Consistent neon rim color and warm skin tone across frames',
                      ]}
                      onPick={setFixedElements}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={fixedElements}
                      onChange={(e) => setFixedElements(e.target.value)}
                      placeholder="Face identity, outfit, background..."
                      className="w-full h-8 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Target End State</label>
                    <QuickOptionSelect
                      placeholder="Pick End Frame Settlement..."
                      options={[
                        'Camera settles smoothly into tight medium closeup on eyes',
                        'Hero exits frame right leaving atmospheric street lighting',
                        'Crisp balanced composition holding eyes on rule-of-thirds line',
                      ]}
                      onPick={setEndState}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={endState}
                      onChange={(e) => setEndState(e.target.value)}
                      placeholder="Where subject/camera settles at clip end..."
                      className="w-full h-8 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Timing &amp; Pacing</label>
                    <QuickOptionSelect
                      placeholder="Pick Motion Timing..."
                      options={[
                        'Smooth 24fps cinema ease-in and gentle settle',
                        'Crisp rhythmic commercial pace with sharp final beat',
                        'Atmospheric 0.5x dreamy slow motion float',
                      ]}
                      onPick={setTimingNote}
                      className="w-full h-7 text-[11px]"
                    />
                    <input
                      value={timingNote}
                      onChange={(e) => setTimingNote(e.target.value)}
                      className="w-full h-8 px-2.5 rounded-lg bg-[#222222] border border-[#292929] text-[12px] text-[#F4F4F5]"
                    />
                  </div>
                </div>

                {/* Duration, FPS, Intensity, Seed */}
                <div className="pt-2 border-t border-[#292929] space-y-2.5">
                  <div className="grid grid-cols-2 gap-2">
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A1A1AA]">Duration (s)</label>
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
                        className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] font-mono text-[#F4F4F5]"
                      />
                    </div>
                    <div className="space-y-1">
                      <label className="text-[11px] text-[#A1A1AA]">FPS</label>
                      <select
                        value={outputFps}
                        onChange={(e) => setOutputFps(Number(e.target.value) as 24 | 30 | 60)}
                        className="w-full h-8 px-2 rounded bg-[#222222] border border-[#292929] text-[12px] font-mono text-[#F4F4F5]"
                      >
                        <option value={24}>24 fps</option>
                        <option value={30}>30 fps</option>
                        <option value={60}>60 fps</option>
                      </select>
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label className="text-[11px] text-[#A1A1AA]">Motion Intensity</label>
                    <div className="grid grid-cols-3 gap-1">
                      {(['low', 'balanced', 'high'] as MotionIntensity[]).map((lvl) => (
                        <button
                          key={lvl}
                          onClick={() => setMotionIntensity(lvl)}
                          className={`h-7 rounded text-[11px] capitalize border ${
                            motionIntensity === lvl
                              ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                              : 'border-[#292929] bg-[#222222] text-[#A1A1AA]'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between">
                      <label className="text-[11px] text-[#A1A1AA]">Seed</label>
                      <button
                        onClick={() => setSeed(Math.floor(Math.random() * 900000) + 100000)}
                        className="text-[10px] text-[#FCA5A5] hover:underline inline-flex items-center gap-1"
                      >
                        <RefreshCw className="w-2.5 h-2.5" />
                        Randomize
                      </button>
                    </div>
                    <input
                      type="number"
                      value={seed}
                      onChange={(e) => setSeed(Number(e.target.value) || 100000)}
                      className="w-full h-8 px-2.5 rounded bg-[#222222] border border-[#292929] text-[12px] font-mono text-[#F4F4F5]"
                    />
                  </div>
                </div>

                {/* Generate CTAs */}
                <div className="pt-2 border-t border-[#292929] space-y-2">
                  <button
                    onClick={handleGenerateClip}
                    disabled={rendering}
                    className="w-full h-9 rounded bg-[#F04B5B] hover:bg-[#DC2626] disabled:opacity-50 text-[12px] font-medium text-white inline-flex items-center justify-center gap-1.5"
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
                      className="w-full h-7 rounded bg-[#222222] hover:bg-[#292929] border border-[#F87171]/50 text-[11px] text-[#F87171] inline-flex items-center justify-center gap-1"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Cancel Clip Generation</span>
                    </button>
                  )}
                  <button
                    onClick={handleGenerateMissingClips}
                    disabled={rendering}
                    className="w-full h-8 rounded bg-[#222222] hover:bg-[#292929] border border-[#292929] disabled:opacity-50 text-[12px] text-[#F4F4F5]"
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
      <footer className="h-11 shrink-0 border-t border-[#303036] bg-[#101012] px-4 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 overflow-x-auto py-1 min-w-0">
          <span className="text-[11px] font-medium text-[#A1A1AA] shrink-0 mr-1">
            Clip Strip ({readyClips.length}/{project.scenes.length}):
          </span>
          {project.scenes.map((sc) => {
            const active = selectedScene?.id === sc.id;
            const ready = Boolean(sc.videoUrl);
            return (
              <button
                type="button"
                key={sc.id}
                onClick={() => setSelectedSceneId(sc.id)}
                className={`h-7 px-2 rounded-[6px] text-[11px] font-mono border shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                  active
                    ? 'border-[#F04B5B] bg-[#F04B5B]/15 text-[#F4F4F5]'
                    : ready
                    ? 'border-[#22C55E]/40 bg-[#22C55E]/10 text-[#22C55E]'
                    : 'border-[#303036] bg-[#151518] text-[#A1A1AA]'
                }`}
              >
                <span>S{String(sc.order).padStart(2, '0')}</span>
                <span className="text-[10px] opacity-80">{sc.durationSec}s</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => setShowEditHandoff(true)}
          className="h-7 px-3 rounded-[6px] bg-[#F04B5B] hover:bg-[#E63850] text-[12px] font-semibold text-white shrink-0 inline-flex items-center gap-1.5"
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

      {audioLightboxClip?.audioUrl && (
        <MediaLightboxModal
          open={Boolean(audioLightboxClip)}
          onClose={() => setAudioLightboxClip(null)}
          title={audioLightboxClip.name}
          mediaType="audio"
          mediaUrl={audioLightboxClip.audioUrl}
          prompt={audioLightboxClip.promptOrText}
          waveformPeaks={audioLightboxClip.waveformPeaks}
          durationSec={audioLightboxClip.durationSec}
          taskKind={audioLightboxClip.type}
          versions={(audioLightboxClip.versions ?? []).map((v, i, arr) => ({
            id: v.id,
            label: `v${arr.length - i}`,
            url: v.url || '',
            prompt: v.promptOrText,
            model: v.model,
            approved: v.approved,
          }))}
          onSelectVersion={(ver) => {
            const match = (audioLightboxClip.versions ?? []).find((v) => v.id === ver.id);
            if (!match?.url) return;
            updateAudioClip(audioLightboxClip.id, {
              audioUrl: match.url,
              audioMediaId: match.mediaId,
              durationSec: match.durationSec,
            });
            setAudioLightboxClip({ ...audioLightboxClip, audioUrl: match.url });
          }}
          onRestoreVersion={(ver) => {
            const match = (audioLightboxClip.versions ?? []).find((v) => v.id === ver.id);
            if (!match?.url) return;
            appendAudioClipVersion(audioLightboxClip.id, {
              url: match.url,
              mediaId: match.mediaId,
              promptOrText: match.promptOrText,
              model: `Restored (${match.model})`,
              durationSec: match.durationSec,
            });
          }}
        />
      )}
    </div>
  );
}
