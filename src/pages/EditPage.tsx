import { useEffect, useMemo, useRef, useState } from 'react';
import { ShotSyncBadge } from '../components/ui/ShotSyncBadge';
import {
  ArrowDownToLine,
  ArrowRightFromLine,
  ArrowRightToLine,
  Bookmark,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Crop,
  Diamond,
  Download,
  FileText,
  Film,
  Flag,
  Layers,
  Link2,
  List,
  Loader2,
  Lock,
  Magnet,
  Maximize2,
  Mic,
  MicOff,
  Minimize2,
  MoreHorizontal,
  MousePointer2,
  MoveHorizontal,
  Music,
  PanelRight,
  Pause,
  Play,
  PlusSquare,
  Repeat,
  Replace,
  Scissors,
  SkipBack,
  SkipForward,
  SlidersVertical,
  Sparkles,
  Square,
  Subtitles,
  Trash2,
  Unlock,
  Volume2,
  VolumeX,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { defaultSubtitleStyle, useStudioStore } from '../store/useStudioStore';
import {
  buildColorGradeFilter,
  getEffectiveColorGrade,
  getEffectiveVignette,
} from '../utils/colorFilter';
import { evaluateSceneTransformAt, removeKeyframeNear, upsertClipKeyframe } from '../utils/keyframes';
import {
  buildAutoDuckKeyframes,
  connectFairlightChain,
  extractWaveformPeaksFromBlob,
  getSharedAudioContext,
  renderMasterAudioToWavBlob,
} from '../utils/audioTools';
import { renderAnimaticPreviewFallback, triggerBlobDownload } from '../utils/videoRenderer';
import { exportCmx3600Edl, exportDaVinciFcpxml } from '../utils/exporters';
import { saveMediaBlob } from '../utils/mediaDb';
import { computeSceneFxVisuals } from '../data/resolveFxCatalog';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { StudioModal } from '../design';
import { generateAIText } from '../services/aiEngine';
import { shotGraphId } from '../services/projectGraph';
import { EditLeftPanel, type EditLeftTab } from '../components/edit/EditLeftPanel';
import { EditInspector, type InspectorTab } from '../components/edit/EditInspector';
import { EditMixerPanel } from '../components/edit/EditMixerPanel';
import { EditTimeline, type EditToolMode } from '../components/edit/EditTimeline';
import { EditContextMenu, type TimelineContextTarget } from '../components/edit/EditContextMenu';
import {
  DEFAULT_VIEWER_GUIDES,
  EditViewerToolbarControls,
  ViewerGuideCanvasOverlay,
  type ViewerGuidesState,
} from '../components/edit/EditViewerOverlays';
import type { SceneItem } from '../types/studio';

function toTimecode(sec: number, fps: number) {
  const hrs = Math.floor(sec / 3600) + 1;
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  const frames = Math.floor((sec - Math.floor(sec)) * fps);
  return [hrs, mins, secs, frames].map((n) => String(n).padStart(2, '0')).join(':');
}

export function EditPage() {
  const {
    project,
    engineSettings,
    systemPreferences,
    uiPreferences,
    selectedSceneId,
    setSelectedSceneId,
    playheadSec,
    setPlayheadSec,
    setMarkIn,
    setMarkOut,
    clearInOut,
    addMarker,
    deleteMarker,
    addScene,
    insertSceneAtIndex,
    splitSceneAtOffset,
    splitAllTracksAtPlayhead,
    duplicateScene,
    updateScene,
    deleteScene,
    reorderScenes,
    addOverlayClip,
    deleteOverlayClip,
    updateOverlayClip,
    deleteSubtitleCue,
    autoGenerateSubtitlesFromScenes,
    addAudioClip,
    updateAudioClip,
    deleteAudioClip,
    addMediaAsset,
    updateTrackState,
    setActivePage,
  } = useStudioStore();

  // Resizable layout dimensions & Timeline View Options
  const [leftWidth, setLeftWidth] = useState(310);
  const [rightWidth, setRightWidth] = useState(305);
  const [mixerWidth, setMixerWidth] = useState(310);
  const [timelineHeight, setTimelineHeight] = useState(240);
  const [videoTrackHeight, setVideoTrackHeight] = useState(56);
  const [audioTrackHeight, setAudioTrackHeight] = useState(42);
  const [showWaveforms, setShowWaveforms] = useState(true);
  const [showGainLine, setShowGainLine] = useState(true);
  const [viewOptionsOpen, setViewOptionsOpen] = useState(false);

  // Panel visibility
  const [leftTab, setLeftTab] = useState<EditLeftTab>('effects');
  const [showLeft, setShowLeft] = useState(true);
  const [showInspector, setShowInspector] = useState(true);
  const [requestedInspectorTab, setRequestedInspectorTab] = useState<{
    tab: InspectorTab;
    nonce: number;
  } | null>(null);
  const [showMixer, setShowMixer] = useState(true);
  const [showKeyframes, setShowKeyframes] = useState(false);
  const [quickExportOpen, setQuickExportOpen] = useState(false);
  const [quickExportProgress, setQuickExportProgress] = useState<number | null>(null);
  const [recordingVo, setRecordingVo] = useState(false);
  const voRecorderRef = useRef<MediaRecorder | null>(null);
  const voChunksRef = useRef<Blob[]>([]);
  const [dualViewer, setDualViewer] = useState(false);
  const [sourceInSec, setSourceInSec] = useState<number>(0);
  const [sourceOutSec, setSourceOutSec] = useState<number>(4);
  const sourceVideoRef = useRef<HTMLVideoElement | null>(null);
  const [aiEditModalOpen, setAiEditModalOpen] = useState(false);
  const [aiEditBusy, setAiEditBusy] = useState(false);
  const [aiEditProposalNote, setAiEditProposalNote] = useState<string>('');
  const [aiEditPlan, setAiEditPlan] = useState<
    Array<{
      sceneId: string;
      label: string;
      oldDur: number;
      nextDur: number;
      oldTransition: SceneItem['transition'];
      nextTransition: SceneItem['transition'];
      trimEndSec: number;
      rationale: string;
    }>
  >([]);
  const [transformOverlay, setTransformOverlay] = useState(false);
  const [viewerOverlayMode, setViewerOverlayMode] = useState<'transform' | 'crop' | 'dynamic-zoom'>('transform');
  const [viewerMenuOpen, setViewerMenuOpen] = useState(false);
  const [timelineMenuOpen, setTimelineMenuOpen] = useState(false);
  const [playInOutActive, setPlayInOutActive] = useState(false);
  const [viewerGuides, setViewerGuides] = useState<ViewerGuidesState>(DEFAULT_VIEWER_GUIDES);

  // Selection, context menu & editing modes
  const [selectedOverlayId, setSelectedOverlayId] = useState<string | null>(null);
  const [selectedSubtitleId, setSelectedSubtitleId] = useState<string | null>(null);
  const [contextTarget, setContextTarget] = useState<TimelineContextTarget | null>(null);
  const [copiedAttrs, setCopiedAttrs] = useState<Pick<
    SceneItem,
    'transform' | 'crop' | 'compositeMode' | 'speed' | 'colorGrade' | 'keyframes'
  > | null>(null);
  const [toolMode, setToolMode] = useState<EditToolMode>('select');
  const [snapping, setSnapping] = useState(true);
  const [linked, setLinked] = useState(true);

  // Playback & Shuttle (J / K / L supports -4x, -2x, -1x, 0, 1x, 2x, 4x!)
  const [shuttleRate, setShuttleRate] = useState<number>(0);
  const [loop, setLoop] = useState(true);
  const [pxPerSec, setPxPerSec] = useState(40);
  const [prevZoom, setPrevZoom] = useState<number | null>(null);
  const [dimAudio, setDimAudio] = useState(false);
  const [monitorVol, setMonitorVol] = useState(85);
  const [viewerZoom, setViewerZoom] = useState<number>(1);
  const [viewerZoomMode, setViewerZoomMode] = useState<'fit' | 'custom'>('fit');
  const [canvasPan, setCanvasPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanningCanvas, setIsPanningCanvas] = useState(false);
  const [canvasFullScreen, setCanvasFullScreen] = useState(false);
  const [viewportSize, setViewportSize] = useState<{ w: number; h: number }>({ w: 720, h: 405 });
  const lastSpokenSceneRef = useRef<string | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);
  const activeAudioSourcesRef = useRef<AudioBufferSourceNode[]>([]);
  const viewerSectionRef = useRef<HTMLElement | null>(null);
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const panDragRef = useRef<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const clipDragRef = useRef<{ startX: number; startY: number; origPosX: number; origPosY: number } | null>(null);
  const overlayDragRef = useRef<{ id: string; startX: number; startY: number; origPosX: number; origPosY: number } | null>(null);

  const resetCanvasView = () => {
    setViewerZoom(1);
    setViewerZoomMode('fit');
    setCanvasPan({ x: 0, y: 0 });
  };

  const toggleCanvasFullScreen = () => {
    const el = viewerSectionRef.current;
    if (!canvasFullScreen) {
      setCanvasFullScreen(true);
      if (el && document.fullscreenElement !== el) {
        el.requestFullscreen?.().catch(() => {});
      }
    } else {
      setCanvasFullScreen(false);
      if (document.fullscreenElement) {
        document.exitFullscreen?.().catch(() => {});
      }
    }
  };

  // Sync native browser Fullscreen exit (Esc) with canvasFullScreen state
  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) setCanvasFullScreen(false);
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Live ResizeObserver on the Viewer Viewport so Main Canvas ALWAYS fits exact project aspectRatio
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 40 && r.height > 40) {
        setViewportSize({ w: r.width, h: r.height });
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [dualViewer, canvasFullScreen, showLeft, showInspector, showMixer]);

  // Smooth Mouse Wheel Scroll Zoom directly on Viewer Canvas (non-passive so browser never scrolls page)
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setViewerZoomMode('custom');
      setViewerZoom((prev) => {
        const next = Math.max(0.25, Math.min(6, Math.round(prev * factor * 100) / 100));
        if (next <= 1) setCanvasPan({ x: 0, y: 0 });
        return next;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [dualViewer, canvasFullScreen]);

  const isPlaying = shuttleRate !== 0;

  const sceneRanges = useMemo(() => {
    let cursor = 0;
    return project.scenes.map((scene) => {
      const start = cursor;
      const end = cursor + scene.durationSec;
      cursor = end;
      return { scene, start, end };
    });
  }, [project.scenes]);

  const totalSec = Math.max(1, sceneRanges[sceneRanges.length - 1]?.end ?? 1);
  const markers = project.markers ?? [];
  const overlays = project.overlayClips ?? [];
  const subtitles = project.subtitles ?? [];

  // Multi-speed J/K/L shuttle playback engine
  useEffect(() => {
    if (shuttleRate === 0) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const st = useStudioStore.getState();
      const cur = st.playheadSec;
      const inPt = st.project.markInSec ?? 0;
      const outPt = st.project.markOutSec ?? totalSec;
      const next = cur + dt * shuttleRate;

      if (playInOutActive && shuttleRate > 0 && next >= outPt) {
        if (loop) {
          setPlayheadSec(inPt);
        } else {
          setShuttleRate(0);
          setPlayInOutActive(false);
          setPlayheadSec(outPt);
        }
      } else if (next >= totalSec) {
        if (loop && shuttleRate > 0) setPlayheadSec(0);
        else {
          setShuttleRate(0);
          setPlayheadSec(totalSec);
        }
      } else if (next <= 0) {
        if (loop && shuttleRate < 0) setPlayheadSec(totalSec);
        else {
          setShuttleRate(0);
          setPlayheadSec(0);
        }
      } else {
        setPlayheadSec(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [shuttleRate, totalSec, loop, playInOutActive, setPlayheadSec]);

  const currentRange =
    sceneRanges.find((r) => playheadSec >= r.start && playheadSec < r.end) ??
    sceneRanges[sceneRanges.length - 1];

  const activeScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? currentRange?.scene ?? project.scenes[0];

  const displayScene = isPlaying ? currentRange?.scene ?? activeScene : currentRange?.scene ?? activeScene;

  const activeOverlay = overlays.find((o) => o.id === selectedOverlayId);
  const activeSubtitle = subtitles.find((s) => s.id === selectedSubtitleId);
  const activeRange = sceneRanges.find((r) => r.scene.id === activeScene?.id) ?? currentRange;
  const localPlayheadSec = activeRange
    ? Math.max(0, Math.min(activeRange.scene.durationSec, playheadSec - activeRange.start))
    : 0;
  const displayLocalSec = currentRange
    ? Math.max(0, Math.min(currentRange.scene.durationSec, playheadSec - currentRange.start))
    : 0;

  // Active V2 overlays & ST1 subtitles visible at current playheadSec
  const st1Visible = project.trackStates?.ST1?.visible ?? true;
  const v2Visible = project.trackStates?.V2?.visible ?? true;
  const v1Visible = project.trackStates?.V1?.visible ?? true;
  const v1Locked = project.trackStates?.V1?.locked ?? false;
  const a1Muted = project.trackStates?.A1?.muted ?? false;

  const visibleOverlaysAtPlayhead = overlays
    .filter((o) => {
      const trId = `V${Math.max(1, o.trackIndex ?? 2)}` as keyof NonNullable<typeof project.trackStates>;
      const vis = project.trackStates?.[trId]?.visible ?? true;
      return vis && playheadSec >= o.startTimeSec && playheadSec <= o.startTimeSec + o.durationSec;
    })
    .sort((a, b) => (a.trackIndex ?? 2) - (b.trackIndex ?? 2));
  const activeSubAtPlayhead = st1Visible
    ? subtitles.find((s) => playheadSec >= s.startTimeSec && playheadSec <= s.startTimeSec + s.durationSec)
    : undefined;
  const subStyle = project.subtitleStyle ?? defaultSubtitleStyle;

  const handleCopyAttributes = (sceneId: string) => {
    const sc = project.scenes.find((s) => s.id === sceneId);
    if (!sc) return;
    setCopiedAttrs({
      transform: sc.transform ? { ...sc.transform } : undefined,
      crop: sc.crop ? { ...sc.crop } : undefined,
      compositeMode: sc.compositeMode,
      speed: sc.speed,
      colorGrade: sc.colorGrade ? { ...sc.colorGrade } : undefined,
      keyframes: sc.keyframes ? sc.keyframes.map((k) => ({ ...k })) : undefined,
    });
  };

  const handlePasteAttributes = (sceneId: string) => {
    if (!copiedAttrs || v1Locked) return;
    updateScene(sceneId, { ...copiedAttrs });
  };

  const handleAutoDuckMusic = () => {
    const voClips = project.audioClips.filter((c) => c.type === 'voiceover');
    const musicClips = project.audioClips.filter((c) => c.type === 'music');
    for (const mus of musicClips) {
      updateAudioClip(mus.id, { volumeKeyframes: buildAutoDuckKeyframes(mus, voClips, 24) });
    }
  };

  // Split at exact playhead (Resolve Ctrl+\)
  const handleSplitAtPlayhead = () => {
    if (v1Locked || !currentRange) return;
    const offset = playheadSec - currentRange.start;
    if (offset >= 0.4 && offset <= currentRange.scene.durationSec - 0.4) {
      splitSceneAtOffset(currentRange.scene.id, offset);
    } else {
      splitSceneAtOffset(currentRange.scene.id, currentRange.scene.durationSec / 2);
    }
  };

  // Insert at Playhead (Resolve F9)
  const handleInsertAtPlayhead = (partial?: Parameters<typeof insertSceneAtIndex>[1]) => {
    if (v1Locked) return;
    const idx = currentRange
      ? project.scenes.findIndex((s) => s.id === currentRange.scene.id) + 1
      : project.scenes.length;
    insertSceneAtIndex(idx, partial);
  };

  // Overwrite Active Clip Metadata / Placeholder (Resolve F10)
  const handleOverwriteClip = () => {
    if (v1Locked || !activeScene) return;
    const curPos = playheadSec;
    const hit = sceneRanges.find((r) => curPos >= r.start && curPos < r.end) ?? currentRange;
    if (!hit) return;
    updateScene(hit.scene.id, {
      title: activeScene.id !== hit.scene.id ? `${activeScene.title} (Overwritten)` : `${hit.scene.title} (Cut)`,
    });
  };

  // Replace / Duplicate Active Shot in-place (Resolve F11)
  const handleReplaceWithCopy = () => {
    if (v1Locked || !activeScene) return;
    duplicateScene(activeScene.id);
  };

  // Fit-to-Fill active clip to Marked In -> Out duration (Resolve Shift+F11)
  const handleFitToFill = () => {
    if (v1Locked || !activeScene) return;
    const inSec = project.markInSec ?? 0;
    const outSec = project.markOutSec ?? totalSec;
    const targetDur = Math.max(0.5, Math.min(60, Math.round((outSec - inSec) * 10) / 10));
    const baseStart = activeScene.trimStartSec ?? 0;
    updateScene(activeScene.id, {
      durationSec: targetDur,
      trimStartSec: baseStart,
      trimEndSec: Number((baseStart + targetDur).toFixed(2)),
    });
  };

  // Place on Top (V2 Overlay / Callout at Playhead — Resolve F12)
  const handlePlaceOnTop = () => {
    const v2Locked = project.trackStates?.V2?.locked;
    if (v2Locked) return;
    const created = addOverlayClip({
      name: activeScene ? `Overlay: S${activeScene.order}` : 'Title Overlay',
      kind: 'title',
      text: activeScene?.title || project.title,
      subtext: activeScene?.cameraMove || 'B-Roll / Callout',
      startTimeSec: Math.round(playheadSec * 10) / 10,
      durationSec: Math.min(4, activeScene?.durationSec ?? 4),
      posX: 50,
      posY: 82,
      fontSize: 36,
      color: '#FFFFFF',
      bgColor: 'rgba(17, 17, 19, 0.72)',
      opacity: 95,
      compositeMode: 'normal',
    });
    setSelectedSubtitleId(null);
    setSelectedOverlayId(created.id);
    setShowInspector(true);
  };

  // Ripple Overwrite (Adjust active clip to match In/Out or +1s ripple)
  const handleRippleOverwrite = () => {
    if (v1Locked || !activeScene) return;
    if (project.markInSec != null && project.markOutSec != null && project.markOutSec > project.markInSec) {
      const targetDur = Math.max(0.5, Math.min(60, Math.round((project.markOutSec - project.markInSec) * 10) / 10));
      const baseStart = activeScene.trimStartSec ?? 0;
      updateScene(activeScene.id, {
        durationSec: targetDur,
        trimStartSec: baseStart,
        trimEndSec: Number((baseStart + targetDur).toFixed(2)),
      });
    } else {
      duplicateScene(activeScene.id);
    }
  };

  const buildAiEditProposal = async (runAiCritique = false) => {
    const scenes = project.scenes;
    const targetDur = project.productionBlueprint?.creativeDirection.targetDurationSec ?? scenes.reduce((a, s) => a + s.durationSec, 0);
    const currentSum = scenes.reduce((a, s) => a + s.durationSec, 0) || 1;
    const factor = targetDur > 0 && Math.abs(currentSum - targetDur) > 2 ? targetDur / currentSum : 0.85;
    const proposals = scenes.map((sc, idx) => {
      const suggestedDur = Math.max(1.5, Math.round(sc.durationSec * factor * 4) / 4);
      const nextTrans: SceneItem['transition'] =
        idx === scenes.length - 1
          ? 'fade-black'
          : sc.cameraMove.toLowerCase().includes('whip')
            ? 'whip-pan'
            : idx % 2 === 0
              ? 'cut'
              : 'crossfade';
      const baseStart = sc.trimStartSec ?? 0;
      return {
        sceneId: sc.id,
        label: `${shotGraphId(sc)} · ${sc.title}`,
        oldDur: sc.durationSec,
        nextDur: suggestedDur,
        oldTransition: sc.transition,
        nextTransition: nextTrans,
        trimEndSec: Number((baseStart + suggestedDur).toFixed(2)),
        rationale:
          suggestedDur < sc.durationSec
            ? 'Tighten tail pause for sharper editorial momentum'
            : 'Match target editorial rhythm',
      };
    });
    setAiEditPlan(proposals);
    setAiEditModalOpen(true);

    if (runAiCritique && scenes.length > 0) {
      setAiEditBusy(true);
      try {
        const desc = scenes
          .map((s) => `${shotGraphId(s)} (${s.durationSec}s, ${s.transition}, ${s.cameraMove}): ${s.title}`)
          .join('\n');
        const note = await generateAIText(
          `Review this rough assembly cut (${currentSum.toFixed(1)}s total vs target ${targetDur}s) and give 2 concise editing rhythm notes before applying cuts:\n${desc}`,
          'You are a Senior Film Editor.',
          engineSettings,
          'chat'
        );
        setAiEditProposalNote(note.trim());
      } catch {
        setAiEditProposalNote('Deterministic pacing proposal generated (cloud LLM offline). Review exact shot deltas below before applying.');
      } finally {
        setAiEditBusy(false);
      }
    } else {
      setAiEditProposalNote('Review proposed clip duration, trim out-points, and transition changes below before applying to V1.');
    }
  };

  // Live Record Voiceover directly onto A1 at Playhead (Resolve Edit Mic Button)
  const handleToggleVoRecord = async () => {
    if (recordingVo) {
      voRecorderRef.current?.stop();
      setRecordingVo(false);
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      voChunksRef.current = [];
      const recordAt = Math.round(playheadSec * 10) / 10;
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) voChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(voChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const name = `Edit VO Take ${project.audioClips.filter((c) => c.type === 'voiceover').length + 1}`;
        const { mediaId, objectUrl } = await saveMediaBlob(blob, `${name}.webm`);
        const { peaks, durationSec } = await extractWaveformPeaksFromBlob(blob);
        addMediaAsset({ name: `${name}.webm`, kind: 'audio', url: objectUrl, mediaId, bin: 'Generated' });
        addAudioClip({
          name,
          type: 'voiceover',
          promptOrText: 'Recorded on Edit Timeline',
          audioUrl: objectUrl,
          audioMediaId: mediaId,
          waveformPeaks: peaks,
          startTimeSec: recordAt,
          durationSec,
          volume: 92,
          muted: false,
          solo: false,
        });
      };
      voRecorderRef.current = rec;
      setRecordingVo(true);
      rec.start();
    } catch {
      setRecordingVo(false);
    }
  };

  // Lock / Unlock All Timeline Tracks together
  const allTracksLocked = (['V1', 'V2', 'ST1', 'A1', 'A2', 'A3'] as const).every(
    (t) => project.trackStates?.[t]?.locked
  );
  const toggleLockAllTracks = () => {
    const next = !allTracksLocked;
    (['V1', 'V2', 'ST1', 'A1', 'A2', 'A3'] as const).forEach((t) =>
      updateTrackState(t, { locked: next })
    );
  };

  // Play Marked In -> Out region
  const handlePlayInToOut = () => {
    const startPt = project.markInSec ?? 0;
    setPlayheadSec(startPt);
    setPlayInOutActive(true);
    setShuttleRate(1);
  };

  // Zoom to Fit (Resolve Shift+Z)
  const handleZoomToFit = () => {
    if (prevZoom != null) {
      setPxPerSec(prevZoom);
      setPrevZoom(null);
    } else {
      setPrevZoom(pxPerSec);
      const fitPx = Math.max(18, Math.min(90, Math.floor(760 / Math.max(1, totalSec))));
      setPxPerSec(fitPx);
    }
  };

  // Jump to Previous / Next Edit Point (Resolve Up / Down arrows)
  const jumpToEditPoint = (dir: -1 | 1) => {
    const pts = Array.from(
      new Set([0, ...sceneRanges.flatMap((r) => [r.start, r.end]), ...markers.map((m) => m.sec)])
    ).sort((a, b) => a - b);

    if (dir < 0) {
      const prev = [...pts].reverse().find((p) => p < playheadSec - 0.08);
      setPlayheadSec(prev ?? 0);
    } else {
      const next = pts.find((p) => p > playheadSec + 0.08);
      setPlayheadSec(next ?? totalSec);
    }
  };

  // Complete DaVinci Resolve 21 Edit Keyboard Shortcuts (synced with `DaVinci Resolve Keys.txt`)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // Split Clip: Ctrl+\ or Ctrl+B (editM2SplitClip / editBladeRazor)
      if (mod && !e.shiftKey && !e.altKey && (e.key === '\\' || key === 'b')) {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (mod && !e.shiftKey && !e.altKey && key === 't' && activeScene && !v1Locked) {
        // editAddTransition := Ctrl+T
        e.preventDefault();
        updateScene(activeScene.id, { transition: 'crossfade' });
      } else if (mod && !e.shiftKey && !e.altKey && e.key === '/') {
        // controlLoop := Ctrl+/
        e.preventDefault();
        setLoop((l) => !l);
      } else if (mod && !e.shiftKey && !e.altKey && (e.key === '=' || e.key === '+')) {
        // viewZoomSubZoomIn := Ctrl+=
        e.preventDefault();
        setPxPerSec((p) => Math.min(90, p + 8));
      } else if (mod && !e.shiftKey && !e.altKey && e.key === '-') {
        // viewZoomSubZoomOut := Ctrl+-
        e.preventDefault();
        setPxPerSec((p) => Math.max(18, p - 8));
      } else if (mod && !e.shiftKey && !e.altKey && e.key === '0') {
        // viewZoomDefaultZoom := Ctrl+0
        e.preventDefault();
        setPxPerSec(40);
      } else if (e.key === 'Escape' && canvasFullScreen) {
        e.preventDefault();
        setCanvasFullScreen(false);
        if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
      } else if (mod && !e.shiftKey && !e.altKey && key === 'f') {
        // workspaceViewerModeCinemaViewer := Ctrl+F -> Toggle Full Screen Canvas!
        e.preventDefault();
        toggleCanvasFullScreen();
      } else if (mod && !e.shiftKey && !e.altKey && e.key === '1') {
        // viewActiveWindowSelectionMediaPoolFolders := Ctrl+1
        e.preventDefault();
        setLeftTab('media');
        setShowLeft(true);
      } else if (mod && !e.shiftKey && !e.altKey && e.key === '6') {
        // viewActiveWindowSelectionEffects := Ctrl+6
        e.preventDefault();
        setLeftTab('effects');
        setShowLeft(true);
      } else if (mod && !e.shiftKey && !e.altKey && e.key === '7') {
        // viewActiveWindowSelectionEditIndex := Ctrl+7
        e.preventDefault();
        setLeftTab('index');
        setShowLeft(true);
      } else if (mod && !e.shiftKey && !e.altKey && e.key === '9') {
        // viewActiveWindowSelectionInspector := Ctrl+9
        e.preventDefault();
        setShowInspector((v) => !v);
      } else if (mod && e.shiftKey && key === 'l') {
        // editLinkedSelection := Shift+Ctrl+L
        e.preventDefault();
        setLinked((l) => !l);
      } else if (mod && e.shiftKey && e.code === 'Digit1') {
        // editEnableDisableToggleVideoTrack1 := Shift+Ctrl+1
        e.preventDefault();
        updateTrackState('V1', { visible: !v1Visible });
      } else if (mod && e.shiftKey && e.code === 'Digit2') {
        // editEnableDisableToggleVideoTrack2 := Shift+Ctrl+2
        e.preventDefault();
        updateTrackState('V2', { visible: !v2Visible });
      } else if (mod && e.shiftKey && (e.key === '>' || e.key === '.')) {
        // editNudgeSwapEditForward := Ctrl+Shift+.
        e.preventDefault();
        const idx = project.scenes.findIndex((s) => s.id === activeScene?.id);
        if (!v1Locked && idx >= 0 && idx < project.scenes.length - 1) reorderScenes(idx, idx + 1);
      } else if (mod && e.shiftKey && (e.key === '<' || e.key === ',')) {
        // editNudgeSwapEditReverse := Ctrl+Shift+,
        e.preventDefault();
        const idx = project.scenes.findIndex((s) => s.id === activeScene?.id);
        if (!v1Locked && idx > 0) reorderScenes(idx, idx - 1);
      } else if (e.shiftKey && !mod && !e.altKey && e.code === 'Space') {
        // editSearchInEffects := Shift+Space
        e.preventDefault();
        setLeftTab('effects');
        setShowLeft(true);
      } else if (e.shiftKey && !mod && !e.altKey && key === 'z') {
        // viewZoomSubZoomToFit := Shift+Z
        e.preventDefault();
        handleZoomToFit();
      } else if (e.shiftKey && !mod && !e.altKey && key === 'd') {
        // viewBypassColorGrades := Shift+D
        e.preventDefault();
        setViewerGuides((g) => ({ ...g, bypassColorAndFx: !g.bypassColorAndFx }));
      } else if (e.shiftKey && !mod && !e.altKey && e.code === 'Backquote') {
        // viewShowViewerOverlay := Shift+`
        e.preventDefault();
        setTransformOverlay((v) => !v);
      } else if (e.shiftKey && !mod && !e.altKey && key === 'l') {
        // controlFastForward := Shift+L
        setShuttleRate(4);
      } else if (e.shiftKey && !mod && !e.altKey && key === 'j') {
        // controlFastReverse := Shift+J
        setShuttleRate(-4);
      } else if (e.shiftKey && !mod && !e.altKey && key === 'k') {
        // controlPlaySlow := Shift+K
        setShuttleRate(0.5);
      } else if (e.shiftKey && !mod && !e.altKey && key === 'i' && project.markInSec != null) {
        // controlGotoIn := Shift+I
        e.preventDefault();
        setPlayheadSec(project.markInSec);
      } else if (e.shiftKey && !mod && !e.altKey && key === 'o' && project.markOutSec != null) {
        // controlGotoOut := Shift+O
        e.preventDefault();
        setPlayheadSec(project.markOutSec);
      } else if (e.shiftKey && !mod && !e.altKey && e.code === 'BracketLeft' && activeScene && !v1Locked) {
        // editNudgeTrimStepTrimStart := Shift+[
        e.preventDefault();
        updateScene(activeScene.id, { durationSec: Math.max(0.5, Math.round((activeScene.durationSec - 0.5) * 10) / 10) });
      } else if (e.shiftKey && !mod && !e.altKey && e.code === 'BracketRight' && activeScene && !v1Locked) {
        // editNudgeTrimStepTrimEnd := Shift+]
        e.preventDefault();
        updateScene(activeScene.id, { durationSec: Math.min(60, Math.round((activeScene.durationSec + 0.5) * 10) / 10) });
      } else if (e.shiftKey && !mod && !e.altKey && e.key === 'F12' && !v1Locked) {
        // editInsertOverwriteActionAppendAtEnd := Shift+F12
        e.preventDefault();
        addScene();
      } else if (e.shiftKey && !mod && !e.altKey && e.code === 'Digit3') {
        e.preventDefault();
        setLeftTab('index');
        setShowLeft(true);
      } else if (e.shiftKey && !mod && !e.altKey && e.code === 'Digit5') {
        e.preventDefault();
        setShowMixer((v) => !v);
      } else if (e.key === 'F9') {
        e.preventDefault();
        handleInsertAtPlayhead();
      } else if (e.code === 'Space' && !e.shiftKey && !mod) {
        e.preventDefault();
        setShuttleRate((r) => (r === 0 ? 1 : 0));
      } else if (e.key === 'Home') {
        // controlTimelineStart := Home
        e.preventDefault();
        setPlayheadSec(0);
      } else if (e.key === 'End') {
        // controlTimelineEnd := End
        e.preventDefault();
        setPlayheadSec(totalSec);
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setShuttleRate(0);
        const step = e.shiftKey ? 1 : 1 / project.fps;
        setPlayheadSec(Math.max(0, playheadSec - step));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setShuttleRate(0);
        const step = e.shiftKey ? 1 : 1 / project.fps;
        setPlayheadSec(Math.min(totalSec, playheadSec + step));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        if (e.shiftKey && markers.length > 0) {
          // controlMarkersPrev := Shift+Up
          const prevMk = [...markers].sort((a, b) => a.sec - b.sec).reverse().find((m) => m.sec < playheadSec - 0.08);
          if (prevMk) setPlayheadSec(prevMk.sec);
        } else {
          jumpToEditPoint(-1);
        }
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        if (e.shiftKey && markers.length > 0) {
          // controlMarkersNext := Shift+Down
          const nextMk = [...markers].sort((a, b) => a.sec - b.sec).find((m) => m.sec > playheadSec + 0.08);
          if (nextMk) setPlayheadSec(nextMk.sec);
        } else {
          jumpToEditPoint(1);
        }
      } else if (!mod && !e.altKey && !e.shiftKey && e.key === '[') {
        // controlKeyframePrev := [
        if (activeRange && activeScene?.keyframes?.length) {
          const prevKf = [...activeScene.keyframes]
            .sort((a, b) => a.timeSec - b.timeSec)
            .reverse()
            .find((k) => k.timeSec < localPlayheadSec - 0.08);
          if (prevKf) setPlayheadSec(activeRange.start + prevKf.timeSec);
        }
      } else if (!mod && !e.altKey && !e.shiftKey && e.key === ']') {
        // controlKeyframeNext := ]
        if (activeRange && activeScene?.keyframes?.length) {
          const nextKf = [...activeScene.keyframes]
            .sort((a, b) => a.timeSec - b.timeSec)
            .find((k) => k.timeSec > localPlayheadSec + 0.08);
          if (nextKf) setPlayheadSec(activeRange.start + nextKf.timeSec);
        }
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'k') {
        setShuttleRate(0);
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'l') {
        setShuttleRate((r) => (r <= 0 ? 1 : r === 1 ? 2 : 4));
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'j') {
        setShuttleRate((r) => (r >= 0 ? -1 : r === -1 ? -2 : -4));
      } else if (e.shiftKey && !mod && !e.altKey && key === 'b') {
        // Shift+B: All-Tracks Blade Cut across V1, V2, ST1, A1-A3!
        e.preventDefault();
        splitAllTracksAtPlayhead(playheadSec);
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'w') {
        // editToggleDynamicTrimMode := W
        setToolMode((m) => (m === 'dynamic-trim' ? 'select' : 'dynamic-trim'));
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'a') {
        setToolMode('select');
      } else if (!mod && !e.altKey && !e.shiftKey && key === 't') {
        setToolMode('trim');
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'b') {
        setToolMode('blade');
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'n') {
        setSnapping((v) => !v);
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'm') {
        addMarker(playheadSec);
      } else if (e.altKey && !mod && key === 'm') {
        // markMarkerClear := Alt+M
        e.preventDefault();
        const nearest = markers.find((m) => Math.abs(m.sec - playheadSec) <= 0.6);
        if (nearest) deleteMarker(nearest.id);
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'g' && activeScene) {
        // markFlagAdd := G
        updateScene(activeScene.id, { flagged: !activeScene.flagged });
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'd' && activeScene && !v1Locked) {
        // editClipEnabled := D
        const curOp = activeScene.transform?.opacity ?? 100;
        updateScene(activeScene.id, {
          transform: {
            zoom: 1,
            rotation: 0,
            ...(activeScene.transform ?? {}),
            opacity: curOp > 0 ? 0 : 100,
          },
        });
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'x' && activeRange) {
        // markClip := X
        setMarkIn(activeRange.start);
        setMarkOut(activeRange.end);
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'q') {
        // viewViewerToggle := Q
        setDualViewer((v) => !v);
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'z') {
        // viewZoomViewerToFit := Z
        resetCanvasView();
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'p') {
        // workspaceViewerModeCinemaViewer := P -> Full Screen Canvas
        toggleCanvasFullScreen();
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'i') {
        setMarkIn(playheadSec);
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'o') {
        setMarkOut(playheadSec);
      } else if (e.altKey && !mod && key === 'i') {
        // markResetIn := Alt+I
        e.preventDefault();
        setMarkIn(null);
      } else if (e.altKey && !mod && key === 'o') {
        // markResetOut := Alt+O
        e.preventDefault();
        setMarkOut(null);
      } else if (e.altKey && !mod && key === 'c' && activeScene) {
        e.preventDefault();
        handleCopyAttributes(activeScene.id);
      } else if (e.altKey && !mod && key === 'v' && activeScene && copiedAttrs) {
        e.preventDefault();
        handlePasteAttributes(activeScene.id);
      } else if (e.altKey && !mod && key === 'x') {
        e.preventDefault();
        clearInOut();
      } else if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        if (selectedSubtitleId) {
          deleteSubtitleCue(selectedSubtitleId);
          setSelectedSubtitleId(null);
        } else if (selectedOverlayId) {
          deleteOverlayClip(selectedOverlayId);
          setSelectedOverlayId(null);
        } else if (activeScene && project.scenes.length > 1 && !v1Locked) {
          deleteScene(activeScene.id);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    playheadSec,
    localPlayheadSec,
    project.fps,
    project.scenes,
    project.markInSec,
    project.markOutSec,
    totalSec,
    currentRange,
    activeRange,
    v1Locked,
    v1Visible,
    v2Visible,
    selectedOverlayId,
    selectedSubtitleId,
    copiedAttrs,
    activeScene,
    prevZoom,
    pxPerSec,
    sceneRanges,
    markers,
    addScene,
    updateScene,
    reorderScenes,
    updateTrackState,
    deleteMarker,
    deleteOverlayClip,
    updateOverlayClip,
    deleteSubtitleCue,
    deleteScene,
  ]);

  // Keep HTML5 <video> synced with Play / Pause, Scrubbing & Speed!
  useEffect(() => {
    const vid = videoElRef.current;
    if (!vid || !displayScene?.videoUrl) return;
    const speed = Math.max(0.25, Math.min(4, displayScene.speed ?? 1));
    const dur = Number.isFinite(vid.duration) && vid.duration > 0.1 ? vid.duration : Math.max(1, displayScene.durationSec);
    const targetTime = ((displayScene.trimStartSec || 0) + displayLocalSec * speed) % dur;

    if (shuttleRate !== 0) {
      vid.playbackRate = Math.min(4, Math.max(0.25, Math.abs(shuttleRate) * speed));
      if (Math.abs(vid.currentTime - targetTime) > 0.45) {
        try {
          vid.currentTime = targetTime;
        } catch {
          // ignore while metadata loads
        }
      }
      vid.play().catch(() => {});
    } else {
      vid.pause();
      if (Math.abs(vid.currentTime - targetTime) > 0.04) {
        try {
          vid.currentTime = targetTime;
        } catch {
          // ignore
        }
      }
    }
  }, [shuttleRate, displayScene?.videoUrl, displayScene?.speed, displayScene?.trimStartSec, displayScene?.durationSec, displayLocalSec]);

  // REAL Multi-Track Audio Playback Sync (A1/A2/A3 MP3/WAV/Mic VO/SFX) when Playing!
  useEffect(() => {
    const stopAllSources = () => {
      activeAudioSourcesRef.current.forEach((s) => {
        try {
          s.stop();
        } catch {
          // already stopped
        }
      });
      activeAudioSourcesRef.current = [];
    };

    if (shuttleRate !== 1 || monitorVol === 0) {
      stopAllSources();
      return;
    }

    let cancelled = false;
    const ctx = getSharedAudioContext();
    if (!ctx) return;

    const startPlayhead = useStudioStore.getState().playheadSec;
    const anySolo = project.audioClips.some((c) => c.solo);
    const masterMul = (dimAudio ? 0.15 : monitorVol / 100);

    const runnable = project.audioClips.filter((clip) => {
      if (!clip.audioUrl || clip.muted) return false;
      const trId = clip.type === 'voiceover' ? 'A1' : clip.type === 'music' ? 'A2' : 'A3';
      if (project.trackStates?.[trId]?.muted) return false;
      if (anySolo && !clip.solo) return false;
      return clip.startTimeSec + clip.durationSec > startPlayhead;
    });

    (async () => {
      const baseWall = ctx.currentTime + 0.03;
      for (const clip of runnable) {
        if (cancelled || !clip.audioUrl) break;
        try {
          const res = await fetch(clip.audioUrl);
          if (cancelled) break;
          const ab = await res.arrayBuffer();
          if (cancelled) break;
          const buf = await ctx.decodeAudioData(ab.slice(0));
          if (cancelled) break;

          const src = ctx.createBufferSource();
          src.buffer = buf;
          connectFairlightChain(ctx, src, ctx.destination, clip, masterMul);

          const delay = Math.max(0, clip.startTimeSec - startPlayhead);
          const offset = Math.max(0, startPlayhead - clip.startTimeSec);
          const playDur = Math.min(clip.durationSec - offset, Math.max(0.05, buf.duration - offset));
          if (playDur > 0.05) {
            src.start(baseWall + delay, offset, playDur);
            activeAudioSourcesRef.current.push(src);
          }
        } catch {
          // skip unreadable clip cleanly
        }
      }
    })();

    return () => {
      cancelled = true;
      stopAllSources();
    };
  }, [shuttleRate, project.audioClips, project.trackStates, dimAudio, monitorVol]);

  // Live Voiceover TTS Fallback when Shuttle == 1x (only if no real VO WAV clip covers playhead)
  useEffect(() => {
    const hasRealVoAudio = project.audioClips.some(
      (c) => c.type === 'voiceover' && Boolean(c.audioUrl) && !c.muted
    );
    if (shuttleRate !== 1 || a1Muted || hasRealVoAudio) {
      lastSpokenSceneRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) window.speechSynthesis.cancel();
      return;
    }
    if (
      displayScene &&
      displayScene.id !== lastSpokenSceneRef.current &&
      displayScene.voiceoverText.trim() &&
      !dimAudio &&
      monitorVol > 0 &&
      typeof window !== 'undefined' &&
      'speechSynthesis' in window
    ) {
      lastSpokenSceneRef.current = displayScene.id;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(displayScene.voiceoverText);
      u.volume = monitorVol / 100;
      window.speechSynthesis.speak(u);
    }
  }, [shuttleRate, a1Muted, displayScene, dimAudio, monitorVol, project.audioClips]);

  // Live V1 Clip Visual Props (Keyframe-Animated + 3D Pitch/Yaw + Anchor + Resolve FX + Dynamic Zoom + Per-Clip Color!)
  const tr = evaluateSceneTransformAt(displayScene, displayLocalSec);
  const rawTr = displayScene?.transform;
  const trEnabled = rawTr?.enabled ?? true;
  const crop = displayScene?.crop ?? { enabled: true, left: 0, right: 0, top: 0, bottom: 0 };
  const cropEnabled = crop.enabled ?? true;
  const compositeEnabled = displayScene?.compositeEnabled ?? true;

  const localProgress01 = displayScene
    ? Math.max(0, Math.min(1, displayLocalSec / Math.max(0.1, displayScene.durationSec)))
    : 0;
  const fxVisuals = computeSceneFxVisuals(displayScene, localProgress01, viewerGuides.bypassColorAndFx);

  const effectiveGrade = getEffectiveColorGrade(project, displayScene);
  const gradeCss = viewerGuides.bypassColorAndFx ? '' : buildColorGradeFilter(effectiveGrade);
  const cssFilter = [gradeCss, fxVisuals.extraCssFilter].filter(Boolean).join(' ') || 'none';
  const vignetteStrength = viewerGuides.bypassColorAndFx ? 0 : getEffectiveVignette(effectiveGrade);

  const zoomMult = fxVisuals.extraScale;
  const scaleX = (trEnabled ? tr.zoom : 1) * (trEnabled && tr.flipH ? -1 : 1) * zoomMult;
  const scaleY = (trEnabled ? tr.zoomY : 1) * (trEnabled && tr.flipV ? -1 : 1) * zoomMult;
  const posX = (trEnabled ? tr.posX : 0) + fxVisuals.extraPosX;
  const posY = (trEnabled ? tr.posY : 0) + fxVisuals.extraPosY;
  const rotZ = trEnabled ? tr.rotation : 0;
  const pitchX = trEnabled ? rawTr?.pitch ?? 0 : 0;
  const yawY = trEnabled ? rawTr?.yaw ?? 0 : 0;
  const anchorX = 50 + (rawTr?.anchorX ?? 0);
  const anchorY = 50 + (rawTr?.anchorY ?? 0);

  // Live Video Transition Interpolation (last 0.65s of clip: Cross Dissolve / Dip to Black / Whip Pan)
  const displayIdx = sceneRanges.findIndex((r) => r.scene.id === displayScene?.id);
  const nextDisplayScene = displayIdx >= 0 ? sceneRanges[displayIdx + 1]?.scene : undefined;
  const transDur = Math.min(0.65, (displayScene?.durationSec ?? 3) * 0.35);
  const timeLeftInClip = displayScene ? Math.max(0, displayScene.durationSec - displayLocalSec) : 99;
  const transProg =
    displayScene && displayScene.transition !== 'cut' && timeLeftInClip < transDur
      ? Math.max(0, Math.min(1, 1 - timeLeftInClip / Math.max(0.05, transDur)))
      : 0;

  // Exact fitted Main Canvas pixel dimensions matching project.aspectRatio (16:9 / 9:16 / 1:1 / 2.39:1)
  const projectAspectNum =
    project.aspectRatio === '9:16'
      ? 9 / 16
      : project.aspectRatio === '1:1'
        ? 1
        : project.aspectRatio === '2.39:1'
          ? 2.39
          : 16 / 9;
  const canvasPad = canvasFullScreen ? 8 : 20;
  const availW = Math.max(160, viewportSize.w - canvasPad);
  const availH = Math.max(90, viewportSize.h - canvasPad);
  const mainCanvasW = Math.round(
    availW / availH > projectAspectNum ? availH * projectAspectNum : availW
  );
  const mainCanvasH = Math.round(mainCanvasW / projectAspectNum);
  const zoomPct = Math.round(viewerZoom * 100);
  const PRESET_ZOOMS = [25, 50, 75, 100, 150, 200, 300, 400];

  return (
    <div className="h-full flex bg-[#101012] overflow-hidden select-none">
      {/* LEFT VERTICAL STUDIO SIDEBAR RAIL (Media Pool | Effects | Index | Sound | Keyframes · Dual | Export | Mixer | Meta | Inspector) */}
      <aside className="w-11 shrink-0 bg-[#151518] border-r border-[#303036] py-1.5 flex flex-col items-center justify-between gap-1.5 z-30 relative overflow-y-auto overflow-x-hidden">
        <div className="flex flex-col items-center gap-1 w-full px-1">
          {(
            [
              { id: 'media', label: 'Media Pool', icon: Layers },
              { id: 'effects', label: 'Effects', icon: Sparkles },
              { id: 'index', label: 'Edit Index', icon: List },
              { id: 'sound', label: 'Sound Library', icon: Music },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = showLeft && leftTab === id;
            return (
              <button
                type="button"
                key={id}
                onClick={() => {
                  if (showLeft && leftTab === id) setShowLeft(false);
                  else {
                    setLeftTab(id);
                    setShowLeft(true);
                  }
                }}
                title={label}
                className={`relative w-8 h-8 rounded-[6px] flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
                  active
                    ? 'bg-[#1C1C20] text-[#F4F4F5] border border-[#F04B5B]'
                    : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C20] border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4" />
                {active && (
                  <span className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[#F04B5B]" />
                )}
              </button>
            );
          })}
          <button
            onClick={() => setShowKeyframes((v) => !v)}
            title="Keyframes — Toggle Interactive Transform Keyframes Strip"
            className={`relative w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer shrink-0 ${
              showKeyframes
                ? 'bg-amber-500/20 text-amber-300 border border-amber-400/45'
                : 'text-amber-400/80 hover:text-amber-300 hover:bg-white/[0.08] border border-transparent'
            }`}
          >
            <Diamond className="w-4 h-4" />
          </button>
        </div>

        <div className="w-5 h-px bg-white/10 shrink-0" />

        <div className="flex flex-col items-center gap-1 w-full px-1">
          <button
            onClick={() => setDualViewer((v) => !v)}
            title="Toggle Dual Viewer (Source + Timeline)"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer shrink-0 ${
              dualViewer
                ? 'bg-white/[0.14] text-white border border-white/25'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.08] border border-transparent'
            }`}
          >
            <Columns2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setQuickExportOpen((v) => !v)}
            title="Quick Export directly from Edit Page"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer shrink-0 ${
              quickExportOpen
                ? 'bg-[#F04B5B] text-white shadow-lg shadow-[#F04B5B]/30'
                : 'text-zinc-300 hover:text-white hover:bg-white/[0.08] border border-transparent'
            }`}
          >
            <Download className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowMixer((v) => !v)}
            title="Toggle Edit Audio Mixer (Shift+5)"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer shrink-0 ${
              showMixer
                ? 'bg-[#F04B5B]/18 text-white border border-[#F04B5B]/50'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.08] border border-transparent'
            }`}
          >
            <SlidersVertical className="w-4 h-4" />
          </button>
          <button
            onClick={() => {
              setShowInspector(true);
              setRequestedInspectorTab({ tab: 'file', nonce: Date.now() });
            }}
            title="Inspect Clip Metadata & File Properties"
            className="w-8 h-8 rounded-lg flex items-center justify-center text-zinc-400 hover:text-white hover:bg-white/[0.08] border border-transparent cursor-pointer transition-all shrink-0"
          >
            <FileText className="w-4 h-4" />
          </button>
          <button
            onClick={() => setShowInspector((v) => !v)}
            title="Toggle Inspector Panel"
            className={`w-8 h-8 rounded-lg flex items-center justify-center transition-all cursor-pointer shrink-0 ${
              showInspector
                ? 'bg-[#F04B5B]/18 text-white border border-[#F04B5B]/50'
                : 'text-zinc-400 hover:text-white hover:bg-white/[0.08] border border-transparent'
            }`}
          >
            <PanelRight className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Export Popover docked cleanly outside the left rail (zero overlap) */}
        {quickExportOpen && (
          <div className="fixed bottom-16 left-14 z-[150] w-64 rounded-lg resolve-menu-dropdown p-3 space-y-2 text-[11px] shadow-2xl">
            <div className="flex items-center justify-between border-b border-white/10 pb-1.5">
              <span className="font-semibold text-white">Quick Export</span>
              <button onClick={() => setQuickExportOpen(false)} className="text-zinc-400 hover:text-white cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            {quickExportProgress !== null && (
              <div className="space-y-1">
                <div className="flex justify-between text-[10px] font-mono text-[#FCA5A5]">
                  <span>Rendering Timeline...</span>
                  <span>{quickExportProgress}%</span>
                </div>
                <div className="h-1.5 bg-[#121212] rounded overflow-hidden">
                  <div style={{ width: `${quickExportProgress}%` }} className="h-full bg-[#F04B5B] transition-all" />
                </div>
              </div>
            )}
            <button
              disabled={quickExportProgress !== null}
              onClick={async () => {
                setQuickExportProgress(5);
                try {
                  const blob = await renderAnimaticPreviewFallback(project, project.scenes, {
                    width: 1280,
                    height: 720,
                    fps: project.fps,
                    includeSubtitles: true,
                    includeAudio: true,
                    onProgress: (p) => setQuickExportProgress(p),
                  });
                  triggerBlobDownload(blob, `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'edit'}-quick.webm`);
                  setQuickExportOpen(false);
                } finally {
                  setQuickExportProgress(null);
                }
              }}
              className="w-full btn-studio btn-primary py-1.5 text-xs disabled:opacity-50"
            >
              {quickExportProgress !== null ? <Loader2 className="w-4 h-4 animate-spin" /> : <Film className="w-4 h-4" />}
              <span>Export 720p Timeline Video</span>
            </button>
            <button
              onClick={async () => {
                const rate = systemPreferences.audioSampleRate || 48000;
                const wav = await renderMasterAudioToWavBlob(project, rate);
                triggerBlobDownload(wav, `${project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'edit'}-master.wav`);
                setQuickExportOpen(false);
              }}
              className="w-full btn-studio btn-secondary py-1.5 text-[11px]"
            >
              Export Audio Master (.wav)
            </button>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => {
                  exportDaVinciFcpxml(project);
                  setQuickExportOpen(false);
                }}
                className="btn-studio btn-secondary py-1.5 text-[10.5px]"
              >
                Resolve .fcpxml
              </button>
              <button
                onClick={() => {
                  exportCmx3600Edl(project);
                  setQuickExportOpen(false);
                }}
                className="btn-studio btn-secondary py-1.5 text-[10.5px]"
              >
                CMX 3600 .edl
              </button>
            </div>
            <button
              onClick={() => {
                setQuickExportOpen(false);
                setActivePage('deliver');
              }}
              className="w-full text-center text-[10.5px] text-[#FCA5A5] hover:underline pt-1 cursor-pointer"
            >
              Open Full Deliver Workspace →
            </button>
          </div>
        )}
      </aside>

      {/* MAIN EDIT COLUMN (Upper Workspace + Timeline + Resizable Mixer) */}
      <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden">

      {/* UPPER RESIZABLE WORKSPACE: Left Panel | Viewer(s) | Inspector | Mixer */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showLeft && (
          <>
            <EditLeftPanel
              width={leftWidth}
              tab={leftTab}
              sceneRanges={sceneRanges}
              activeScene={activeScene}
              onSelectScene={(id, startSec) => {
                setSelectedOverlayId(null);
                setSelectedSceneId(id);
                setPlayheadSec(startSec);
              }}
              onSelectOverlay={(id) => {
                setSelectedSubtitleId(null);
                setSelectedOverlayId(id);
              }}
              onInsertAtPlayhead={handleInsertAtPlayhead}
              onAppliedFx={() => {
                setSelectedOverlayId(null);
                setSelectedSubtitleId(null);
                setShowInspector(true);
                setRequestedInspectorTab({ tab: 'effects', nonce: Date.now() });
              }}
            />
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setLeftWidth((w) => Math.max(220, Math.min(480, w + dx)))}
              onReset={() => setLeftWidth(285)}
            />
          </>
        )}

        {/* CENTER: DUAL OR SINGLE RESOLVE VIEWER (Supports Full Screen Canvas Mode!) */}
        <section
          ref={viewerSectionRef}
          className={
            canvasFullScreen
              ? 'fixed inset-0 z-[120] bg-[#050608] flex flex-col overflow-hidden'
              : 'flex-1 bg-[#1C1C1C] flex flex-col min-w-[260px] overflow-hidden'
          }
        >
          <div className="h-8 resolve-panel-header px-3 flex items-center justify-between gap-2 text-[10px] text-zinc-400 shrink-0">
            <div className="flex items-center gap-1.5">
              <select
                value={viewerZoomMode === 'fit' ? 'fit' : String(zoomPct)}
                onChange={(e) => {
                  const val = e.target.value;
                  if (val === 'fit') {
                    resetCanvasView();
                  } else {
                    const next = Math.max(0.25, Math.min(6, Number(val) / 100));
                    setViewerZoomMode('custom');
                    setViewerZoom(next);
                    if (next <= 1) setCanvasPan({ x: 0, y: 0 });
                  }
                }}
                className="bg-[#171717] border border-[#323232] rounded px-1.5 py-0.5 text-zinc-200 focus:outline-none cursor-pointer font-mono"
                title="Canvas Zoom (Use Mouse Scroll on Canvas to Zoom In / Out)"
              >
                <option value="fit">Fit</option>
                {viewerZoomMode === 'custom' && !PRESET_ZOOMS.includes(zoomPct) && (
                  <option value={String(zoomPct)}>{zoomPct}%</option>
                )}
                {PRESET_ZOOMS.map((p) => (
                  <option key={p} value={String(p)}>
                    {p}%
                  </option>
                ))}
              </select>
              {viewerZoomMode === 'custom' && (
                <button
                  onClick={resetCanvasView}
                  className="px-1.5 py-0.5 rounded bg-[#292929] hover:bg-[#323232] text-cyan-300 text-[9px] font-mono cursor-pointer"
                  title="Reset Canvas Zoom & Pan to Fit (Double-Click Canvas)"
                >
                  Fit
                </button>
              )}
              <span className="resolve-timecode text-zinc-400 hidden md:inline" title="Current Clip Offset Timecode">
                {toTimecode(displayLocalSec, project.fps).replace(/^01:/, '00:')}
              </span>
              {shuttleRate !== 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#F87171]/20 text-rose-300 font-mono text-[9px] font-bold">
                  {shuttleRate > 0 ? `${shuttleRate}x ▶` : `◀ ${Math.abs(shuttleRate)}x`}
                </span>
              )}
            </div>
            <div className="relative flex items-center gap-1 min-w-0">
              <button
                onClick={() => setTimelineMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1 text-zinc-200 font-medium truncate hover:text-white cursor-pointer"
                title="Timeline Quick Info & Actions"
              >
                <span className="truncate">
                  Timeline 1 {displayScene ? `— S${displayScene.order}: ${displayScene.title}` : ''} ({project.aspectRatio})
                </span>
                <ChevronDown className="w-3 h-3 shrink-0 opacity-70" />
              </button>
              {displayScene && <ShotSyncBadge shot={displayScene} asClip />}
              {timelineMenuOpen && (
                <div className="absolute top-6 left-1/2 -translate-x-1/2 z-50 w-52 rounded resolve-menu-dropdown p-1.5 space-y-1 text-[10px] shadow-2xl">
                  <div className="px-2 py-1 text-zinc-400 border-b border-[#323232]">
                    {project.scenes.length} Clips · {project.fps} fps · {Math.round(totalSec)}s
                  </div>
                  <button
                    onClick={() => {
                      setPlayheadSec(0);
                      setTimelineMenuOpen(false);
                    }}
                    className="w-full text-left px-2 py-1 rounded hover:bg-[#323232] text-zinc-200 cursor-pointer"
                  >
                    Jump to Timeline Start (Home)
                  </button>
                  <button
                    onClick={() => {
                      clearInOut();
                      setTimelineMenuOpen(false);
                    }}
                    className="w-full text-left px-2 py-1 rounded hover:bg-[#323232] text-zinc-200 cursor-pointer"
                  >
                    Clear In / Out Marks (Alt+X)
                  </button>
                  <button
                    onClick={() => {
                      handleZoomToFit();
                      setTimelineMenuOpen(false);
                    }}
                    className="w-full text-left px-2 py-1 rounded hover:bg-[#323232] text-zinc-200 cursor-pointer"
                  >
                    Toggle Zoom to Fit (Shift+Z)
                  </button>
                </div>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0 relative">
              <span className="resolve-timecode text-zinc-100 font-semibold">{toTimecode(playheadSec, project.fps)}</span>
              <EditViewerToolbarControls
                state={viewerGuides}
                onChange={(patch) => setViewerGuides((prev) => ({ ...prev, ...patch }))}
              />
              <button
                onClick={toggleCanvasFullScreen}
                className={`btn-studio p-1 ${canvasFullScreen ? 'btn-primary' : 'btn-ghost hover:!text-white'}`}
                title={canvasFullScreen ? 'Exit Full Screen Canvas (Esc)' : 'Full Screen Canvas (Ctrl+F)'}
              >
                {canvasFullScreen ? (
                  <Minimize2 className="w-3.5 h-3.5" />
                ) : (
                  <Maximize2 className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                onClick={() => setViewerMenuOpen((v) => !v)}
                className="btn-studio btn-ghost p-1"
                title="Viewer Options"
              >
                <MoreHorizontal className="w-3.5 h-3.5" />
              </button>
              {viewerMenuOpen && (
                <div className="absolute top-7 right-0 z-50 w-44 rounded resolve-menu-dropdown p-1.5 space-y-1 text-[10px] shadow-2xl">
                  <button
                    onClick={() => {
                      setViewerGuides((g) => ({ ...g, rulers: !g.rulers }));
                      setViewerMenuOpen(false);
                    }}
                    className="w-full text-left px-2 py-1 rounded hover:bg-[#323232] text-zinc-200 cursor-pointer"
                  >
                    {viewerGuides.rulers ? 'Hide Viewer Rulers' : 'Show Viewer Rulers'}
                  </button>
                  <button
                    onClick={() => {
                      setViewerGuides((g) => ({ ...g, safeAction: !g.safeAction, safeTitle: !g.safeTitle }));
                      setViewerMenuOpen(false);
                    }}
                    className="w-full text-left px-2 py-1 rounded hover:bg-[#323232] text-zinc-200 cursor-pointer"
                  >
                    Toggle Safe Area Guides
                  </button>
                  <button
                    onClick={() => {
                      resetCanvasView();
                      setViewerMenuOpen(false);
                    }}
                    className="w-full text-left px-2 py-1 rounded hover:bg-[#323232] text-zinc-200 cursor-pointer"
                  >
                    Reset Zoom &amp; Pan (Z)
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Monitor Canvas Area */}
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Optional Source Viewer with Mark-In/Out Subclip Insertion (Dual Mode) */}
            {dualViewer && !canvasFullScreen && (
              <div
                className={`flex-1 border-r border-[#292929] flex flex-col justify-between p-2.5 gap-2 relative min-w-0 ${
                  uiPreferences.grayViewerBackground ? 'bg-[#292929]' : 'bg-[#121212]'
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[10px]">
                  <span className="uppercase tracking-wider font-mono text-zinc-400 truncate">
                    Source Monitor — {activeScene?.title || 'No Clip'}
                  </span>
                  <span className="font-mono text-cyan-300 shrink-0">
                    In {sourceInSec.toFixed(1)}s · Out {Math.max(sourceInSec + 0.5, Math.min(activeScene?.durationSec ?? 4, sourceOutSec)).toFixed(1)}s
                  </span>
                </div>

                <div className="flex-1 min-h-0 flex items-center justify-center overflow-hidden rounded bg-black/50">
                  {activeScene?.videoUrl ? (
                    <video
                      ref={sourceVideoRef}
                      src={activeScene.videoUrl}
                      controls
                      playsInline
                      className="max-h-full max-w-full object-contain rounded"
                    />
                  ) : activeScene?.endFrame.imageUrl || activeScene?.startFrame.imageUrl ? (
                    <img
                      src={activeScene.endFrame.imageUrl || activeScene.startFrame.imageUrl}
                      alt="Source"
                      className="max-h-full max-w-full object-contain rounded"
                    />
                  ) : (
                    <div className="text-center text-[11px] text-zinc-500 space-y-1">
                      <Film className="w-6 h-6 mx-auto text-zinc-600" />
                      <div>Source Frame Preview</div>
                    </div>
                  )}
                </div>

                {activeScene && (
                  <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px] pt-1 border-t border-white/[0.08]">
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          const t = sourceVideoRef.current?.currentTime ?? 0;
                          const clamped = Math.max(0, Math.min((activeScene.durationSec || 4) - 0.5, Number(t.toFixed(2))));
                          setSourceInSec(clamped);
                          if (sourceOutSec <= clamped) setSourceOutSec(Number(Math.min(activeScene.durationSec || 4, clamped + 1).toFixed(2)));
                        }}
                        className="h-6 px-2 rounded bg-white/[0.07] hover:bg-white/[0.14] text-cyan-300 font-mono cursor-pointer"
                      >
                        Set In
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const dur = activeScene.durationSec || 4;
                          const t = sourceVideoRef.current?.currentTime && sourceVideoRef.current.currentTime > sourceInSec
                            ? sourceVideoRef.current.currentTime
                            : dur;
                          setSourceOutSec(Math.max(sourceInSec + 0.5, Math.min(dur, Number(t.toFixed(2)))));
                        }}
                        className="h-6 px-2 rounded bg-white/[0.07] hover:bg-white/[0.14] text-cyan-300 font-mono cursor-pointer"
                      >
                        Set Out
                      </button>
                    </div>
                    <button
                      type="button"
                      disabled={v1Locked}
                      onClick={() => {
                        const durMax = activeScene.durationSec || 4;
                        const sIn = Math.max(0, Math.min(durMax - 0.5, sourceInSec));
                        const sOut = Math.max(sIn + 0.5, Math.min(durMax, sourceOutSec));
                        const subDur = Number((sOut - sIn).toFixed(2));
                        handleInsertAtPlayhead({
                          title: `${activeScene.title} (Subclip)`,
                          visualPrompt: activeScene.visualPrompt,
                          description: activeScene.description,
                          durationSec: subDur,
                          trimStartSec: sIn,
                          trimEndSec: sOut,
                          cameraMove: activeScene.cameraMove,
                          lighting: activeScene.lighting,
                          characterIds: [...activeScene.characterIds],
                          startFrame: { ...activeScene.startFrame },
                          endFrame: { ...activeScene.endFrame },
                          videoUrl: activeScene.videoUrl,
                          videoMediaId: activeScene.videoMediaId,
                          videoStatus: activeScene.videoStatus,
                        });
                      }}
                      className="h-6 px-2.5 rounded bg-[#F04B5B] hover:bg-[#DC2626] disabled:opacity-40 text-white font-medium cursor-pointer"
                    >
                      Insert Subclip ({Math.max(0.5, Math.min(activeScene.durationSec || 4, sourceOutSec) - sourceInSec).toFixed(1)}s)
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Outer Neutral Viewport Backdrop (ONLY hosts the centered Main Canvas — NOTHING renders outside Main Canvas!) */}
            <div
              ref={viewportRef}
              onDoubleClick={() => {
                if (!transformOverlay) resetCanvasView();
              }}
              onPointerDown={(e) => {
                // Middle-click OR Alt+drag OR left-drag while zoomed in (when Transform Overlay is off) pans the Main Canvas
                const wantsPan =
                  e.button === 1 || e.altKey || (e.button === 0 && !transformOverlay && viewerZoom > 1);
                if (wantsPan) {
                  e.preventDefault();
                  setIsPanningCanvas(true);
                  panDragRef.current = {
                    startX: e.clientX,
                    startY: e.clientY,
                    origX: canvasPan.x,
                    origY: canvasPan.y,
                  };
                  e.currentTarget.setPointerCapture(e.pointerId);
                }
              }}
              onPointerMove={(e) => {
                if (panDragRef.current) {
                  const dx = e.clientX - panDragRef.current.startX;
                  const dy = e.clientY - panDragRef.current.startY;
                  setCanvasPan({
                    x: Math.round(panDragRef.current.origX + dx),
                    y: Math.round(panDragRef.current.origY + dy),
                  });
                } else if (overlayDragRef.current) {
                  const dx = (e.clientX - overlayDragRef.current.startX) / (viewerZoom * 4);
                  const dy = (e.clientY - overlayDragRef.current.startY) / (viewerZoom * 3);
                  updateOverlayClip(overlayDragRef.current.id, {
                    posX: Math.max(-50, Math.min(50, Math.round(overlayDragRef.current.origPosX + dx))),
                    posY: Math.max(-50, Math.min(50, Math.round(overlayDragRef.current.origPosY + dy))),
                  });
                } else if (clipDragRef.current && displayScene && !v1Locked) {
                  const dx = (e.clientX - clipDragRef.current.startX) / viewerZoom;
                  const dy = (e.clientY - clipDragRef.current.startY) / viewerZoom;
                  updateScene(displayScene.id, {
                    transform: {
                      zoom: displayScene.transform?.zoom ?? 1,
                      rotation: displayScene.transform?.rotation ?? 0,
                      opacity: displayScene.transform?.opacity ?? 100,
                      ...displayScene.transform,
                      posX: Math.round(clipDragRef.current.origPosX + dx),
                      posY: Math.round(clipDragRef.current.origPosY + dy),
                    },
                  });
                }
              }}
              onPointerUp={() => {
                panDragRef.current = null;
                clipDragRef.current = null;
                overlayDragRef.current = null;
                setIsPanningCanvas(false);
              }}
              onPointerCancel={() => {
                panDragRef.current = null;
                clipDragRef.current = null;
                overlayDragRef.current = null;
                setIsPanningCanvas(false);
              }}
              className={`flex-1 relative flex items-center justify-center overflow-hidden transition-colors ${
                uiPreferences.grayViewerBackground ? 'bg-[#292929]' : 'bg-[#121212]'
              } ${isPanningCanvas ? 'cursor-grabbing' : viewerZoom > 1 && !transformOverlay ? 'cursor-grab' : ''}`}
            >
              {/* === MAIN CANVAS: STRICTLY CLIPPED (overflow-hidden) — ALL V1/V2/FX/SUBTITLES/GUIDES LIVE ONLY INSIDE HERE === */}
              <div
                style={{
                  width: `${mainCanvasW}px`,
                  height: `${mainCanvasH}px`,
                  transform: `translate(${canvasPan.x}px, ${canvasPan.y}px) scale(${viewerZoom})`,
                  transformOrigin: 'center center',
                }}
                onPointerDown={(e) => {
                  if (transformOverlay && e.button === 0 && !e.altKey && displayScene && !v1Locked) {
                    e.stopPropagation();
                    clipDragRef.current = {
                      startX: e.clientX,
                      startY: e.clientY,
                      origPosX: displayScene.transform?.posX ?? 0,
                      origPosY: displayScene.transform?.posY ?? 0,
                    };
                    viewportRef.current?.setPointerCapture(e.pointerId);
                  }
                }}
                className={`relative shrink-0 overflow-hidden bg-black ${
                  displayScene || visibleOverlaysAtPlayhead.length > 0
                    ? 'shadow-[0_0_0_1px_rgba(255,255,255,0.09),0_18px_48px_rgba(0,0,0,0.85)]'
                    : ''
                } ${transformOverlay ? 'cursor-move' : ''}`}
              >
                {/* Fusion Repeat FX Clones Behind Main Clip (Strictly Inside Main Canvas) */}
                {v1Visible &&
                  fxVisuals.repeatConfig &&
                  displayScene?.startFrame.imageUrl &&
                  Array.from({ length: fxVisuals.repeatConfig.copies }, (_, idx) => {
                    const step = idx + 1;
                    const rep = fxVisuals.repeatConfig!;
                    const cloneScale = Math.pow(rep.size, step);
                    return (
                      <img
                        key={`rep_${step}`}
                        src={displayScene.startFrame.upscaledUrl || displayScene.startFrame.imageUrl}
                        alt=""
                        style={{
                          transform: `translate(${posX + rep.xPos * 160 * step}px, ${posY + rep.yPos * 120 * step}px) scale(${scaleX * cloneScale}, ${scaleY * cloneScale}) rotate(${rotZ + rep.angle * step}deg)`,
                          opacity: Math.max(0.08, (rep.blend * (tr.opacity / 100)) / (step + 0.6)),
                          filter: cssFilter,
                        }}
                        className="w-full h-full object-contain absolute inset-0 pointer-events-none"
                      />
                    );
                  })}

                {/* V1 MAIN VIDEO LAYER (3D Pitch/Yaw + Anchor + Crop + Resolve FX — Strictly Clipped to Main Canvas) */}
                {v1Visible && (
                  <div
                    style={{
                      transformOrigin: `${anchorX}% ${anchorY}%`,
                      transform: `perspective(900px) translate(${posX}px, ${posY}px) scale(${scaleX}, ${scaleY}) rotate(${rotZ}deg) rotateX(${pitchX}deg) rotateY(${yawY}deg)`,
                      opacity: compositeEnabled ? tr.opacity / 100 : 1,
                      filter: cssFilter,
                      clipPath: cropEnabled
                        ? `inset(${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%)`
                        : undefined,
                      mixBlendMode: compositeEnabled ? displayScene?.compositeMode ?? 'normal' : 'normal',
                      border: fxVisuals.pipBorderPx ? `${fxVisuals.pipBorderPx}px solid #FFFFFF` : undefined,
                    }}
                    className={`absolute inset-0 w-full h-full transition-transform duration-75 flex items-center justify-center ${
                      transformOverlay ? 'ring-1 ring-inset ring-cyan-400' : ''
                    }`}
                  >
                    {displayScene?.videoUrl ? (
                      <video
                        ref={videoElRef}
                        key={displayScene.videoUrl}
                        src={displayScene.videoUrl}
                        muted={dimAudio || monitorVol === 0}
                        loop
                        playsInline
                        className="w-full h-full object-contain"
                      />
                    ) : displayScene?.startFrame.imageUrl ? (
                      <img
                        src={displayScene.startFrame.upscaledUrl || displayScene.startFrame.imageUrl}
                        alt={displayScene.title}
                        className="w-full h-full object-contain"
                      />
                    ) : (
                      <div className="w-full h-full bg-black" />
                    )}

                    {/* On-Screen Transform Bounding Handles */}
                    {transformOverlay && (
                      <>
                        <span className="w-2.5 h-2.5 bg-white border border-cyan-500 absolute top-0.5 left-0.5 pointer-events-none" />
                        <span className="w-2.5 h-2.5 bg-white border border-cyan-500 absolute top-0.5 right-0.5 pointer-events-none" />
                        <span className="w-2.5 h-2.5 bg-white border border-cyan-500 absolute bottom-0.5 left-0.5 pointer-events-none" />
                        <span className="w-2.5 h-2.5 bg-white border border-cyan-500 absolute bottom-0.5 right-0.5 pointer-events-none" />
                      </>
                    )}
                  </div>
                )}

                {/* LIVE TRANSITION PASS (Cross Dissolve / Dip to Color / Whip Pan) */}
                {v1Visible && transProg > 0 && displayScene?.transition === 'fade-black' && (
                  <div
                    className="pointer-events-none absolute inset-0 z-[9] bg-black"
                    style={{ opacity: transProg }}
                  />
                )}
                {v1Visible &&
                  transProg > 0 &&
                  (displayScene?.transition === 'crossfade' || displayScene?.transition === 'whip-pan') &&
                  nextDisplayScene && (
                    <div
                      className="pointer-events-none absolute inset-0 z-[9] flex items-center justify-center bg-black"
                      style={{
                        opacity: displayScene.transition === 'crossfade' ? transProg : 1,
                        transform:
                          displayScene.transition === 'whip-pan'
                            ? `translateX(${Math.round((1 - transProg) * 100)}%)`
                            : undefined,
                        filter:
                          displayScene.transition === 'whip-pan'
                            ? `blur(${Math.round(Math.sin(transProg * Math.PI) * 8)}px)`
                            : undefined,
                      }}
                    >
                      {nextDisplayScene.startFrame.imageUrl ? (
                        <img
                          src={nextDisplayScene.startFrame.upscaledUrl || nextDisplayScene.startFrame.imageUrl}
                          alt=""
                          className="w-full h-full object-contain"
                        />
                      ) : (
                        <div className="w-full h-full bg-[#171717] flex items-center justify-center text-xs text-zinc-400">
                          S{nextDisplayScene.order}: {nextDisplayScene.title}
                        </div>
                      )}
                    </div>
                  )}

                {/* Live Resolve FX Visual Overlays: Glow, Haze, Lens Flare, Scanlines, Analog Noise */}
                {fxVisuals.glowStrength > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0 z-10 mix-blend-screen"
                    style={{
                      background: `radial-gradient(circle at 50% 45%, rgba(255,245,220,${(fxVisuals.glowStrength * 0.45).toFixed(2)}), transparent 70%)`,
                    }}
                  />
                )}
                {fxVisuals.hazeStrength > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0 z-10"
                    style={{
                      background: `linear-gradient(180deg, rgba(180,210,240,${(fxVisuals.hazeStrength * 0.35).toFixed(2)}), rgba(255,210,170,${(fxVisuals.hazeStrength * 0.25).toFixed(2)}))`,
                    }}
                  />
                )}
                {fxVisuals.flare && (
                  <div
                    className="pointer-events-none absolute inset-0 z-10 mix-blend-screen"
                    style={{
                      background: `radial-gradient(circle at ${fxVisuals.flare.posX * 100}% ${fxVisuals.flare.posY * 100}%, rgba(255,235,190,${(fxVisuals.flare.brightness * 0.85).toFixed(2)}) 0%, rgba(56,189,248,${(fxVisuals.flare.brightness * 0.3).toFixed(2)}) 18%, transparent 52%)`,
                    }}
                  />
                )}
                {fxVisuals.scanlinesOpacity > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0 z-10"
                    style={{
                      opacity: fxVisuals.scanlinesOpacity,
                      backgroundImage:
                        'repeating-linear-gradient(0deg, rgba(0,0,0,0.65) 0px, rgba(0,0,0,0.65) 1px, transparent 1px, transparent 4px)',
                    }}
                  />
                )}
                {fxVisuals.analogNoise > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0 z-10 mix-blend-overlay"
                    style={{
                      opacity: fxVisuals.analogNoise * 0.55,
                      backgroundImage:
                        'repeating-radial-gradient(circle at 20% 30%, rgba(255,255,255,0.22) 0, rgba(0,0,0,0.22) 2px, transparent 3px)',
                    }}
                  />
                )}

                {/* V2 LIVE OVERLAYS / RESOLVE TITLES (Strictly Inside Main Canvas!) */}
                {visibleOverlaysAtPlayhead.map((ov) => {
                  const ds = ov.dropShadow;
                  const bg = ov.background;
                  const textShadow = ds?.enabled
                    ? `${ds.offsetX}px ${ds.offsetY}px ${ds.blur}px ${ds.color}`
                    : '0 2px 8px rgba(0,0,0,0.75)';
                  return (
                    <div
                      key={ov.id}
                      onClick={() => setSelectedOverlayId(ov.id)}
                      style={{
                        opacity: ov.opacity / 100,
                        mixBlendMode: ov.compositeMode,
                      }}
                      className="absolute inset-0 flex items-center justify-center pointer-events-none z-10"
                    >
                      {ov.kind === 'solid' && (
                        <div className="w-full h-full" style={{ backgroundColor: ov.bgColor }} />
                      )}
                      {ov.kind === 'gradient' && (
                        <div
                          className="w-full h-full"
                          style={{
                            background: `linear-gradient(135deg, ${ov.color}99 0%, ${ov.bgColor}cc 100%)`,
                          }}
                        />
                      )}
                      {(ov.kind === 'title' || ov.kind === 'lower-third') && (
                        <div
                          onPointerDown={(e) => {
                            if (e.button !== 0 || e.altKey) return;
                            e.stopPropagation();
                            setSelectedSubtitleId(null);
                            setSelectedOverlayId(ov.id);
                            overlayDragRef.current = {
                              id: ov.id,
                              startX: e.clientX,
                              startY: e.clientY,
                              origPosX: ov.posX,
                              origPosY: ov.posY,
                            };
                            viewportRef.current?.setPointerCapture(e.pointerId);
                          }}
                          title="Click to select • Drag to reposition Title on Main Canvas"
                          style={{
                            transform: `translate(${ov.posX * 4}px, ${ov.posY * 3}px) scale(${ov.zoom ?? 1}) rotate(${ov.rotation ?? 0}deg)`,
                            textAlign: ov.align ?? (ov.kind === 'lower-third' ? 'left' : 'center'),
                            backgroundColor: bg?.enabled
                              ? `${bg.color}${Math.round((bg.opacity / 100) * 255)
                                  .toString(16)
                                  .padStart(2, '0')}`
                              : ov.kind === 'lower-third'
                                ? 'rgba(0,0,0,0.72)'
                                : 'transparent',
                            border:
                              bg?.enabled && bg.outlineWidth > 0
                                ? `${bg.outlineWidth}px solid ${bg.outlineColor}`
                                : selectedOverlayId === ov.id
                                  ? '1px dashed rgba(34,211,238,0.8)'
                                  : undefined,
                            borderLeft:
                              !bg?.enabled && ov.kind === 'lower-third'
                                ? `4px solid ${ov.bgColor}`
                                : undefined,
                            borderRadius: bg?.enabled ? `${Math.round(bg.cornerRadius * 48)}px` : '4px',
                            minWidth: bg?.enabled ? `${Math.round(bg.width * 240)}px` : undefined,
                            padding: bg?.enabled || ov.kind === 'lower-third' ? '10px 18px' : '0 16px',
                            backdropFilter: bg?.enabled ? 'blur(8px)' : undefined,
                          }}
                          className="pointer-events-auto cursor-move select-none"
                        >
                          <div
                            style={{
                              color: ov.color,
                              fontSize: `${ov.fontSize}px`,
                              fontFamily: ov.fontFamily || 'Inter, sans-serif',
                              fontWeight: ov.fontWeight || '800',
                              textShadow,
                            }}
                            className="tracking-tight leading-tight whitespace-pre-wrap"
                          >
                            {ov.text}
                          </div>
                          {ov.subtext && (
                            <div className="text-xs tracking-widest uppercase text-zinc-300 mt-1 drop-shadow">
                              {ov.subtext}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {/* Color Vignette (Strictly Inside Main Canvas) */}
                {vignetteStrength > 0 && (
                  <div
                    className="pointer-events-none absolute inset-0 z-10"
                    style={{
                      boxShadow: `inset 0 0 ${vignetteStrength * 2.2}px rgba(0,0,0,${vignetteStrength / 100})`,
                    }}
                  />
                )}

                {/* ST1 Timed Subtitles or Voiceover Fallback (Strictly Inside Main Canvas) */}
                {uiPreferences.showSubtitleRegions &&
                  st1Visible &&
                  (activeSubAtPlayhead?.text || (subtitles.length === 0 && displayScene?.voiceoverText)) && (
                    <div
                      style={{ bottom: `${subStyle.posY}%` }}
                      className="absolute left-4 right-4 flex justify-center pointer-events-none z-20"
                    >
                      <div
                        style={{
                          fontSize: `${Math.max(12, Math.round(subStyle.fontSize * 0.65))}px`,
                          color: subStyle.preset === 'reels-pop' ? subStyle.accentColor : subStyle.color,
                          textShadow:
                            subStyle.preset === 'cyber-glow'
                              ? `0 0 12px ${subStyle.accentColor}, 0 2px 4px #000`
                              : '0 2px 4px rgba(0,0,0,0.95)',
                        }}
                        className={`px-3.5 py-1 rounded text-center max-w-[90%] leading-snug ${
                          subStyle.preset === 'cinema'
                            ? 'bg-black/75 backdrop-blur-xs border border-white/10 font-medium'
                            : subStyle.preset === 'reels-pop'
                              ? 'bg-black/85 font-extrabold uppercase tracking-wide border border-amber-400/40 shadow-xl'
                              : subStyle.preset === 'netflix-bold'
                                ? 'font-extrabold tracking-tight'
                                : 'bg-black/55 font-bold'
                        }`}
                      >
                        {activeSubAtPlayhead?.text || displayScene?.voiceoverText}
                      </div>
                    </div>
                  )}

                {/* Social Media / Broadcast Aspect Masks, Safe Area Guides & Rulers (Only when active clip exists) */}
                {displayScene && (
                  <ViewerGuideCanvasOverlay
                    state={viewerGuides}
                    globalSafeGuides={uiPreferences.showSafeAreaGuides}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Scrubber + Resolve 21 Transport Controls */}
          <div className="bg-[#1C1C1C] border-t border-[#292929] px-3 py-1.5 space-y-1.5 shrink-0">
            {/* Scrubber track with visible Mark In / Mark Out range & Markers */}
            <div className="relative flex items-center h-4">
              {(project.markInSec != null || project.markOutSec != null) && (
                <div
                  style={{
                    left: `${((project.markInSec ?? 0) / totalSec) * 100}%`,
                    width: `${Math.max(1, (((project.markOutSec ?? totalSec) - (project.markInSec ?? 0)) / totalSec) * 100)}%`,
                  }}
                  className="absolute top-1.5 bottom-1.5 bg-cyan-400/35 border-x-2 border-cyan-400 rounded-xs pointer-events-none"
                />
              )}
              {markers.map((mk) => (
                <span
                  key={mk.id}
                  style={{ left: `${(mk.sec / totalSec) * 100}%` }}
                  className="absolute top-0.5 w-1.5 h-1.5 -ml-[3px] rotate-45 bg-cyan-400 pointer-events-none"
                />
              ))}
              <input
                type="range"
                min={0}
                max={totalSec}
                step={0.04}
                value={playheadSec}
                onChange={(e) => {
                  setPlayInOutActive(false);
                  setPlayheadSec(Number(e.target.value));
                }}
                className="w-full relative z-10"
              />
            </div>

            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setTransformOverlay((v) => !v)}
                  className={`btn-studio px-1.5 py-1 text-[10px] ${
                    transformOverlay ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'
                  }`}
                  title="Toggle On-Screen Transform/Crop Overlay (Shift+`)"
                >
                  <Crop className="w-3.5 h-3.5" />
                </button>
                <select
                  value={viewerOverlayMode}
                  onChange={(e) => {
                    setViewerOverlayMode(e.target.value as typeof viewerOverlayMode);
                    setTransformOverlay(true);
                  }}
                  className="h-6 px-1 rounded bg-[#171717] border border-[#323232] text-[10px] text-zinc-300 cursor-pointer"
                  title="Viewer Overlay Mode"
                >
                  <option value="transform">Transform</option>
                  <option value="crop">Crop</option>
                  <option value="dynamic-zoom">Dynamic Zoom</option>
                </select>
                <button
                  onClick={() => {
                    const step = 1 / project.fps;
                    setShuttleRate(0);
                    setPlayheadSec(Math.max(0, playheadSec - step));
                  }}
                  className="btn-studio btn-ghost p-1.5 hidden sm:inline-flex"
                  title="Step Back 1 Frame (Left Arrow)"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    const step = 1 / project.fps;
                    setShuttleRate(0);
                    setPlayheadSec(Math.min(totalSec, playheadSec + step));
                  }}
                  className="btn-studio btn-ghost p-1.5 hidden sm:inline-flex"
                  title="Step Forward 1 Frame (Right Arrow)"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>

              {/* Main Transport Buttons: Start | Reverse | Stop | Play/Pause | FastFwd | End | Loop */}
              <div className="flex items-center justify-center gap-1">
                <button
                  onClick={() => {
                    setShuttleRate(0);
                    setPlayheadSec(0);
                  }}
                  className="btn-studio btn-ghost p-1.5"
                  title="Jump to Timeline Start (Home)"
                >
                  <SkipBack className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    setPlayInOutActive(false);
                    setShuttleRate((r) => (r >= 0 ? -1 : r === -1 ? -2 : -4));
                  }}
                  className={`btn-studio p-1.5 ${shuttleRate < 0 ? 'btn-primary' : 'btn-ghost'}`}
                  title="Reverse Shuttle (J)"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  onClick={() => {
                    setShuttleRate(0);
                    setPlayInOutActive(false);
                  }}
                  className="btn-studio btn-ghost p-1.5"
                  title="Stop (K)"
                >
                  <Square className="w-3.5 h-3.5 fill-current" />
                </button>
                <button
                  onClick={() => {
                    setPlayInOutActive(false);
                    setShuttleRate((r) => (r === 0 ? 1 : 0));
                  }}
                  className={`btn-studio px-4 py-1.5 text-xs rounded-lg ${shuttleRate > 0 ? 'btn-primary' : 'btn-secondary'}`}
                  title="Play / Pause (Space / L)"
                >
                  {shuttleRate > 0 ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4 fill-current" />}
                </button>
                <button
                  onClick={() => {
                    setPlayInOutActive(false);
                    setShuttleRate((r) => (r <= 0 ? 1 : r === 1 ? 2 : 4));
                  }}
                  className={`btn-studio p-1.5 ${shuttleRate > 1 ? 'btn-primary' : 'btn-ghost'}`}
                  title="Fast Forward Shuttle (L)"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setPlayheadSec(totalSec)}
                  className="btn-studio btn-ghost p-1.5"
                  title="Jump to Timeline End (End)"
                >
                  <SkipForward className="w-4 h-4" />
                </button>
                <button
                  onClick={() => setLoop((l) => !l)}
                  className={`btn-studio p-1.5 ${loop ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
                  title="Loop Playback (Ctrl+/)"
                >
                  <Repeat className="w-4 h-4" />
                </button>
              </div>

              {/* Right Transport: Mark In | Mark Out | Play In-to-Out | Prev Edit | Next Edit | Fullscreen */}
              <div className="flex items-center gap-1">
                <button
                  onClick={() => setMarkIn(playheadSec)}
                  className={`btn-studio p-1 ${project.markInSec != null ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
                  title="Mark In Point (I)"
                >
                  <ArrowRightFromLine className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setMarkOut(playheadSec)}
                  className={`btn-studio p-1 ${project.markOutSec != null ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
                  title="Mark Out Point (O)"
                >
                  <ArrowRightToLine className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={handlePlayInToOut}
                  className={`btn-studio px-2 py-0.5 text-[10px] hidden md:inline-flex ${
                    playInOutActive ? 'btn-primary' : 'btn-secondary'
                  }`}
                  title="Play Marked In-to-Out Range"
                >
                  In→Out
                </button>
                <button
                  onClick={() => jumpToEditPoint(-1)}
                  className="btn-studio btn-ghost p-1 hidden sm:inline-flex"
                  title="Previous Edit Point (Up Arrow)"
                >
                  <SkipBack className="w-3 h-3" />
                </button>
                <button
                  onClick={() => jumpToEditPoint(1)}
                  className="btn-studio btn-ghost p-1 hidden sm:inline-flex"
                  title="Next Edit Point (Down Arrow)"
                >
                  <SkipForward className="w-3 h-3" />
                </button>
                <button
                  onClick={toggleCanvasFullScreen}
                  className={`btn-studio px-2 py-0.5 text-[10px] ${
                    canvasFullScreen ? 'btn-primary' : 'btn-secondary'
                  }`}
                  title={canvasFullScreen ? 'Exit Full Screen (Esc)' : 'Full Screen Canvas (Ctrl+F)'}
                >
                  {canvasFullScreen ? <Minimize2 className="w-3 h-3" /> : <Maximize2 className="w-3 h-3" />}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT: Resizable Contextual Inspector */}
        {showInspector && (
          <>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setRightWidth((w) => Math.max(230, Math.min(460, w - dx)))}
              onReset={() => setRightWidth(290)}
            />
            <EditInspector
              width={rightWidth}
              activeScene={activeScene}
              activeOverlay={activeOverlay}
              activeSubtitle={activeSubtitle}
              localPlayheadSec={localPlayheadSec}
              requestedTab={requestedInspectorTab}
              onClearOverlaySelection={() => setSelectedOverlayId(null)}
              onClearSubtitleSelection={() => setSelectedSubtitleId(null)}
              timelineLocked={v1Locked}
            />
          </>
        )}
      </div>

      {/* VERTICAL RESIZE HANDLE */}
      <ResizeHandle
        direction="vertical"
        onDelta={(dy) => setTimelineHeight((h) => Math.max(150, Math.min(390, h - dy)))}
        onReset={() => setTimelineHeight(228)}
      />

      {/* INTERACTIVE KEYFRAMES STRIP (Resolve Keyframes Toggle) */}
      {showKeyframes && activeScene && (
        <div className="shrink-0 bg-[#17171A] border-t border-[#292929] px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="inline-flex items-center gap-1.5 font-semibold text-amber-300 shrink-0">
              <Diamond className="w-4 h-4" />
              Keyframes · S{activeScene.order} ({displayLocalSec.toFixed(2)}s)
            </span>
            <button
              onClick={() => {
                const evalT = evaluateSceneTransformAt(activeScene, displayLocalSec);
                updateScene(activeScene.id, {
                  keyframes: upsertClipKeyframe(activeScene.keyframes, displayLocalSec, {
                    zoom: evalT.zoom,
                    posX: evalT.posX,
                    posY: evalT.posY,
                    rotation: evalT.rotation,
                    opacity: evalT.opacity,
                  }),
                });
              }}
              className="btn-studio btn-secondary px-2.5 py-1 text-[10.5px]"
            >
              + Add Keyframe @ Playhead
            </button>
            <div className="flex flex-wrap items-center gap-1.5">
              {(activeScene.keyframes ?? []).length === 0 ? (
                <span className="text-zinc-500 text-[10.5px]">No transform keyframes on this clip yet.</span>
              ) : (
                (activeScene.keyframes ?? []).map((kf) => (
                  <div
                    key={kf.id}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#222226] border border-amber-400/35 text-amber-200 text-[10.5px]"
                  >
                    <button
                      onClick={() => currentRange && setPlayheadSec(currentRange.start + kf.timeSec)}
                      className="hover:underline font-mono cursor-pointer"
                      title="Jump playhead to keyframe"
                    >
                      ◆ {kf.timeSec.toFixed(2)}s (Z:{(kf.zoom ?? 1).toFixed(2)})
                    </button>
                    <button
                      onClick={() =>
                        updateScene(activeScene.id, {
                          keyframes: removeKeyframeNear(activeScene.keyframes, kf.timeSec),
                        })
                      }
                      className="text-zinc-400 hover:text-rose-400 cursor-pointer"
                      title="Delete Keyframe"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
          <button
            onClick={() => setShowKeyframes(false)}
            className="text-zinc-400 hover:text-white cursor-pointer"
            title="Hide Keyframes Strip"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* MIDDLE RESOLVE 21 TIMELINE TOOLBAR */}
      <div className="min-h-10 resolve-subbar px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-zinc-400 shrink-0">
        {/* Left & Center Tools: Captions | Mic VO | Modes (A, T, W, B) | Split | Cut All | F9 Insert | F10 Overwrite | F11 Replace | Fit | Top | Ripple | Snap | Link | Lock All | Flag | Marker | IN/OUT */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            onClick={autoGenerateSubtitlesFromScenes}
            className="btn-studio btn-ghost p-1.5"
            title="Auto-Generate ST1 Timed Captions from Scenes"
          >
            <Subtitles className="w-4 h-4 text-amber-300" />
          </button>
          <button
            onClick={() => void handleToggleVoRecord()}
            className={`btn-studio p-1.5 ${recordingVo ? 'btn-primary animate-pulse' : 'btn-ghost'}`}
            title={recordingVo ? 'Stop Recording & Drop Voiceover on A1' : 'Record Live Microphone Voiceover directly onto A1'}
          >
            {recordingVo ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4 text-[#F87171]" />}
          </button>

          <span className="w-px h-4 bg-[#323232] mx-0.5" />

          <button
            onClick={() => setToolMode('select')}
            className={`btn-studio p-1.5 ${toolMode === 'select' ? 'btn-primary' : 'btn-ghost'}`}
            title="Selection Mode (A) — Drag clips & trim edges"
          >
            <MousePointer2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setToolMode('trim')}
            className={`btn-studio p-1.5 ${toolMode === 'trim' ? 'btn-primary' : 'btn-ghost'}`}
            title="Trim / Ripple Roll Mode (T)"
          >
            <MoveHorizontal className="w-4 h-4" />
          </button>
          <button
            onClick={() => setToolMode((m) => (m === 'dynamic-trim' ? 'select' : 'dynamic-trim'))}
            className={`btn-studio px-2.5 py-1 text-[11px] font-mono ${
              toolMode === 'dynamic-trim' ? 'bg-amber-400 text-zinc-950 font-bold' : 'btn-ghost'
            }`}
            title="Dynamic Trim Mode (W) — Roll / Slip under playhead"
          >
            W
          </button>
          <button
            onClick={() => setToolMode('blade')}
            className={`btn-studio p-1.5 ${toolMode === 'blade' ? 'btn-primary' : 'btn-ghost'}`}
            title="Blade Edit Mode (B) — Click any Video/Overlay/Audio clip to slice; Shift+B cuts ALL tracks"
          >
            <Scissors className="w-4 h-4" />
          </button>

          <span className="w-px h-4 bg-[#323232] mx-0.5" />

          <button
            onClick={handleSplitAtPlayhead}
            className="btn-studio btn-secondary px-2.5 py-1 text-[11px]"
            title="Split V1 Clip at Playhead (Ctrl+\ or Ctrl+B)"
          >
            Split
          </button>
          <button
            onClick={() => splitAllTracksAtPlayhead(playheadSec)}
            className="btn-studio btn-secondary px-2.5 py-1 text-[11px]"
            title="Cut ALL Unlocked Tracks at Playhead (Shift+B)"
          >
            Cut All
          </button>
          <button
            onClick={() => handleInsertAtPlayhead()}
            className="btn-studio btn-ghost px-2 py-1 text-[11px]"
            title="Insert Clip at Playhead (F9)"
          >
            <ArrowDownToLine className="w-4 h-4 text-cyan-400" />
            <span className="hidden xl:inline">F9</span>
          </button>
          <button
            onClick={handleOverwriteClip}
            className="btn-studio btn-ghost p-1.5"
            title="Overwrite at Playhead (F10)"
          >
            <PlusSquare className="w-4 h-4" />
          </button>
          <button
            onClick={handleReplaceWithCopy}
            className="btn-studio btn-ghost p-1.5"
            title="Replace / Duplicate Active Shot (F11)"
          >
            <Replace className="w-4 h-4" />
          </button>
          <button
            onClick={handlePlaceOnTop}
            className="btn-studio btn-ghost px-2 py-1 text-[10.5px] hidden lg:inline-flex"
            title="Place Overlay / Title on Top (V2) at Playhead"
          >
            Top
          </button>
          <button
            onClick={handleRippleOverwrite}
            className="btn-studio btn-ghost px-2 py-1 text-[10.5px] hidden xl:inline-flex"
            title="Ripple Overwrite (Match In/Out or Ripple Duplicate)"
          >
            Ripple
          </button>
          <button
            onClick={handleFitToFill}
            className="btn-studio btn-ghost px-2 py-1 text-[10.5px] hidden lg:inline-flex"
            title="Fit Clip Duration to In/Out Range (Shift+F11)"
          >
            Fit
          </button>
          <button
            type="button"
            onClick={() => addScene()}
            className="btn-studio btn-ghost px-2 py-1 text-[10.5px]"
            title="Append New Shot to End of Timeline (Shift+F12)"
          >
            +Shot
          </button>
          <button
            type="button"
            onClick={() => void buildAiEditProposal(false)}
            disabled={v1Locked || project.scenes.length === 0}
            className="btn-studio btn-ghost px-2 py-1 text-[10.5px] !text-cyan-200 inline-flex items-center gap-1 disabled:opacity-40"
            title="Preview AI Rough-Cut Pacing & Transition Proposals before applying"
          >
            <Sparkles className="w-3 h-3 text-[#F04B5B]" />
            <span>AI Edit</span>
          </button>

          <span className="w-px h-4 bg-[#323232] mx-0.5" />

          <button
            onClick={() => setSnapping((s) => !s)}
            className={`btn-studio p-1.5 ${snapping ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
            title="Magnetic Snapping (N)"
          >
            <Magnet className="w-4 h-4" />
          </button>
          <button
            onClick={() => setLinked((l) => !l)}
            className={`btn-studio p-1.5 ${linked ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
            title="Linked Selection (Ctrl+Shift+L)"
          >
            <Link2 className="w-4 h-4" />
          </button>
          <button
            onClick={toggleLockAllTracks}
            className={`btn-studio p-1.5 ${allTracksLocked ? 'bg-amber-500/20 text-amber-300 border border-amber-400/50' : 'btn-ghost'}`}
            title={allTracksLocked ? 'Unlock All Timeline Tracks' : 'Lock All Timeline Tracks'}
          >
            {allTracksLocked ? <Lock className="w-4 h-4" /> : <Unlock className="w-4 h-4" />}
          </button>
          <button
            onClick={() => activeScene && updateScene(activeScene.id, { flagged: !activeScene.flagged })}
            className={`btn-studio p-1.5 ${activeScene?.flagged ? 'btn-ghost-active !text-amber-300' : 'btn-ghost'}`}
            title="Toggle Flag on Active Shot (G)"
          >
            <Flag className="w-4 h-4" />
          </button>
          <button
            onClick={() => addMarker(playheadSec)}
            className="btn-studio btn-ghost px-2 py-1 text-[11px]"
            title="Add Timeline Marker at Playhead (M)"
          >
            <Bookmark className="w-4 h-4 text-cyan-400" />
            {markers.length > 0 && <span className="font-mono text-cyan-300">{markers.length}</span>}
          </button>

          <span className="w-px h-4 bg-[#323232] mx-0.5" />

          <button
            onClick={() => setMarkIn(playheadSec)}
            className={`btn-studio btn-pill px-2 py-0.5 text-[10px] font-mono ${
              project.markInSec != null ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'
            }`}
            title="Mark In (I)"
          >
            IN
          </button>
          <button
            onClick={() => setMarkOut(playheadSec)}
            className={`btn-studio btn-pill px-2 py-0.5 text-[10px] font-mono ${
              project.markOutSec != null ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'
            }`}
            title="Mark Out (O)"
          >
            OUT
          </button>
          {(project.markInSec != null || project.markOutSec != null) && (
            <button onClick={clearInOut} className="btn-studio btn-ghost px-1.5 py-0.5 text-[10px] hover:!text-rose-400" title="Clear In/Out (Alt+X)">
              ×
            </button>
          )}
        </div>

        {/* Timeline View Options + Zoom Presets (- / Slider / +) */}
        <div className="flex items-center gap-1.5 relative">
          <button
            onClick={() => setViewOptionsOpen((v) => !v)}
            className={`btn-studio px-2 py-0.5 text-[10px] ${
              viewOptionsOpen ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'
            }`}
            title="Timeline View Options (Track Height, Waveforms, Gain Line)"
          >
            <Layers className="w-3.5 h-3.5" />
          </button>
          {viewOptionsOpen && (
            <div className="absolute bottom-9 right-0 z-[110] w-60 rounded-md resolve-menu-dropdown p-3 space-y-2.5 text-[10px] text-zinc-200 shadow-2xl">
              <div className="font-semibold text-zinc-100 flex items-center justify-between">
                <span>Timeline View Options</span>
                <button onClick={() => setViewOptionsOpen(false)} className="text-zinc-500 hover:text-white cursor-pointer">×</button>
              </div>
              <label className="block space-y-1">
                <div className="flex justify-between text-zinc-400">
                  <span>Video Track Height</span><span className="font-mono">{videoTrackHeight}px</span>
                </div>
                <input type="range" min={42} max={92} value={videoTrackHeight} onChange={(e) => setVideoTrackHeight(Number(e.target.value))} className="w-full" />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-zinc-400">
                  <span>Audio Track Height</span><span className="font-mono">{audioTrackHeight}px</span>
                </div>
                <input type="range" min={30} max={74} value={audioTrackHeight} onChange={(e) => setAudioTrackHeight(Number(e.target.value))} className="w-full" />
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showWaveforms} onChange={(e) => setShowWaveforms(e.target.checked)} />
                Show Audio Waveforms
              </label>
              <label className="flex items-center gap-2 cursor-pointer">
                <input type="checkbox" checked={showGainLine} onChange={(e) => setShowGainLine(e.target.checked)} />
                Show Draggable Clip Gain Line
              </label>
            </div>
          )}
          <button
            onClick={handleZoomToFit}
            className="btn-studio btn-ghost p-1.5"
            title="Full Extent Zoom to Fit (Shift+Z)"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
          <button
            onClick={() => setPxPerSec((p) => (p >= 65 ? 40 : 72))}
            className={`btn-studio px-2 py-1 text-[10.5px] font-mono ${pxPerSec >= 65 ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
            title="Detail Zoom Toggle (Close-up Frame Editing)"
          >
            Detail
          </button>
          <button
            onClick={() => setPxPerSec((p) => Math.max(18, p - 8))}
            className="btn-studio btn-ghost p-1.5"
            title="Zoom Out Timeline (Ctrl+-)"
          >
            <ZoomOut className="w-4 h-4" />
          </button>
          <input
            type="range"
            min={18}
            max={90}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="w-20"
            title="Timeline Zoom"
          />
          <button
            onClick={() => setPxPerSec((p) => Math.min(90, p + 8))}
            className="btn-studio btn-ghost p-1.5"
            title="Zoom In Timeline (Ctrl+=)"
          >
            <ZoomIn className="w-4 h-4" />
          </button>
        </div>

        {/* Right: Monitor Volume + DIM */}
        <div className="hidden sm:flex items-center gap-2">
          <button onClick={() => setDimAudio((d) => !d)} className="btn-studio btn-ghost p-1" title="Toggle Monitor Dim">
            {dimAudio ? <VolumeX className="w-3.5 h-3.5 text-amber-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={dimAudio ? 15 : monitorVol}
            onChange={(e) => setMonitorVol(Number(e.target.value))}
            className="w-20"
            title="Monitor Speaker Level"
          />
          <button
            onClick={() => setDimAudio((d) => !d)}
            className={`btn-studio btn-pill px-2.5 py-0.5 text-[10px] font-bold ${
              dimAudio ? 'btn-primary' : 'btn-secondary'
            }`}
            title="DIM Master Volume"
          >
            DIM
          </button>
        </div>
      </div>

      {/* BOTTOM ROW: MULTI-TRACK TIMELINE + RESOLVE 21 DOCKED INLINE MIXER (Shift+5) */}
      <div className="flex shrink-0 overflow-hidden">
        <div className="flex-1 min-w-0">
          <EditTimeline
            height={timelineHeight}
            pxPerSec={pxPerSec}
            toolMode={toolMode}
            snapping={snapping}
            videoTrackHeight={videoTrackHeight}
            audioTrackHeight={audioTrackHeight}
            showWaveforms={showWaveforms}
            showGainLine={showGainLine}
            sceneRanges={sceneRanges}
            totalSec={totalSec}
            selectedOverlayId={selectedOverlayId}
            selectedSubtitleId={selectedSubtitleId}
            onSelectScene={(id) => {
              setSelectedOverlayId(null);
              setSelectedSubtitleId(null);
              setSelectedSceneId(id);
            }}
            onSelectOverlay={(id) => {
              setSelectedSubtitleId(null);
              setSelectedOverlayId(id);
            }}
            onSelectSubtitle={(id) => {
              setSelectedOverlayId(null);
              setSelectedSubtitleId(id);
            }}
            onZoomTimeline={(delta) => setPxPerSec((p) => Math.max(18, Math.min(110, p + delta)))}
            onOpenContextMenu={(t) => setContextTarget(t)}
          />
        </div>
        {showMixer && (
          <>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setMixerWidth((w) => Math.max(190, Math.min(680, w - dx)))}
              onReset={() => setMixerWidth(Math.min(560, Math.max(230, ((project.audioTrackCount ?? 3) + 1) * 76)))}
            />
            <EditMixerPanel
              width={mixerWidth}
              height={timelineHeight}
              monitorVol={monitorVol}
              dimAudio={dimAudio}
              isPlaying={isPlaying}
              onChangeMonitorVol={setMonitorVol}
              onToggleDim={() => setDimAudio((d) => !d)}
              onInspectTrackAudio={(_trackType, tabName) => {
                setShowInspector(true);
                setRequestedInspectorTab({ tab: tabName, nonce: Date.now() });
              }}
              onClose={() => setShowMixer(false)}
            />
          </>
        )}
      </div>
      </div>

      {/* RESOLVE 21 RIGHT-CLICK CONTEXT MENU */}
      <EditContextMenu
        target={contextTarget}
        hasCopiedAttrs={Boolean(copiedAttrs)}
        isAudioMuted={
          contextTarget?.kind === 'audio'
            ? project.audioClips.find((a) => a.id === contextTarget.audioId)?.muted
            : false
        }
        isSceneFlagged={
          contextTarget?.kind === 'v1'
            ? project.scenes.find((s) => s.id === contextTarget.sceneId)?.flagged
            : false
        }
        onClose={() => setContextTarget(null)}
        onSplitScene={(id) => {
          const range = sceneRanges.find((r) => r.scene.id === id);
          if (!range) return;
          const off = playheadSec - range.start;
          splitSceneAtOffset(
            id,
            off >= 0.4 && off <= range.scene.durationSec - 0.4 ? off : range.scene.durationSec / 2
          );
        }}
        onDuplicateScene={(id) => duplicateScene(id)}
        onCopyAttrs={handleCopyAttributes}
        onPasteAttrs={handlePasteAttributes}
        onSetSpeed={(id, sp) => updateScene(id, { speed: sp })}
        onToggleFlag={(id) => {
          const sc = project.scenes.find((s) => s.id === id);
          if (sc) updateScene(id, { flagged: !sc.flagged });
        }}
        onSetColorTag={(id, tag) => updateScene(id, { colorTag: tag })}
        onAddKeyframe={(id) => {
          const sc = project.scenes.find((s) => s.id === id);
          const range = sceneRanges.find((r) => r.scene.id === id);
          if (!sc || !range) return;
          const loc = Math.max(0, Math.min(sc.durationSec, playheadSec - range.start));
          const evalT = evaluateSceneTransformAt(sc, loc);
          updateScene(id, {
            keyframes: upsertClipKeyframe(sc.keyframes, loc, {
              zoom: evalT.zoom,
              posX: evalT.posX,
              posY: evalT.posY,
              rotation: evalT.rotation,
              opacity: evalT.opacity,
            }),
          });
        }}
        onOpenColor={(id) => {
          setSelectedSceneId(id);
          setActivePage('color');
        }}
        onDeleteScene={(id) => project.scenes.length > 1 && deleteScene(id)}
        onDeleteOverlay={(id) => {
          deleteOverlayClip(id);
          setSelectedOverlayId(null);
        }}
        onDeleteSubtitle={(id) => {
          deleteSubtitleCue(id);
          setSelectedSubtitleId(null);
        }}
        onToggleAudioMute={(id) => {
          const clip = project.audioClips.find((a) => a.id === id);
          if (clip) updateAudioClip(id, { muted: !clip.muted });
        }}
        onAutoDuckMusic={handleAutoDuckMusic}
        onDeleteAudio={(id) => deleteAudioClip(id)}
      />

      {/* AI Edit Proposal Approval Preview Modal */}
      {aiEditModalOpen && (
        <StudioModal
          open={true}
          onClose={() => setAiEditModalOpen(false)}
          title="AI Edit Agent · Proposed Sequence Rough Cut Approval"
          maxWidthClass="max-w-2xl"
          footer={
            <div className="flex items-center justify-between w-full gap-2">
              <button
                type="button"
                disabled={aiEditBusy}
                onClick={() => void buildAiEditProposal(true)}
                className="h-8 px-3 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11.5px] text-cyan-200 inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
              >
                {aiEditBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />}
                <span>Analyze with AI Editor</span>
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setAiEditModalOpen(false)}
                  className="h-8 px-3 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[12px] text-zinc-200 cursor-pointer"
                >
                  Reject Proposal
                </button>
                <button
                  type="button"
                  disabled={v1Locked || aiEditPlan.length === 0}
                  onClick={() => {
                    for (const item of aiEditPlan) {
                      updateScene(item.sceneId, {
                        durationSec: item.nextDur,
                        trimEndSec: item.trimEndSec,
                        transition: item.nextTransition,
                      });
                    }
                    setAiEditModalOpen(false);
                  }}
                  className="h-8 px-3.5 rounded bg-[#F04B5B] hover:bg-[#DC2626] disabled:opacity-40 text-[12px] font-medium text-white cursor-pointer"
                >
                  Approve &amp; Apply ({aiEditPlan.length} clips)
                </button>
              </div>
            </div>
          }
        >
          <div className="space-y-3 text-[11.5px]">
            {aiEditProposalNote && (
              <div className="p-2.5 rounded bg-[#09090B] border border-white/10 text-zinc-300 whitespace-pre-wrap leading-relaxed">
                {aiEditProposalNote}
              </div>
            )}
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {aiEditPlan.map((item) => (
                <div
                  key={item.sceneId}
                  className="p-2 rounded bg-[#111115] border border-white/[0.08] flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-white truncate">{item.label}</div>
                    <div className="text-[10px] text-zinc-400">{item.rationale}</div>
                  </div>
                  <div className="flex items-center gap-2 font-mono text-[10.5px] shrink-0">
                    <span className="text-zinc-400">
                      {item.oldDur}s &rarr; <strong className="text-emerald-300">{item.nextDur}s</strong>
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-cyan-200">
                      {item.oldTransition} &rarr; {item.nextTransition}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </StudioModal>
      )}
    </div>
  );
}
