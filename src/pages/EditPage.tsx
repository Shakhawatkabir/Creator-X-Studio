import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bookmark,
  ChevronLeft,
  ChevronRight,
  Film,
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
import { buildColorGradeFilter } from '../utils/colorFilter';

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
    selectedSceneId,
    setSelectedSceneId,
    updateScene,
    addScene,
    duplicateScene,
    reorderScenes,
    setActivePage,
  } = useStudioStore();

  const [leftTab, setLeftTab] = useState<LeftPanelTab>('media');
  const [showLeft, setShowLeft] = useState(true);
  const [showInspector, setShowInspector] = useState(true);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>('video');

  const [playheadSec, setPlayheadSec] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [pxPerSec, setPxPerSec] = useState(36);
  const [activeTool, setActiveTool] = useState<'select' | 'blade'>('select');
  const [snapping, setSnapping] = useState(true);
  const [linked, setLinked] = useState(true);
  const [timelineLocked, setTimelineLocked] = useState(false);
  const [markers, setMarkers] = useState<{ id: string; sec: number; label: string }[]>([]);
  const [dimAudio, setDimAudio] = useState(false);
  const [monitorVol, setMonitorVol] = useState(85);
  const [viewerZoom, setViewerZoom] = useState<'Fit' | '50%' | '100%'>('Fit');
  const lastSpokenSceneRef = useRef<string | null>(null);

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
      setPlayheadSec((prev) => {
        const next = prev + dt;
        if (next >= totalSec) {
          if (loop) return 0;
          setIsPlaying(false);
          return totalSec;
        }
        return next;
      });
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [isPlaying, totalSec, loop]);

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
      transform: {
        zoom: clipZoom,
        rotation: clipRot,
        opacity: clipOpacity,
        ...patch,
      },
    });
  };

  const handleAddMarker = () => {
    setMarkers((prev) => [
      ...prev,
      { id: `mk_${Date.now()}`, sec: playheadSec, label: `M${prev.length + 1}` },
    ]);
  };

  // Authentic DaVinci Resolve Keyboard Shortcuts: Space, J/K/L, A, B, N, M
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (e.key.toLowerCase() === 'k') {
        setIsPlaying(false);
      } else if (e.key.toLowerCase() === 'l') {
        setIsPlaying(true);
      } else if (e.key.toLowerCase() === 'j') {
        setPlayheadSec((s) => Math.max(0, s - 1));
      } else if (e.key.toLowerCase() === 'a') {
        setActiveTool('select');
      } else if (e.key.toLowerCase() === 'b') {
        setActiveTool('blade');
      } else if (e.key.toLowerCase() === 'n') {
        setSnapping((v) => !v);
      } else if (e.key.toLowerCase() === 'm') {
        handleAddMarker();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [playheadSec]);

  // Speak voiceover live when crossing scenes during playback
  useEffect(() => {
    if (!isPlaying) {
      lastSpokenSceneRef.current = null;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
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
    <div className="h-full flex flex-col bg-[#121316] overflow-hidden select-none">
      {/* RESOLVE 21 EDIT SUB-HEADER TOOLBAR */}
      <div className="h-8 bg-[#1c1d22] border-b border-[#2a2d36] px-2.5 flex items-center justify-between text-[11px] shrink-0">
        <div className="flex items-center gap-1">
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
                className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xs transition-colors cursor-pointer ${
                  active ? 'bg-[#2a2d38] text-zinc-100 font-medium' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            );
          })}
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={() => setActivePage('deliver')}
            className="px-2.5 py-1 rounded-xs text-zinc-300 hover:bg-[#2a2d38] cursor-pointer"
          >
            Quick Export
          </button>
          <button
            onClick={() => setShowInspector((v) => !v)}
            className={`flex items-center gap-1.5 px-2.5 py-1 rounded-xs transition-colors cursor-pointer ${
              showInspector ? 'bg-[#2a2d38] text-zinc-100 font-medium' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Sliders className="w-3.5 h-3.5" />
            Inspector
          </button>
        </div>
      </div>

      {/* UPPER 3-PANE WORKSPACE */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT: Bins + Media Pool / Effects / Sound Library */}
        {showLeft && (
          <aside className="w-72 xl:w-80 shrink-0 bg-[#18191e] border-r border-[#2a2d36] flex overflow-hidden">
            {leftTab === 'media' && (
              <>
                <div className="w-24 bg-[#141519] border-r border-[#262932] p-2 text-[10px] space-y-2 shrink-0">
                  <div className="text-zinc-400 font-semibold flex items-center justify-between">
                    <span>Bins</span>
                    <button
                      onClick={() => addScene()}
                      className="text-zinc-500 hover:text-white cursor-pointer"
                      title="Add Scene"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="px-1.5 py-1 rounded bg-[#252832] text-zinc-100 flex items-center gap-1">
                    <Folder className="w-3 h-3 text-cyan-400" /> Master
                  </div>
                  <div className="pt-2 border-t border-[#242730] text-zinc-500 space-y-1">
                    <div className="font-semibold text-zinc-400">Smart Bins</div>
                    <div className="pl-1">Scenes ({project.scenes.length})</div>
                    <div className="pl-1">Cast ({project.characters.length})</div>
                    <div className="pl-1">Audio ({project.audioClips.length})</div>
                  </div>
                </div>

                <div className="flex-1 overflow-y-auto p-2 grid grid-cols-2 gap-1.5 content-start">
                  {sceneRanges.map(({ scene, start }) => {
                    const thumb = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;
                    return (
                      <button
                        key={scene.id}
                        onClick={() => {
                          setSelectedSceneId(scene.id);
                          setPlayheadSec(start);
                        }}
                        className={`rounded-xs overflow-hidden border text-left cursor-pointer ${
                          selectedSceneId === scene.id
                            ? 'border-[#e5484d] bg-[#252833]'
                            : 'border-[#2a2d37] bg-[#131419] hover:border-zinc-500'
                        }`}
                      >
                        <div className="aspect-video bg-[#0b0c10] flex items-center justify-center overflow-hidden">
                          {thumb ? (
                            <img src={thumb} alt={scene.title} className="w-full h-full object-cover" />
                          ) : (
                            <Film className="w-4 h-4 text-zinc-600" />
                          )}
                        </div>
                        <div className="p-1">
                          <div className="text-[10px] text-zinc-200 truncate">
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
                  Video Transitions (Click to apply to active clip)
                </div>
                {VIDEO_TRANSITIONS.map((tr) => (
                  <button
                    key={tr.id}
                    onClick={() => activeScene && updateScene(activeScene.id, { transition: tr.id })}
                    className={`w-full text-left px-2.5 py-2 rounded border text-[11px] flex items-center justify-between cursor-pointer ${
                      activeScene?.transition === tr.id
                        ? 'bg-[#262a36] border-[#e5484d] text-white'
                        : 'bg-[#131419] border-[#292c36] text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    <span>{tr.name}</span>
                    <Wand2 className="w-3 h-3 text-cyan-400" />
                  </button>
                ))}
              </div>
            )}

            {leftTab === 'sound' && (
              <div className="flex-1 p-2.5 overflow-y-auto space-y-2 text-xs">
                <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                  Project Audio Clips ({project.audioClips.length})
                </div>
                {project.audioClips.map((c) => (
                  <div
                    key={c.id}
                    className="p-2 rounded bg-[#131419] border border-[#292c36] text-[11px]"
                  >
                    <div className="font-medium text-zinc-200 truncate">{c.name}</div>
                    <div className="text-[10px] text-zinc-500 uppercase">{c.type} • {c.durationSec}s</div>
                  </div>
                ))}
              </div>
            )}
          </aside>
        )}

        {/* CENTER: Cinema Viewer */}
        <section className="flex-1 bg-[#141519] flex flex-col min-w-0 overflow-hidden">
          {/* Viewer Top Strip (Zoom + Dual Timecode like Resolve 21) */}
          <div className="h-7 bg-[#1a1b20] border-b border-[#272a33] px-3 flex items-center justify-between text-[10px] text-zinc-400">
            <div className="flex items-center gap-2">
              <select
                value={viewerZoom}
                onChange={(e) => setViewerZoom(e.target.value as typeof viewerZoom)}
                className="bg-transparent text-zinc-300 focus:outline-none cursor-pointer"
              >
                <option value="Fit" className="bg-[#1a1b20]">Fit</option>
                <option value="50%" className="bg-[#1a1b20]">50%</option>
                <option value="100%" className="bg-[#1a1b20]">100%</option>
              </select>
              <span className="resolve-timecode text-zinc-300">
                {toTimecode(playheadSec, project.fps)}
              </span>
            </div>
            <span className="text-zinc-300 font-medium truncate max-w-xs">
              {displayScene ? `Scene ${displayScene.order}: ${displayScene.title}` : 'Timeline 1'}
            </span>
            <span className="resolve-timecode text-zinc-500">
              {toTimecode(totalSec, project.fps)}
            </span>
          </div>

          {/* Black Video Canvas */}
          <div className="flex-1 bg-[#0b0c0f] relative flex items-center justify-center overflow-hidden p-3">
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
                  className="max-h-[340px] max-w-full object-contain shadow-2xl"
                />
              ) : (
                <div className="w-[520px] max-w-full aspect-video bg-[#13151b] border border-[#262a34] flex flex-col items-center justify-center text-center p-6">
                  <span className="text-[10px] font-mono text-cyan-400 uppercase tracking-widest">
                    S{displayScene?.order ?? 1} • {displayScene?.cameraMove}
                  </span>
                  <div className="text-sm font-bold text-zinc-100 mt-1">{displayScene?.title}</div>
                  <p className="text-[11px] text-zinc-400 mt-1 max-w-sm">
                    {displayScene?.description}
                  </p>
                </div>
              )}
            </div>

            {displayScene?.voiceoverText && (
              <div className="absolute bottom-3 left-6 right-6 flex justify-center pointer-events-none">
                <div className="bg-black/75 px-3 py-1 rounded text-xs text-zinc-100 border border-white/10">
                  {displayScene.voiceoverText}
                </div>
              </div>
            )}
          </div>

          {/* Scrubber + Resolve Transport */}
          <div className="bg-[#18191e] border-t border-[#262932] px-3 py-1.5 space-y-1.5">
            <input
              type="range"
              min={0}
              max={totalSec}
              step={0.05}
              value={playheadSec}
              onChange={(e) => setPlayheadSec(Number(e.target.value))}
              className="w-full h-1 accent-[#e5484d] cursor-pointer"
            />
            <div className="flex items-center justify-center gap-2 text-zinc-300">
              <button onClick={() => setPlayheadSec(0)} className="p-1 hover:bg-[#262934] rounded cursor-pointer">
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setPlayheadSec((s) => Math.max(0, s - 1))} className="p-1 hover:bg-[#262934] rounded cursor-pointer">
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => {
                  setIsPlaying(false);
                  setPlayheadSec(0);
                }}
                className="p-1 hover:bg-[#262934] rounded cursor-pointer"
                title="Stop"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
              <button
                onClick={() => setIsPlaying((p) => !p)}
                className={`p-1.5 rounded cursor-pointer ${
                  isPlaying ? 'bg-[#e5484d] text-white' : 'hover:bg-[#262934] text-zinc-100'
                }`}
                title="Play / Pause"
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              </button>
              <button onClick={() => setPlayheadSec((s) => Math.min(totalSec, s + 1))} className="p-1 hover:bg-[#262934] rounded cursor-pointer">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setPlayheadSec(totalSec)} className="p-1 hover:bg-[#262934] rounded cursor-pointer">
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button
                onClick={() => setLoop((l) => !l)}
                className={`p-1 rounded cursor-pointer ${loop ? 'text-cyan-400' : 'text-zinc-500'}`}
                title="Loop"
              >
                <Repeat className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </section>

        {/* RIGHT: Tabbed Resolve 21 Inspector (Video | Audio | Effects | Transition | File) */}
        {showInspector && (
          <aside className="w-72 shrink-0 bg-[#18191e] border-l border-[#2a2d36] flex flex-col overflow-hidden text-xs">
            <div className="grid grid-cols-5 bg-[#1c1d22] border-b border-[#2a2d36] text-[10px]">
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
                      ? 'border-[#e5484d] text-zinc-100 font-semibold bg-[#22242c]'
                      : 'border-transparent text-zinc-500 hover:text-zinc-300'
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
                          className="w-full accent-[#e5484d]"
                        />
                      </label>
                      <label className="block space-y-1">
                        <div className="flex justify-between text-[11px]">
                          <span className="text-zinc-400">Rotation Angle</span>
                          <span className="font-mono text-zinc-200">{clipRot}°</span>
                        </div>
                        <input
                          type="range"
                          min={-45}
                          max={45}
                          value={clipRot}
                          onChange={(e) => updateTransform({ rotation: Number(e.target.value) })}
                          className="w-full accent-[#e5484d]"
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
                          className="w-full accent-[#e5484d]"
                        />
                      </label>
                      <label className="block space-y-1 pt-2 border-t border-[#262933]">
                        <span className="text-[10px] text-zinc-400">Clip Duration (sec)</span>
                        <input
                          type="number"
                          min={1}
                          max={60}
                          value={activeScene.durationSec}
                          onChange={(e) =>
                            updateScene(activeScene.id, {
                              durationSec: Math.max(1, Number(e.target.value)),
                            })
                          }
                          className="w-full studio-input rounded px-2 py-1 font-mono text-zinc-100"
                        />
                      </label>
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
                          className={`w-full text-left px-2.5 py-2 rounded border text-[11px] cursor-pointer ${
                            activeScene.transition === tr.id
                              ? 'bg-[#262934] border-[#e5484d] text-white'
                              : 'bg-[#121318] border-[#292c36] text-zinc-400'
                          }`}
                        >
                          {tr.name}
                        </button>
                      ))}
                    </div>
                  )}

                  {inspectorTab === 'audio' && (
                    <div className="space-y-2 text-[11px] text-zinc-400">
                      <div className="font-semibold text-zinc-200">Scene Audio Cues</div>
                      <label className="block space-y-1">
                        <span>Voiceover</span>
                        <textarea
                          rows={3}
                          value={activeScene.voiceoverText}
                          onChange={(e) =>
                            updateScene(activeScene.id, { voiceoverText: e.target.value })
                          }
                          className="w-full studio-input rounded p-2 text-zinc-100 resize-none"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span>SFX Cue</span>
                        <input
                          value={activeScene.sfxCues}
                          onChange={(e) => updateScene(activeScene.id, { sfxCues: e.target.value })}
                          className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                        />
                      </label>
                    </div>
                  )}

                  {inspectorTab === 'effects' && (
                    <div className="space-y-2 text-[11px] text-zinc-400">
                      <p>Live Color Grade Preset: <span className="text-cyan-300">{project.colorGrade.preset}</span></p>
                      <button
                        onClick={() => setActivePage('color')}
                        className="w-full py-1.5 rounded bg-[#242731] border border-[#343846] text-zinc-100 hover:border-[#e5484d] cursor-pointer"
                      >
                        Open Color Page →
                      </button>
                    </div>
                  )}

                  {inspectorTab === 'file' && (
                    <div className="space-y-2 text-[11px]">
                      <div className="text-zinc-400">Clip Title</div>
                      <input
                        value={activeScene.title}
                        onChange={(e) => updateScene(activeScene.id, { title: e.target.value })}
                        className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                      />
                      <div className="text-zinc-400 pt-1">AI Visual Prompt</div>
                      <textarea
                        rows={4}
                        value={activeScene.visualPrompt}
                        onChange={(e) =>
                          updateScene(activeScene.id, { visualPrompt: e.target.value })
                        }
                        className="w-full studio-input rounded p-2 font-mono text-[10px] text-cyan-200 resize-none"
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
        )}
      </div>

      {/* MIDDLE RESOLVE 21 TIMELINE TOOLBAR */}
      <div className="h-9 bg-[#1b1c21] border-y border-[#2a2d36] px-3 flex items-center justify-between text-zinc-400 shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setActiveTool('select')}
            className={`p-1.5 rounded cursor-pointer ${
              activeTool === 'select' ? 'bg-[#2c303c] text-white' : 'hover:text-zinc-200'
            }`}
            title="Selection Mode (A)"
          >
            <MousePointer2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => {
              setActiveTool('blade');
              handleRazorSplit();
            }}
            className={`p-1.5 rounded cursor-pointer ${
              activeTool === 'blade' ? 'bg-[#e5484d]/25 text-[#e5484d]' : 'hover:text-zinc-200'
            }`}
            title="Blade / Razor Split (B)"
          >
            <Scissors className="w-3.5 h-3.5" />
          </button>
          <span className="w-px h-4 bg-[#2e313c] mx-1" />
          <button
            onClick={() => setSnapping((s) => !s)}
            className={`p-1.5 rounded cursor-pointer ${
              snapping ? 'text-cyan-400 bg-cyan-500/10' : 'hover:text-zinc-200'
            }`}
            title="Snapping (N)"
          >
            <Magnet className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setLinked((l) => !l)}
            className={`p-1.5 rounded cursor-pointer ${
              linked ? 'text-cyan-400 bg-cyan-500/10' : 'hover:text-zinc-200'
            }`}
            title="Linked Selection"
          >
            <Link2 className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setTimelineLocked((v) => !v)}
            className={`p-1.5 rounded cursor-pointer ${
              timelineLocked ? 'text-amber-400 bg-amber-500/15' : 'hover:text-zinc-200'
            }`}
            title={timelineLocked ? 'Unlock Timeline' : 'Lock Timeline'}
          >
            {timelineLocked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
          </button>
          <button
            onClick={handleAddMarker}
            className="p-1.5 rounded hover:text-cyan-300 cursor-pointer flex items-center gap-1 text-[10px]"
            title="Add Marker at Playhead (M)"
          >
            <Bookmark className="w-3.5 h-3.5" />
            {markers.length > 0 && <span className="font-mono text-cyan-300">{markers.length}</span>}
          </button>
        </div>

        {/* Center-Right: Zoom Slider */}
        <div className="flex items-center gap-2">
          <ZoomOut className="w-3.5 h-3.5" />
          <input
            type="range"
            min={20}
            max={80}
            value={pxPerSec}
            onChange={(e) => setPxPerSec(Number(e.target.value))}
            className="w-24 accent-zinc-300"
          />
          <ZoomIn className="w-3.5 h-3.5" />
        </div>

        {/* Far Right: Volume Slider + DIM (exact Resolve 21) */}
        <div className="hidden sm:flex items-center gap-2">
          <button onClick={() => setDimAudio((d) => !d)} className="cursor-pointer">
            {dimAudio ? <VolumeX className="w-3.5 h-3.5 text-amber-400" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>
          <input
            type="range"
            min={0}
            max={100}
            value={dimAudio ? 15 : monitorVol}
            onChange={(e) => setMonitorVol(Number(e.target.value))}
            className="w-20 accent-amber-400"
          />
          <button
            onClick={() => setDimAudio((d) => !d)}
            className={`px-1.5 py-0.5 rounded text-[9px] font-bold border cursor-pointer ${
              dimAudio
                ? 'bg-amber-500/25 border-amber-400 text-amber-300'
                : 'bg-[#23252d] border-[#323542] text-zinc-400'
            }`}
          >
            DIM
          </button>
        </div>
      </div>

      {/* BOTTOM MULTI-TRACK TIMELINE */}
      <section className="h-48 bg-[#121317] overflow-auto relative shrink-0">
        <div className="flex min-w-max h-full">
          {/* Left Track Header Column with Big Resolve Timecode */}
          <div className="w-36 shrink-0 bg-[#18191e] border-r border-[#2b2e37] sticky left-0 z-20 flex flex-col">
            <div className="h-7 border-b border-[#2a2d36] flex items-center justify-center resolve-timecode text-sm font-bold text-zinc-200">
              {toTimecode(playheadSec, project.fps)}
            </div>
            <div className="h-12 border-b border-[#242730] px-2.5 flex items-center justify-between text-[10px] font-mono text-sky-400 font-bold">
              <span>V1</span>
              <span className="text-[9px] text-zinc-500">VIDEO</span>
            </div>
            <div className="h-8 border-b border-[#242730] px-2.5 flex items-center justify-between text-[10px] font-mono text-emerald-400 font-bold">
              <span>A1</span>
              <span className="text-[9px] text-zinc-500">VOICE</span>
            </div>
            <div className="h-8 border-b border-[#242730] px-2.5 flex items-center justify-between text-[10px] font-mono text-amber-400 font-bold">
              <span>A2</span>
              <span className="text-[9px] text-zinc-500">MUSIC</span>
            </div>
            <div className="h-8 px-2.5 flex items-center justify-between text-[10px] font-mono text-teal-400 font-bold">
              <span>A3</span>
              <span className="text-[9px] text-zinc-500">SFX</span>
            </div>
          </div>

          {/* Clips & Ruler */}
          <div
            className="relative flex-1"
            style={{ width: `${Math.max(900, totalSec * pxPerSec + 160)}px` }}
          >
            <div
              onClick={handleTimelineScrub}
              className="h-7 bg-[#16171c] border-b border-[#2a2d36] relative cursor-ew-resize"
            >
              {Array.from({ length: Math.ceil(totalSec) + 4 }, (_, s) => (
                <div
                  key={s}
                  style={{ left: `${s * pxPerSec}px` }}
                  className="absolute top-0 bottom-0 border-l border-[#2a2d38] pl-1 text-[9px] resolve-timecode text-zinc-500 flex items-center"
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
                  className="absolute top-0.5 -ml-1.5 w-3 h-3 rounded-xs bg-cyan-400 text-[7px] text-zinc-950 font-bold flex items-center justify-center z-20 cursor-pointer"
                  title={`Jump to ${mk.label} (${toTimecode(mk.sec, project.fps)})`}
                >
                  ◆
                </button>
              ))}
            </div>

            {/* V1 Track */}
            <div className="h-12 border-b border-[#21232c] relative">
              {sceneRanges.map(({ scene, start }, idx) => {
                const thumb = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;
                return (
                  <button
                    key={scene.id}
                    onClick={() => {
                      if (activeTool === 'blade') {
                        handleRazorSplit(scene.id);
                      } else {
                        setSelectedSceneId(scene.id);
                        setPlayheadSec(start);
                      }
                    }}
                    onDoubleClick={() => idx > 0 && reorderScenes(idx, idx - 1)}
                    style={{
                      left: `${start * pxPerSec}px`,
                      width: `${Math.max(40, scene.durationSec * pxPerSec - 2)}px`,
                    }}
                    className={`absolute top-1 bottom-1 rounded-xs overflow-hidden text-left border cursor-pointer flex items-center ${
                      selectedSceneId === scene.id
                        ? 'bg-[#2a4a6b] border-[#e5484d] text-white'
                        : 'bg-[#1d3247] border-[#335476] text-sky-100 hover:border-sky-300'
                    }`}
                  >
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

            {/* A1 VO */}
            <div className="h-8 border-b border-[#21232c] relative">
              {voClips.map((c) => (
                <div
                  key={c.id}
                  style={{ left: `${c.startTimeSec * pxPerSec}px`, width: `${Math.max(48, c.durationSec * pxPerSec - 2)}px` }}
                  className="absolute top-1 bottom-1 rounded-xs bg-[#173d2e] border border-[#286e52] px-1.5 flex items-center text-[9px] text-emerald-100 truncate"
                >
                  {c.name}
                </div>
              ))}
            </div>

            {/* A2 Music */}
            <div className="h-8 border-b border-[#21232c] relative">
              {musicClips.map((c) => (
                <div
                  key={c.id}
                  style={{ left: `${c.startTimeSec * pxPerSec}px`, width: `${Math.max(60, c.durationSec * pxPerSec - 2)}px` }}
                  className="absolute top-1 bottom-1 rounded-xs bg-[#3f3116] border border-[#6e5422] px-1.5 flex items-center text-[9px] text-amber-100 truncate"
                >
                  {c.name}
                </div>
              ))}
            </div>

            {/* A3 SFX */}
            <div className="h-8 relative">
              {sfxClips.map((c) => (
                <div
                  key={c.id}
                  style={{ left: `${c.startTimeSec * pxPerSec}px`, width: `${Math.max(60, c.durationSec * pxPerSec - 2)}px` }}
                  className="absolute top-1 bottom-1 rounded-xs bg-[#16383d] border border-[#236069] px-1.5 flex items-center text-[9px] text-teal-100 truncate"
                >
                  {c.name}
                </div>
              ))}
            </div>

            {/* Red Resolve Playhead */}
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
