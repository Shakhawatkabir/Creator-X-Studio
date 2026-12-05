import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Crop,
  Film,
  Layers,
  Link2,
  List,
  Magnet,
  Maximize2,
  MousePointer2,
  MoveHorizontal,
  Music,
  Pause,
  Play,
  Repeat,
  Scissors,
  SkipBack,
  SkipForward,
  Sliders,
  SlidersVertical,
  Sparkles,
  Square,
  Volume2,
  VolumeX,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { defaultSubtitleStyle, useStudioStore } from '../store/useStudioStore';
import {
  buildColorGradeFilter,
  getEffectiveColorGrade,
  getEffectiveVignette,
} from '../utils/colorFilter';
import { evaluateSceneTransformAt, upsertClipKeyframe } from '../utils/keyframes';
import { buildAutoDuckKeyframes } from '../utils/audioTools';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { EditLeftPanel, type EditLeftTab } from '../components/edit/EditLeftPanel';
import { EditInspector } from '../components/edit/EditInspector';
import { EditMixerPanel } from '../components/edit/EditMixerPanel';
import { EditTimeline, type EditToolMode } from '../components/edit/EditTimeline';
import { EditContextMenu, type TimelineContextTarget } from '../components/edit/EditContextMenu';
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
    uiPreferences,
    selectedSceneId,
    setSelectedSceneId,
    playheadSec,
    setPlayheadSec,
    setMarkIn,
    setMarkOut,
    clearInOut,
    addMarker,
    insertSceneAtIndex,
    splitSceneAtOffset,
    duplicateScene,
    updateScene,
    deleteScene,
    deleteOverlayClip,
    deleteSubtitleCue,
    updateAudioClip,
    deleteAudioClip,
    setActivePage,
  } = useStudioStore();

  // Resizable layout dimensions
  const [leftWidth, setLeftWidth] = useState(265);
  const [rightWidth, setRightWidth] = useState(290);
  const [timelineHeight, setTimelineHeight] = useState(228);

  // Panel visibility
  const [leftTab, setLeftTab] = useState<EditLeftTab>('effects');
  const [showLeft, setShowLeft] = useState(true);
  const [showInspector, setShowInspector] = useState(true);
  const [showMixer, setShowMixer] = useState(false);
  const [dualViewer, setDualViewer] = useState(false);
  const [transformOverlay, setTransformOverlay] = useState(false);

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
  const [viewerZoom, setViewerZoom] = useState<'Fit' | '50%' | '100%'>('Fit');
  const lastSpokenSceneRef = useRef<string | null>(null);
  const videoElRef = useRef<HTMLVideoElement | null>(null);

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
      const cur = useStudioStore.getState().playheadSec;
      const next = cur + dt * shuttleRate;
      if (next >= totalSec) {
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
  }, [shuttleRate, totalSec, loop, setPlayheadSec]);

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

  const visibleOverlaysAtPlayhead = v2Visible
    ? overlays.filter((o) => playheadSec >= o.startTimeSec && playheadSec <= o.startTimeSec + o.durationSec)
    : [];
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

  // Complete DaVinci Resolve 21 Edit Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const key = e.key.toLowerCase();

      if ((e.ctrlKey || e.metaKey) && e.key === '\\') {
        e.preventDefault();
        handleSplitAtPlayhead();
      } else if (e.shiftKey && key === 'z' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        handleZoomToFit();
      } else if (e.shiftKey && e.key === '3') {
        e.preventDefault();
        setLeftTab('index');
        setShowLeft(true);
      } else if (e.shiftKey && e.key === '5') {
        e.preventDefault();
        setShowMixer((v) => !v);
      } else if (e.key === 'F9') {
        e.preventDefault();
        handleInsertAtPlayhead();
      } else if (e.code === 'Space') {
        e.preventDefault();
        setShuttleRate((r) => (r === 0 ? 1 : 0));
      } else if (key === 'k') {
        setShuttleRate(0);
      } else if (key === 'l') {
        setShuttleRate((r) => (r <= 0 ? 1 : r === 1 ? 2 : 4));
      } else if (key === 'j') {
        setShuttleRate((r) => (r >= 0 ? -1 : r === -1 ? -2 : -4));
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setShuttleRate(0);
        setPlayheadSec(Math.max(0, playheadSec - 1 / project.fps));
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setShuttleRate(0);
        setPlayheadSec(Math.min(totalSec, playheadSec + 1 / project.fps));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        jumpToEditPoint(-1);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        jumpToEditPoint(1);
      } else if (key === 'a' && !e.ctrlKey && !e.metaKey) {
        setToolMode('select');
      } else if (key === 't' && !e.ctrlKey && !e.metaKey) {
        setToolMode('trim');
      } else if (key === 'b' && !e.ctrlKey && !e.metaKey) {
        setToolMode('blade');
      } else if (key === 'n') {
        setSnapping((v) => !v);
      } else if (key === 'm') {
        addMarker(playheadSec);
      } else if (key === 'i') {
        setMarkIn(playheadSec);
      } else if (key === 'o') {
        setMarkOut(playheadSec);
      } else if (e.altKey && key === 'c' && activeScene) {
        e.preventDefault();
        handleCopyAttributes(activeScene.id);
      } else if (e.altKey && key === 'v' && activeScene && copiedAttrs) {
        e.preventDefault();
        handlePasteAttributes(activeScene.id);
      } else if (e.altKey && key === 'x') {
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
    project.fps,
    project.scenes.length,
    totalSec,
    currentRange,
    v1Locked,
    selectedOverlayId,
    selectedSubtitleId,
    copiedAttrs,
    activeScene,
    prevZoom,
    pxPerSec,
    sceneRanges,
    markers,
    deleteOverlayClip,
    deleteSubtitleCue,
    deleteScene,
  ]);

  // Keep HTML5 <video> synced with Play / Pause when a scene has a generated/uploaded video clip
  useEffect(() => {
    const vid = videoElRef.current;
    if (!vid) return;
    if (shuttleRate !== 0) {
      vid.playbackRate = Math.min(4, Math.max(0.25, Math.abs(shuttleRate)));
      vid.play().catch(() => {});
    } else {
      vid.pause();
    }
  }, [shuttleRate, displayScene?.videoUrl]);

  // Live Voiceover Playback when Shuttle == 1x
  useEffect(() => {
    if (shuttleRate !== 1 || a1Muted) {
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
  }, [shuttleRate, a1Muted, displayScene, dimAudio, monitorVol]);

  // Live V1 Clip Visual Props (Keyframe-Animated + Per-Clip Color Grade!)
  const tr = evaluateSceneTransformAt(displayScene, displayLocalSec);
  const crop = displayScene?.crop ?? { left: 0, right: 0, top: 0, bottom: 0 };
  const effectiveGrade = getEffectiveColorGrade(project, displayScene);
  const cssFilter = buildColorGradeFilter(effectiveGrade);
  const vignetteStrength = getEffectiveVignette(effectiveGrade);

  const scaleX = tr.zoom * (tr.flipH ? -1 : 1) * (viewerZoom === '50%' ? 0.65 : 1);
  const scaleY = tr.zoomY * (tr.flipV ? -1 : 1) * (viewerZoom === '50%' ? 0.65 : 1);

  return (
    <div className="h-full flex flex-col bg-[#131419] overflow-hidden select-none">
      {/* RESOLVE 21 EDIT SUB-HEADER (Media Pool | Effects | Index | Sound Library ... Quick Export | Mixer | Inspector) */}
      <div className="min-h-9 resolve-subbar px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'media', label: 'Media Pool', icon: Layers },
              { id: 'effects', label: 'Effects', icon: Sparkles },
              { id: 'index', label: 'Index', icon: List },
              { id: 'sound', label: 'Sound Library', icon: Music },
            ] as const
          ).map(({ id, label, icon: Icon }) => {
            const active = showLeft && leftTab === id;
            return (
              <button
                key={id}
                onClick={() => {
                  if (showLeft && leftTab === id) setShowLeft(false);
                  else {
                    setLeftTab(id);
                    setShowLeft(true);
                  }
                }}
                className={`btn-studio px-2.5 py-1 text-[11px] ${active ? 'btn-ghost-active' : 'btn-ghost'}`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setDualViewer((v) => !v)}
            className={`btn-studio px-2.5 py-1 text-[11px] ${dualViewer ? 'btn-ghost-active' : 'btn-ghost'}`}
            title="Toggle Dual Viewer (Source + Timeline)"
          >
            <Columns2 className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Dual</span>
          </button>
          <button
            onClick={() => setActivePage('deliver')}
            className="btn-studio btn-secondary btn-pill px-3 py-1 text-[11px]"
          >
            Quick Export
          </button>
          <button
            onClick={() => setShowMixer((v) => !v)}
            className={`btn-studio px-2.5 py-1 text-[11px] ${showMixer ? 'btn-ghost-active' : 'btn-ghost'}`}
            title="Toggle Edit Audio Mixer (Shift+5)"
          >
            <SlidersVertical className="w-3.5 h-3.5" />
            Mixer
          </button>
          <button
            onClick={() => setShowInspector((v) => !v)}
            className={`btn-studio px-2.5 py-1 text-[11px] ${showInspector ? 'btn-ghost-active' : 'btn-ghost'}`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Inspector
          </button>
        </div>
      </div>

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
              onSelectOverlay={(id) => setSelectedOverlayId(id)}
              onInsertAtPlayhead={handleInsertAtPlayhead}
            />
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setLeftWidth((w) => Math.max(210, Math.min(460, w + dx)))}
              onReset={() => setLeftWidth(265)}
            />
          </>
        )}

        {/* CENTER: DUAL OR SINGLE RESOLVE VIEWER */}
        <section className="flex-1 bg-[#14151a] flex flex-col min-w-[260px] overflow-hidden">
          <div className="h-8 resolve-panel-header px-3 flex items-center justify-between gap-2 text-[10px] text-zinc-400">
            <div className="flex items-center gap-2">
              <select
                value={viewerZoom}
                onChange={(e) => setViewerZoom(e.target.value as typeof viewerZoom)}
                className="bg-[#121318] border border-[#323542] rounded px-1.5 py-0.5 text-zinc-200 focus:outline-none cursor-pointer"
              >
                <option value="Fit">Fit</option>
                <option value="50%">50%</option>
                <option value="100%">100%</option>
              </select>
              <span className="resolve-timecode text-zinc-200 font-semibold">
                {toTimecode(playheadSec, project.fps)}
              </span>
              {shuttleRate !== 0 && (
                <span className="px-1.5 py-0.5 rounded bg-[#e5484d]/20 text-rose-300 font-mono text-[9px] font-bold">
                  {shuttleRate > 0 ? `${shuttleRate}x ▶` : `◀ ${Math.abs(shuttleRate)}x`}
                </span>
              )}
            </div>
            <span className="text-zinc-200 font-medium truncate">
              Timeline 1 {displayScene ? `— S${displayScene.order}: ${displayScene.title}` : ''}
            </span>
            <span className="resolve-timecode text-zinc-400">{toTimecode(totalSec, project.fps)}</span>
          </div>

          {/* Monitor Canvas Area */}
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* Optional Source Viewer (Dual Mode) */}
            {dualViewer && (
              <div
                className={`flex-1 border-r border-[#2b2e39] flex flex-col items-center justify-center p-3 relative ${
                  uiPreferences.grayViewerBackground ? 'bg-[#282a30]' : 'bg-[#0b0c10]'
                }`}
              >
                <span className="absolute top-2 left-2.5 text-[9px] uppercase tracking-wider font-mono text-zinc-500">
                  Source Monitor — {activeScene?.title}
                </span>
                {activeScene?.endFrame.imageUrl || activeScene?.startFrame.imageUrl ? (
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
            )}

            {/* Main Live Composited Program Viewer */}
            <div
              className={`flex-1 relative flex items-center justify-center overflow-hidden p-3 transition-colors ${
                uiPreferences.grayViewerBackground ? 'bg-[#282a30]' : 'bg-[#0a0b0e]'
              }`}
            >
              {/* Broadcast Action/Title Safe Area Guides */}
              {uiPreferences.showSafeAreaGuides && (
                <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                  <div className="w-[90%] h-[90%] border border-white/25 relative">
                    <div className="absolute inset-[5%] border border-dashed border-cyan-300/35" />
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-px bg-white/30" />
                    <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-px bg-white/30" />
                  </div>
                </div>
              )}

              {/* V1 MAIN VIDEO LAYER */}
              {v1Visible && (
                <div
                  style={{
                    transform: `translate(${tr.posX ?? 0}px, ${tr.posY ?? 0}px) scale(${scaleX}, ${scaleY}) rotate(${tr.rotation}deg)`,
                    opacity: tr.opacity / 100,
                    filter: cssFilter,
                    clipPath: `inset(${crop.top}% ${crop.right}% ${crop.bottom}% ${crop.left}%)`,
                    mixBlendMode: displayScene?.compositeMode ?? 'normal',
                  }}
                  className={`relative max-h-full max-w-full transition-transform duration-75 flex items-center justify-center ${
                    transformOverlay ? 'ring-1 ring-cyan-400' : ''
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
                      className="max-h-[340px] max-w-full object-contain rounded-xs shadow-2xl"
                    />
                  ) : displayScene?.startFrame.imageUrl ? (
                    <img
                      src={displayScene.startFrame.upscaledUrl || displayScene.startFrame.imageUrl}
                      alt={displayScene.title}
                      className="max-h-[340px] max-w-full object-contain rounded-xs shadow-2xl"
                    />
                  ) : (
                    <div className="w-[480px] max-w-full aspect-video bg-[#14161e] border border-[#2b2f3c] rounded-xs flex flex-col items-center justify-center text-center p-6">
                      <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest">
                        S{displayScene?.order ?? 1} • {displayScene?.cameraMove}
                      </span>
                      <div className="text-sm font-bold text-zinc-100 mt-1">{displayScene?.title}</div>
                      <p className="text-[11px] text-zinc-400 mt-1 max-w-sm">{displayScene?.description}</p>
                    </div>
                  )}

                  {/* On-Screen Transform Bounding Handles */}
                  {transformOverlay && (
                    <>
                      <span className="w-2.5 h-2.5 bg-white border border-cyan-500 absolute -top-1 -left-1 pointer-events-none" />
                      <span className="w-2.5 h-2.5 bg-white border border-cyan-500 absolute -top-1 -right-1 pointer-events-none" />
                      <span className="w-2.5 h-2.5 bg-white border border-cyan-500 absolute -bottom-1 -left-1 pointer-events-none" />
                      <span className="w-2.5 h-2.5 bg-white border border-cyan-500 absolute -bottom-1 -right-1 pointer-events-none" />
                    </>
                  )}
                </div>
              )}

              {/* V2 LIVE OVERLAYS / TITLES / SOLID COLOR GENERATORS */}
              {visibleOverlaysAtPlayhead.map((ov) => (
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
                      style={{
                        transform: `translate(${ov.posX * 4}px, ${ov.posY * 3}px)`,
                      }}
                      className={
                        ov.kind === 'lower-third'
                          ? 'px-4 py-2 rounded-sm border-l-4 bg-black/75 backdrop-blur-xs text-left'
                          : 'text-center px-4'
                      }
                    >
                      <div
                        style={{
                          color: ov.color,
                          fontSize: `${ov.fontSize}px`,
                          borderColor: ov.bgColor,
                        }}
                        className="font-extrabold tracking-tight drop-shadow-lg leading-tight"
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
              ))}

              {/* Color Vignette */}
              {vignetteStrength > 0 && (
                <div
                  className="pointer-events-none absolute inset-0 z-10"
                  style={{
                    boxShadow: `inset 0 0 ${vignetteStrength * 2.2}px rgba(0,0,0,${vignetteStrength / 100})`,
                  }}
                />
              )}

              {/* ST1 Timed Subtitles or Voiceover Fallback with Reels / Cinema Styling */}
              {uiPreferences.showSubtitleRegions &&
                st1Visible &&
                (activeSubAtPlayhead?.text || (subtitles.length === 0 && displayScene?.voiceoverText)) && (
                  <div
                    style={{ bottom: `${subStyle.posY}%` }}
                    className="absolute left-6 right-6 flex justify-center pointer-events-none z-20"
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
                      className={`px-3.5 py-1 rounded text-center max-w-[85%] leading-snug ${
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
            </div>
          </div>

          {/* Scrubber + Resolve 21 Transport Controls */}
          <div className="bg-[#191a20] border-t border-[#2a2d38] px-3 py-1.5 space-y-1.5">
            <input
              type="range"
              min={0}
              max={totalSec}
              step={0.04}
              value={playheadSec}
              onChange={(e) => setPlayheadSec(Number(e.target.value))}
              className="w-full"
            />
            <div className="flex items-center justify-between gap-2">
              <button
                onClick={() => setTransformOverlay((v) => !v)}
                className={`btn-studio p-1 ${transformOverlay ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
                title="Toggle On-Screen Transform Overlay"
              >
                <Crop className="w-3.5 h-3.5" />
              </button>

              <div className="flex items-center justify-center gap-1">
                <button onClick={() => jumpToEditPoint(-1)} className="btn-studio btn-ghost p-1.5" title="Previous Edit Point (↑)">
                  <SkipBack className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setShuttleRate((r) => (r >= 0 ? -1 : -2))}
                  className={`btn-studio p-1.5 ${shuttleRate < 0 ? 'btn-primary' : 'btn-ghost'}`}
                  title="Reverse Shuttle (J)"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => setShuttleRate(0)} className="btn-studio btn-ghost p-1.5" title="Stop (K)">
                  <Square className="w-3 h-3 fill-current" />
                </button>
                <button
                  onClick={() => setShuttleRate((r) => (r === 0 ? 1 : 0))}
                  className={`btn-studio btn-pill px-3.5 py-1 text-xs ${shuttleRate > 0 ? 'btn-primary' : 'btn-secondary'}`}
                  title="Play / Pause (Space / L)"
                >
                  {shuttleRate > 0 ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
                </button>
                <button
                  onClick={() => setShuttleRate((r) => (r <= 0 ? 1 : r === 1 ? 2 : 4))}
                  className="btn-studio btn-ghost p-1.5"
                  title="Fast Forward Shuttle (L)"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => jumpToEditPoint(1)} className="btn-studio btn-ghost p-1.5" title="Next Edit Point (↓)">
                  <SkipForward className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setLoop((l) => !l)}
                  className={`btn-studio p-1.5 ${loop ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
                  title="Loop Playback"
                >
                  <Repeat className="w-3.5 h-3.5" />
                </button>
              </div>

              <span className="text-[10px] font-mono text-zinc-500 hidden sm:inline">
                J/K/L • ←/→ Frame • ↑/↓ Cut
              </span>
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
              onClearOverlaySelection={() => setSelectedOverlayId(null)}
              onClearSubtitleSelection={() => setSelectedSubtitleId(null)}
              timelineLocked={v1Locked}
            />
          </>
        )}

        {/* OPTIONAL INLINE EDIT MIXER (Shift+5) */}
        {showMixer && (
          <EditMixerPanel
            monitorVol={monitorVol}
            dimAudio={dimAudio}
            onChangeMonitorVol={setMonitorVol}
            onClose={() => setShowMixer(false)}
          />
        )}
      </div>

      {/* VERTICAL RESIZE HANDLE */}
      <ResizeHandle
        direction="vertical"
        onDelta={(dy) => setTimelineHeight((h) => Math.max(150, Math.min(390, h - dy)))}
        onReset={() => setTimelineHeight(228)}
      />

      {/* MIDDLE RESOLVE 21 TIMELINE TOOLBAR */}
      <div className="min-h-9 resolve-subbar px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-zinc-400 shrink-0">
        {/* Mode Selectors: Selection (A) | Trim/Roll (T) | Blade (B) | Split at Playhead | Insert (F9) | Snap (N) | Link | Marker | In/Out */}
        <div className="flex flex-wrap items-center gap-1">
          <button
            onClick={() => setToolMode('select')}
            className={`btn-studio p-1.5 ${toolMode === 'select' ? 'btn-primary' : 'btn-ghost'}`}
            title="Selection Mode (A) — Drag clips & trim edges"
          >
            <MousePointer2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setToolMode('trim')}
            className={`btn-studio p-1.5 ${toolMode === 'trim' ? 'btn-primary' : 'btn-ghost'}`}
            title="Trim / Roll Edit Mode (T) — Drag boundary between two clips to roll edit point"
          >
            <MoveHorizontal className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setToolMode('blade')}
            className={`btn-studio p-1.5 ${toolMode === 'blade' ? 'btn-primary' : 'btn-ghost'}`}
            title="Blade Edit Mode (B) — Click exact point on clip to slice"
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={handleSplitAtPlayhead}
            className="btn-studio btn-secondary px-2 py-1 text-[10px]"
            title="Split Clip at Playhead (Ctrl+\)"
          >
            Split
          </button>
          <button
            onClick={() => handleInsertAtPlayhead()}
            className="btn-studio btn-secondary px-2 py-1 text-[10px]"
            title="Insert Clip at Playhead (F9)"
          >
            <ArrowDownToLine className="w-3 h-3 text-cyan-400" /> F9
          </button>

          <span className="w-px h-4 bg-[#343846] mx-1" />

          <button
            onClick={() => setSnapping((s) => !s)}
            className={`btn-studio p-1.5 ${snapping ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
            title="Magnetic Snapping (N)"
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setLinked((l) => !l)}
            className={`btn-studio p-1.5 ${linked ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
            title="Linked Selection"
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => addMarker(playheadSec)}
            className="btn-studio btn-ghost px-2 py-1 text-[10px]"
            title="Add Marker (M)"
          >
            <Bookmark className="w-3.5 h-3.5 text-cyan-400" />
            {markers.length > 0 && <span className="font-mono text-cyan-300">{markers.length}</span>}
          </button>

          <span className="w-px h-4 bg-[#343846] mx-1" />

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

        {/* Zoom-to-Fit (Shift+Z) + Zoom Slider */}
        <div className="flex items-center gap-1.5">
          <button onClick={handleZoomToFit} className="btn-studio btn-ghost p-1" title="Zoom to Fit Timeline (Shift+Z)">
            <Maximize2 className="w-3.5 h-3.5" />
          </button>
          <ZoomOut className="w-3.5 h-3.5" />
          <input
            type="range"
            min={18}
            max={90}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="w-24"
          />
          <ZoomIn className="w-3.5 h-3.5" />
        </div>

        {/* Right: Audio Volume + DIM */}
        <div className="hidden sm:flex items-center gap-2">
          <button onClick={() => setDimAudio((d) => !d)} className="btn-studio btn-ghost p-1">
            {dimAudio ? <VolumeX className="w-3.5 h-3.5 text-amber-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={dimAudio ? 15 : monitorVol}
            onChange={(e) => setMonitorVol(Number(e.target.value))}
            className="w-20"
          />
          <button
            onClick={() => setDimAudio((d) => !d)}
            className={`btn-studio btn-pill px-2.5 py-0.5 text-[10px] font-bold ${
              dimAudio ? 'btn-primary' : 'btn-secondary'
            }`}
          >
            DIM
          </button>
        </div>
      </div>

      {/* MULTI-TRACK DIRECT-MANIPULATION TIMELINE (ST1 + V2 + V1 + A1 + A2 + A3) */}
      <EditTimeline
        height={timelineHeight}
        pxPerSec={pxPerSec}
        toolMode={toolMode}
        snapping={snapping}
        sceneRanges={sceneRanges}
        totalSec={totalSec}
        selectedOverlayId={selectedOverlayId}
        selectedSubtitleId={selectedSubtitleId}
        onSelectScene={(id) => setSelectedSceneId(id)}
        onSelectOverlay={(id) => setSelectedOverlayId(id)}
        onSelectSubtitle={(id) => setSelectedSubtitleId(id)}
        onOpenContextMenu={(t) => setContextTarget(t)}
      />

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
    </div>
  );
}
