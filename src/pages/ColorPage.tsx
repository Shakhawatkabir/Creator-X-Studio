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
  LayoutGrid,
  Layers,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Workflow,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type { ColorGradeSettings, ColorNodeItem } from '../types/studio';
import { exportColorCubeLut, exportColorPresetJson } from '../utils/exporters';
import { parseCubeLutToGradePatch } from '../utils/lutCube';
import {
  buildColorGradeFilter,
  getClipColorClasses,
  getEffectiveColorGrade,
  getEffectiveVignette,
} from '../utils/colorFilter';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { CanvasViewport } from '../components/ui/CanvasViewport';
import { ColorScopesCanvas, type ScopeMode } from '../components/color/ColorScopesCanvas';
import { ColorMidDeck, type ColorMidTab } from '../components/color/ColorMidDeck';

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
  masterY,
  onChange,
  onChangeMaster,
  onReset,
}: {
  label: string;
  value: { r: number; g: number; b: number };
  masterY: number;
  onChange: (val: { r: number; g: number; b: number }) => void;
  onChangeMaster: (y: number) => void;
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

      <div className="grid grid-cols-4 gap-0.5 w-full text-[8px] font-mono text-center">
        <div className="bg-[#101116] border-b border-rose-500/80 py-0.5 text-zinc-200">{(value.r / 100).toFixed(2)}</div>
        <div className="bg-[#101116] border-b border-emerald-500/80 py-0.5 text-zinc-200">{(value.g / 100).toFixed(2)}</div>
        <div className="bg-[#101116] border-b border-sky-500/80 py-0.5 text-zinc-200">{(value.b / 100).toFixed(2)}</div>
        <div className="bg-[#101116] border-b border-zinc-400/70 py-0.5 text-zinc-200">{(masterY / 100).toFixed(2)}</div>
      </div>

      {/* Master Luminance Wheel Slider (Adjusts Y luminance without changing hue!) */}
      <input
        type="range"
        min={-40}
        max={40}
        value={masterY}
        onChange={(e) => onChangeMaster(Number(e.target.value))}
        className="w-full"
        title={`${label} Master Luminance (${masterY})`}
      />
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

  const [leftTab, setLeftTab] = useState<'gallery' | 'luts' | 'effects'>('luts');
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [stillCursor, setStillCursor] = useState(0);
  const [gradeScope, setGradeScope] = useState<'timeline' | 'clip'>('timeline');
  const [midToolTab, setMidToolTab] = useState<ColorMidTab>('hsl');
  const [highlightMask, setHighlightMask] = useState(false);
  const [lutNotice, setLutNotice] = useState<string | null>(null);
  const [showLeft, setShowLeft] = useState(true);
  const [showClips, setShowClips] = useState(true);
  const [showNodes, setShowNodes] = useState(true);
  const [scopeMode, setScopeMode] = useState<ScopeMode>('Vectorscope');
  const [wipeCompare, setWipeCompare] = useState(false);
  const [wipePos, setWipePos] = useState(50);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [canvasFullScreen, setCanvasFullScreen] = useState(false);

  useEffect(() => {
    if (!canvasFullScreen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCanvasFullScreen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [canvasFullScreen]);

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
  const wheelMode = g.wheelMode ?? 'primary';
  const wheelMaster = g.wheelMaster ?? { lift: 0, gamma: 0, gain: 0, offset: 0 };
  const logRange = g.logRange ?? { low: 0.33, high: 0.67 };
  const bypassGrade = Boolean(g.bypass);
  const nodes = g.nodes ?? { primary: true, lut: true, vignette: true };
  const extraNodes: ColorNodeItem[] = g.nodeGraph ?? [];

  const addDynamicNode = (kind: ColorNodeItem['kind']) => {
    const nextNum = String(4 + extraNodes.length).padStart(2, '0');
    const labelMap: Record<ColorNodeItem['kind'], string> = {
      serial: 'Serial',
      parallel: 'Parallel',
      layer: 'Layer',
      outside: 'Outside',
    };
    const created: ColorNodeItem = {
      id: `nd_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
      num: nextNum,
      label: labelMap[kind],
      kind,
      enabled: true,
    };
    applyGradePatch({
      nodeGraph: [...extraNodes, created],
      ...(kind === 'outside' && g.powerWindow ? { powerWindow: { ...g.powerWindow, enabled: true, invert: true } } : {}),
    });
  };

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
      } else if (e.shiftKey && !mod && !e.altKey && key === 'h') {
        // viewHighlightHighlight := Shift+H
        e.preventDefault();
        setHighlightMask((v) => !v);
      } else if (e.altKey && !mod && !e.shiftKey && key === 's') {
        // nodesAddSerial := Alt+S
        e.preventDefault();
        addDynamicNode('serial');
      } else if (e.altKey && !mod && !e.shiftKey && key === 'p') {
        // nodesAddParallel := Alt+P
        e.preventDefault();
        addDynamicNode('parallel');
      } else if (e.altKey && !mod && !e.shiftKey && key === 'l') {
        // nodesAddLayer := Alt+L
        e.preventDefault();
        addDynamicNode('layer');
      } else if (e.altKey && !mod && !e.shiftKey && key === 'o') {
        // nodesAddOutside := Alt+O
        e.preventDefault();
        addDynamicNode('outside');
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
        setScopeMode((m) =>
          m === 'Vectorscope' ? 'Parade' : m === 'Parade' ? 'Waveform' : m === 'Waveform' ? 'Histogram' : 'Vectorscope'
        );
      } else if (e.altKey && !mod && key === 'z') {
        // viewTogglePrimariesLogMode := Alt+Z (toggle Primary Wheels <-> Log Wheels!)
        e.preventDefault();
        applyGradePatch({ wheelMode: wheelMode === 'primary' ? 'log' : 'primary' });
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

  const rawFilter = buildColorGradeFilter(g);
  const cssFilter = highlightMask
    ? `${rawFilter} grayscale(100%) contrast(280%) brightness(115%)`
    : rawFilter;
  const vignetteStrength = getEffectiveVignette(g);
  const pw = g.powerWindow;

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

          <button
            onClick={() => {
              if (showLeft && leftTab === 'effects') setShowLeft(false);
              else { setLeftTab('effects'); setShowLeft(true); }
            }}
            className={`btn-studio px-2.5 py-1 text-[11px] ${showLeft && leftTab === 'effects' ? 'btn-ghost-active' : 'btn-ghost'}`}
            title="Resolve Color FX"
          >
            <Sparkles className="w-3.5 h-3.5" /> Effects
          </button>

          <button
            onClick={() => setLightboxOpen((v) => !v)}
            className={`btn-studio px-2.5 py-1 text-[11px] ${lightboxOpen ? 'btn-primary' : 'btn-ghost'}`}
            title="Lightbox — Compare All Clips Side-by-Side"
          >
            <LayoutGrid className="w-3.5 h-3.5" /> Lightbox
          </button>
        </div>
      </div>

      {/* LIGHTBOX FULL-WORKSPACE MULTI-CLIP COLOR COMPARISON WALL */}
      {lightboxOpen ? (
        <div className="flex-1 bg-[#0b0c10] overflow-y-auto p-5 space-y-4">
          <div className="flex items-center justify-between border-b border-[#252834] pb-2">
            <div>
              <h2 className="text-sm font-bold text-white">Color Lightbox — All Timeline Clips ({project.scenes.length})</h2>
              <p className="text-[11px] text-zinc-400">Compare live color consistency across every shot. Click any clip to jump straight into grading.</p>
            </div>
            <button onClick={() => setLightboxOpen(false)} className="btn-studio btn-primary btn-pill px-4 py-1.5 text-xs">
              Exit Lightbox
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
            {project.scenes.map((sc) => {
              const scGrade = getEffectiveColorGrade(project, sc);
              const scFilter = buildColorGradeFilter(scGrade);
              const thumb = sc.startFrame.upscaledUrl || sc.startFrame.imageUrl;
              return (
                <button
                  key={sc.id}
                  onClick={() => {
                    setSelectedSceneId(sc.id);
                    setLightboxOpen(false);
                  }}
                  className={`rounded-lg overflow-hidden border text-left transition-all cursor-pointer bg-[#14161e] ${
                    activeScene?.id === sc.id ? 'border-[#e5484d] ring-1 ring-[#e5484d]' : 'border-[#272a36] hover:border-cyan-400'
                  }`}
                >
                  <div className="aspect-video bg-black relative overflow-hidden">
                    {thumb ? (
                      <img src={thumb} alt={sc.title} style={{ filter: scFilter }} className="w-full h-full object-cover" />
                    ) : (
                      <div style={{ filter: scFilter }} className="w-full h-full flex items-center justify-center text-xs text-zinc-500">
                        S{sc.order} {sc.title}
                      </div>
                    )}
                    <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-mono text-zinc-200">
                      0{sc.order} • {sc.durationSec}s
                    </span>
                    <span className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[9px] font-mono text-cyan-300">
                      {scGrade.preset}
                    </span>
                  </div>
                  <div className="p-2 flex items-center justify-between text-[11px]">
                    <span className="font-semibold text-zinc-100 truncate">{sc.title}</span>
                    {sc.colorGrade && <span className="text-[9px] font-mono text-cyan-400">Per-Clip</span>}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      ) : (
      <>

      {/* UPPER RESIZABLE 3-PANE WORKSPACE */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {showLeft && (
          <>
            <aside style={{ width: `${leftWidth}px` }} className="shrink-0 bg-[#16171c] flex flex-col overflow-hidden min-w-[175px]">
              <div className="resolve-panel-header px-3 py-1.5 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
                {leftTab === 'gallery'
                  ? `Gallery Stills (${stills.length})`
                  : leftTab === 'effects'
                    ? 'Resolve Color FX'
                    : 'Cinema LUTs & Looks'}
              </div>
              <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
                {leftTab === 'effects' ? (
                  [
                    { name: 'Film Halation Warm', patch: { temperature: 16, contrast: 14, vignette: 24, gain: { r: 12, g: 4, b: -6 } } },
                    { name: 'Bleach Bypass', patch: { saturation: -42, contrast: 32, exposure: 4, vignette: 26 } },
                    { name: 'Teal Shadow Push', patch: { lift: { r: -14, g: 4, b: 14 }, gain: { r: 10, g: 2, b: -8 }, contrast: 16 } },
                    { name: 'Golden Hour Glow', patch: { temperature: 26, tint: 6, exposure: 6, saturation: 18, vignette: 16 } },
                    { name: 'Cyberpunk Split-Tone', patch: { temperature: -20, tint: 22, saturation: 30, contrast: 22 } },
                    { name: 'Cinema Vignette Focus', patch: { vignette: 48, contrast: 12 } },
                  ].map((fx) => (
                    <button
                      key={fx.name}
                      onClick={() => {
                        applyGradePatch({ ...fx.patch, bypass: false });
                        setLutNotice(`Applied Color FX "${fx.name}"`);
                        setTimeout(() => setLutNotice(null), 2600);
                      }}
                      className="w-full p-2 rounded-md border border-[#2a2d38] bg-[#121318] hover:border-cyan-400/70 text-left text-[10px] text-zinc-200 hover:text-white cursor-pointer flex items-center justify-between"
                    >
                      <span className="flex items-center gap-1.5">
                        <Sparkles className="w-3 h-3 text-cyan-400" />
                        {fx.name}
                      </span>
                    </button>
                  ))
                ) : leftTab === 'luts' ? (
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

        {/* Center Graded Viewer (Strict Main Canvas + Scroll Zoom + Full Screen) */}
        <section
          className={
            canvasFullScreen
              ? 'fixed inset-0 z-[120] bg-[#050608] flex flex-col overflow-hidden'
              : 'flex-1 bg-[#121317] flex flex-col min-w-[260px] overflow-hidden'
          }
        >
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

          <CanvasViewport
            aspectRatio={project.aspectRatio}
            grayBg={uiPreferences.grayViewerBackground}
            fullScreen={canvasFullScreen}
            onToggleFullScreen={() => setCanvasFullScreen((v) => !v)}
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
                    className="w-full h-full object-contain absolute inset-0"
                  />
                  <img
                    src={activeScene.startFrame.upscaledUrl || activeScene.startFrame.imageUrl}
                    alt="Graded"
                    style={{ filter: cssFilter, clipPath: `inset(0 ${100 - wipePos}% 0 0)` }}
                    className="w-full h-full object-contain absolute inset-0"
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
                  className="w-full h-full object-contain"
                />
              )
            ) : (
              <div
                style={{ filter: cssFilter }}
                className="w-full h-full bg-gradient-to-br from-cyan-900/60 via-zinc-900 to-amber-900/60 flex flex-col items-center justify-center text-xs text-zinc-200 p-4 text-center"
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

            {/* Live Power Window Shape Overlay + Outside Mask Preview */}
            {pw?.enabled && (
              <div className="pointer-events-none absolute inset-0 z-10 overflow-hidden">
                <div
                  style={{
                    left: `${pw.x}%`,
                    top: `${pw.y}%`,
                    width: `${pw.size}%`,
                    height: pw.shape === 'gradient' ? '100%' : `${pw.size}%`,
                    transform: 'translate(-50%, -50%)',
                    borderRadius: pw.shape === 'circle' ? '9999px' : '4px',
                    boxShadow: pw.invert
                      ? `inset 0 0 ${pw.softness * 2}px rgba(0,0,0,0.68)`
                      : `0 0 0 9999px rgba(0,0,0,0.42)`,
                  }}
                  className="absolute border-2 border-cyan-400/90"
                >
                  <span className="absolute -top-4 left-1 px-1 rounded bg-black/75 text-[8px] font-mono text-cyan-300">
                    PW:{pw.shape}{pw.invert ? ' (Outside)' : ''}
                  </span>
                </div>
              </div>
            )}

            {/* Highlight Matte Indicator */}
            {highlightMask && (
              <span className="absolute top-2 left-2 z-20 px-2 py-0.5 rounded bg-amber-400 text-zinc-950 font-mono font-bold text-[9px]">
                QUALIFIER HIGHLIGHT (Shift+H)
              </span>
            )}
          </CanvasViewport>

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
              <div className="resolve-panel-header px-2.5 py-1.5 flex items-center justify-between text-[10px]">
                <span className="font-semibold text-zinc-200">Node Graph</span>
                <div className="flex items-center gap-1">
                  <button onClick={() => addDynamicNode('serial')} className="px-1.5 py-0.5 rounded bg-[#232632] hover:bg-[#e5484d] text-[8px] text-zinc-200 cursor-pointer" title="Add Serial Node (Alt+S)">+S</button>
                  <button onClick={() => addDynamicNode('parallel')} className="px-1.5 py-0.5 rounded bg-[#232632] hover:bg-cyan-600 text-[8px] text-zinc-200 cursor-pointer" title="Add Parallel Node (Alt+P)">+P</button>
                  <button onClick={() => addDynamicNode('layer')} className="px-1.5 py-0.5 rounded bg-[#232632] hover:bg-violet-600 text-[8px] text-zinc-200 cursor-pointer" title="Add Layer Node (Alt+L)">+L</button>
                  <button onClick={() => addDynamicNode('outside')} className="px-1.5 py-0.5 rounded bg-[#232632] hover:bg-amber-600 text-[8px] text-zinc-200 cursor-pointer" title="Add Outside Node (Alt+O)">+O</button>
                </div>
              </div>
              <div
                className="flex-1 p-3 flex flex-wrap items-center justify-center content-center gap-y-2 overflow-auto"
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
                      {(idx < 2 || extraNodes.length > 0) && <div className="w-2.5 h-0.5 bg-emerald-400/80" />}
                    </div>
                  );
                })}

                {/* Dynamic Serial / Parallel / Layer / Outside Nodes */}
                {extraNodes.map((nd, i) => (
                  <div key={nd.id} className="flex items-center">
                    <div
                      onClick={() =>
                        applyGradePatch({
                          nodeGraph: extraNodes.map((x) => (x.id === nd.id ? { ...x, enabled: !x.enabled } : x)),
                        })
                      }
                      className={`w-16 rounded-md border p-1.5 text-left transition-all cursor-pointer relative group ${
                        nd.enabled
                          ? nd.kind === 'parallel'
                            ? 'bg-[#172834] border-cyan-400 text-cyan-50'
                            : nd.kind === 'layer'
                              ? 'bg-[#241a34] border-violet-400 text-violet-50'
                              : nd.kind === 'outside'
                                ? 'bg-[#332614] border-amber-400 text-amber-50'
                                : 'bg-[#222530] border-[#e5484d] text-zinc-100'
                          : 'bg-[#131419] border-[#2c2f3a] opacity-40 text-zinc-500'
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[9px] font-mono font-bold">{nd.num}</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            applyGradePatch({ nodeGraph: extraNodes.filter((x) => x.id !== nd.id) });
                          }}
                          className="text-[9px] text-zinc-500 hover:text-rose-400 opacity-0 group-hover:opacity-100 cursor-pointer"
                          title="Delete Node"
                        >
                          ×
                        </button>
                      </div>
                      <div className="text-[9px] truncate mt-0.5">{nd.label}</div>
                    </div>
                    {i < extraNodes.length - 1 && <div className="w-2.5 h-0.5 bg-emerald-400/80" />}
                  </div>
                ))}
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
        onDelta={(dy) => setDeckHeight((h) => Math.max(200, Math.min(360, h - dy)))}
        onReset={() => setDeckHeight(248)}
      />

      {/* RESIZABLE BOTTOM 3-PANE GRADING DECK (Exact Resolve 21 Primaries | Qualifier/Curves | Scopes) */}
      <div
        style={{ height: `${Math.max(236, deckHeight)}px` }}
        className="grid grid-cols-1 lg:grid-cols-12 bg-[#17181e] shrink-0 overflow-hidden"
      >
        <div className="lg:col-span-5 border-r border-[#292c36] flex flex-col overflow-hidden">
          <div className="resolve-panel-header px-2 py-1 flex items-center justify-between text-[10px] text-zinc-300">
            <div className="flex items-center gap-1">
              <button
                onClick={() => applyGradePatch({ wheelMode: 'primary' })}
                className={`px-2 py-0.5 rounded cursor-pointer ${wheelMode === 'primary' ? 'bg-[#e5484d] text-white font-semibold' : 'text-zinc-400 hover:text-white'}`}
              >
                Primaries - Color Wheels
              </button>
              <button
                onClick={() => applyGradePatch({ wheelMode: 'log' })}
                className={`px-2 py-0.5 rounded cursor-pointer ${wheelMode === 'log' ? 'bg-[#e5484d] text-white font-semibold' : 'text-zinc-400 hover:text-white'}`}
                title="Switch to Log Wheels (Alt+Z)"
              >
                Log Wheels
              </button>
            </div>
            <span className="font-mono text-[9px] text-zinc-500">
              {wheelMode === 'log' ? `Low ${logRange.low.toFixed(2)} • High ${logRange.high.toFixed(2)}` : 'YRGB'}
            </span>
          </div>

          {/* Resolve 21 Primaries Top Numeric Bar: Temp | Tint | Contrast | Pivot | Mid/Detail */}
          {wheelMode === 'primary' && (
            <div className="px-2 py-1 border-b border-[#252831] bg-[#131419] flex flex-wrap items-center justify-between gap-1.5 text-[9px] text-zinc-400">
              <label className="flex items-center gap-1">
                <span>Temp</span>
                <input
                  type="number"
                  value={g.temperature}
                  onChange={(e) => applyGradePatch({ temperature: Math.max(-100, Math.min(100, Number(e.target.value) || 0)) })}
                  className="w-11 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Tint</span>
                <input
                  type="number"
                  value={g.tint}
                  onChange={(e) => applyGradePatch({ tint: Math.max(-100, Math.min(100, Number(e.target.value) || 0)) })}
                  className="w-11 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Contrast</span>
                <input
                  type="number"
                  step={0.05}
                  value={Number((1 + g.contrast / 100).toFixed(2))}
                  onChange={(e) => applyGradePatch({ contrast: Math.max(-60, Math.min(60, Math.round((Number(e.target.value) - 1) * 100))) })}
                  className="w-12 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Pivot</span>
                <input
                  type="number"
                  step={0.02}
                  value={Number((0.435 + (g.curves?.midtone ?? 0) / 100).toFixed(3))}
                  onChange={(e) =>
                    applyGradePatch({
                      curves: {
                        shadow: g.curves?.shadow ?? 0,
                        highlight: g.curves?.highlight ?? 0,
                        midtone: Math.max(-40, Math.min(40, Math.round((Number(e.target.value) - 0.435) * 100))),
                      },
                    })
                  }
                  className="w-12 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Exp</span>
                <input
                  type="number"
                  value={g.exposure}
                  onChange={(e) => applyGradePatch({ exposure: Math.max(-60, Math.min(60, Number(e.target.value) || 0)) })}
                  className="w-11 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
            </div>
          )}

          <div className="flex-1 px-2 py-1 flex items-center justify-around gap-1 overflow-x-auto">
            <ResolveColorWheel
              label={wheelMode === 'log' ? 'Shadow' : 'Lift'}
              value={g.lift}
              masterY={wheelMaster.lift}
              onChange={(lift) => applyGradePatch({ lift })}
              onChangeMaster={(lift) => applyGradePatch({ wheelMaster: { ...wheelMaster, lift } })}
              onReset={() => applyGradePatch({ lift: { r: 0, g: 0, b: 0 }, wheelMaster: { ...wheelMaster, lift: 0 } })}
            />
            <ResolveColorWheel
              label={wheelMode === 'log' ? 'Midtone' : 'Gamma'}
              value={g.gamma}
              masterY={wheelMaster.gamma}
              onChange={(gamma) => applyGradePatch({ gamma })}
              onChangeMaster={(gamma) => applyGradePatch({ wheelMaster: { ...wheelMaster, gamma } })}
              onReset={() => applyGradePatch({ gamma: { r: 0, g: 0, b: 0 }, wheelMaster: { ...wheelMaster, gamma: 0 } })}
            />
            <ResolveColorWheel
              label={wheelMode === 'log' ? 'Highlight' : 'Gain'}
              value={g.gain}
              masterY={wheelMaster.gain}
              onChange={(gain) => applyGradePatch({ gain })}
              onChangeMaster={(gain) => applyGradePatch({ wheelMaster: { ...wheelMaster, gain } })}
              onReset={() => applyGradePatch({ gain: { r: 0, g: 0, b: 0 }, wheelMaster: { ...wheelMaster, gain: 0 } })}
            />
            <ResolveColorWheel
              label="Offset"
              value={offsetVal}
              masterY={wheelMaster.offset}
              onChange={(offset) => applyGradePatch({ offset })}
              onChangeMaster={(offset) => applyGradePatch({ wheelMaster: { ...wheelMaster, offset } })}
              onReset={() => applyGradePatch({ offset: { r: 0, g: 0, b: 0 }, wheelMaster: { ...wheelMaster, offset: 0 } })}
            />
          </div>

          {wheelMode === 'log' ? (
            <div className="px-2.5 py-1.5 border-t border-[#252831] bg-[#131419] grid grid-cols-2 gap-3 text-[9px] text-zinc-400">
              <label className="flex items-center gap-1.5"><span>Low Range</span><input type="range" min={0.05} max={0.5} step={0.02} value={logRange.low} onChange={(e) => applyGradePatch({ logRange: { ...logRange, low: Number(e.target.value) } })} className="w-full" /></label>
              <label className="flex items-center gap-1.5"><span>High Range</span><input type="range" min={0.5} max={0.95} step={0.02} value={logRange.high} onChange={(e) => applyGradePatch({ logRange: { ...logRange, high: Number(e.target.value) } })} className="w-full" /></label>
            </div>
          ) : (
            <div className="px-2 py-1 border-t border-[#252831] bg-[#131419] flex flex-wrap items-center justify-between gap-1.5 text-[9px] text-zinc-400">
              <label className="flex items-center gap-1">
                <span>Col Boost</span>
                <input
                  type="number"
                  value={g.hueCurves?.satVsSat ?? 0}
                  onChange={(e) =>
                    applyGradePatch({
                      hueCurves: {
                        hueVsHue: g.hueCurves?.hueVsHue ?? 0,
                        hueVsSat: g.hueCurves?.hueVsSat ?? 0,
                        hueVsLum: g.hueCurves?.hueVsLum ?? 0,
                        lumVsSat: g.hueCurves?.lumVsSat ?? 0,
                        satVsSat: Math.max(-50, Math.min(50, Number(e.target.value) || 0)),
                      },
                    })
                  }
                  className="w-10 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Shad</span>
                <input
                  type="number"
                  value={g.curves?.shadow ?? 0}
                  onChange={(e) =>
                    applyGradePatch({
                      curves: {
                        shadow: Math.max(-40, Math.min(40, Number(e.target.value) || 0)),
                        midtone: g.curves?.midtone ?? 0,
                        highlight: g.curves?.highlight ?? 0,
                      },
                    })
                  }
                  className="w-10 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Hi/Light</span>
                <input
                  type="number"
                  value={g.curves?.highlight ?? 0}
                  onChange={(e) =>
                    applyGradePatch({
                      curves: {
                        shadow: g.curves?.shadow ?? 0,
                        midtone: g.curves?.midtone ?? 0,
                        highlight: Math.max(-40, Math.min(40, Number(e.target.value) || 0)),
                      },
                    })
                  }
                  className="w-10 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Sat</span>
                <input
                  type="number"
                  value={Number((50 + g.saturation / 2).toFixed(0))}
                  onChange={(e) =>
                    applyGradePatch({ saturation: Math.max(-100, Math.min(100, (Number(e.target.value) - 50) * 2)) })
                  }
                  className="w-11 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Hue</span>
                <input
                  type="number"
                  value={Number((50 + (g.hslHue ?? 0) / 4).toFixed(0))}
                  onChange={(e) =>
                    applyGradePatch({ hslHue: Math.max(-180, Math.min(180, (Number(e.target.value) - 50) * 4)) })
                  }
                  className="w-11 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
              <label className="flex items-center gap-1">
                <span>Vig</span>
                <input
                  type="number"
                  value={g.vignette}
                  onChange={(e) => applyGradePatch({ vignette: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })}
                  className="w-10 bg-[#0d0e13] border border-[#2a2e3b] rounded px-1 py-0.5 font-mono text-zinc-100 text-right focus:outline-none focus:border-[#e5484d]"
                />
              </label>
            </div>
          )}
        </div>

        {/* MIDDLE COLOR DECK: Qualifier (Shift+H) | Curves (RGB + Hue vs) | Power Windows & Tracker */}
        <ColorMidDeck
          activeTab={midToolTab}
          onChangeTab={setMidToolTab}
          grade={g}
          gradeScope={gradeScope}
          highlightMask={highlightMask}
          onToggleHighlight={() => setHighlightMask((v) => !v)}
          onPatchGrade={applyGradePatch}
        />

        {/* RIGHT: REAL HTML5 CANVAS SCOPES (Vectorscope + Skin Tone Line, Parade, Waveform, Histogram) */}
        <div className="lg:col-span-3 flex flex-col overflow-hidden">
          <div className="resolve-panel-header px-2.5 py-1 flex items-center justify-between text-[10px]">
            <span className="font-semibold text-zinc-300">Scopes</span>
            <select
              value={scopeMode}
              onChange={(e) => setScopeMode(e.target.value as ScopeMode)}
              className="bg-[#101116] border border-[#2c303c] rounded px-1.5 py-0.5 text-zinc-200 focus:outline-none cursor-pointer"
            >
              <option value="Vectorscope">Vectorscope (Skin Line)</option>
              <option value="Parade">RGB Parade</option>
              <option value="Waveform">Waveform (0–1023)</option>
              <option value="Histogram">Histogram</option>
            </select>
          </div>
          <div className="flex-1 bg-[#090a0e] p-1 flex items-center justify-center overflow-hidden">
            <ColorScopesCanvas mode={scopeMode} grade={g} />
          </div>
        </div>
      </div>
      </>
      )}
    </div>
  );
}
