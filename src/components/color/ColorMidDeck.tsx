import { useState } from 'react';
import { Circle, Crosshair, Eye, Play, RotateCcw, Square } from 'lucide-react';
import type { ColorGradeSettings, PowerWindowSettings } from '../../types/studio';

export type ColorMidTab = 'hsl' | 'curves' | 'window';

/**
 * Middle DaVinci Resolve Color Deck:
 * 1) Qualifier (HSL + Shift+H Highlight Mask + Clean Black/White + Blur Radius)
 * 2) Curves (RGB Channel S-Curve + Hue vs Hue / Hue vs Sat / Hue vs Lum / Lum vs Sat / Sat vs Sat!)
 * 3) Power Windows (Circle / Rectangle / Gradient + Feather + Invert) & Live Tracker (Pan/Tilt/Zoom/Rotate/3D)!
 */
export function ColorMidDeck({
  activeTab,
  onChangeTab,
  grade,
  gradeScope,
  highlightMask,
  onToggleHighlight,
  onPatchGrade,
}: {
  activeTab: ColorMidTab;
  onChangeTab: (t: ColorMidTab) => void;
  grade: ColorGradeSettings;
  gradeScope: 'timeline' | 'clip';
  highlightMask: boolean;
  onToggleHighlight: () => void;
  onPatchGrade: (patch: Partial<ColorGradeSettings>) => void;
}) {
  const [curveSubTab, setCurveSubTab] = useState<'rgb' | 'huevs'>('rgb');
  const [trackingBusy, setTrackingBusy] = useState(false);

  const hslHue = grade.hslHue ?? 0;
  const hslSat = grade.hslSat ?? 50;
  const hslLum = grade.hslLum ?? 50;
  const clean = grade.qualifierClean ?? { cleanBlack: 0, cleanWhite: 0, blurRadius: 4 };
  const curves = grade.curves ?? { shadow: 0, midtone: 0, highlight: 0 };
  const hc = grade.hueCurves ?? { hueVsHue: 0, hueVsSat: 0, hueVsLum: 0, lumVsSat: 0, satVsSat: 0 };
  const pw: PowerWindowSettings = grade.powerWindow ?? {
    enabled: false,
    shape: 'circle',
    x: 50,
    y: 50,
    size: 46,
    softness: 24,
    invert: false,
    tracking: { pan: true, tilt: true, zoom: true, rotate: true, mode3d: false, trackedFrames: 0 },
  };

  const patchPw = (p: Partial<PowerWindowSettings>) =>
    onPatchGrade({ powerWindow: { ...pw, ...p } });

  const handleRunTracker = () => {
    if (trackingBusy) return;
    setTrackingBusy(true);
    patchPw({ enabled: true });
    setTimeout(() => {
      patchPw({
        enabled: true,
        tracking: {
          pan: pw.tracking?.pan ?? true,
          tilt: pw.tracking?.tilt ?? true,
          zoom: pw.tracking?.zoom ?? true,
          rotate: pw.tracking?.rotate ?? true,
          mode3d: pw.tracking?.mode3d ?? false,
          trackedFrames: (pw.tracking?.trackedFrames ?? 0) + 120,
        },
      });
      setTrackingBusy(false);
    }, 650);
  };

  return (
    <div className="lg:col-span-4 border-r border-[#292c36] flex flex-col overflow-hidden">
      <div className="resolve-panel-header px-2 py-1 flex items-center justify-between gap-1 text-[10px] text-zinc-300">
        <div className="flex items-center gap-1">
          {(
            [
              ['hsl', 'Qualifier'],
              ['curves', 'Curves'],
              ['window', 'Window & Track'],
            ] as const
          ).map(([id, lbl]) => (
            <button
              key={id}
              onClick={() => onChangeTab(id)}
              className={`px-2 py-0.5 rounded cursor-pointer ${
                activeTab === id ? 'bg-[#e5484d] text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {activeTab === 'hsl' && (
            <button
              onClick={onToggleHighlight}
              className={`px-1.5 py-0.5 rounded text-[9px] flex items-center gap-1 cursor-pointer ${
                highlightMask ? 'bg-amber-400 text-zinc-950 font-bold' : 'bg-[#232530] text-zinc-400 hover:text-white'
              }`}
              title="Toggle Qualifier Highlight Mask (Shift+H)"
            >
              <Eye className="w-2.5 h-2.5" /> Highlight
            </button>
          )}
          <span className="text-[9px] text-zinc-500 hidden xl:inline">
            {gradeScope === 'clip' ? 'Clip' : 'Timeline'}
          </span>
        </div>
      </div>

      {/* 1. QUALIFIER - HSL (Exact Resolve 21 Hue/Sat/Lum Gradient Bars + Matte Finesse Column) */}
      {activeTab === 'hsl' && (
        <div className="flex-1 grid grid-cols-12 gap-2.5 p-2.5 text-[10px] overflow-y-auto">
          <div className="col-span-7 space-y-2 flex flex-col justify-center">
            <div className="space-y-1">
              <div className="flex justify-between text-zinc-200 font-medium">
                <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />Hue</span>
                <span className="font-mono text-[9px] text-zinc-400">Center {hslHue}.0°</span>
              </div>
              <div
                className="h-3 rounded-xs border border-black/70 shadow-inner"
                style={{ background: 'linear-gradient(to right, #ec4899, #ef4444, #f59e0b, #eab308, #22c55e, #06b6d4, #3b82f6, #8b5cf6)' }}
              />
              <input type="range" min={-180} max={180} value={hslHue} onChange={(e) => onPatchGrade({ hslHue: Number(e.target.value) })} className="w-full" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-zinc-200 font-medium">
                <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-violet-400" />Saturation</span>
                <span className="font-mono text-[9px] text-zinc-400">Low {hslSat}.0</span>
              </div>
              <div
                className="h-3 rounded-xs border border-black/70 shadow-inner"
                style={{ background: 'linear-gradient(to right, #52525b, #7e22ce)' }}
              />
              <input type="range" min={0} max={100} value={hslSat} onChange={(e) => onPatchGrade({ hslSat: Number(e.target.value) })} className="w-full" />
            </div>
            <div className="space-y-1">
              <div className="flex justify-between text-zinc-200 font-medium">
                <span className="flex items-center gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-zinc-200" />Luminance</span>
                <span className="font-mono text-[9px] text-zinc-400">Low {hslLum}.0</span>
              </div>
              <div
                className="h-3 rounded-xs border border-black/70 shadow-inner"
                style={{ background: 'linear-gradient(to right, #09090b, #a1a1aa, #f4f4f5)' }}
              />
              <input type="range" min={0} max={100} value={hslLum} onChange={(e) => onPatchGrade({ hslLum: Number(e.target.value) })} className="w-full" />
            </div>
          </div>

          <div className="col-span-5 border-l border-[#262933] pl-2.5 space-y-1 flex flex-col justify-center text-[9px] text-zinc-400">
            <div className="flex items-center justify-between text-zinc-200 font-semibold border-b border-[#252831] pb-0.5">
              <span>Matte Finesse</span>
              <span className="text-[8px] font-mono text-zinc-500">1 | 2</span>
            </div>
            <label className="space-y-0.5">
              <div className="flex justify-between"><span>Pre-Filter</span><span className="font-mono text-zinc-200">{(clean.blurRadius * 0.25).toFixed(1)}</span></div>
              <input type="range" min={0} max={20} value={Math.round(clean.blurRadius * 0.5)} onChange={(e) => onPatchGrade({ qualifierClean: { ...clean, blurRadius: Number(e.target.value) * 2 } })} className="w-full" />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between"><span>Clean Black</span><span className="font-mono text-zinc-200">{clean.cleanBlack.toFixed(1)}</span></div>
              <input type="range" min={0} max={100} value={clean.cleanBlack} onChange={(e) => onPatchGrade({ qualifierClean: { ...clean, cleanBlack: Number(e.target.value) } })} className="w-full" />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between"><span>Clean White</span><span className="font-mono text-zinc-200">{clean.cleanWhite.toFixed(1)}</span></div>
              <input type="range" min={0} max={100} value={clean.cleanWhite} onChange={(e) => onPatchGrade({ qualifierClean: { ...clean, cleanWhite: Number(e.target.value) } })} className="w-full" />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between"><span>Blur Radius</span><span className="font-mono text-zinc-200">{clean.blurRadius.toFixed(1)}</span></div>
              <input type="range" min={0} max={40} value={clean.blurRadius} onChange={(e) => onPatchGrade({ qualifierClean: { ...clean, blurRadius: Number(e.target.value) } })} className="w-full" />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between"><span>In/Out Ratio</span><span className="font-mono text-zinc-200">{grade.vignette.toFixed(1)}</span></div>
              <input type="range" min={0} max={100} value={grade.vignette} onChange={(e) => onPatchGrade({ vignette: Number(e.target.value) })} className="w-full" />
            </label>
          </div>
        </div>
      )}

      {/* 2. CURVES (RGB S-Curve + Hue vs Hue / Sat / Lum / Lum vs Sat / Sat vs Sat!) */}
      {activeTab === 'curves' && (
        <div className="flex-1 flex flex-col p-2 gap-1.5 overflow-hidden text-[10px]">
          <div className="flex items-center justify-between gap-1">
            <div className="flex gap-1">
              <button
                onClick={() => setCurveSubTab('rgb')}
                className={`px-2 py-0.5 rounded text-[9px] cursor-pointer ${curveSubTab === 'rgb' ? 'bg-[#2a2e3d] text-white font-semibold' : 'text-zinc-500'}`}
              >
                Custom RGB
              </button>
              <button
                onClick={() => setCurveSubTab('huevs')}
                className={`px-2 py-0.5 rounded text-[9px] cursor-pointer ${curveSubTab === 'huevs' ? 'bg-[#2a2e3d] text-white font-semibold' : 'text-zinc-500'}`}
              >
                Hue vs Curves
              </button>
            </div>
            {curveSubTab === 'rgb' && (
              <button
                onClick={() => onPatchGrade({ curves: { shadow: -14, midtone: 2, highlight: 16 } })}
                className="px-2 py-0.5 rounded bg-cyan-500/20 text-cyan-300 text-[9px] cursor-pointer hover:bg-cyan-500/30"
                title="Apply Classic Cinematic S-Curve"
              >
                S-Curve
              </button>
            )}
          </div>

          {curveSubTab === 'rgb' ? (
            <div className="flex-1 grid grid-cols-12 gap-2 overflow-hidden">
              <div className="col-span-6 bg-[#0b0c10] border border-[#282b36] rounded p-1 flex items-center justify-center">
                <svg viewBox="0 0 100 100" className="w-full h-full max-h-32">
                  {[25, 50, 75].map((p) => (
                    <g key={p}>
                      <line x1={p} y1={0} x2={p} y2={100} stroke="#232632" strokeWidth="0.7" />
                      <line x1={0} y1={p} x2={100} y2={p} stroke="#232632" strokeWidth="0.7" />
                    </g>
                  ))}
                  <line x1={0} y1={100} x2={100} y2={0} stroke="#3f4354" strokeDasharray="2 2" strokeWidth="0.8" />
                  <path
                    d={`M 0 ${Math.max(4, Math.min(98, 100 - curves.shadow * 0.5))} C 28 ${Math.max(4, Math.min(96, 75 - curves.shadow * 0.9))}, 50 ${Math.max(4, Math.min(96, 50 - curves.midtone * 0.9))}, 100 ${Math.max(2, Math.min(94, 4 - curves.highlight * 0.4))}`}
                    fill="none"
                    stroke="#22d3ee"
                    strokeWidth="2.2"
                  />
                  <circle cx={25} cy={Math.max(5, Math.min(95, 75 - curves.shadow * 0.85))} r="2.8" fill="#f25f64" />
                  <circle cx={50} cy={Math.max(5, Math.min(95, 50 - curves.midtone * 0.85))} r="2.8" fill="#facc15" />
                  <circle cx={75} cy={Math.max(5, Math.min(95, 25 - curves.highlight * 0.85))} r="2.8" fill="#22d3ee" />
                </svg>
              </div>
              <div className="col-span-6 space-y-1.5 flex flex-col justify-center text-[9px]">
                <label className="space-y-0.5">
                  <div className="flex justify-between text-zinc-300"><span>Highlights</span><span className="font-mono text-cyan-300">{curves.highlight}</span></div>
                  <input type="range" min={-40} max={40} value={curves.highlight} onChange={(e) => onPatchGrade({ curves: { ...curves, highlight: Number(e.target.value) } })} className="w-full" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-zinc-300"><span>Midtones</span><span className="font-mono text-amber-300">{curves.midtone}</span></div>
                  <input type="range" min={-40} max={40} value={curves.midtone} onChange={(e) => onPatchGrade({ curves: { ...curves, midtone: Number(e.target.value) } })} className="w-full" />
                </label>
                <label className="space-y-0.5">
                  <div className="flex justify-between text-zinc-300"><span>Shadows</span><span className="font-mono text-rose-300">{curves.shadow}</span></div>
                  <input type="range" min={-40} max={40} value={curves.shadow} onChange={(e) => onPatchGrade({ curves: { ...curves, shadow: Number(e.target.value) } })} className="w-full" />
                </label>
                <button onClick={() => onPatchGrade({ curves: { shadow: 0, midtone: 0, highlight: 0 } })} className="btn-studio btn-secondary py-0.5 text-[9px]">
                  <RotateCcw className="w-2.5 h-2.5" /> Reset
                </button>
              </div>
            </div>
          ) : (
            <div className="flex-1 grid grid-cols-2 gap-x-3 gap-y-1 overflow-y-auto text-[9px] content-center">
              {(
                [
                  ['hueVsHue', 'Hue vs Hue'],
                  ['hueVsSat', 'Hue vs Sat'],
                  ['hueVsLum', 'Hue vs Lum'],
                  ['lumVsSat', 'Lum vs Sat'],
                  ['satVsSat', 'Sat vs Sat'],
                ] as const
              ).map(([k, lbl]) => (
                <label key={k} className="space-y-0.5">
                  <div className="flex justify-between text-zinc-300">
                    <span>{lbl}</span>
                    <span className="font-mono text-cyan-300">{hc[k]}</span>
                  </div>
                  <input
                    type="range"
                    min={-50}
                    max={50}
                    value={hc[k]}
                    onChange={(e) => onPatchGrade({ hueCurves: { ...hc, [k]: Number(e.target.value) } })}
                    className="w-full"
                  />
                </label>
              ))}
              <button
                onClick={() =>
                  onPatchGrade({ hueCurves: { hueVsHue: 0, hueVsSat: 0, hueVsLum: 0, lumVsSat: 0, satVsSat: 0 } })
                }
                className="btn-studio btn-secondary py-1 text-[9px] self-end"
              >
                Reset Hue Curves
              </button>
            </div>
          )}
        </div>
      )}

      {/* 3. POWER WINDOWS & PLANAR/3D TRACKER */}
      {activeTab === 'window' && (
        <div className="flex-1 grid grid-cols-12 gap-2 p-2.5 text-[9px] overflow-y-auto">
          <div className="col-span-7 space-y-1.5">
            <div className="flex items-center gap-1">
              {(
                [
                  ['circle', 'Circle', Circle],
                  ['rectangle', 'Linear', Square],
                  ['gradient', 'Grad', Crosshair],
                ] as const
              ).map(([shape, lbl, Icon]) => (
                <button
                  key={shape}
                  onClick={() => patchPw({ enabled: pw.shape === shape ? !pw.enabled : true, shape })}
                  className={`flex-1 btn-studio py-1 px-1.5 text-[9px] ${
                    pw.enabled && pw.shape === shape ? 'btn-primary' : 'btn-secondary'
                  }`}
                >
                  <Icon className="w-2.5 h-2.5" /> {lbl}
                </button>
              ))}
            </div>

            <div className="grid grid-cols-2 gap-1.5">
              <label className="space-y-0.5">
                <div className="flex justify-between text-zinc-400"><span>Pos X</span><span className="font-mono">{pw.x}%</span></div>
                <input type="range" min={10} max={90} value={pw.x} onChange={(e) => patchPw({ enabled: true, x: Number(e.target.value) })} className="w-full" />
              </label>
              <label className="space-y-0.5">
                <div className="flex justify-between text-zinc-400"><span>Pos Y</span><span className="font-mono">{pw.y}%</span></div>
                <input type="range" min={10} max={90} value={pw.y} onChange={(e) => patchPw({ enabled: true, y: Number(e.target.value) })} className="w-full" />
              </label>
              <label className="space-y-0.5">
                <div className="flex justify-between text-zinc-400"><span>Size</span><span className="font-mono">{pw.size}%</span></div>
                <input type="range" min={15} max={90} value={pw.size} onChange={(e) => patchPw({ enabled: true, size: Number(e.target.value) })} className="w-full" />
              </label>
              <label className="space-y-0.5">
                <div className="flex justify-between text-zinc-400"><span>Softness</span><span className="font-mono">{pw.softness}</span></div>
                <input type="range" min={0} max={60} value={pw.softness} onChange={(e) => patchPw({ enabled: true, softness: Number(e.target.value) })} className="w-full" />
              </label>
            </div>
            <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
              <input type="checkbox" checked={pw.invert} onChange={(e) => patchPw({ invert: e.target.checked })} />
              Invert Power Window (Outside Mask)
            </label>
          </div>

          <div className="col-span-5 border-l border-[#262933] pl-2 space-y-1.5 flex flex-col justify-between">
            <div>
              <div className="font-semibold text-zinc-200 mb-1">Tracker Axes</div>
              <div className="grid grid-cols-2 gap-1">
                {(
                  [
                    ['pan', 'Pan'],
                    ['tilt', 'Tilt'],
                    ['zoom', 'Zoom'],
                    ['rotate', 'Rotate'],
                    ['mode3d', '3D'],
                  ] as const
                ).map(([k, lbl]) => {
                  const active = pw.tracking?.[k] ?? (k !== 'mode3d');
                  return (
                    <button
                      key={k}
                      onClick={() =>
                        patchPw({
                          tracking: {
                            pan: pw.tracking?.pan ?? true,
                            tilt: pw.tracking?.tilt ?? true,
                            zoom: pw.tracking?.zoom ?? true,
                            rotate: pw.tracking?.rotate ?? true,
                            mode3d: pw.tracking?.mode3d ?? false,
                            [k]: !active,
                          },
                        })
                      }
                      className={`py-0.5 rounded border text-[8px] font-mono cursor-pointer ${
                        active ? 'bg-cyan-500/20 border-cyan-400/60 text-cyan-200' : 'bg-[#121318] border-[#282b36] text-zinc-500'
                      }`}
                    >
                      {lbl}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <button onClick={handleRunTracker} disabled={trackingBusy} className="w-full btn-studio btn-primary btn-pill py-1 text-[9px]">
                <Play className="w-2.5 h-2.5 fill-current" /> {trackingBusy ? 'Tracking...' : 'Track Forward'}
              </button>
              {(pw.tracking?.trackedFrames ?? 0) > 0 && (
                <div className="text-[8px] font-mono text-emerald-400 text-center">
                  Tracked {pw.tracking?.trackedFrames}f locked
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
