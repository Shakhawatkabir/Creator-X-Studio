import { RotateCcw, Sparkles } from 'lucide-react';
import { ResolveToggle } from '../edit/EditInspectorTitle';
import type { AudioClipItem } from '../../types/studio';

/**
 * Right-side Fairlight Channel Processing Panel (Inspector):
 * - Format (Mono / Stereo / 5.1 / 7.1) & Bus Assign (Bus 1 Main / Sub 1 / Sub 2)
 * - Fade In / Fade Out Crossfade
 * - Parametric EQ (HPF 70–100Hz + 250–400Hz Mud Cut + 2–5kHz Presence + High Shelf) with live SVG Curve
 * - Dynamics (Compressor Threshold/Ratio/Attack/Release + Gate/Expander + -1.0 dBTP Limiter)
 * - Fairlight FX (Dialogue Leveler, Voice Isolation, Noise Reduction, Reverb)
 * - 1-Click "Voice Cleanup Chain" preset!
 */
export function FairlightChannelProcessor({
  width,
  clip,
  onUpdate,
}: {
  width: number;
  clip?: AudioClipItem;
  onUpdate: (patch: Partial<AudioClipItem>) => void;
}) {
  if (!clip) {
    return (
      <aside
        style={{ width: `${width}px` }}
        className="shrink-0 bg-[#101622] border-l border-[#1F2940] flex items-center justify-center text-xs text-zinc-500 p-4"
      >
        Select an audio strip in the Fairlight Console to tune EQ, Dynamics & FX.
      </aside>
    );
  }

  const eq = clip.eq ?? {
    enabled: false,
    hpfEnabled: false,
    hpfHz: 85,
    lowMidDb: 0,
    presenceDb: 0,
    highShelfDb: 0,
  };
  const dyn = clip.dynamics ?? {
    compEnabled: false,
    thresholdDb: -18,
    ratio: 3.5,
    attackMs: 12,
    releaseMs: 150,
    gateEnabled: false,
    gateThresholdDb: -42,
    limiterEnabled: true,
    limiterCeilingDb: -1.0,
  };
  const fx = clip.fairlightFx ?? {
    dialogueLeveler: false,
    voiceIsolation: false,
    noiseReduction: 0,
    reverbMix: 0,
  };

  const patchEq = (p: Partial<typeof eq>) => onUpdate({ eq: { ...eq, ...p } });
  const patchDyn = (p: Partial<typeof dyn>) => onUpdate({ dynamics: { ...dyn, ...p } });
  const patchFx = (p: Partial<typeof fx>) => onUpdate({ fairlightFx: { ...fx, ...p } });

  const applyVoiceCleanupChain = () => {
    onUpdate({
      eq: { enabled: true, hpfEnabled: true, hpfHz: 85, lowMidDb: -3, presenceDb: 3, highShelfDb: -1.5 },
      dynamics: {
        compEnabled: true,
        thresholdDb: -18,
        ratio: 3.5,
        attackMs: 10,
        releaseMs: 140,
        gateEnabled: true,
        gateThresholdDb: -44,
        limiterEnabled: true,
        limiterCeilingDb: -1.0,
      },
      fairlightFx: { dialogueLeveler: true, voiceIsolation: true, noiseReduction: 35, reverbMix: 8 },
    });
  };

  // SVG frequency response visualization
  const yDb = (db: number) => 50 - (db / 14) * 38;
  const hpfStartY = eq.hpfEnabled ? 92 : 50;
  const eqCurve = `M 0 ${hpfStartY} Q 14 50, 26 50 T 46 ${yDb(eq.lowMidDb)} T 72 ${yDb(eq.presenceDb)} T 100 ${yDb(eq.highShelfDb)}`;

  return (
    <aside
      style={{ width: `${width}px` }}
      className="shrink-0 bg-[#101622] flex flex-col overflow-hidden text-[10px] min-w-[260px]"
    >
      <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between gap-2">
        <span className="font-semibold text-zinc-200 truncate">Channel DSP — {clip.name}</span>
        <button
          onClick={applyVoiceCleanupChain}
          className="btn-studio btn-ai btn-pill px-2 py-0.5 text-[9px] shrink-0"
          title="Apply Pro Broadcast Voice Cleanup Chain (HPF 85Hz + EQ + 3.5:1 Comp + Gate + -1dBTP Limiter)"
        >
          <Sparkles className="w-2.5 h-2.5" /> Voice Chain
        </button>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
        {/* Track Format, Bus Assign & Crossfades */}
        <div className="rounded border border-[#223052] bg-[#0F141F] p-2.5 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-0.5">
              <span className="text-zinc-400">Track Format</span>
              <select
                value={clip.channels ?? 'Stereo'}
                onChange={(e) => onUpdate({ channels: e.target.value as AudioClipItem['channels'] })}
                className="w-full studio-input rounded px-1.5 py-1 text-zinc-100"
              >
                <option value="Mono">Mono (1.0)</option>
                <option value="Stereo">Stereo (2.0)</option>
                <option value="5.1">Surround (5.1)</option>
                <option value="7.1">Surround (7.1)</option>
              </select>
            </label>
            <label className="space-y-0.5">
              <span className="text-zinc-400">Bus Assign</span>
              <select
                value={clip.bus ?? 'Bus 1 (Main)'}
                onChange={(e) => onUpdate({ bus: e.target.value as AudioClipItem['bus'] })}
                className="w-full studio-input rounded px-1.5 py-1 text-zinc-100"
              >
                <option value="Bus 1 (Main)">Bus 1 (Main)</option>
                <option value="Sub 1 (VO)">Sub 1 (VO)</option>
                <option value="Sub 2 (Music)">Sub 2 (Music)</option>
              </select>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2 pt-1 border-t border-[#1E273C]">
            <label className="space-y-0.5">
              <div className="flex justify-between text-zinc-400">
                <span>Fade In</span><span className="font-mono text-zinc-200">{(clip.fadeInSec ?? 0).toFixed(1)}s</span>
              </div>
              <input type="range" min={0} max={3} step={0.1} value={clip.fadeInSec ?? 0} onChange={(e) => onUpdate({ fadeInSec: Number(e.target.value) })} className="w-full" />
            </label>
            <label className="space-y-0.5">
              <div className="flex justify-between text-zinc-400">
                <span>Fade Out</span><span className="font-mono text-zinc-200">{(clip.fadeOutSec ?? 0).toFixed(1)}s</span>
              </div>
              <input type="range" min={0} max={3} step={0.1} value={clip.fadeOutSec ?? 0} onChange={(e) => onUpdate({ fadeOutSec: Number(e.target.value) })} className="w-full" />
            </label>
          </div>
        </div>

        {/* 1. FAIRLIGHT PARAMETRIC EQ (HPF 70–100Hz, Low-Mid 250–400Hz, Presence 2–5kHz, High Shelf) */}
        <div className="rounded border border-[#223052] bg-[#0F141F] overflow-hidden">
          <div className="px-2.5 py-1.5 bg-[#171E2F] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ResolveToggle checked={eq.enabled} onChange={(enabled) => patchEq({ enabled })} />
              <span className="font-semibold text-zinc-200">Fairlight EQ</span>
            </div>
            <button
              onClick={() => patchEq({ hpfEnabled: false, hpfHz: 85, lowMidDb: 0, presenceDb: 0, highShelfDb: 0 })}
              className="text-zinc-500 hover:text-white cursor-pointer"
              title="Flatten EQ"
            >
              <RotateCcw className="w-3 h-3" />
            </button>
          </div>
          <div className="p-2.5 space-y-2">
            <div className="h-16 bg-[#090C12] border border-[#1B2544] rounded p-1 flex flex-col">
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full flex-1">
                <line x1={0} y1={50} x2={100} y2={50} stroke="#212B43" strokeWidth="0.8" />
                <path d={eqCurve} fill="none" stroke={eq.enabled ? '#22D3EE' : '#52525B'} strokeWidth="2.4" />
              </svg>
              <div className="flex justify-between text-[7px] font-mono text-zinc-500">
                <span>HPF</span><span>300Hz</span><span>3.2kHz</span><span>High Shelf</span>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2">
              <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={eq.hpfEnabled} onChange={(e) => patchEq({ enabled: true, hpfEnabled: e.target.checked })} />
                <span>HPF Rumble Cut</span>
              </label>
              <span className="font-mono text-cyan-300">{eq.hpfHz} Hz</span>
            </div>
            {eq.hpfEnabled && (
              <input type="range" min={60} max={150} value={eq.hpfHz} onChange={(e) => patchEq({ hpfHz: Number(e.target.value) })} className="w-full" />
            )}

            <label className="block space-y-0.5">
              <div className="flex justify-between text-zinc-400">
                <span>Mud Cut (250–400Hz)</span><span className="font-mono text-zinc-200">{eq.lowMidDb > 0 ? `+${eq.lowMidDb}` : eq.lowMidDb} dB</span>
              </div>
              <input type="range" min={-12} max={12} step={0.5} value={eq.lowMidDb} onChange={(e) => patchEq({ enabled: true, lowMidDb: Number(e.target.value) })} className="w-full" />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-zinc-400">
                <span>Vocal Clarity (2–5kHz)</span><span className="font-mono text-zinc-200">{eq.presenceDb > 0 ? `+${eq.presenceDb}` : eq.presenceDb} dB</span>
              </div>
              <input type="range" min={-12} max={12} step={0.5} value={eq.presenceDb} onChange={(e) => patchEq({ enabled: true, presenceDb: Number(e.target.value) })} className="w-full" />
            </label>
            <label className="block space-y-0.5">
              <div className="flex justify-between text-zinc-400">
                <span>High Shelf / De-Ess</span><span className="font-mono text-zinc-200">{eq.highShelfDb > 0 ? `+${eq.highShelfDb}` : eq.highShelfDb} dB</span>
              </div>
              <input type="range" min={-12} max={12} step={0.5} value={eq.highShelfDb} onChange={(e) => patchEq({ enabled: true, highShelfDb: Number(e.target.value) })} className="w-full" />
            </label>
          </div>
        </div>

        {/* 2. DYNAMICS (Compressor, Gate/Expander, -1.0 dBTP Limiter) */}
        <div className="rounded border border-[#223052] bg-[#0F141F] overflow-hidden">
          <div className="px-2.5 py-1.5 bg-[#171E2F] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ResolveToggle checked={dyn.compEnabled} onChange={(compEnabled) => patchDyn({ compEnabled })} />
              <span className="font-semibold text-zinc-200">Dynamics (Comp / Gate / Limit)</span>
            </div>
          </div>
          <div className="p-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-0.5">
                <div className="flex justify-between text-zinc-400"><span>Thresh</span><span className="font-mono">{dyn.thresholdDb} dB</span></div>
                <input type="range" min={-40} max={0} value={dyn.thresholdDb} onChange={(e) => patchDyn({ compEnabled: true, thresholdDb: Number(e.target.value) })} className="w-full" />
              </label>
              <label className="space-y-0.5">
                <div className="flex justify-between text-zinc-400"><span>Ratio</span><span className="font-mono">{dyn.ratio.toFixed(1)}:1</span></div>
                <input type="range" min={1} max={12} step={0.5} value={dyn.ratio} onChange={(e) => patchDyn({ compEnabled: true, ratio: Number(e.target.value) })} className="w-full" />
              </label>
              <label className="space-y-0.5">
                <div className="flex justify-between text-zinc-400"><span>Attack</span><span className="font-mono">{dyn.attackMs}ms</span></div>
                <input type="range" min={1} max={100} value={dyn.attackMs} onChange={(e) => patchDyn({ compEnabled: true, attackMs: Number(e.target.value) })} className="w-full" />
              </label>
              <label className="space-y-0.5">
                <div className="flex justify-between text-zinc-400"><span>Release</span><span className="font-mono">{dyn.releaseMs}ms</span></div>
                <input type="range" min={20} max={500} step={10} value={dyn.releaseMs} onChange={(e) => patchDyn({ compEnabled: true, releaseMs: Number(e.target.value) })} className="w-full" />
              </label>
            </div>

            <div className="pt-1.5 border-t border-[#1E273C] flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={dyn.gateEnabled} onChange={(e) => patchDyn({ gateEnabled: e.target.checked })} />
                Expander / Noise Gate
              </label>
              <span className="font-mono text-zinc-400">{dyn.gateThresholdDb} dB</span>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-zinc-300 cursor-pointer">
                <input type="checkbox" checked={dyn.limiterEnabled} onChange={(e) => patchDyn({ limiterEnabled: e.target.checked })} />
                True Peak Limiter
              </label>
              <span className="font-mono text-emerald-400">{dyn.limiterCeilingDb.toFixed(1)} dBTP</span>
            </div>
          </div>
        </div>

        {/* 3. FAIRLIGHT FX (Dialogue Leveler, Voice Isolation, Noise Reduction, Reverb) */}
        <div className="rounded border border-[#223052] bg-[#0F141F] p-2.5 space-y-2">
          <div className="font-semibold text-zinc-200">Fairlight FX</div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-300">Dialogue Leveler</span>
            <ResolveToggle checked={fx.dialogueLeveler} onChange={(dialogueLeveler) => patchFx({ dialogueLeveler })} />
          </div>
          <div className="flex items-center justify-between">
            <span className="text-zinc-300">AI Voice Isolation</span>
            <ResolveToggle checked={fx.voiceIsolation} onChange={(voiceIsolation) => patchFx({ voiceIsolation })} />
          </div>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-zinc-400"><span>Noise Reduction</span><span className="font-mono text-zinc-200">{fx.noiseReduction}%</span></div>
            <input type="range" min={0} max={100} value={fx.noiseReduction} onChange={(e) => patchFx({ noiseReduction: Number(e.target.value) })} className="w-full" />
          </label>
          <label className="block space-y-0.5">
            <div className="flex justify-between text-zinc-400"><span>Room / Hall Reverb</span><span className="font-mono text-zinc-200">{fx.reverbMix}%</span></div>
            <input type="range" min={0} max={100} value={fx.reverbMix} onChange={(e) => patchFx({ reverbMix: Number(e.target.value) })} className="w-full" />
          </label>
        </div>
      </div>
    </aside>
  );
}
