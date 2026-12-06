import { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, RotateCcw, Trash2 } from 'lucide-react';
import {
  createEffectFromDefinition,
  RESOLVE_FX_CATALOG,
} from '../../data/resolveFxCatalog';
import type { ClipEffectItem, SceneAudioFxSettings, SceneItem } from '../../types/studio';
import { ResolveToggle } from './EditInspectorTitle';

/**
 * Exact DaVinci Resolve 21 Audio Inspector Tab (Screenshot 6):
 * Volume (dB), Pan, AI Voice Isolation, AI Dialogue Leveler, AI Music Remixer,
 * Pitch (Semi Tones + Cents), Speed Change, Interactive 4-Band SVG Equalizer (62Hz..16K).
 */
export function EditInspectorAudioTab({
  scene,
  onUpdateScene,
}: {
  scene: SceneItem;
  onUpdateScene: (patch: Partial<SceneItem>) => void;
}) {
  const afx: SceneAudioFxSettings = scene.audioFx ?? {};
  const eqBands = afx.eqBands ?? [0, 0, 0, 0];

  const patchAudio = (p: Partial<SceneAudioFxSettings>) =>
    onUpdateScene({ audioFx: { ...afx, ...p } });

  const setEqBand = (idx: number, val: number) => {
    const next: [number, number, number, number] = [...eqBands] as [number, number, number, number];
    next[idx] = val;
    patchAudio({ eqBands: next, eqEnabled: true });
  };

  // Build SVG EQ path across 4 frequency nodes (62Hz, 250Hz, 1K, 4K)
  const yFromDb = (db: number) => 50 - (db / 24) * 42;
  const eqPath = `M 0 ${yFromDb(eqBands[0])} Q 18 ${yFromDb(eqBands[0])}, 25 ${yFromDb(
    eqBands[0]
  )} T 50 ${yFromDb(eqBands[1])} T 75 ${yFromDb(eqBands[2])} T 100 ${yFromDb(eqBands[3])}`;

  return (
    <div className="space-y-2 text-[10px]">
      {/* Volume */}
      <div className="rounded border border-[#223052] bg-[#0A1124] overflow-hidden">
        <div className="px-2.5 py-1.5 bg-[#171E2F] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ResolveToggle
              checked={afx.volumeEnabled ?? true}
              onChange={(volumeEnabled) => patchAudio({ volumeEnabled })}
            />
            <span className="text-[11px] font-semibold text-zinc-200">Volume</span>
          </div>
          <button onClick={() => patchAudio({ volumeDb: 0 })} className="text-zinc-500 hover:text-white cursor-pointer">
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
        {(afx.volumeEnabled ?? true) && (
          <div className="p-2.5 flex items-center gap-2">
            <span className="text-zinc-400 w-11 text-right">Volume</span>
            <input
              type="range"
              min={-40}
              max={12}
              step={0.5}
              value={afx.volumeDb ?? 0}
              onChange={(e) => patchAudio({ volumeDb: Number(e.target.value) })}
              className="flex-1"
            />
            <span className="w-11 text-center font-mono bg-[#0D1019] border border-[#222C44] rounded py-0.5 text-zinc-100">
              {(afx.volumeDb ?? 0).toFixed(1)}
            </span>
          </div>
        )}
      </div>

      {/* Pan */}
      <div className="rounded border border-[#223052] bg-[#0A1124] overflow-hidden">
        <div className="px-2.5 py-1.5 bg-[#171E2F] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ResolveToggle
              checked={afx.panEnabled ?? true}
              onChange={(panEnabled) => patchAudio({ panEnabled })}
            />
            <span className="text-[11px] font-semibold text-zinc-200">Pan</span>
          </div>
          <button onClick={() => patchAudio({ pan: 0 })} className="text-zinc-500 hover:text-white cursor-pointer">
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
        {(afx.panEnabled ?? true) && (
          <div className="p-2.5 flex items-center gap-2">
            <span className="text-zinc-400 w-11 text-right">Pan</span>
            <input
              type="range"
              min={-100}
              max={100}
              value={afx.pan ?? 0}
              onChange={(e) => patchAudio({ pan: Number(e.target.value) })}
              className="flex-1"
            />
            <span className="w-11 text-center font-mono bg-[#0D1019] border border-[#222C44] rounded py-0.5 text-zinc-100">
              {(afx.pan ?? 0).toFixed(1)}
            </span>
          </div>
        )}
      </div>

      {/* AI Voice Isolation */}
      <div className="rounded border border-[#223052] bg-[#0A1124] overflow-hidden">
        <div className="px-2.5 py-1.5 bg-[#171E2F] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ResolveToggle
              checked={Boolean(afx.voiceIsolation)}
              onChange={(voiceIsolation) => patchAudio({ voiceIsolation, voiceIsolationAmt: afx.voiceIsolationAmt ?? 85 })}
            />
            <span className="text-[11px] font-semibold text-zinc-200">AI Voice Isolation</span>
          </div>
          <span className="text-[9px] font-mono text-cyan-300">
            {afx.voiceIsolation ? `${afx.voiceIsolationAmt ?? 85}%` : 'OFF'}
          </span>
        </div>
        {afx.voiceIsolation && (
          <div className="p-2.5 flex items-center gap-2">
            <span className="text-zinc-400 w-12 text-right">Amount</span>
            <input
              type="range"
              min={0}
              max={100}
              value={afx.voiceIsolationAmt ?? 85}
              onChange={(e) => patchAudio({ voiceIsolationAmt: Number(e.target.value) })}
              className="flex-1"
            />
          </div>
        )}
      </div>

      {/* AI Dialogue Leveler */}
      <div className="rounded border border-[#223052] bg-[#0A1124] px-2.5 py-1.5 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ResolveToggle
            checked={Boolean(afx.dialogueLeveler)}
            onChange={(dialogueLeveler) => patchAudio({ dialogueLeveler })}
          />
          <span className="text-[11px] font-semibold text-zinc-200">AI Dialogue Leveler</span>
        </div>
        <span className="text-[9px] font-mono text-zinc-400">{afx.dialogueLeveler ? '-14 LUFS' : 'OFF'}</span>
      </div>

      {/* AI Music Remixer */}
      <div className="rounded border border-[#223052] bg-[#0A1124] overflow-hidden">
        <div className="px-2.5 py-1.5 bg-[#171E2F] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ResolveToggle
              checked={Boolean(afx.musicRemixer)}
              onChange={(musicRemixer) => patchAudio({ musicRemixer })}
            />
            <span className="text-[11px] font-semibold text-zinc-200">AI Music Remixer</span>
          </div>
          <span className="text-[9px] font-mono text-amber-300">{afx.musicRemixer ? 'STEMS' : 'OFF'}</span>
        </div>
        {afx.musicRemixer && (
          <div className="p-2.5 grid grid-cols-2 gap-2">
            {(
              [
                ['remixVoice', 'Voice'],
                ['remixDrums', 'Drums'],
                ['remixBass', 'Bass'],
                ['remixOther', 'Other'],
              ] as const
            ).map(([k, lbl]) => (
              <label key={k} className="space-y-0.5">
                <div className="flex justify-between text-zinc-400">
                  <span>{lbl}</span>
                  <span className="font-mono text-zinc-200">{afx[k] ?? 100}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={afx[k] ?? 100}
                  onChange={(e) => patchAudio({ [k]: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
            ))}
          </div>
        )}
      </div>

      {/* Pitch (Semi Tones + Cents) */}
      <div className="rounded border border-[#223052] bg-[#0A1124] overflow-hidden">
        <div className="px-2.5 py-1.5 bg-[#171E2F] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ResolveToggle
              checked={afx.pitchEnabled ?? true}
              onChange={(pitchEnabled) => patchAudio({ pitchEnabled })}
            />
            <span className="text-[11px] font-semibold text-zinc-200">Pitch</span>
          </div>
          <button onClick={() => patchAudio({ semitones: 0, cents: 0 })} className="text-zinc-500 hover:text-white cursor-pointer">
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
        {(afx.pitchEnabled ?? true) && (
          <div className="p-2.5 space-y-2">
            <div className="flex items-center gap-2">
              <span className="text-zinc-400 w-16 text-right">Semi Tones</span>
              <input type="range" min={-12} max={12} value={afx.semitones ?? 0} onChange={(e) => patchAudio({ semitones: Number(e.target.value) })} className="flex-1" />
              <span className="w-9 text-center font-mono bg-[#0D1019] border border-[#222C44] rounded py-0.5 text-zinc-100">{afx.semitones ?? 0}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-zinc-400 w-16 text-right">Cents</span>
              <input type="range" min={-100} max={100} value={afx.cents ?? 0} onChange={(e) => patchAudio({ cents: Number(e.target.value) })} className="flex-1" />
              <span className="w-9 text-center font-mono bg-[#0D1019] border border-[#222C44] rounded py-0.5 text-zinc-100">{afx.cents ?? 0}</span>
            </div>
          </div>
        )}
      </div>

      {/* Equalizer with Interactive SVG Frequency Graph (Screenshot 6!) */}
      <div className="rounded border border-[#223052] bg-[#0A1124] overflow-hidden">
        <div className="px-2.5 py-1.5 bg-[#171E2F] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <ResolveToggle
              checked={Boolean(afx.eqEnabled)}
              onChange={(eqEnabled) => patchAudio({ eqEnabled })}
            />
            <span className="text-[11px] font-semibold text-zinc-200">Equalizer</span>
          </div>
          <button
            onClick={() => patchAudio({ eqBands: [0, 0, 0, 0] })}
            className="text-zinc-500 hover:text-white cursor-pointer"
            title="Flatten EQ"
          >
            <RotateCcw className="w-3 h-3" />
          </button>
        </div>
        <div className="p-2.5 space-y-2">
          <div className="h-24 bg-[#0D1019] border border-[#1F293F] rounded p-1.5 flex flex-col">
            <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="w-full flex-1">
              {[20, 50, 80].map((y) => (
                <line key={y} x1={0} y1={y} x2={100} y2={y} stroke="#1E273C" strokeWidth="0.7" />
              ))}
              {[25, 50, 75].map((x) => (
                <line key={x} x1={x} y1={0} x2={x} y2={100} stroke="#1E273C" strokeWidth="0.7" />
              ))}
              <path
                d={eqPath}
                fill="none"
                stroke={afx.eqEnabled ? '#F87171' : '#71717A'}
                strokeWidth="2.2"
              />
              {eqBands.map((db, i) => (
                <circle
                  key={i}
                  cx={(i + 1) * 20}
                  cy={yFromDb(db)}
                  r="2.4"
                  fill={afx.eqEnabled ? '#FCA5A5' : '#71717A'}
                />
              ))}
            </svg>
            <div className="flex justify-between text-[8px] font-mono text-zinc-500 pt-0.5">
              <span>62Hz</span><span>250Hz</span><span>1K</span><span>4K</span><span>16K</span>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5 text-[9px] text-center">
            {(['62Hz', '250Hz', '1K', '4K'] as const).map((lbl, idx) => (
              <label key={lbl} className="space-y-0.5">
                <div className="text-zinc-400">{lbl}</div>
                <input
                  type="range"
                  min={-24}
                  max={24}
                  value={eqBands[idx]}
                  onChange={(e) => setEqBand(idx, Number(e.target.value))}
                  className="w-full"
                />
                <div className="font-mono text-zinc-300">{eqBands[idx] > 0 ? `+${eqBands[idx]}` : eqBands[idx]}</div>
              </label>
            ))}
          </div>
        </div>
      </div>

      {/* Voiceover / SFX Cues */}
      <div className="rounded border border-[#223052] bg-[#0A1124] p-2.5 space-y-2">
        <label className="block space-y-1">
          <span className="text-zinc-400">Voiceover / Subtitle Line</span>
          <textarea
            rows={2}
            value={scene.voiceoverText}
            onChange={(e) => onUpdateScene({ voiceoverText: e.target.value })}
            className="w-full studio-input rounded p-1.5 text-zinc-100 resize-none"
          />
        </label>
        <label className="block space-y-1">
          <span className="text-zinc-400">SFX Cue</span>
          <input
            value={scene.sfxCues}
            onChange={(e) => onUpdateScene({ sfxCues: e.target.value })}
            className="w-full studio-input rounded px-2 py-1 text-zinc-100"
          />
        </label>
      </div>
    </div>
  );
}

/**
 * Exact DaVinci Resolve 21 Effects Inspector Tab (Screenshots 7, 8, 9):
 * Sub-tabs: `Fusion` | `Open FX` | `Audio`
 * Renders live parameter cards for every applied Resolve FX (including Repeat & Gaussian Blur!)
 */
export function EditInspectorEffectsTab({
  scene,
  onUpdateScene,
}: {
  scene: SceneItem;
  onUpdateScene: (patch: Partial<SceneItem>) => void;
}) {
  const [fxTab, setFxTab] = useState<'fusion' | 'openfx' | 'audio'>('openfx');
  const effects = scene.effects ?? [];
  const filtered = effects.filter((e) => e.category === fxTab);

  const updateFx = (id: string, patch: Partial<ClipEffectItem>) => {
    onUpdateScene({
      effects: effects.map((e) => (e.id === id ? { ...e, ...patch } : e)),
    });
  };

  const updateFxParam = (id: string, key: string, val: number | string | boolean) => {
    onUpdateScene({
      effects: effects.map((e) =>
        e.id === id ? { ...e, params: { ...e.params, [key]: val } } : e
      ),
    });
  };

  const deleteFx = (id: string) => {
    onUpdateScene({ effects: effects.filter((e) => e.id !== id) });
  };

  const moveFx = (id: string, dir: -1 | 1) => {
    const idx = effects.findIndex((e) => e.id === id);
    const target = idx + dir;
    if (idx < 0 || target < 0 || target >= effects.length) return;
    const copy = [...effects];
    const [item] = copy.splice(idx, 1);
    copy.splice(target, 0, item);
    onUpdateScene({ effects: copy });
  };

  const quickAddList = RESOLVE_FX_CATALOG.filter((d) => d.inspectorCategory === fxTab).slice(0, 6);

  return (
    <div className="space-y-2.5 text-[10px]">
      {/* Resolve 21 Segmented Sub-Tabs: Fusion | Open FX | Audio (Screenshots 7 & 9) */}
      <div className="grid grid-cols-3 rounded bg-[#0D1019] border border-[#222C45] p-0.5 text-[10px]">
        {(
          [
            ['fusion', 'Fusion'],
            ['openfx', 'Open FX'],
            ['audio', 'Audio'],
          ] as const
        ).map(([id, lbl]) => {
          const count = effects.filter((e) => e.category === id).length;
          return (
            <button
              key={id}
              onClick={() => setFxTab(id)}
              className={`py-1 rounded-xs cursor-pointer transition-colors ${
                fxTab === id ? 'bg-[#1E273C] text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {lbl} {count > 0 ? `(${count})` : ''}
            </button>
          );
        })}
      </div>

      {/* Applied Effect Cards */}
      {filtered.length === 0 ? (
        <div className="p-3 rounded border border-dashed border-[#25304A] bg-[#0F141F] text-center space-y-2">
          <div className="text-zinc-400">
            No {fxTab === 'fusion' ? 'Fusion' : fxTab === 'openfx' ? 'Open FX' : 'Audio FX'} on S{scene.order}
          </div>
          <div className="flex flex-wrap justify-center gap-1">
            {quickAddList.map((def) => (
              <button
                key={def.fxId}
                onClick={() =>
                  onUpdateScene({ effects: [...effects, createEffectFromDefinition(def)] })
                }
                className="btn-studio btn-secondary px-2 py-0.5 text-[9px]"
              >
                <Plus className="w-2.5 h-2.5 text-cyan-400" /> {def.name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        filtered.map((fx) => {
          const def = RESOLVE_FX_CATALOG.find((d) => d.fxId === fx.fxId);
          return (
            <div key={fx.id} className="rounded border border-[#223052] bg-[#0A1124] overflow-hidden">
              {/* Effect Card Header */}
              <div className="px-2.5 py-1.5 bg-[#171E2F] flex items-center justify-between gap-1">
                <div className="flex items-center gap-2 min-w-0">
                  <ResolveToggle
                    checked={fx.enabled}
                    onChange={(enabled) => updateFx(fx.id, { enabled })}
                  />
                  <span className={`text-[11px] font-semibold truncate ${fx.enabled ? 'text-[#FCA5A5]' : 'text-zinc-500'}`}>
                    {fx.name}
                  </span>
                </div>
                <div className="flex items-center gap-1 shrink-0 text-zinc-500">
                  <button onClick={() => moveFx(fx.id, -1)} className="hover:text-white cursor-pointer" title="Move Up">
                    <ArrowUp className="w-3 h-3" />
                  </button>
                  <button onClick={() => moveFx(fx.id, 1)} className="hover:text-white cursor-pointer" title="Move Down">
                    <ArrowDown className="w-3 h-3" />
                  </button>
                  {def && (
                    <button
                      onClick={() => updateFx(fx.id, { params: { ...def.defaultParams } })}
                      className="hover:text-white cursor-pointer"
                      title="Reset Parameters"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  )}
                  <button onClick={() => deleteFx(fx.id)} className="hover:text-rose-400 cursor-pointer" title="Remove Effect">
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>

              {/* Specialized Repeat UI matching Screenshots 7 & 8 */}
              {fx.fxId === 'fusion-repeat' ? (
                <div className="p-2.5 space-y-2.5">
                  <div className="text-[10px] font-semibold text-zinc-300">Source Shape</div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      onClick={() => updateFxParam(fx.id, 'cornerRadius', 0)}
                      className="btn-studio btn-secondary btn-pill py-1 text-[10px]"
                    >
                      Square
                    </button>
                    <button
                      onClick={() => updateFxParam(fx.id, 'cornerRadius', 0.5)}
                      className="btn-studio btn-secondary btn-pill py-1 text-[10px]"
                    >
                      Circle
                    </button>
                  </div>

                  <div className="text-[10px] font-semibold text-zinc-300 pt-1 border-t border-[#1D263C]">
                    Duplicates
                  </div>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-zinc-400">
                      <span>Copies</span>
                      <span className="font-mono text-zinc-200">{Number(fx.params.copies ?? 4).toFixed(1)}</span>
                    </div>
                    <input type="range" min={1} max={8} step={1} value={Number(fx.params.copies ?? 4)} onChange={(e) => updateFxParam(fx.id, 'copies', Number(e.target.value))} className="w-full" />
                  </label>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button onClick={() => updateFxParam(fx.id, 'yPosition', -0.14)} className="btn-studio btn-secondary btn-pill py-0.5 text-[9px]">Up</button>
                    <button onClick={() => updateFxParam(fx.id, 'yPosition', 0.14)} className="btn-studio btn-secondary btn-pill py-0.5 text-[9px]">Down</button>
                    <button onClick={() => updateFxParam(fx.id, 'xPosition', -0.16)} className="btn-studio btn-secondary btn-pill py-0.5 text-[9px]">Left</button>
                    <button onClick={() => updateFxParam(fx.id, 'xPosition', 0.16)} className="btn-studio btn-secondary btn-pill py-0.5 text-[9px]">Right</button>
                  </div>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-zinc-400">
                      <span>Size</span><span className="font-mono text-zinc-200">{Number(fx.params.size ?? 0.92).toFixed(2)}</span>
                    </div>
                    <input type="range" min={0.4} max={1.3} step={0.02} value={Number(fx.params.size ?? 0.92)} onChange={(e) => updateFxParam(fx.id, 'size', Number(e.target.value))} className="w-full" />
                  </label>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-zinc-400">
                      <span>Angle</span><span className="font-mono text-zinc-200">{Number(fx.params.dupAngle ?? 0).toFixed(1)}°</span>
                    </div>
                    <input type="range" min={-45} max={45} step={1} value={Number(fx.params.dupAngle ?? 0)} onChange={(e) => updateFxParam(fx.id, 'dupAngle', Number(e.target.value))} className="w-full" />
                  </label>
                  <label className="block space-y-0.5">
                    <div className="flex justify-between text-zinc-400">
                      <span>Blend</span><span className="font-mono text-zinc-200">{Number(fx.params.blend ?? 0.85).toFixed(2)}</span>
                    </div>
                    <input type="range" min={0} max={1} step={0.05} value={Number(fx.params.blend ?? 0.85)} onChange={(e) => updateFxParam(fx.id, 'blend', Number(e.target.value))} className="w-full" />
                  </label>
                </div>
              ) : (
                /* Generic Live Resolve FX Parameter Sliders & Checkboxes (e.g. Gaussian Blur Screenshot 9!) */
                <div className="p-2.5 space-y-2">
                  {Object.entries(fx.params).map(([key, val]) => {
                    const label = key
                      .replace(/([A-Z])/g, ' $1')
                      .replace(/^./, (c) => c.toUpperCase());

                    if (typeof val === 'boolean') {
                      return (
                        <label key={key} className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={val}
                            onChange={(e) => updateFxParam(fx.id, key, e.target.checked)}
                          />
                          <span>{label}</span>
                        </label>
                      );
                    }
                    if (typeof val === 'number') {
                      const isAngle = key.toLowerCase().includes('angle');
                      const isBig = Math.abs(val) > 5 || key.toLowerCase().includes('freq') || key.toLowerCase().includes('ms') || key.toLowerCase().includes('offset') || key.toLowerCase().includes('blur');
                      const min = isAngle ? -180 : key.toLowerCase().includes('db') ? -40 : key.toLowerCase().includes('offset') ? -40 : 0;
                      const max = isAngle ? 360 : key.toLowerCase().includes('hz') ? 12000 : key.toLowerCase().includes('ms') ? 1000 : isBig ? 60 : 1;
                      const step = max <= 2 ? 0.02 : 1;
                      return (
                        <label key={key} className="block space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>{label}</span>
                            <span className="font-mono text-zinc-200">
                              {max <= 2 ? val.toFixed(3) : val}
                            </span>
                          </div>
                          <input
                            type="range"
                            min={min}
                            max={max}
                            step={step}
                            value={val}
                            onChange={(e) => updateFxParam(fx.id, key, Number(e.target.value))}
                            className="w-full"
                          />
                        </label>
                      );
                    }
                    return null;
                  })}
                </div>
              )}
            </div>
          );
        })
      )}
    </div>
  );
}
