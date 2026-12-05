import { useEffect, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Eye,
  EyeOff,
  Film,
  Grid2x2,
  Layers,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Trash2,
  Upload,
  Workflow,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type { ColorGradeSettings } from '../types/studio';
import { exportColorCubeLut, exportColorPresetJson } from '../utils/exporters';
import { parseCubeLutToGradePatch } from '../utils/lutCube';
import {
  buildColorGradeFilter,
  getClipColorClasses,
  getEffectiveColorGrade,
  getEffectiveVignette,
} from '../utils/colorFilter';
import { ResizeHandle } from '../components/ui/ResizeHandle';

const PRESETS: Record<ColorGradeSettings['preset'], Partial<ColorGradeSettings>> = {
  Neutral: { exposure: 0, contrast: 0, saturation: 0, temperature: 0, tint: 0, vignette: 0 },
  'Teal & Orange': { exposure: 4, contrast: 18, saturation: 14, temperature: 14, tint: -8, vignette: 20 },
  'Cyberpunk Neon': { exposure: 3, contrast: 24, saturation: 32, temperature: -18, tint: 18, vignette: 28 },
  'Film Kodak 2383': { exposure: 2, contrast: 16, saturation: 8, temperature: 10, tint: 4, vignette: 18 },
  'Noir B&W': { exposure: 0, contrast: 32, saturation: -100, temperature: 0, tint: 0, vignette: 35 },
  'Warm Sunset': { exposure: 6, contrast: 10, saturation: 18, temperature: 28, tint: 6, vignette: 14 },
};

function ResolveColorWheel({
  label,
  value,
  onChange,
  onReset,
}: {
  label: string;
  value: { r: number; g: number; b: number };
  onChange: (val: { r: number; g: number; b: number }) => void;
  onReset: () => void;
}) {
  const [dragging, setDragging] = useState(false);
  const x = Math.max(-1, Math.min(1, (value.r - value.b) / 50));
  const y = Math.max(-1, Math.min(1, (value.g - (value.r + value.b) / 2) / 50));

  const updateFromPointer = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const cx = rect.width / 2;
    const cy = rect.height / 2;
    let dx = (e.clientX - rect.left - cx) / (cx - 5);
    let dy = (e.clientY - rect.top - cy) / (cy - 5);
    const dist = Math.hypot(dx, dy);
    if (dist > 1) {
      dx /= dist;
      dy /= dist;
    }
    onChange({
      r: Math.round(dx * 35),
      g: Math.round(-dy * 30),
      b: Math.round(-dx * 35),
    });
  };

  return (
    <div className="flex flex-col items-center gap-1 min-w-[92px]">
      <div className="flex items-center justify-between w-full px-1 text-[10px]">
        <span className="font-medium text-zinc-300">{label}</span>
        <button onClick={onReset} className="text-zinc-500 hover:text-zinc-200 cursor-pointer" title={`Reset ${label}`}>
          ↺
        </button>
      </div>

      <div
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          updateFromPointer(e);
        }}
        onPointerMove={(e) => dragging && updateFromPointer(e)}
        onPointerUp={() => setDragging(false)}
        className="w-20 h-20 rounded-full p-[3px] relative cursor-crosshair select-none shadow-lg"
        style={{
          background:
            'conic-gradient(from 0deg, #ef4444, #f59e0b, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)',
        }}
      >
        <div className="w-full h-full rounded-full bg-[#131419] relative border border-black/60">
          <div className="absolute left-1/2 top-2 bottom-2 w-px bg-white/10 pointer-events-none" />
          <div className="absolute top-1/2 left-2 right-2 h-px bg-white/10 pointer-events-none" />
          <div
            style={{ left: `${50 + x * 40}%`, top: `${50 - y * 40}%` }}
            className="w-2.5 h-2.5 -ml-[5px] -mt-[5px] rounded-full bg-white border border-zinc-900 shadow absolute pointer-events-none"
          />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-0.5 w-full text-[8px] font-mono text-center">
        <div className="bg-[#101116] border-b border-rose-500/70 py-0.5 text-zinc-300">{(value.r / 100).toFixed(2)}</div>
        <div className="bg-[#101116] border-b border-emerald-500/70 py-0.5 text-zinc-300">{(value.g / 100).toFixed(2)}</div>
        <div className="bg-[#101116] border-b border-sky-500/70 py-0.5 text-zinc-300">{(value.b / 100).toFixed(2)}</div>
      </div>
    </div>
  );
}

export function ColorPage() {
  const {
    project,
    uiPreferences,
    selectedSceneId,
    setSelectedSceneId,
    updateColorGrade,
    resetColorGrade,
    updateSceneColorGrade,
    resetSceneColorGrade,
    copyClipGradeToAll,
    addCustomLut,
    deleteCustomLut,
    addColorStill,
  } = useStudioStore();

  // Resizable panel dimensions
  const [leftWidth, setLeftWidth] = useState(225);
  const [rightWidth, setRightWidth] = useState(250);
  const [deckHeight, setDeckHeight] = useState(236);

  const [leftTab, setLeftTab] = useState<'gallery' | 'luts'>('luts');
  const [stillCursor, setStillCursor] = useState(0);
  const [gradeScope, setGradeScope] = useState<'timeline' | 'clip'>('timeline');
  const [midToolTab, setMidToolTab] = useState<'hsl' | 'curves'>('hsl');
  const [lutNotice, setLutNotice] = useState<string | null>(null);
  const [showLeft, setShowLeft] = useState(true);
  const [showClips, setShowClips] = useState(true);
  const [showNodes, setShowNodes] = useState(true);
  const [scopeMode, setScopeMode] = useState<'Parade' | 'Waveform' | 'Histogram'>('Parade');
  const [wipeCompare, setWipeCompare] = useState(false);
  const [wipePos, setWipePos] = useState(50);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);

  const activeIdx = Math.max(0, project.scenes.findIndex((s) => s.id === selectedSceneId));
  const activeScene = project.scenes[activeIdx] ?? project.scenes[0];

  // Live effective grade depending on Timeline vs Per-Clip mode!
  const g =
    gradeScope === 'clip' && activeScene
      ? getEffectiveColorGrade(project, activeScene)
      : project.colorGrade;

  const applyGradePatch = (patch: Partial<ColorGradeSettings>) => {
    if (gradeScope === 'clip' && activeScene) {
      updateSceneColorGrade(activeScene.id, patch);
    } else {
      updateColorGrade(patch);
    }
  };

  const handleResetGrade = () => {
    if (gradeScope === 'clip' && activeScene) {
      resetSceneColorGrade(activeScene.id);
    } else {
      resetColorGrade();
    }
  };

  const handleImportCubeLut = (file?: File) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = parseCubeLutToGradePatch(
          String(reader.result || ''),
          file.name.replace(/\.cube$/i, '')
        );
        addCustomLut({ name: parsed.title, size: parsed.size, patch: parsed.patch });
        applyGradePatch(parsed.patch);
        setLeftTab('luts');
        setShowLeft(true);
        setLutNotice(`Loaded .cube LUT "${parsed.title}" (${parsed.size}³)`);
        setTimeout(() => setLutNotice(null), 3200);
      } catch (err) {
        setLutNotice(err instanceof Error ? err.message : 'Invalid .cube file');
        setTimeout(() => setLutNotice(null), 3200);
      }
    };
    reader.readAsText(file);
  };

  const stills = project.colorStills ?? [];
  const customLuts = project.customLuts ?? [];
  const offsetVal = g.offset ?? { r: 0, g: 0, b: 0 };
  const curves = g.curves ?? { shadow: 0, midtone: 0, highlight: 0 };
  const hslHue = g.hslHue ?? 0;
  const hslSat = g.hslSat ?? 50;
  const hslLum = g.hslLum ?? 50;
  const bypassGrade = Boolean(g.bypass);
  const nodes = g.nodes ?? { primary: true, lut: true, vignette: true };

  const stepClip = (delta: number) => {
    if (project.scenes.length === 0) return;
    const nextIdx = (activeIdx + delta + project.scenes.length) % project.scenes.length;
    setSelectedSceneId(project.scenes[nextIdx].id);
  };

  useEffect(() => {
    if (!isPlaying || project.scenes.length === 0) return;
    const timer = setTimeout(() => {
      if (activeIdx + 1 < project.scenes.length) setSelectedSceneId(project.scenes[activeIdx + 1].id);
      else if (loop) setSelectedSceneId(project.scenes[0].id);
      else setIsPlaying(false);
    }, Math.max(1200, (activeScene?.durationSec ?? 3) * 500));
    return () => clearTimeout(timer);
  }, [isPlaying, activeIdx, activeScene, project.scenes, loop, setSelectedSceneId]);

  // Official DaVinci Resolve Color Page Keyboard Shortcuts (`DaVinci Resolve Keys.txt`)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (e.shiftKey && !mod && !e.altKey && key === 'd') {
        // viewBypassColorGrades := Shift+D
        e.preventDefault();
        applyGradePatch({ bypass: !bypassGrade });
      } else if (mod && !e.shiftKey && !e.altKey && key === 'd') {
        // nodesToggleCurrent := Ctrl+D (toggles Primary node)
        e.preventDefault();
        applyGradePatch({ nodes: { ...nodes, primary: !nodes.primary } });
      } else if (e.altKey && !mod && !e.shiftKey && key === 'd') {
        // nodesToggleAll := Alt+D
        e.preventDefault();
        const anyOn = nodes.primary || nodes.lut || nodes.vignette;
        applyGradePatch({ nodes: { primary: !anyOn, lut: !anyOn, vignette: !anyOn } });
      } else if (mod && e.altKey && key === 'g') {
        // viewStillsStillGrab := Ctrl+Alt+G
        e.preventDefault();
        handleGrabStill();
      } else if (mod && e.altKey && key === 'n' && stills.length > 0) {
        // viewStillsStillNext := Ctrl+Alt+N
        e.preventDefault();
        const nextIdx = (stillCursor + 1) % stills.length;
        setStillCursor(nextIdx);
        applyGradePatch(stills[nextIdx].grade);
      } else if (mod && e.altKey && key === 'b' && stills.length > 0) {
        // viewStillsStillPrev := Ctrl+Alt+B
        e.preventDefault();
        const prevIdx = (stillCursor - 1 + stills.length) % stills.length;
        setStillCursor(prevIdx);
        applyGradePatch(stills[prevIdx].grade);
      } else if (mod && !e.shiftKey && !e.altKey && key === 'w') {
        // viewReferenceWipeToggle := Ctrl+W
        e.preventDefault();
        setWipeCompare((w) => !w);
      } else if (mod && e.shiftKey && key === 'w') {
        // workspaceVideoScopesToggle := Ctrl+Shift+W
        e.preventDefault();
        setScopeMode((m) => (m === 'Parade' ? 'Waveform' : m === 'Waveform' ? 'Histogram' : 'Parade'));
      } else if (e.altKey && !mod && key === 'z') {
        // viewTogglePrimariesLogMode := Alt+Z (toggle HSL <-> RGB Curves)
        e.preventDefault();
        setMidToolTab((t) => (t === 'hsl' ? 'curves' : 'hsl'));
      } else if ((mod || e.shiftKey) && e.key === 'Home') {
        // sessionBaseMemoryReset := Ctrl+Home | Shift+Home
        e.preventDefault();
        handleResetGrade();
      } else if (e.shiftKey && !mod && (e.key === '+' || e.key === '=') && activeIdx > 0) {
        // sessionGradeFromOneClipPrior := Shift+=
        e.preventDefault();
        const prior = project.scenes[activeIdx - 1];
        if (prior) {
          setGradeScope('clip');
          updateSceneColorGrade(activeScene.id, getEffectiveColorGrade(project, prior));
        }
      } else if (e.shiftKey && !mod && (e.key === '_' || e.key === '-') && activeIdx > 1) {
        // sessionGradeFromTwoClipsPrior := Shift+-
        e.preventDefault();
        const prior2 = project.scenes[activeIdx - 2];
        if (prior2) {
          setGradeScope('clip');
          updateSceneColorGrade(activeScene.id, getEffectiveColorGrade(project, prior2));
        }
      } else if (mod && e.key === '/') {
        // controlLoop := Ctrl+/
        e.preventDefault();
        setLoop((l) => !l);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'k') {
        setIsPlaying(false);
      } else if (!mod && !e.altKey && !e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || key === 'j')) {
        e.preventDefault();
        stepClip(-1);
      } else if (!mod && !e.altKey && !e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowRight' || key === 'l')) {
        e.preventDefault();
        stepClip(1);
      } else if (!mod && !e.shiftKey && e.key === 'Home' && project.scenes[0]) {
        e.preventDefault();
        setSelectedSceneId(project.scenes[0].id);
      } else if (!mod && !e.shiftKey && e.key === 'End' && project.scenes.length > 0) {
        e.preventDefault();
        setSelectedSceneId(project.scenes[project.scenes.length - 1].id);
      } else if (e.code === 'Numpad7') {
        // Printer Lights Red +
        applyGradePatch({ gain: { ...g.gain, r: Math.min(40, g.gain.r + 3) } });
      } else if (e.code === 'Numpad4') {
        // Printer Lights Red -
        applyGradePatch({ gain: { ...g.gain, r: Math.max(-40, g.gain.r - 3) } });
      } else if (e.code === 'Numpad8') {
        // Printer Lights Green +
        applyGradePatch({ gain: { ...g.gain, g: Math.min(40, g.gain.g + 3) } });
      } else if (e.code === 'Numpad5') {
        // Printer Lights Green -
        applyGradePatch({ gain: { ...g.gain, g: Math.max(-40, g.gain.g - 3) } });
      } else if (e.code === 'Numpad9') {
        // Printer Lights Blue +
        applyGradePatch({ gain: { ...g.gain, b: Math.min(40, g.gain.b + 3) } });
      } else if (e.code === 'Numpad6') {
        // Printer Lights Blue -
        applyGradePatch({ gain: { ...g.gain, b: Math.max(-40, g.gain.b - 3) } });
      } else if (e.code === 'NumpadAdd') {
        // Printer Lights Master +
        applyGradePatch({ exposure: Math.min(60, g.exposure + 3) });
      } else if (e.code === 'NumpadSubtract') {
        // Printer Lights Master -
        applyGradePatch({ exposure: Math.max(-60, g.exposure - 3) });
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [
    g,
    nodes,
    bypassGrade,
    gradeScope,
    activeIdx,
    activeScene,
    project,
    stills,
    stillCursor,
    setSelectedSceneId,
    updateSceneColorGrade,
  ]);

  const cssFilter = buildColorGradeFilter(g);
  const vignetteStrength = getEffectiveVignette(g);

  const rLevel = Math.min(95, Math.max(12, 50 + g.exposure * 0.5 + g.temperature * 0.4 + g.gain.r * 0.6));
  const gLevel = Math.min(95, Math.max(12, 48 + g.exposure * 0.5 + g.gamma.g * 0.6));
  const bLevel = Math.min(95, Math.max(12, 54 + g.exposure * 0.5 - g.temperature * 0.4 + g.lift.b * 0.6));

  const handleGrabStill = () => {
    addColorStill(
      `Still ${stills.length + 1} (${g.preset})`,
      activeScene?.startFrame.upscaledUrl || activeScene?.startFrame.imageUrl
    );
    setLeftTab('gallery');
    setShowLeft(true);
  };

  return (
    <div className="h-full flex flex-col bg-[#0f1014] overflow-hidden select-none">
      {/* RESOLVE 21 COLOR SUB-HEADER */}
      <div className="min-h-9 resolve-subbar px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex flex-wrap items-center gap-1">
          <button
            onClick={() => {
              if (showLeft && leftTab === 'gallery') setShowLeft(false);
              else { setLeftTab('gallery'); setShowLeft(true); }
            }}
            className={`btn-studio px-2.5 py-1 text-[11px] ${showLeft && leftTab === 'gallery' ? 'btn-ghost-active' : 'btn-ghost'}`}
          >
            <Grid2x2 className="w-3.5 h-3.5" /> Gallery
          </button>
          <button
            onClick={() => {
              if (showLeft && leftTab === 'luts') setShowLeft(false);
              else { setLeftTab('luts'); setShowLeft(true); }
            }}
            className={`btn-studio px-2.5 py-1 text-[11px] ${showLeft && leftTab === 'luts' ? 'btn-ghost-active' : 'btn-ghost'}`}
          >
            <Layers className="w-3.5 h-3.5" /> LUTs
          </button>
          <button
            onClick={() => setShowClips((v) => !v)}
            className={`btn-studio px-2.5 py-1 text-[11px] ${showClips ? 'btn-ghost-active' : 'btn-ghost'}`}
          >
            <Film className="w-3.5 h-3.5" /> Clips
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Resolve Clip vs Timeline Grade Switcher */}
          <div className="flex items-center bg-[#101116] border border-[#2d303c] rounded-full p-0.5 text-[10px]">
            <button
              onClick={() => setGradeScope('timeline')}
              className={`px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                gradeScope === 'timeline' ? 'bg-[#e5484d] text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Grade entire Timeline across all scenes"
            >
              Timeline
            </button>
            <button
              onClick={() => setGradeScope('clip')}
              className={`px-2.5 py-0.5 rounded-full cursor-pointer transition-colors ${
                gradeScope === 'clip' ? 'bg-cyan-500 text-zinc-950 font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
              title="Grade only the currently selected Clip independently"
            >
              Per-Clip {activeScene ? `(S${activeScene.order})` : ''}
            </button>
          </div>

          {gradeScope === 'clip' && activeScene?.colorGrade && (
            <button
              onClick={() => copyClipGradeToAll(activeScene.id)}
              className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[10px] !text-cyan-300"
              title="Copy this clip's grade to the whole timeline"
            >
              Apply to All
            </button>
          )}

          {lutNotice && <span className="text-[10px] text-cyan-300">{lutNotice}</span>}

          <button onClick={handleGrabStill} className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[11px]">
            <Camera className="w-3 h-3 text-cyan-400" /> Still
          </button>

          <label className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[11px] cursor-pointer" title="Import industry-standard .cube 3D LUT file">
            <Upload className="w-3 h-3 text-amber-400" /> Import .cube
            <input
              type="file"
              accept=".cube,.CUBE"
              className="hidden"
              onChange={(e) => handleImportCubeLut(e.target.files?.[0])}
            />
          </label>

          <button
            onClick={() =>
              exportColorCubeLut(
                project,
                g,
                gradeScope === 'clip' && activeScene ? `S${activeScene.order}` : ''
              )
            }
            className="btn-studio btn-primary btn-pill px-2.5 py-1 text-[11px]"
            title="Export standard 17x17x17 .cube 3D LUT (opens natively in real DaVinci Resolve & Premiere!)"
          >
            <Download className="w-3 h-3" /> Export .cube
          </button>

          <button
            onClick={() => exportColorPresetJson(project)}
            className="btn-studio btn-ghost px-2 py-1 text-[10px]"
            title="Export JSON preset"
          >
            .json
          </button>

          <button
            onClick={() => setShowNodes((v) => !v)}
            className={`btn-studio px-2.5 py-1 text-[11px] ${showNodes ? 'btn-ghost-active' : 'btn-ghost'}`}
          >
            <Workflow className="w-3.5 h-3.5" /> Nodes
          </button>
        </div>
      </div>

      {/* UPPER RESIZABLE 3-PANE WORKSPACE */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showLeft && (
          <>
            <aside style={{ width: `${leftWidth}px` }} className="shrink-0 bg-[#16171c] flex flex-col overflow-hidden min-w-[175px]">
              <div className="resolve-panel-header px-3 py-1.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
                {leftTab === 'gallery' ? `Gallery Stills (${stills.length})` : 'Cinema LUTs & Looks'}
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {leftTab === 'luts' ? (
                  <>
                    {(Object.keys(PRESETS) as ColorGradeSettings['preset'][]).map((preset) => (
                      <button
                        key={preset}
                        onClick={() => applyGradePatch({ preset, ...PRESETS[preset], customLutName: undefined })}
                        className={`w-full btn-studio justify-start px-3 py-2 text-[11px] ${
                          g.preset === preset && !g.customLutName ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        {preset}
                      </button>
                    ))}
                    {customLuts.length > 0 && (
                      <div className="pt-2 mt-2 border-t border-[#292c36] space-y-1">
                        <div className="text-[9px] uppercase tracking-wider text-amber-400 font-semibold px-1">
                          Imported .cube LUTs ({customLuts.length})
                        </div>
                        {customLuts.map((lut) => (
                          <div key={lut.id} className="flex items-center gap-1">
                            <button
                              onClick={() => applyGradePatch(lut.patch)}
                              className={`flex-1 btn-studio justify-start px-2.5 py-1.5 text-[10px] truncate ${
                                g.customLutName === lut.name ? 'btn-ai' : 'btn-secondary'
                              }`}
                            >
                              {lut.name} ({lut.size}³)
                            </button>
                            <button
                              onClick={() => deleteCustomLut(lut.id)}
                              className="btn-studio btn-ghost p-1 hover:!text-rose-400"
                              title="Remove LUT"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </>
                ) : stills.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center text-xs text-zinc-600 p-4">
                    <p>No stills created</p>
                    <p className="text-[10px] mt-1">Click Still to save a look.</p>
                  </div>
                ) : (
                  stills.map((st) => (
                    <button
                      key={st.id}
                      onClick={() => applyGradePatch(st.grade)}
                      className="w-full btn-studio btn-secondary justify-start px-3 py-2 text-[11px]"
                    >
                      {st.name}
                    </button>
                  ))
                )}
              </div>
            </aside>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setLeftWidth((w) => Math.max(175, Math.min(380, w + dx)))}
              onReset={() => setLeftWidth(235)}
            />
          </>
        )}

        {/* Center Graded Viewer */}
        <section className="flex-1 bg-[#121317] flex flex-col min-w-[260px] overflow-hidden">
          <div className="h-8 resolve-panel-header px-3 flex items-center justify-between gap-2 text-[10px]">
            <span className="text-zinc-300 font-medium truncate">
              {activeScene ? `Clip 0${activeScene.order}: ${activeScene.title}` : 'Color Monitor'}
            </span>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={() => setWipeCompare((w) => !w)}
                className={`btn-studio btn-pill px-2.5 py-0.5 text-[10px] ${
                  wipeCompare ? 'btn-ai' : 'btn-secondary'
                }`}
                title="Resolve Split-Screen Wipe (Before / After Grade)"
              >
                <Columns2 className="w-3 h-3" /> Wipe
              </button>
              <button
                onClick={() => applyGradePatch({ bypass: !bypassGrade })}
                className={`btn-studio btn-pill px-2.5 py-0.5 text-[10px] ${
                  bypassGrade ? 'btn-primary' : 'btn-secondary'
                }`}
                title="Bypass Grade (Ctrl+D)"
              >
                {bypassGrade ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                {bypassGrade ? 'Bypassed' : 'Grade ON'}
              </button>
              <button
                onClick={handleResetGrade}
                className="btn-studio btn-secondary btn-pill px-2.5 py-0.5 text-[10px]"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>
          </div>

          <div
            className={`flex-1 relative flex items-center justify-center overflow-hidden p-2 transition-colors ${
              uiPreferences.grayViewerBackground ? 'bg-[#282a30]' : 'bg-[#0a0b0e]'
            }`}
          >
            {uiPreferences.showSafeAreaGuides && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                <div className="w-[90%] h-[90%] border border-white/25 relative">
                  <div className="absolute inset-[5%] border border-dashed border-cyan-300/35" />
                </div>
              </div>
            )}
            {activeScene?.startFrame.imageUrl ? (
              wipeCompare ? (
                <div className="relative h-full w-full flex items-center justify-center overflow-hidden">
                  <img
                    src={activeScene.startFrame.upscaledUrl || activeScene.startFrame.imageUrl}
                    alt="Original"
                    className="max-h-full max-w-full object-contain absolute"
                  />
                  <img
                    src={activeScene.startFrame.upscaledUrl || activeScene.startFrame.imageUrl}
                    alt="Graded"
                    style={{ filter: cssFilter, clipPath: `inset(0 ${100 - wipePos}% 0 0)` }}
                    className="max-h-full max-w-full object-contain absolute"
                  />
                  <div
                    style={{ left: `${wipePos}%` }}
                    className="absolute top-0 bottom-0 w-0.5 bg-cyan-400 pointer-events-none z-10 shadow"
                  />
                  <input
                    type="range"
                    min={5}
                    max={95}
                    value={wipePos}
                    onChange={(e) => setWipePos(Number(e.target.value))}
                    className="absolute bottom-3 left-8 right-8 z-20"
                  />
                </div>
              ) : (
                <img
                  src={activeScene.startFrame.upscaledUrl || activeScene.startFrame.imageUrl}
                  alt="Graded"
                  style={{ filter: cssFilter }}
                  className="max-h-full max-w-full object-contain rounded"
                />
              )
            ) : (
              <div
                style={{ filter: cssFilter }}
                className="w-[460px] max-w-full aspect-video bg-gradient-to-br from-cyan-900/60 via-zinc-900 to-amber-900/60 border border-[#2a2d38] rounded flex flex-col items-center justify-center text-xs text-zinc-200 p-4 text-center"
              >
                <span className="font-semibold">Live Color Reference Monitor</span>
                <span className="text-[10px] text-zinc-400 mt-1">
                  Drag Lift / Gamma / Gain / Offset wheels or ask the AI bar below to grade
                </span>
              </div>
            )}
            {vignetteStrength > 0 && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{ boxShadow: `inset 0 0 ${vignetteStrength * 2.4}px rgba(0,0,0,${vignetteStrength / 100})` }}
              />
            )}
          </div>

          {/* Live Transport */}
          <div className="h-9 bg-[#17181e] border-t border-[#262933] flex items-center justify-center gap-1.5">
            <button onClick={() => project.scenes[0] && setSelectedSceneId(project.scenes[0].id)} className="btn-studio btn-ghost p-1.5" title="First Clip">
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => stepClip(-1)} className="btn-studio btn-ghost p-1.5" title="Previous Clip">
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button onClick={() => setIsPlaying(false)} className="btn-studio btn-ghost p-1.5" title="Stop">
              <Square className="w-3 h-3 fill-current" />
            </button>
            <button
              onClick={() => setIsPlaying((p) => !p)}
              className={`btn-studio btn-pill px-3.5 py-1 text-xs ${isPlaying ? 'btn-primary' : 'btn-secondary'}`}
              title="Play Clips (Space)"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            </button>
            <button onClick={() => stepClip(1)} className="btn-studio btn-ghost p-1.5" title="Next Clip">
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => project.scenes.length > 0 && setSelectedSceneId(project.scenes[project.scenes.length - 1].id)}
              className="btn-studio btn-ghost p-1.5"
              title="Last Clip"
            >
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
        </section>

        {/* Resizable Right Node Graph */}
        {showNodes && (
          <>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setRightWidth((w) => Math.max(190, Math.min(420, w - dx)))}
              onReset={() => setRightWidth(260)}
            />
            <aside style={{ width: `${rightWidth}px` }} className="shrink-0 bg-[#15161b] flex flex-col overflow-hidden min-w-[190px]">
              <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between text-[10px]">
                <span className="font-semibold text-zinc-200">Clip Nodes</span>
                <span className="text-zinc-500">Click to Bypass</span>
              </div>
              <div
                className="flex-1 p-3 flex flex-wrap items-center justify-center gap-2 overflow-auto"
                style={{
                  backgroundImage:
                    'linear-gradient(to right, rgba(255,255,255,0.03) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.03) 1px, transparent 1px)',
                  backgroundSize: '20px 20px',
                }}
              >
                {(
                  [
                    ['primary', '01', 'Primary'],
                    ['lut', '02', 'LUT/HSL'],
                    ['vignette', '03', 'Vignette'],
                  ] as const
                ).map(([key, num, label], idx) => {
                  const enabled = nodes[key];
                  return (
                    <div key={key} className="flex items-center">
                      <button
                        onClick={() =>
                          applyGradePatch({ nodes: { ...nodes, [key]: !nodes[key] } })
                        }
                        className={`w-16 rounded-md border p-1.5 text-left transition-all cursor-pointer ${
                          enabled
                            ? 'bg-[#222530] border-[#e5484d] text-zinc-100 shadow'
                            : 'bg-[#131419] border-[#2c2f3a] opacity-40 text-zinc-500'
                        }`}
                      >
                        <div className="text-[9px] font-mono text-[#f25f64] font-bold">{num}</div>
                        <div className="text-[9px] truncate mt-0.5">{label}</div>
                      </button>
                      {idx < 2 && <div className="w-3 h-0.5 bg-emerald-400/80" />}
                    </div>
                  );
                })}
              </div>
            </aside>
          </>
        )}
      </div>

      {/* Clips Filmstrip */}
      {showClips && (
        <div className="h-11 bg-[#15161b] border-t border-[#282b35] px-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {project.scenes.map((s) => {
            const thumb = s.startFrame.upscaledUrl || s.startFrame.imageUrl;
            const tagCls = getClipColorClasses(s.colorTag);
            return (
              <button
                key={s.id}
                onClick={() => setSelectedSceneId(s.id)}
                className={`h-8 px-2 rounded-md border flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                  activeScene?.id === s.id
                    ? 'bg-[#262934] border-[#e5484d] text-white'
                    : 'bg-[#121317] border-[#282b35] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <span className={`w-1 h-5 rounded-full ${tagCls.bar}`} />
                <div className="w-9 h-5 bg-[#0b0c10] rounded-xs overflow-hidden flex items-center justify-center">
                  {thumb ? <img src={thumb} alt="" className="w-full h-full object-cover" /> : <Film className="w-3 h-3 text-zinc-600" />}
                </div>
                <span className="text-[10px] font-mono">0{s.order} {s.title.slice(0, 12)}</span>
                {s.colorGrade && (
                  <span className="w-1.5 h-1.5 rounded-full bg-cyan-400" title="Custom Per-Clip Grade Active" />
                )}
              </button>
            );
          })}
        </div>
      )}

      {/* VERTICAL RESIZE HANDLE FOR BOTTOM GRADING DECK */}
      <ResizeHandle
        direction="vertical"
        onDelta={(dy) => setDeckHeight((h) => Math.max(185, Math.min(340, h - dy)))}
        onReset={() => setDeckHeight(224)}
      />

      {/* RESIZABLE BOTTOM 3-PANE GRADING DECK */}
      <div
        style={{ height: `${deckHeight}px` }}
        className="grid grid-cols-1 lg:grid-cols-12 bg-[#17181e] shrink-0 overflow-hidden"
      >
        <div className="lg:col-span-5 border-r border-[#292c36] flex flex-col overflow-hidden">
          <div className="resolve-panel-header px-2.5 py-1 flex items-center justify-between text-[10px] text-zinc-300">
            <span className="font-semibold">Primaries - Color Wheels</span>
            <div className="flex items-center gap-2 font-mono text-[9px] text-zinc-400">
              <span>Temp {g.temperature}</span>
              <span>Tint {g.tint}</span>
              <span>Cont {(1 + g.contrast / 100).toFixed(2)}</span>
            </div>
          </div>

          <div className="flex-1 px-2 py-2 flex items-center justify-around gap-1 overflow-x-auto">
            <ResolveColorWheel label="Lift" value={g.lift} onChange={(lift) => applyGradePatch({ lift })} onReset={() => applyGradePatch({ lift: { r: 0, g: 0, b: 0 } })} />
            <ResolveColorWheel label="Gamma" value={g.gamma} onChange={(gamma) => applyGradePatch({ gamma })} onReset={() => applyGradePatch({ gamma: { r: 0, g: 0, b: 0 } })} />
            <ResolveColorWheel label="Gain" value={g.gain} onChange={(gain) => applyGradePatch({ gain })} onReset={() => applyGradePatch({ gain: { r: 0, g: 0, b: 0 } })} />
            <ResolveColorWheel
              label="Offset"
              value={offsetVal}
              onChange={(offset) => applyGradePatch({ offset })}
              onReset={() => applyGradePatch({ offset: { r: 0, g: 0, b: 0 } })}
            />
          </div>

          <div className="px-2.5 py-1.5 border-t border-[#252831] bg-[#131419] grid grid-cols-4 gap-2 text-[9px] text-zinc-400">
            <label className="flex items-center gap-1.5"><span>Exp</span><input type="range" min={-60} max={60} value={g.exposure} onChange={(e) => applyGradePatch({ exposure: Number(e.target.value) })} className="w-full" /></label>
            <label className="flex items-center gap-1.5"><span>Cont</span><input type="range" min={-60} max={60} value={g.contrast} onChange={(e) => applyGradePatch({ contrast: Number(e.target.value) })} className="w-full" /></label>
            <label className="flex items-center gap-1.5"><span>Sat</span><input type="range" min={-100} max={100} value={g.saturation} onChange={(e) => applyGradePatch({ saturation: Number(e.target.value) })} className="w-full" /></label>
            <label className="flex items-center gap-1.5"><span>Temp</span><input type="range" min={-100} max={100} value={g.temperature} onChange={(e) => applyGradePatch({ temperature: Number(e.target.value) })} className="w-full" /></label>
          </div>
        </div>

        <div className="lg:col-span-4 border-r border-[#292c36] flex flex-col overflow-hidden">
          <div className="resolve-panel-header px-2.5 py-1 flex items-center justify-between text-[10px] text-zinc-300">
            <div className="flex items-center gap-1">
              <button
                onClick={() => setMidToolTab('hsl')}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  midToolTab === 'hsl' ? 'bg-[#e5484d] text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                Qualifier - HSL
              </button>
              <button
                onClick={() => setMidToolTab('curves')}
                className={`px-2 py-0.5 rounded cursor-pointer ${
                  midToolTab === 'curves' ? 'bg-[#e5484d] text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                RGB Curves
              </button>
            </div>
            <span className="text-zinc-500">{gradeScope === 'clip' ? 'Clip Node' : 'Timeline'}</span>
          </div>

          {midToolTab === 'hsl' ? (
            <div className="flex-1 grid grid-cols-12 gap-2 p-2.5 text-[10px] overflow-hidden">
              <div className="col-span-7 space-y-2 flex flex-col justify-center">
                <div className="space-y-1">
                  <div className="flex justify-between text-zinc-300"><span>Hue</span><span className="font-mono text-zinc-400">{hslHue}°</span></div>
                  <div className="h-2 rounded-full" style={{ background: 'linear-gradient(to right, #ef4444, #f59e0b, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)' }} />
                  <input type="range" min={-180} max={180} value={hslHue} onChange={(e) => applyGradePatch({ hslHue: Number(e.target.value) })} className="w-full" />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-zinc-300"><span>Saturation</span><span className="font-mono text-zinc-400">{hslSat}</span></div>
                  <div className="h-2 rounded-full" style={{ background: 'linear-gradient(to right, #3f3f46, #7c3aed)' }} />
                  <input type="range" min={0} max={100} value={hslSat} onChange={(e) => applyGradePatch({ hslSat: Number(e.target.value) })} className="w-full" />
                </div>
                <div className="space-y-1">
                  <div className="flex justify-between text-zinc-300"><span>Luminance</span><span className="font-mono text-zinc-400">{hslLum}</span></div>
                  <div className="h-2 rounded-full" style={{ background: 'linear-gradient(to right, #09090b, #e4e4e7)' }} />
                  <input type="range" min={0} max={100} value={hslLum} onChange={(e) => applyGradePatch({ hslLum: Number(e.target.value) })} className="w-full" />
                </div>
              </div>

              <div className="col-span-5 border-l border-[#262933] pl-2.5 space-y-3 flex flex-col justify-center text-[10px] text-zinc-400">
                <label className="space-y-1">
                  <div className="flex justify-between"><span>Tint</span><span className="font-mono text-zinc-200">{g.tint}</span></div>
                  <input type="range" min={-100} max={100} value={g.tint} onChange={(e) => applyGradePatch({ tint: Number(e.target.value) })} className="w-full" />
                </label>
                <label className="space-y-1">
                  <div className="flex justify-between"><span>Vignette</span><span className="font-mono text-zinc-200">{g.vignette}</span></div>
                  <input type="range" min={0} max={100} value={g.vignette} onChange={(e) => applyGradePatch({ vignette: Number(e.target.value) })} className="w-full" />
                </label>
              </div>
            </div>
          ) : (
            /* INTERACTIVE RGB TONE CURVE SPLINE EDITOR */
            <div className="flex-1 grid grid-cols-12 gap-2.5 p-2.5 text-[10px] overflow-hidden">
              <div className="col-span-6 bg-[#0b0c10] border border-[#282b36] rounded p-1.5 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full max-h-36">
                  {/* Grid */}
                  {[25, 50, 75].map((p) => (
                    <g key={p}>
                      <line x1={p} y1={0} x2={p} y2={100} stroke="#232632" strokeWidth="0.7" />
                      <line x1={0} y1={p} x2={100} y2={p} stroke="#232632" strokeWidth="0.7" />
                    </g>
                  ))}
                  <line x1={0} y1={100} x2={100} y2={0} stroke="#3f4354" strokeDasharray="2 2" strokeWidth="0.8" />
                  {/* Live Cubic Tone Curve */}
                  <path
                    d={`M 0 ${Math.max(4, Math.min(98, 100 - curves.shadow * 0.5))} C 28 ${Math.max(
                      4,
                      Math.min(96, 75 - curves.shadow * 0.9)
                    )}, 50 ${Math.max(4, Math.min(96, 50 - curves.midtone * 0.9))}, 100 ${Math.max(
                      2,
                      Math.min(94, 0 - curves.highlight * 0.4 + 4)
                    )}`}
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth="2.2"
                  />
                  <circle cx={25} cy={Math.max(5, Math.min(95, 75 - curves.shadow * 0.85))} r="2.8" fill="#f25f64" />
                  <circle cx={50} cy={Math.max(5, Math.min(95, 50 - curves.midtone * 0.85))} r="2.8" fill="#facc15" />
                  <circle cx={75} cy={Math.max(5, Math.min(95, 25 - curves.highlight * 0.85))} r="2.8" fill="#22d3ee" />
                </svg>
              </div>
              <div className="col-span-6 space-y-2 flex flex-col justify-center">
                <label className="space-y-0.5">
                  <div className="flex justify-between text-zinc-300"><span>Highlights</span><span className="font-mono text-cyan-300">{curves.highlight}</span></div>
                  <input type="range" min={-40} max={40} value={curves.highlight} onChange={(e) => applyGradePatch({ curves: { ...curves, highlight: Number(e.target.value) } })} className="w-full" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-zinc-300"><span>Midtones</span><span className="font-mono text-amber-300">{curves.midtone}</span></div>
                  <input type="range" min={-40} max={40} value={curves.midtone} onChange={(e) => applyGradePatch({ curves: { ...curves, midtone: Number(e.target.value) } })} className="w-full" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-zinc-300"><span>Shadows</span><span className="font-mono text-rose-300">{curves.shadow}</span></div>
                  <input type="range" min={-40} max={40} value={curves.shadow} onChange={(e) => applyGradePatch({ curves: { ...curves, shadow: Number(e.target.value) } })} className="w-full" />
                </label>
                <button
                  onClick={() => applyGradePatch({ curves: { shadow: 0, midtone: 0, highlight: 0 } })}
                  className="btn-studio btn-secondary py-1 text-[10px]"
                >
                  Reset Curve
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-3 flex flex-col overflow-hidden">
          <div className="resolve-panel-header px-2.5 py-1 flex items-center justify-between text-[10px]">
            <span className="font-semibold text-zinc-300">Scopes</span>
            <select
              value={scopeMode}
              onChange={(e) => setScopeMode(e.target.value as typeof scopeMode)}
              className="bg-[#101116] border border-[#2c303c] rounded px-1.5 py-0.5 text-zinc-200 focus:outline-none cursor-pointer"
            >
              <option value="Parade">Parade</option>
              <option value="Waveform">Waveform</option>
              <option value="Histogram">Histogram</option>
            </select>
          </div>
          <div className="flex-1 bg-[#0b0c10] p-2 flex relative overflow-hidden">
            <div className="w-7 flex flex-col justify-between text-[8px] font-mono text-amber-500/70 pr-1">
              <span>1023</span><span>768</span><span>512</span><span>256</span><span>0</span>
            </div>
            <div className="flex-1 relative flex items-end justify-around gap-2 px-2">
              {[0, 25, 50, 75, 100].map((p) => (
                <div key={p} style={{ bottom: `${p}%` }} className="absolute inset-x-0 border-t border-amber-500/15 pointer-events-none" />
              ))}
              {[
                { label: 'R', val: rLevel, grad: 'from-rose-600/20 via-rose-500/80 to-rose-300' },
                { label: 'G', val: gLevel, grad: 'from-emerald-600/20 via-emerald-500/80 to-emerald-300' },
                { label: 'B', val: bLevel, grad: 'from-sky-600/20 via-sky-500/80 to-sky-300' },
              ].map((ch) => (
                <div key={ch.label} className="flex-1 h-full flex flex-col items-center justify-end">
                  <div style={{ height: `${ch.val}%` }} className={`w-8 rounded-t-sm bg-gradient-to-t ${ch.grad} transition-all duration-150`} />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
