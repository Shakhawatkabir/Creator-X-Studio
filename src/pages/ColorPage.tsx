import { useEffect, useState } from 'react';
import {
  Camera,
  ChevronLeft,
  ChevronRight,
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
  Workflow,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import type { ColorGradeSettings } from '../types/studio';
import { exportColorPresetJson } from '../utils/exporters';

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
    <div className="flex flex-col items-center gap-1 min-w-[96px]">
      <div className="flex items-center justify-between w-full px-1 text-[10px]">
        <span className="font-medium text-zinc-300">{label}</span>
        <button
          onClick={onReset}
          className="text-zinc-500 hover:text-zinc-200 cursor-pointer"
          title={`Reset ${label}`}
        >
          ↺
        </button>
      </div>

      {/* Resolve 21 style wheel: crisp rainbow ring + dark inner dial */}
      <div
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          setDragging(true);
          updateFromPointer(e);
        }}
        onPointerMove={(e) => dragging && updateFromPointer(e)}
        onPointerUp={() => setDragging(false)}
        className="w-20 h-20 rounded-full p-[3px] relative cursor-crosshair select-none shadow-inner"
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

      {/* YRGB Readout Bar */}
      <div className="grid grid-cols-3 gap-0.5 w-full text-[8px] font-mono text-center">
        <div className="bg-[#111216] border-b border-rose-500/70 py-0.5 text-zinc-300">
          {(value.r / 100).toFixed(2)}
        </div>
        <div className="bg-[#111216] border-b border-emerald-500/70 py-0.5 text-zinc-300">
          {(value.g / 100).toFixed(2)}
        </div>
        <div className="bg-[#111216] border-b border-sky-500/70 py-0.5 text-zinc-300">
          {(value.b / 100).toFixed(2)}
        </div>
      </div>
    </div>
  );
}

export function ColorPage() {
  const { project, selectedSceneId, setSelectedSceneId, updateColorGrade, resetColorGrade } =
    useStudioStore();

  const [leftTab, setLeftTab] = useState<'gallery' | 'luts'>('luts');
  const [stills, setStills] = useState<{ id: string; name: string; grade: ColorGradeSettings }[]>([]);
  const [bypassGrade, setBypassGrade] = useState(false);
  const [showClips, setShowClips] = useState(true);
  const [showNodes, setShowNodes] = useState(true);
  const [scopeMode, setScopeMode] = useState<'Parade' | 'Waveform' | 'Histogram'>('Parade');
  const [offsetVal, setOffsetVal] = useState({ r: 0, g: 0, b: 0 });
  const [hslHue, setHslHue] = useState(0);
  const [hslSat, setHslSat] = useState(50);
  const [hslLum, setHslLum] = useState(50);
  const [nodes, setNodes] = useState({ primary: true, lut: true, vignette: true });
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);

  const g = project.colorGrade;
  const activeIdx = Math.max(
    0,
    project.scenes.findIndex((s) => s.id === selectedSceneId)
  );
  const activeScene = project.scenes[activeIdx] ?? project.scenes[0];

  const stepClip = (delta: number) => {
    if (project.scenes.length === 0) return;
    const nextIdx = (activeIdx + delta + project.scenes.length) % project.scenes.length;
    setSelectedSceneId(project.scenes[nextIdx].id);
  };

  useEffect(() => {
    if (!isPlaying || project.scenes.length === 0) return;
    const timer = setTimeout(() => {
      if (activeIdx + 1 < project.scenes.length) {
        setSelectedSceneId(project.scenes[activeIdx + 1].id);
      } else if (loop) {
        setSelectedSceneId(project.scenes[0].id);
      } else {
        setIsPlaying(false);
      }
    }, Math.max(1200, (activeScene?.durationSec ?? 3) * 500));
    return () => clearTimeout(timer);
  }, [isPlaying, activeIdx, activeScene, project.scenes, loop, setSelectedSceneId]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'd') {
        e.preventDefault();
        setBypassGrade((b) => !b);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const wheelShiftHue = (g.lift.r + g.gamma.r + g.gain.r + offsetVal.r) * 0.25 + hslHue;
  const wheelBright = (g.gain.g + g.gamma.g + offsetVal.g) * 0.15 + (hslLum - 50) * 0.4;

  const cssFilter = bypassGrade
    ? 'none'
    : `brightness(${100 + (nodes.primary ? g.exposure + wheelBright : 0)}%) contrast(${
        100 + (nodes.primary ? g.contrast : 0)
      }%) saturate(${Math.max(0, 100 + (nodes.lut ? g.saturation + (hslSat - 50) : 0))}%) hue-rotate(${
        (nodes.lut ? g.tint * 0.6 : 0) + (nodes.primary ? wheelShiftHue : 0)
      }deg) sepia(${Math.max(0, nodes.lut ? g.temperature * 0.38 : 0)}%)`;

  const rLevel = Math.min(95, Math.max(12, 50 + g.exposure * 0.5 + g.temperature * 0.4 + g.gain.r * 0.6));
  const gLevel = Math.min(95, Math.max(12, 48 + g.exposure * 0.5 + g.gamma.g * 0.6));
  const bLevel = Math.min(95, Math.max(12, 54 + g.exposure * 0.5 - g.temperature * 0.4 + g.lift.b * 0.6));

  const handleGrabStill = () => {
    setStills((prev) => [
      ...prev,
      {
        id: `still_${Date.now()}`,
        name: `Still ${prev.length + 1} (${g.preset})`,
        grade: { ...g },
      },
    ]);
    setLeftTab('gallery');
  };

  return (
    <div className="h-full flex flex-col bg-[#121316] overflow-hidden select-none">
      {/* RESOLVE 21 COLOR SUB-HEADER */}
      <div className="h-8 bg-[#1c1d22] border-b border-[#2a2d36] px-2.5 flex items-center justify-between text-[11px] shrink-0">
        <div className="flex items-center gap-1">
          <button
            onClick={() => setLeftTab('gallery')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xs cursor-pointer ${
              leftTab === 'gallery' ? 'bg-[#2a2d38] text-zinc-100 font-medium' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Grid2x2 className="w-3.5 h-3.5" /> Gallery
          </button>
          <button
            onClick={() => setLeftTab('luts')}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xs cursor-pointer ${
              leftTab === 'luts' ? 'bg-[#2a2d38] text-zinc-100 font-medium' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layers className="w-3.5 h-3.5" /> LUTs
          </button>
          <button
            onClick={() => setShowClips((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xs cursor-pointer ${
              showClips ? 'bg-[#2a2d38] text-zinc-100 font-medium' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Film className="w-3.5 h-3.5" /> Clips
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            onClick={handleGrabStill}
            className="flex items-center gap-1 px-2.5 py-1 rounded-xs bg-[#242732] hover:bg-[#2f3342] text-zinc-200 cursor-pointer"
          >
            <Camera className="w-3 h-3 text-cyan-400" /> Grab Still
          </button>
          <button
            onClick={() => exportColorPresetJson(project)}
            className="flex items-center gap-1 px-2 py-1 rounded-xs text-zinc-300 hover:bg-[#2a2d38] cursor-pointer"
          >
            <Download className="w-3 h-3" /> Export LUT
          </button>
          <button
            onClick={() => setShowNodes((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1 rounded-xs cursor-pointer ${
              showNodes ? 'bg-[#2a2d38] text-zinc-100 font-medium' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Workflow className="w-3.5 h-3.5" /> Nodes
          </button>
        </div>
      </div>

      {/* UPPER 3-PANE WORKSPACE: Gallery/LUTs | Graded Viewer | Node Graph */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* Left: Gallery / LUTs */}
        <aside className="w-56 xl:w-64 shrink-0 bg-[#18191e] border-r border-[#2a2d36] flex flex-col overflow-hidden">
          <div className="resolve-panel-header px-2.5 py-1 text-[10px] font-semibold text-zinc-400 uppercase tracking-wider">
            {leftTab === 'gallery' ? `Gallery Stills (${stills.length})` : 'Cinema LUTs & Looks'}
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {leftTab === 'luts' ? (
              (Object.keys(PRESETS) as ColorGradeSettings['preset'][]).map((preset) => (
                <button
                  key={preset}
                  onClick={() => updateColorGrade({ preset, ...PRESETS[preset] })}
                  className={`w-full text-left px-2.5 py-2 rounded-xs text-[11px] border transition-colors cursor-pointer ${
                    g.preset === preset
                      ? 'bg-[#272a35] border-[#e5484d] text-white font-semibold'
                      : 'bg-[#131419] border-[#282b35] text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {preset}
                </button>
              ))
            ) : stills.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center text-xs text-zinc-600 p-4">
                <p>No stills created</p>
                <p className="text-[10px] mt-1">Click &quot;Grab Still&quot; above to save your current look.</p>
              </div>
            ) : (
              stills.map((st) => (
                <button
                  key={st.id}
                  onClick={() => updateColorGrade(st.grade)}
                  className="w-full text-left p-2 rounded-xs bg-[#131419] border border-[#2a2d38] hover:border-cyan-400 text-[11px] text-zinc-200 cursor-pointer"
                >
                  {st.name}
                </button>
              ))
            )}
          </div>
        </aside>

        {/* Center: Viewer */}
        <section className="flex-1 bg-[#141519] flex flex-col min-w-0 overflow-hidden">
          <div className="h-7 bg-[#1a1b20] border-b border-[#272a33] px-3 flex items-center justify-between text-[10px]">
            <span className="text-zinc-400">
              {activeScene ? `Clip 0${activeScene.order}: ${activeScene.title}` : 'Color Monitor'}
            </span>
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setBypassGrade((b) => !b)}
                className={`flex items-center gap-1 px-2 py-0.5 rounded-xs border cursor-pointer ${
                  bypassGrade
                    ? 'bg-amber-500/20 border-amber-500/50 text-amber-300'
                    : 'bg-[#242732] border-[#343846] text-zinc-300'
                }`}
              >
                {bypassGrade ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                {bypassGrade ? 'Bypassed' : 'Grade ON'}
              </button>
              <button
                onClick={() => {
                  resetColorGrade();
                  setOffsetVal({ r: 0, g: 0, b: 0 });
                  setHslHue(0);
                  setHslSat(50);
                  setHslLum(50);
                }}
                className="flex items-center gap-1 px-2 py-0.5 rounded-xs bg-[#242732] text-zinc-300 hover:text-white cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>
          </div>

          <div className="flex-1 bg-[#0b0c0f] relative flex items-center justify-center overflow-hidden p-2">
            {activeScene?.startFrame.imageUrl ? (
              <img
                src={activeScene.startFrame.upscaledUrl || activeScene.startFrame.imageUrl}
                alt="Graded"
                style={{ filter: cssFilter }}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <div
                style={{ filter: cssFilter }}
                className="w-[460px] max-w-full aspect-video bg-gradient-to-br from-cyan-900/60 via-zinc-900 to-amber-900/60 border border-[#2a2d38] flex flex-col items-center justify-center text-xs text-zinc-200"
              >
                <span className="font-semibold">Live Color Reference Monitor</span>
                <span className="text-[10px] text-zinc-400 mt-1">
                  Drag Lift / Gamma / Gain / Offset wheels or HSL Qualifier below
                </span>
              </div>
            )}
            {!bypassGrade && nodes.vignette && (
              <div
                className="pointer-events-none absolute inset-0"
                style={{
                  boxShadow: `inset 0 0 ${g.vignette * 2.4}px rgba(0,0,0,${g.vignette / 100})`,
                }}
              />
            )}
          </div>

          {/* Live Working Transport Bar */}
          <div className="h-8 bg-[#18191e] border-t border-[#262932] flex items-center justify-center gap-2 text-zinc-400">
            <button
              onClick={() => project.scenes[0] && setSelectedSceneId(project.scenes[0].id)}
              className="p-1 hover:text-white cursor-pointer"
              title="First Clip"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => stepClip(-1)}
              className="p-1 hover:text-white cursor-pointer"
              title="Previous Clip"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setIsPlaying(false)}
              className="p-1 hover:text-white cursor-pointer"
              title="Stop"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
            <button
              onClick={() => setIsPlaying((p) => !p)}
              className={`p-1 rounded cursor-pointer ${
                isPlaying ? 'bg-[#e5484d] text-white' : 'hover:text-white text-zinc-200'
              }`}
              title="Play / Pause Clips (Space)"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            </button>
            <button
              onClick={() => stepClip(1)}
              className="p-1 hover:text-white cursor-pointer"
              title="Next Clip"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() =>
                project.scenes.length > 0 &&
                setSelectedSceneId(project.scenes[project.scenes.length - 1].id)
              }
              className="p-1 hover:text-white cursor-pointer"
              title="Last Clip"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setLoop((l) => !l)}
              className={`p-1 rounded cursor-pointer ${loop ? 'text-cyan-400' : 'text-zinc-500'}`}
              title="Loop Playback"
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* Right: Resolve 21 Dotted Node Graph */}
        {showNodes && (
          <aside className="w-64 xl:w-72 shrink-0 bg-[#16171c] border-l border-[#2a2d36] flex flex-col overflow-hidden">
            <div className="resolve-panel-header px-3 py-1 flex items-center justify-between text-[10px]">
              <span className="font-semibold text-zinc-200">Clip Nodes</span>
              <span className="text-zinc-500">Click to Bypass</span>
            </div>
            <div
              className="flex-1 p-3 flex items-center justify-center gap-2 overflow-auto"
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
                      onClick={() => setNodes((n) => ({ ...n, [key]: !n[key] }))}
                      className={`w-16 rounded-xs border p-1.5 text-left transition-all cursor-pointer ${
                        enabled
                          ? 'bg-[#22252f] border-[#e5484d] text-zinc-100'
                          : 'bg-[#131419] border-[#2c2f3a] opacity-40 text-zinc-500'
                      }`}
                    >
                      <div className="text-[9px] font-mono text-[#e5484d] font-bold">{num}</div>
                      <div className="text-[9px] truncate mt-0.5">{label}</div>
                    </button>
                    {idx < 2 && <div className="w-3 h-0.5 bg-emerald-400/80" />}
                  </div>
                );
              })}
            </div>
          </aside>
        )}
      </div>

      {/* MIDDLE: Mini Timeline / Clips Filmstrip */}
      {showClips && (
        <div className="h-11 bg-[#16171c] border-y border-[#2a2d36] px-2 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {project.scenes.map((s) => {
            const thumb = s.startFrame.upscaledUrl || s.startFrame.imageUrl;
            return (
              <button
                key={s.id}
                onClick={() => setSelectedSceneId(s.id)}
                className={`h-8 px-2 rounded-xs border flex items-center gap-1.5 shrink-0 cursor-pointer ${
                  activeScene?.id === s.id
                    ? 'bg-[#262934] border-[#e5484d] text-white'
                    : 'bg-[#121317] border-[#282b35] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <div className="w-9 h-5 bg-[#0b0c10] overflow-hidden flex items-center justify-center">
                  {thumb ? <img src={thumb} alt="" className="w-full h-full object-cover" /> : <Film className="w-3 h-3 text-zinc-600" />}
                </div>
                <span className="text-[10px] font-mono">0{s.order} {s.title.slice(0, 12)}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* BOTTOM 3-PANE RESOLVE 21 GRADING DECK: Primaries (4 Wheels) | Qualifier HSL + Matte Finesse | Scopes (0-1023) */}
      <div className="h-56 grid grid-cols-1 lg:grid-cols-12 bg-[#18191e] shrink-0 overflow-hidden">
        {/* 1. Primaries - Color Wheels (Lift, Gamma, Gain, Offset) */}
        <div className="lg:col-span-5 border-r border-[#2a2d36] flex flex-col overflow-hidden">
          <div className="resolve-panel-header px-2.5 py-1 flex items-center justify-between text-[10px] text-zinc-300">
            <span className="font-semibold">Primaries - Color Wheels</span>
            <div className="flex items-center gap-2 font-mono text-[9px] text-zinc-400">
              <span>Temp {g.temperature}</span>
              <span>Tint {g.tint}</span>
              <span>Cont {(1 + g.contrast / 100).toFixed(2)}</span>
            </div>
          </div>

          <div className="flex-1 px-2 py-2 flex items-center justify-around gap-1 overflow-x-auto">
            <ResolveColorWheel
              label="Lift"
              value={g.lift}
              onChange={(lift) => updateColorGrade({ lift })}
              onReset={() => updateColorGrade({ lift: { r: 0, g: 0, b: 0 } })}
            />
            <ResolveColorWheel
              label="Gamma"
              value={g.gamma}
              onChange={(gamma) => updateColorGrade({ gamma })}
              onReset={() => updateColorGrade({ gamma: { r: 0, g: 0, b: 0 } })}
            />
            <ResolveColorWheel
              label="Gain"
              value={g.gain}
              onChange={(gain) => updateColorGrade({ gain })}
              onReset={() => updateColorGrade({ gain: { r: 0, g: 0, b: 0 } })}
            />
            <ResolveColorWheel
              label="Offset"
              value={offsetVal}
              onChange={setOffsetVal}
              onReset={() => setOffsetVal({ r: 0, g: 0, b: 0 })}
            />
          </div>

          {/* Bottom Micro-Controls Bar */}
          <div className="px-2.5 py-1.5 border-t border-[#252831] bg-[#14151a] grid grid-cols-4 gap-2 text-[9px] text-zinc-400">
            <label className="flex items-center gap-1">
              <span>Exp</span>
              <input
                type="range"
                min={-60}
                max={60}
                value={g.exposure}
                onChange={(e) => updateColorGrade({ exposure: Number(e.target.value) })}
                className="w-full accent-[#e5484d]"
              />
            </label>
            <label className="flex items-center gap-1">
              <span>Cont</span>
              <input
                type="range"
                min={-60}
                max={60}
                value={g.contrast}
                onChange={(e) => updateColorGrade({ contrast: Number(e.target.value) })}
                className="w-full accent-[#e5484d]"
              />
            </label>
            <label className="flex items-center gap-1">
              <span>Sat</span>
              <input
                type="range"
                min={-100}
                max={100}
                value={g.saturation}
                onChange={(e) => updateColorGrade({ saturation: Number(e.target.value) })}
                className="w-full accent-[#e5484d]"
              />
            </label>
            <label className="flex items-center gap-1">
              <span>Temp</span>
              <input
                type="range"
                min={-100}
                max={100}
                value={g.temperature}
                onChange={(e) => updateColorGrade({ temperature: Number(e.target.value) })}
                className="w-full accent-[#e5484d]"
              />
            </label>
          </div>
        </div>

        {/* 2. Qualifier - HSL + Matte Finesse (exact Resolve 21 center panel) */}
        <div className="lg:col-span-4 border-r border-[#2a2d36] flex flex-col overflow-hidden">
          <div className="resolve-panel-header px-2.5 py-1 flex items-center justify-between text-[10px] text-zinc-300">
            <span className="font-semibold">Qualifier - HSL</span>
            <span className="text-zinc-500">Matte Finesse</span>
          </div>

          <div className="flex-1 grid grid-cols-12 gap-2 p-2.5 text-[10px] overflow-hidden">
            {/* HSL Bars */}
            <div className="col-span-7 space-y-2.5 flex flex-col justify-center">
              <div className="space-y-1">
                <div className="flex justify-between text-zinc-300">
                  <span>Hue</span>
                  <span className="font-mono text-zinc-400">{hslHue}°</span>
                </div>
                <div
                  className="h-2.5 rounded-xs"
                  style={{
                    background:
                      'linear-gradient(to right, #ef4444, #f59e0b, #22c55e, #06b6d4, #3b82f6, #a855f7, #ef4444)',
                  }}
                />
                <input
                  type="range"
                  min={-180}
                  max={180}
                  value={hslHue}
                  onChange={(e) => setHslHue(Number(e.target.value))}
                  className="w-full h-1 accent-zinc-200"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-zinc-300">
                  <span>Saturation</span>
                  <span className="font-mono text-zinc-400">{hslSat}</span>
                </div>
                <div
                  className="h-2.5 rounded-xs"
                  style={{ background: 'linear-gradient(to right, #3f3f46, #7c3aed)' }}
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={hslSat}
                  onChange={(e) => setHslSat(Number(e.target.value))}
                  className="w-full h-1 accent-violet-400"
                />
              </div>

              <div className="space-y-1">
                <div className="flex justify-between text-zinc-300">
                  <span>Luminance</span>
                  <span className="font-mono text-zinc-400">{hslLum}</span>
                </div>
                <div
                  className="h-2.5 rounded-xs"
                  style={{ background: 'linear-gradient(to right, #09090b, #e4e4e7)' }}
                />
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={hslLum}
                  onChange={(e) => setHslLum(Number(e.target.value))}
                  className="w-full h-1 accent-zinc-200"
                />
              </div>
            </div>

            {/* Matte Finesse Sub-panel */}
            <div className="col-span-5 border-l border-[#262933] pl-2.5 space-y-2 flex flex-col justify-center text-[9px] text-zinc-400">
              <label className="space-y-0.5">
                <div className="flex justify-between">
                  <span>Tint</span>
                  <span className="font-mono text-zinc-200">{g.tint}</span>
                </div>
                <input
                  type="range"
                  min={-100}
                  max={100}
                  value={g.tint}
                  onChange={(e) => updateColorGrade({ tint: Number(e.target.value) })}
                  className="w-full accent-zinc-300"
                />
              </label>
              <label className="space-y-0.5">
                <div className="flex justify-between">
                  <span>Vignette</span>
                  <span className="font-mono text-zinc-200">{g.vignette}</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={g.vignette}
                  onChange={(e) => updateColorGrade({ vignette: Number(e.target.value) })}
                  className="w-full accent-zinc-300"
                />
              </label>
            </div>
          </div>
        </div>

        {/* 3. Scopes — Parade / Waveform / Histogram (0 - 1023 scale) */}
        <div className="lg:col-span-3 flex flex-col overflow-hidden">
          <div className="resolve-panel-header px-2.5 py-1 flex items-center justify-between text-[10px]">
            <span className="font-semibold text-zinc-300">Scopes</span>
            <select
              value={scopeMode}
              onChange={(e) => setScopeMode(e.target.value as typeof scopeMode)}
              className="bg-transparent text-zinc-300 focus:outline-none cursor-pointer"
            >
              <option value="Parade" className="bg-[#18191e]">Parade</option>
              <option value="Waveform" className="bg-[#18191e]">Waveform</option>
              <option value="Histogram" className="bg-[#18191e]">Histogram</option>
            </select>
          </div>
          <div className="flex-1 bg-[#0b0c10] p-2 flex relative overflow-hidden">
            {/* 0 - 1023 IRE Scale Ticks */}
            <div className="w-7 flex flex-col justify-between text-[8px] font-mono text-amber-500/70 pr-1 select-none">
              <span>1023</span>
              <span>768</span>
              <span>512</span>
              <span>256</span>
              <span>0</span>
            </div>

            {/* Scope Graticule + Bars */}
            <div className="flex-1 relative flex items-end justify-around gap-2 px-2">
              {[0, 25, 50, 75, 100].map((p) => (
                <div
                  key={p}
                  style={{ bottom: `${p}%` }}
                  className="absolute inset-x-0 border-t border-amber-500/15 pointer-events-none"
                />
              ))}
              {[
                { label: 'R', val: rLevel, grad: 'from-rose-600/20 via-rose-500/80 to-rose-300' },
                { label: 'G', val: gLevel, grad: 'from-emerald-600/20 via-emerald-500/80 to-emerald-300' },
                { label: 'B', val: bLevel, grad: 'from-sky-600/20 via-sky-500/80 to-sky-300' },
              ].map((ch) => (
                <div key={ch.label} className="flex-1 h-full flex flex-col items-center justify-end">
                  <div
                    style={{ height: `${ch.val}%` }}
                    className={`w-8 rounded-t-xs bg-gradient-to-t ${ch.grad} transition-all duration-150`}
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
