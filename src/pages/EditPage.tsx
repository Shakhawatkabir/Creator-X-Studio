import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Film,
  Flag,
  Folder,
  Layers,
  Link2,
  Lock,
  Magnet,
  MousePointer2,
  Music,
  Pause,
  Play,
  Plus,
  Repeat,
  Scissors,
  SkipBack,
  SkipForward,
  Sliders,
  Sparkles,
  Square,
  Unlock,
  Volume2,
  VolumeX,
  Wand2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import {
  buildColorGradeFilter,
  CLIP_COLOR_TAGS,
  getClipColorClasses,
  getEffectiveVignette,
} from '../utils/colorFilter';
import { ResizeHandle } from '../components/ui/ResizeHandle';

function toTimecode(sec: number, fps: number) {
  const hrs = Math.floor(sec / 3600) + 1;
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  const frames = Math.floor((sec - Math.floor(sec)) * fps);
  return [hrs, mins, secs, frames].map((n) => String(n).padStart(2, '0')).join(':');
}

type LeftPanelTab = 'media' | 'effects' | 'sound';
type InspectorTab = 'video' | 'audio' | 'effects' | 'transition' | 'file';

const VIDEO_TRANSITIONS = [
  { id: 'cut', name: 'Hard Cut' },
  { id: 'crossfade', name: 'Cross Dissolve' },
  { id: 'fade-black', name: 'Dip to Color Dissolve' },
  { id: 'whip-pan', name: 'Smooth Whip Pan' },
] as const;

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
    updateScene,
    addScene,
    duplicateScene,
    reorderScenes,
    setActivePage,
  } = useStudioStore();

  // Resizable panel dimensions
  const [leftWidth, setLeftWidth] = useState(260);
  const [rightWidth, setRightWidth] = useState(280);
  const [timelineHeight, setTimelineHeight] = useState(195);

  const [leftTab, setLeftTab] = useState<LeftPanelTab>('media');
  const [showLeft, setShowLeft] = useState(false);
  const [showInspector, setShowInspector] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('video');

  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [pxPerSec, setPxPerSec] = useState(36);
  const [activeTool, setActiveTool] = useState<'select' | 'blade'>('select');
  const [snapping, setSnapping] = useState(true);
  const [linked, setLinked] = useState(true);
  const [timelineLocked, setTimelineLocked] = useState(false);
  const [dimAudio, setDimAudio] = useState(false);
  const [monitorVol, setMonitorVol] = useState(85);
  const [viewerZoom, setViewerZoom] = useState<'Fit' | '50%' | '100%'>('Fit');
  const lastSpokenSceneRef = useRef<string | null>(null);
  const markers = project.markers ?? [];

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

  useEffect(() => {
    if (!isPlaying) return;
    let last = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const dt = (now - last) / 1000;
      last = now;
      const cur = useStudioStore.getState().playheadSec;
      const next = cur + dt;
      if (next >= totalSec) {
        if (loop) setPlayheadSec(0);
        else {
          setIsPlaying(false);
          setPlayheadSec(totalSec);
        }
      } else {
        setPlayheadSec(next);
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, totalSec, loop, setPlayheadSec]);

  const currentRange =
    sceneRanges.find((r) => playheadSec >= r.start && playheadSec < r.end) ??
    sceneRanges[sceneRanges.length - 1];

  const activeScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? currentRange?.scene ?? project.scenes[0];

  const displayScene = isPlaying ? currentRange?.scene ?? activeScene : activeScene;

  const clipZoom = activeScene?.transform?.zoom ?? 1;
  const clipRot = activeScene?.transform?.rotation ?? 0;
  const clipOpacity = activeScene?.transform?.opacity ?? 100;
  const displayZoom = displayScene?.transform?.zoom ?? 1;
  const displayRot = displayScene?.transform?.rotation ?? 0;
  const displayOpacity = displayScene?.transform?.opacity ?? 100;

  const updateTransform = (patch: Partial<{ zoom: number; rotation: number; opacity: number }>) => {
    if (!activeScene || timelineLocked) return;
    updateScene(activeScene.id, {
      transform: { zoom: clipZoom, rotation: clipRot, opacity: clipOpacity, ...patch },
    });
  };

  const handleAddMarker = () => {
    addMarker(playheadSec);
  };

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'k') setIsPlaying(false);
      else if (e.key.toLowerCase() === 'l') setIsPlaying(true);
      else if (e.key.toLowerCase() === 'j') setPlayheadSec(Math.max(0, playheadSec - 1));
      else if (e.key.toLowerCase() === 'a') setActiveTool('select');
      else if (e.key.toLowerCase() === 'b') setActiveTool('blade');
      else if (e.key.toLowerCase() === 'n') setSnapping((v) => !v);
      else if (e.key.toLowerCase() === 'm') addMarker(playheadSec);
      else if (e.key.toLowerCase() === 'i') setMarkIn(playheadSec);
      else if (e.key.toLowerCase() === 'o') setMarkOut(playheadSec);
      else if (e.altKey && e.key.toLowerCase() === 'x') clearInOut();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playheadSec, setPlayheadSec, addMarker, setMarkIn, setMarkOut, clearInOut]);

  useEffect(() => {
    if (!isPlaying) {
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
  }, [isPlaying, displayScene, dimAudio, monitorVol]);

  const cssFilter = buildColorGradeFilter(project.colorGrade);
  const vignetteStrength = getEffectiveVignette(project.colorGrade);

  const handleTimelineScrub = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, e.clientX - rect.left);
    let sec = Math.min(totalSec, x / pxPerSec);
    if (snapping) sec = Math.round(sec * 2) / 2;
    setPlayheadSec(sec);
    const hit = sceneRanges.find((r) => sec >= r.start && sec < r.end);
    if (hit) setSelectedSceneId(hit.scene.id);
  };

  const handleRazorSplit = (targetId?: string) => {
    if (timelineLocked) return;
    const sc = project.scenes.find((s) => s.id === (targetId ?? activeScene?.id));
    if (!sc || sc.durationSec < 2) return;
    const half = Math.max(1, Math.floor(sc.durationSec / 2));
    updateScene(sc.id, { durationSec: half });
    duplicateScene(sc.id);
  };

  const voClips = project.audioClips.filter((c) => c.type === 'voiceover');
  const musicClips = project.audioClips.filter((c) => c.type === 'music');
  const sfxClips = project.audioClips.filter((c) => c.type === 'sfx');

  return (
    <div className="h-full flex flex-col bg-[#0f1014] overflow-hidden select-none">
      {/* RESOLVE 21 EDIT SUB-HEADER (Auto-Aligning Modern Toolbar) */}
      <div className="min-h-9 resolve-subbar px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-1">
          {(
            [
              { id: 'media', label: 'Media Pool', icon: Layers },
              { id: 'effects', label: 'Effects', icon: Sparkles },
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
                className={`btn-studio px-2.5 py-1 text-[11px] ${
                  active ? 'btn-ghost-active' : 'btn-ghost'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            onClick={() => setActivePage('deliver')}
            className="btn-studio btn-secondary btn-pill px-3 py-1 text-[11px]"
          >
            Quick Export
          </button>
          <button
            onClick={() => setShowInspector((v) => !v)}
            className={`btn-studio px-2.5 py-1 text-[11px] ${
              showInspector ? 'btn-ghost-active' : 'btn-ghost'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Inspector
          </button>
        </div>
      </div>

      {/* UPPER RESIZABLE 3-PANE WORKSPACE */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT: Resizable Media Pool / Effects / Sound Library */}
        {showLeft && (
          <>
            <aside
              style={{ width: `${leftWidth}px` }}
              className="shrink-0 bg-[#16171c] flex overflow-hidden min-w-[200px]"
            >
              {leftTab === 'media' && (
                <>
                  <div className="w-24 bg-[#121318] border-r border-[#262933] p-2 text-[10px] space-y-2 shrink-0">
                    <div className="text-zinc-400 font-semibold flex items-center justify-between">
                      <span>Bins</span>
                      <button
                        onClick={() => addScene()}
                        className="btn-studio btn-ghost p-0.5"
                        title="Add New Clip"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="px-2 py-1 rounded-md bg-[#242732] border border-[#323646] text-zinc-100 flex items-center gap-1.5">
                      <Folder className="w-3 h-3 text-cyan-400" /> Master
                    </div>
                    <div className="pt-2 border-t border-[#232630] text-zinc-500 space-y-1">
                      <div className="font-semibold text-zinc-400">Smart Bins</div>
                      <div className="pl-1">Scenes ({project.scenes.length})</div>
                      <div className="pl-1">Cast ({project.characters.length})</div>
                      <div className="pl-1">Audio ({project.audioClips.length})</div>
                    </div>
                  </div>

                  <div className="flex-1 overflow-y-auto p-2 grid grid-cols-2 gap-2 content-start">
                    {sceneRanges.map(({ scene, start }) => {
                      const thumb = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;
                      return (
                        <button
                          key={scene.id}
                          onClick={() => {
                            setSelectedSceneId(scene.id);
                            setPlayheadSec(start);
                          }}
                          className={`rounded-md overflow-hidden border text-left transition-all cursor-pointer ${
                            selectedSceneId === scene.id
                              ? 'border-[#e5484d] bg-[#242733] shadow-md'
                              : 'border-[#292c37] bg-[#121318] hover:border-zinc-500'
                          }`}
                        >
                          <div className="aspect-video bg-[#0b0c10] flex items-center justify-center overflow-hidden">
                            {thumb ? (
                              <img src={thumb} alt={scene.title} className="w-full h-full object-cover" />
                            ) : (
                              <Film className="w-4 h-4 text-zinc-600" />
                            )}
                          </div>
                          <div className="p-1.5">
                            <div className="text-[10px] font-medium text-zinc-200 truncate">
                              S{scene.order} {scene.title}
                            </div>
                            <div className="text-[9px] font-mono text-zinc-500">{scene.durationSec}s</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {leftTab === 'effects' && (
                <div className="flex-1 p-2.5 overflow-y-auto space-y-2 text-xs">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                    Video Transitions
                  </div>
                  {VIDEO_TRANSITIONS.map((tr) => (
                    <button
                      key={tr.id}
                      onClick={() => activeScene && updateScene(activeScene.id, { transition: tr.id })}
                      className={`w-full btn-studio justify-between px-3 py-2 text-[11px] ${
                        activeScene?.transition === tr.id ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      <span>{tr.name}</span>
                      <Wand2 className="w-3 h-3" />
                    </button>
                  ))}
                </div>
              )}

              {leftTab === 'sound' && (
                <div className="flex-1 p-2.5 overflow-y-auto space-y-2 text-xs">
                  <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                    Project Audio ({project.audioClips.length})
                  </div>
                  {project.audioClips.map((c) => (
                    <div key={c.id} className="p-2 rounded-md studio-surface text-[11px]">
                      <div className="font-medium text-zinc-200 truncate">{c.name}</div>
                      <div className="text-[10px] text-zinc-500 uppercase">
                        {c.type} • {c.durationSec}s
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </aside>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setLeftWidth((w) => Math.max(200, Math.min(480, w + dx)))}
              onReset={() => setLeftWidth(280)}
            />
          </>
        )}

        {/* CENTER: Cinema Viewer */}
        <section className="flex-1 bg-[#121317] flex flex-col min-w-[260px] overflow-hidden">
          <div className="h-8 resolve-panel-header px-3 flex items-center justify-between gap-2 text-[10px] text-zinc-400">
            <div className="flex items-center gap-2">
              <select
                value={viewerZoom}
                onChange={(e) => setViewerZoom(e.target.value as typeof viewerZoom)}
                className="bg-[#111216] border border-[#2d313d] rounded px-1.5 py-0.5 text-zinc-200 focus:outline-none cursor-pointer"
              >
                <option value="Fit">Fit</option>
                <option value="50%">50%</option>
                <option value="100%">100%</option>
              </select>
              <span className="resolve-timecode text-zinc-200 font-semibold">
                {toTimecode(playheadSec, project.fps)}
              </span>
            </div>
            <span className="text-zinc-200 font-medium truncate">
              {displayScene ? `Scene ${displayScene.order}: ${displayScene.title}` : 'Timeline 1'}
            </span>
            <span className="resolve-timecode text-zinc-500">
              {toTimecode(totalSec, project.fps)}
            </span>
          </div>

          <div
            className={`flex-1 relative flex items-center justify-center overflow-hidden p-3 transition-colors ${
              uiPreferences.grayViewerBackground ? 'bg-[#282a30]' : 'bg-[#0a0b0e]'
            }`}
          >
            {uiPreferences.showSafeAreaGuides && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                <div className="w-[90%] h-[90%] border border-white/25 relative">
                  <div className="absolute inset-[5%] border border-dashed border-cyan-300/35" />
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-3 h-px bg-white/30" />
                  <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-3 w-px bg-white/30" />
                </div>
              </div>
            )}
            <div
              style={{
                transform: `scale(${displayZoom * (viewerZoom === '50%' ? 0.65 : 1)}) rotate(${displayRot}deg)`,
                opacity: displayOpacity / 100,
                filter: cssFilter,
              }}
              className="max-h-full max-w-full transition-transform duration-100 flex items-center justify-center"
            >
              {displayScene?.startFrame.imageUrl ? (
                <img
                  src={displayScene.startFrame.upscaledUrl || displayScene.startFrame.imageUrl}
                  alt={displayScene.title}
                  className="max-h-[340px] max-w-full object-contain rounded shadow-2xl"
                />
              ) : (
                <div className="w-[500px] max-w-full aspect-video bg-[#13151c] border border-[#282c38] rounded flex flex-col items-center justify-center text-center p-6">
                  <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest">
                    S{displayScene?.order ?? 1} • {displayScene?.cameraMove}
                  </span>
                  <div className="text-sm font-bold text-zinc-100 mt-1">{displayScene?.title}</div>
                  <p className="text-[11px] text-zinc-400 mt-1 max-w-sm">{displayScene?.description}</p>
                </div>
              )}
            </div>

            {vignetteStrength > 0 && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{ boxShadow: `inset 0 0 ${vignetteStrength * 2.2}px rgba(0,0,0,${vignetteStrength / 100})` }}
              />
            )}

            {uiPreferences.showSubtitleRegions && displayScene?.voiceoverText && (
              <div className="absolute bottom-3 left-6 right-6 flex justify-center pointer-events-none">
                <div className="bg-black/75 backdrop-blur-xs px-3.5 py-1 rounded-md text-xs text-zinc-100 border border-white/10">
                  {displayScene.voiceoverText}
                </div>
              </div>
            )}
          </div>

          {/* Scrubber & Machined Transport */}
          <div className="bg-[#17181e] border-t border-[#272a34] px-3 py-1.5 space-y-1.5">
            <input
              type="range"
              min={0}
              max={totalSec}
              step={0.05}
              value={playheadSec}
              onChange={(e) => setPlayheadSec(Number(e.target.value))}
              className="w-full"
            />
            <div className="flex items-center justify-center gap-1.5">
              <button onClick={() => setPlayheadSec(0)} className="btn-studio btn-ghost p-1.5" title="Start">
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setPlayheadSec(Math.max(0, playheadSec - 1))} className="btn-studio btn-ghost p-1.5" title="Back 1s (J)">
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  setIsPlaying(false);
                  setPlayheadSec(0);
                }}
                className="btn-studio btn-ghost p-1.5"
                title="Stop (K)"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
              <button
                onClick={() => setIsPlaying((p) => !p)}
                className={`btn-studio btn-pill px-3.5 py-1 text-xs ${
                  isPlaying ? 'btn-primary' : 'btn-secondary'
                }`}
                title="Play / Pause (Space)"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              </button>
              <button onClick={() => setPlayheadSec(Math.min(totalSec, playheadSec + 1))} className="btn-studio btn-ghost p-1.5" title="Forward 1s">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setPlayheadSec(totalSec)} className="btn-studio btn-ghost p-1.5" title="End">
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setLoop((l) => !l)}
                className={`btn-studio p-1.5 ${loop ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
                title="Loop"
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT: Resizable Tabbed Inspector */}
        {showInspector && (
          <>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setRightWidth((w) => Math.max(220, Math.min(440, w - dx)))}
              onReset={() => setRightWidth(285)}
            />
            <aside
              style={{ width: `${rightWidth}px` }}
              className="shrink-0 bg-[#16171c] flex flex-col overflow-hidden text-xs min-w-[220px]"
            >
              <div className="grid grid-cols-5 resolve-panel-header text-[10px]">
                {(
                  [
                    ['video', 'Video'],
                    ['audio', 'Audio'],
                    ['effects', 'Effects'],
                    ['transition', 'Trans'],
                    ['file', 'File'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    onClick={() => setInspectorTab(id)}
                    className={`py-2 text-center border-b-2 transition-colors cursor-pointer ${
                      inspectorTab === id
                        ? 'border-[#e5484d] text-white font-semibold bg-white/[0.04]'
                        : 'border-transparent text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex-1 overflow-y-auto p-3 space-y-3">
                {activeScene ? (
                  <>
                    {inspectorTab === 'video' && (
                      <div className="space-y-3">
                        <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                          Transform — S{activeScene.order}
                        </div>
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-zinc-400">Zoom</span>
                            <span className="font-mono text-zinc-200">{clipZoom.toFixed(2)}</span>
                          </div>
                          <input
                            type="range"
                            min={0.5}
                            max={2.0}
                            step={0.05}
                            value={clipZoom}
                            onChange={(e) => updateTransform({ zoom: Number(e.target.value) })}
                            className="w-full"
                          />
                        </label>
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-zinc-400">Rotation</span>
                            <span className="font-mono text-zinc-200">{clipRot}°</span>
                          </div>
                          <input
                            type="range"
                            min={-45}
                            max={45}
                            value={clipRot}
                            onChange={(e) => updateTransform({ rotation: Number(e.target.value) })}
                            className="w-full"
                          />
                        </label>
                        <label className="block space-y-1">
                          <div className="flex justify-between text-[11px]">
                            <span className="text-zinc-400">Opacity</span>
                            <span className="font-mono text-zinc-200">{clipOpacity}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={100}
                            value={clipOpacity}
                            onChange={(e) => updateTransform({ opacity: Number(e.target.value) })}
                            className="w-full"
                          />
                        </label>
                        <label className="block space-y-1 pt-2 border-t border-[#262933]">
                          <span className="text-[10px] text-zinc-400">Duration (sec)</span>
                          <input
                            type="number"
                            min={1}
                            max={60}
                            value={activeScene.durationSec}
                            onChange={(e) =>
                              !timelineLocked &&
                              updateScene(activeScene.id, {
                                durationSec: Math.max(1, Number(e.target.value)),
                              })
                            }
                            className="w-full studio-input rounded-md px-2.5 py-1.5 font-mono text-zinc-100"
                          />
                        </label>

                        {/* Resolve Clip Color Tag & Flag (syncs to ALL pages!) */}
                        <div className="pt-2 border-t border-[#262933] space-y-2">
                          <div className="flex items-center justify-between">
                            <span className="text-[10px] text-zinc-400">Clip Color Label</span>
                            <button
                              onClick={() => updateScene(activeScene.id, { flagged: !activeScene.flagged })}
                              className={`btn-studio btn-pill px-2 py-0.5 text-[10px] ${
                                activeScene.flagged ? 'btn-primary' : 'btn-secondary'
                              }`}
                            >
                              <Flag className="w-2.5 h-2.5" /> {activeScene.flagged ? 'Flagged' : 'Flag'}
                            </button>
                          </div>
                          <div className="flex items-center gap-1.5">
                            {CLIP_COLOR_TAGS.map((tag) => (
                              <button
                                key={tag.id}
                                onClick={() => updateScene(activeScene.id, { colorTag: tag.id })}
                                title={tag.label}
                                className={`w-5 h-5 rounded-full ${tag.dot} transition-transform cursor-pointer ${
                                  (activeScene.colorTag ?? 'default') === tag.id
                                    ? 'ring-2 ring-white scale-110'
                                    : 'opacity-65 hover:opacity-100'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                    )}

                    {inspectorTab === 'transition' && (
                      <div className="space-y-2">
                        <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                          Out Transition
                        </div>
                        {VIDEO_TRANSITIONS.map((tr) => (
                          <button
                            key={tr.id}
                            onClick={() => updateScene(activeScene.id, { transition: tr.id })}
                            className={`w-full btn-studio justify-start px-3 py-2 text-[11px] ${
                              activeScene.transition === tr.id ? 'btn-primary' : 'btn-secondary'
                            }`}
                          >
                            {tr.name}
                          </button>
                        ))}
                      </div>
                    )}

                    {inspectorTab === 'audio' && (
                      <div className="space-y-2 text-[11px] text-zinc-400">
                        <label className="block space-y-1">
                          <span>Voiceover / Subtitle</span>
                          <textarea
                            rows={3}
                            value={activeScene.voiceoverText}
                            onChange={(e) =>
                              updateScene(activeScene.id, { voiceoverText: e.target.value })
                            }
                            className="w-full studio-input rounded-md p-2 text-zinc-100 resize-none"
                          />
                        </label>
                        <label className="block space-y-1">
                          <span>SFX Cue</span>
                          <input
                            value={activeScene.sfxCues}
                            onChange={(e) => updateScene(activeScene.id, { sfxCues: e.target.value })}
                            className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100"
                          />
                        </label>
                      </div>
                    )}

                    {inspectorTab === 'effects' && (
                      <div className="space-y-2.5 text-[11px] text-zinc-400">
                        <p>
                          Active Look: <strong className="text-cyan-300">{project.colorGrade.preset}</strong>
                        </p>
                        <button
                          onClick={() => setActivePage('color')}
                          className="w-full btn-studio btn-secondary py-2 text-xs"
                        >
                          Open Color Page →
                        </button>
                      </div>
                    )}

                    {inspectorTab === 'file' && (
                      <div className="space-y-2 text-[11px]">
                        <span className="text-zinc-400">Clip Title</span>
                        <input
                          value={activeScene.title}
                          onChange={(e) => updateScene(activeScene.id, { title: e.target.value })}
                          className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100"
                        />
                        <span className="text-zinc-400 block pt-1">Visual Prompt</span>
                        <textarea
                          rows={4}
                          value={activeScene.visualPrompt}
                          onChange={(e) =>
                            updateScene(activeScene.id, { visualPrompt: e.target.value })
                          }
                          className="w-full studio-input rounded-md p-2 font-mono text-[10px] text-cyan-200 resize-none"
                        />
                      </div>
                    )}
                  </>
                ) : (
                  <div className="h-full flex items-center justify-center text-zinc-600">
                    Nothing to inspect
                  </div>
                )}
              </div>
            </aside>
          </>
        )}
      </div>

      {/* VERTICAL RESIZE HANDLE BETWEEN VIEWER AND TIMELINE */}
      <ResizeHandle
        direction="vertical"
        onDelta={(dy) => setTimelineHeight((h) => Math.max(135, Math.min(360, h - dy)))}
        onReset={() => setTimelineHeight(195)}
      />

      {/* MIDDLE RESOLVE 21 TIMELINE TOOLBAR */}
      <div className="min-h-9 resolve-subbar px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-zinc-400 shrink-0">
        <div className="flex flex-wrap items-center gap-1">
          <button
            onClick={() => setActiveTool('select')}
            className={`btn-studio p-1.5 ${activeTool === 'select' ? 'btn-ghost-active' : 'btn-ghost'}`}
            title="Select (A)"
          >
            <MousePointer2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              setActiveTool('blade');
              handleRazorSplit();
            }}
            className={`btn-studio p-1.5 ${activeTool === 'blade' ? 'btn-primary' : 'btn-ghost'}`}
            title="Blade Split (B)"
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-[#2e313c] mx-1" />
          <button
            onClick={() => setSnapping((s) => !s)}
            className={`btn-studio p-1.5 ${snapping ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`}
            title="Snapping (N)"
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
            onClick={() => setTimelineLocked((v) => !v)}
            className={`btn-studio p-1.5 ${timelineLocked ? 'btn-ghost-active !text-amber-300' : 'btn-ghost'}`}
            title={timelineLocked ? 'Unlock Timeline' : 'Lock Timeline'}
          >
            {timelineLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={handleAddMarker}
            className="btn-studio btn-ghost px-2 py-1 text-[10px]"
            title="Add Marker (M)"
          >
            <Bookmark className="w-3.5 h-3.5 text-cyan-400" />
            {markers.length > 0 && <span className="font-mono text-cyan-300">{markers.length}</span>}
          </button>
          <span className="w-px h-4 bg-[#2e313c] mx-1" />
          {/* Resolve Mark In (I) / Mark Out (O) Range — syncs directly to Deliver Page */}
          <button
            onClick={() => setMarkIn(playheadSec)}
            className={`btn-studio btn-pill px-2 py-0.5 text-[10px] font-mono ${
              project.markInSec != null ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'
            }`}
            title="Mark In (I) — syncs to Deliver Render Range"
          >
            IN
          </button>
          <button
            onClick={() => setMarkOut(playheadSec)}
            className={`btn-studio btn-pill px-2 py-0.5 text-[10px] font-mono ${
              project.markOutSec != null ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'
            }`}
            title="Mark Out (O) — syncs to Deliver Render Range"
          >
            OUT
          </button>
          {(project.markInSec != null || project.markOutSec != null) && (
            <button
              onClick={clearInOut}
              className="btn-studio btn-ghost px-1.5 py-0.5 text-[10px] text-zinc-500 hover:text-rose-400"
              title="Clear In/Out Range (Alt+X)"
            >
              ×
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <ZoomOut className="w-3.5 h-3.5" />
          <input
            type="range"
            min={20}
            max={80}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="w-24"
          />
          <ZoomIn className="w-3.5 h-3.5" />
        </div>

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

      {/* RESIZABLE MULTI-TRACK TIMELINE */}
      <section
        style={{ height: `${timelineHeight}px` }}
        className="bg-[#111216] overflow-auto relative shrink-0"
      >
        <div className="flex min-w-max h-full">
          <div className="w-36 shrink-0 bg-[#17181e] border-r border-[#2a2d37] sticky left-0 z-20 flex flex-col">
            <div className="h-7 border-b border-[#292c36] flex items-center justify-center resolve-timecode text-sm font-bold text-zinc-100">
              {toTimecode(playheadSec, project.fps)}
            </div>
            <div className="h-12 border-b border-[#232630] px-2.5 flex items-center justify-between text-[10px] font-mono text-sky-400 font-bold">
              <span>V1</span>
              <span className="text-[9px] text-zinc-500">VIDEO</span>
            </div>
            <div className="h-8 border-b border-[#232630] px-2.5 flex items-center justify-between text-[10px] font-mono text-emerald-400 font-bold">
              <span>A1</span>
              <span className="text-[9px] text-zinc-500">VOICE</span>
            </div>
            <div className="h-8 border-b border-[#232630] px-2.5 flex items-center justify-between text-[10px] font-mono text-amber-400 font-bold">
              <span>A2</span>
              <span className="text-[9px] text-zinc-500">MUSIC</span>
            </div>
            <div className="h-8 px-2.5 flex items-center justify-between text-[10px] font-mono text-teal-400 font-bold">
              <span>A3</span>
              <span className="text-[9px] text-zinc-500">SFX</span>
            </div>
          </div>

          <div
            className="relative flex-1"
            style={{ width: `${Math.max(900, totalSec * pxPerSec + 160)}px` }}
          >
            <div
              onClick={handleTimelineScrub}
              className="h-7 bg-[#15161b] border-b border-[#292c36] relative cursor-ew-resize"
            >
              {/* Shaded Resolve In/Out Range Bar */}
              {(project.markInSec != null || project.markOutSec != null) && (
                <div
                  style={{
                    left: `${(project.markInSec ?? 0) * pxPerSec}px`,
                    width: `${Math.max(4, ((project.markOutSec ?? totalSec) - (project.markInSec ?? 0)) * pxPerSec)}px`,
                  }}
                  className="absolute top-0 bottom-0 bg-cyan-400/20 border-x-2 border-cyan-400 pointer-events-none z-10"
                />
              )}
              {Array.from({ length: Math.ceil(totalSec) + 4 }, (_, s) => (
                <div
                  key={s}
                  style={{ left: `${s * pxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-[#292c37] pl-1 text-[9px] resolve-timecode text-zinc-500 flex items-center"
                >
                  {s % 4 === 0 ? toTimecode(s, project.fps) : ''}
                </div>
              ))}
              {markers.map((mk) => (
                <button
                  key={mk.id}
                  onClick={(e) => {
                    e.stopPropagation();
                    setPlayheadSec(mk.sec);
                  }}
                  style={{ left: `${mk.sec * pxPerSec}px` }}
                  className="absolute top-1 -ml-1.5 w-3 h-3 rounded-xs bg-cyan-400 text-[7px] text-zinc-950 font-bold flex items-center justify-center z-20 cursor-pointer"
                  title={`${mk.label} (${toTimecode(mk.sec, project.fps)})`}
                >
                  ◆
                </button>
              ))}
            </div>

            <div className="h-12 border-b border-[#20222b] relative">
              {sceneRanges.map(({ scene, start }, idx) => {
                const thumb = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;
                const tagCls = getClipColorClasses(scene.colorTag);
                return (
                  <button
                    key={scene.id}
                    onClick={() => {
                      if (activeTool === 'blade') handleRazorSplit(scene.id);
                      else {
                        setSelectedSceneId(scene.id);
                        setPlayheadSec(start);
                      }
                    }}
                    onDoubleClick={() => !timelineLocked && idx > 0 && reorderScenes(idx, idx - 1)}
                    style={{
                      left: `${start * pxPerSec}px`,
                      width: `${Math.max(40, scene.durationSec * pxPerSec - 2)}px`,
                    }}
                    className={`absolute top-1 bottom-1 rounded-sm overflow-hidden text-left border cursor-pointer flex items-center ${
                      selectedSceneId === scene.id
                        ? 'bg-[#2a4a6b] border-[#e5484d] text-white'
                        : `${tagCls.bg} text-sky-100 hover:border-sky-300`
                    }`}
                  >
                    <span className={`w-1 h-full shrink-0 ${tagCls.bar}`} />
                    {thumb && (
                      <img src={thumb} alt="" className="h-full w-10 object-cover shrink-0 border-r border-black/40" />
                    )}
                    <div className="px-1.5 truncate">
                      <div className="text-[10px] font-semibold truncate">
                        S{scene.order} {scene.title}
                      </div>
                      <div className="text-[8px] opacity-70 font-mono">{scene.durationSec}s</div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="h-8 border-b border-[#20222b] relative">
              {voClips.map((c) => (
                <div
                  key={c.id}
                  style={{ left: `${c.startTimeSec * pxPerSec}px`, width: `${Math.max(48, c.durationSec * pxPerSec - 2)}px` }}
                  className="absolute top-1 bottom-1 rounded-sm bg-[#173d2e] border border-[#286e52] px-1.5 flex items-center text-[9px] text-emerald-100 truncate"
                >
                  {c.name}
                </div>
              ))}
            </div>

            <div className="h-8 border-b border-[#20222b] relative">
              {musicClips.map((c) => (
                <div
                  key={c.id}
                  style={{ left: `${c.startTimeSec * pxPerSec}px`, width: `${Math.max(60, c.durationSec * pxPerSec - 2)}px` }}
                  className="absolute top-1 bottom-1 rounded-sm bg-[#3f3116] border border-[#6e5422] px-1.5 flex items-center text-[9px] text-amber-100 truncate"
                >
                  {c.name}
                </div>
              ))}
            </div>

            <div className="h-8 relative">
              {sfxClips.map((c) => (
                <div
                  key={c.id}
                  style={{ left: `${c.startTimeSec * pxPerSec}px`, width: `${Math.max(60, c.durationSec * pxPerSec - 2)}px` }}
                  className="absolute top-1 bottom-1 rounded-sm bg-[#16383d] border border-[#236069] px-1.5 flex items-center text-[9px] text-teal-100 truncate"
                >
                  {c.name}
                </div>
              ))}
            </div>

            <div
              style={{ left: `${playheadSec * pxPerSec}px` }}
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#e5484d] z-30"
            >
              <div className="w-2.5 h-3 -ml-[4.5px] bg-[#e5484d] rounded-b-xs" />
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
