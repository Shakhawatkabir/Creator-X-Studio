import { useState } from 'react';
import { MoreHorizontal, Plus, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { AudioClipItem, TrackId } from '../../types/studio';

const TRACK_ACCENTS = [
  'text-emerald-400',
  'text-amber-400',
  'text-cyan-400',
  'text-violet-400',
  'text-rose-400',
  'text-sky-400',
];

function getAudioTrackIdx(c: AudioClipItem): number {
  return c.trackIndex ?? (c.type === 'voiceover' ? 1 : c.type === 'music' ? 2 : 3);
}

function getDefaultAudioType(idx: number): 'voiceover' | 'music' | 'sfx' {
  if (idx === 1) return 'voiceover';
  if (idx === 2) return 'music';
  return 'sfx';
}

function volumeToDbLabel(vol: number, muted: boolean): string {
  if (muted || vol <= 0) return '-∞';
  const db = (vol - 85) * 0.4;
  return db > 0 ? `+${db.toFixed(1)}` : db.toFixed(1);
}

export function EditMixerPanel({
  width,
  height,
  monitorVol,
  dimAudio,
  isPlaying = false,
  onChangeMonitorVol,
  onToggleDim,
  onInspectTrackAudio,
  onClose,
}: {
  width?: number;
  height: number;
  monitorVol: number;
  dimAudio: boolean;
  isPlaying?: boolean;
  onChangeMonitorVol: (v: number) => void;
  onToggleDim?: () => void;
  onInspectTrackAudio?: (trackType: 'voiceover' | 'music' | 'sfx', tab: 'audio' | 'effects') => void;
  onClose: () => void;
}) {
  const { project, updateAudioClip, updateTrackState, addAudioTrack } = useStudioStore();
  const [menuOpen, setMenuOpen] = useState(false);
  const [trackPan, setTrackPan] = useState<Record<string, number>>({});

  const audioTrackCount = Math.max(3, project.audioTrackCount ?? 3);
  const dynamicAudioTracks = Array.from({ length: audioTrackCount }, (_, i) => {
    const idx = i + 1;
    const id = `A${idx}` as TrackId;
    return {
      id,
      idx,
      shortName: id,
      trackTitle: `Audio ${idx}`,
      type: getDefaultAudioType(idx),
      accentCls: TRACK_ACCENTS[i % TRACK_ACCENTS.length],
    };
  });

  const handleResetAllFaders = () => {
    project.audioClips.forEach((c) => updateAudioClip(c.id, { volume: 85, muted: false, solo: false }));
    dynamicAudioTracks.forEach((t) => updateTrackState(t.id, { muted: false, solo: false }));
    setTrackPan({});
    onChangeMonitorVol(85);
    setMenuOpen(false);
  };

  const resolvedWidth = width ?? Math.min(560, Math.max(240, (audioTrackCount + 1) * 76));

  return (
    <aside
      style={{ width: `${resolvedWidth}px`, height: `${height}px` }}
      className="shrink-0 bg-[#1C1C1C] border-l border-[#292929] flex flex-col overflow-hidden text-[10px] select-none relative"
    >
      {/* Resolve 21 Mixer Header */}
      <div className="resolve-panel-header px-2.5 py-1 flex items-center justify-between text-[10px] border-b border-[#292929]">
        <span className="font-semibold text-zinc-200 tracking-wide">
          Mixer <span className="text-zinc-500 font-mono">({audioTrackCount} Trk)</span>
        </span>
        <div className="flex items-center gap-1">
          <button
            onClick={addAudioTrack}
            className="btn-studio btn-ghost p-0.5 text-emerald-400 hover:text-emerald-300"
            title="Add Audio Track (syncs with Timeline & Mixer)"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="btn-studio btn-ghost p-0.5 text-zinc-400 hover:text-white"
            title="Mixer Options (Reset Faders / Clear Solos)"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
          <button onClick={onClose} className="btn-studio btn-ghost p-0.5" title="Hide Mixer (Shift+5)">
            <X className="w-3 h-3" />
          </button>
        </div>
      </div>

      {menuOpen && (
        <div className="absolute top-7 right-2 z-50 w-44 rounded resolve-menu-dropdown p-1.5 space-y-1 text-[10px] shadow-2xl">
          <button
            onClick={handleResetAllFaders}
            className="w-full text-left px-2 py-1 rounded hover:bg-[#323232] text-zinc-200 flex items-center gap-1.5 cursor-pointer"
          >
            <RotateCcw className="w-3 h-3 text-cyan-400" /> Reset All Faders (0.0 dB)
          </button>
          <button
            onClick={() => {
              dynamicAudioTracks.forEach((t) => updateTrackState(t.id, { muted: false }));
              setMenuOpen(false);
            }}
            className="w-full text-left px-2 py-1 rounded hover:bg-[#323232] text-zinc-200 cursor-pointer"
          >
            Unmute All Tracks
          </button>
          <button
            onClick={() => {
              dynamicAudioTracks.forEach((t) => updateTrackState(t.id, { solo: false }));
              setMenuOpen(false);
            }}
            className="w-full text-left px-2 py-1 rounded hover:bg-[#323232] text-zinc-200 cursor-pointer"
          >
            Clear All Solos
          </button>
        </div>
      )}

      {/* Channel Strips + Bus 1 Master */}
      <div className="flex-1 p-1.5 flex gap-1 overflow-x-auto bg-[#171717]">
        {dynamicAudioTracks.map((tr) => {
          const clips = project.audioClips.filter((c) => getAudioTrackIdx(c) === tr.idx);
          const avgVol = clips.length
            ? Math.round(clips.reduce((a, c) => a + c.volume, 0) / clips.length)
            : 80;
          const st = project.trackStates?.[tr.id] ?? { locked: false, visible: true, muted: false, solo: false };
          const hasEq = clips.some((c) => c.eq?.enabled);
          const hasDyn = clips.some((c) => c.dynamics?.compEnabled || c.dynamics?.limiterEnabled);
          const hasFx = clips.some((c) => c.fairlightFx?.dialogueLeveler || c.fairlightFx?.voiceIsolation);
          const pan = trackPan[tr.id] ?? 0;
          const meterHeightPct = st.muted ? 2 : isPlaying ? Math.min(96, avgVol * 0.94) : Math.round(avgVol * 0.35);

          return (
            <div
              key={tr.id}
              className="flex-1 min-w-[64px] bg-[#1C1C1C] border border-[#292929] rounded-xs flex flex-col justify-between p-1"
            >
              {/* Top: Track Name + Clickable FX | DY | EQ Status Badges */}
              <div className="text-center space-y-1">
                <div className={`font-mono font-bold text-[10px] border-b border-[#292929] pb-0.5 ${tr.accentCls}`}>
                  {tr.shortName}
                </div>
                <div className="flex justify-center gap-0.5 text-[7px] font-mono">
                  <button
                    onClick={() => onInspectTrackAudio?.(tr.type, 'audio')}
                    title="Inspect Voice Isolation / Fairlight FX"
                    className={`px-1 rounded-xs border cursor-pointer ${
                      hasFx
                        ? 'border-amber-400/50 bg-amber-400/15 text-amber-300'
                        : 'border-transparent bg-[#171717] text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    FX
                  </button>
                  <button
                    onClick={() => {
                      if (clips[0]) {
                        updateAudioClip(clips[0].id, {
                          dynamics: {
                            compEnabled: !hasDyn,
                            thresholdDb: -18,
                            ratio: 3,
                            attackMs: 10,
                            releaseMs: 120,
                            gateEnabled: false,
                            gateThresholdDb: -40,
                            limiterEnabled: true,
                            limiterCeilingDb: -1,
                            ...(clips[0].dynamics ?? {}),
                          },
                        });
                      }
                      onInspectTrackAudio?.(tr.type, 'audio');
                    }}
                    title="Toggle Dynamics Compressor / Limiter"
                    className={`px-1 rounded-xs border cursor-pointer ${
                      hasDyn
                        ? 'border-emerald-400/50 bg-emerald-400/15 text-emerald-300'
                        : 'border-transparent bg-[#171717] text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    DY
                  </button>
                  <button
                    onClick={() => {
                      if (clips[0]) {
                        updateAudioClip(clips[0].id, {
                          eq: {
                            enabled: !hasEq,
                            hpfEnabled: true,
                            hpfHz: 90,
                            lowMidDb: -2,
                            presenceDb: 3,
                            highShelfDb: 1.5,
                            ...(clips[0].eq ?? {}),
                          },
                        });
                      }
                      onInspectTrackAudio?.(tr.type, 'audio');
                    }}
                    title="Toggle Parametric EQ"
                    className={`px-1 rounded-xs border cursor-pointer ${
                      hasEq
                        ? 'border-cyan-400/50 bg-cyan-400/15 text-cyan-300'
                        : 'border-transparent bg-[#171717] text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    EQ
                  </button>
                </div>

                {/* Mini 2D Panner Square (Click to pan L/C/R, Double-click to Center) */}
                <div
                  onClick={(e) => {
                    const rect = e.currentTarget.getBoundingClientRect();
                    const rel = ((e.clientX - rect.left) / rect.width) * 2 - 1;
                    setTrackPan((p) => ({ ...p, [tr.id]: Math.round(rel * 100) }));
                  }}
                  onDoubleClick={() => setTrackPan((p) => ({ ...p, [tr.id]: 0 }))}
                  title={`Pan: ${pan === 0 ? 'Center' : pan < 0 ? `${Math.abs(pan)}L` : `${pan}R`} (Click to Pan, Double-Click Center)`}
                  className="mx-auto w-12 h-6 rounded-xs bg-[#171717] border border-[#222222] relative cursor-ew-resize overflow-hidden"
                >
                  <div className="absolute inset-y-0 left-1/2 w-px bg-[#222222]" />
                  <div className="absolute inset-x-0 top-1/2 h-px bg-[#222222]" />
                  <span
                    style={{ left: `${50 + pan * 0.42}%` }}
                    className="w-1.5 h-1.5 rounded-full bg-cyan-400 absolute top-1/2 -translate-x-1/2 -translate-y-1/2 shadow"
                  />
                </div>

                <div className="text-[8px] text-amber-300/90 truncate">{tr.trackTitle}</div>

                {/* Solo / Mute */}
                <div className="flex gap-0.5">
                  <button
                    onClick={() => updateTrackState(tr.id, { solo: !st.solo })}
                    className={`flex-1 py-0.5 rounded-xs font-bold text-[8px] cursor-pointer border ${
                      st.solo
                        ? 'bg-amber-400 border-amber-300 text-zinc-950'
                        : 'bg-[#171717] border-[#292929] text-zinc-400 hover:text-white'
                    }`}
                    title={`Solo ${tr.id}`}
                  >
                    S
                  </button>
                  <button
                    onClick={() => updateTrackState(tr.id, { muted: !st.muted })}
                    className={`flex-1 py-0.5 rounded-xs font-bold text-[8px] cursor-pointer border ${
                      st.muted
                        ? 'bg-[#F87171] border-[#FCA5A5] text-white'
                        : 'bg-[#171717] border-[#292929] text-zinc-400 hover:text-white'
                    }`}
                    title={`Mute ${tr.id}`}
                  >
                    M
                  </button>
                </div>
              </div>

              {/* Calibrated dB Value */}
              <div className="text-center font-mono text-[8px] text-zinc-300 bg-[#171717] border border-[#292929] py-0.5 rounded-xs my-1">
                {volumeToDbLabel(avgVol, st.muted)}
              </div>

              {/* Meter Bar + Vertical Fader */}
              <div className="flex-1 flex items-center justify-center gap-1.5 min-h-0 px-0.5">
                <div className="flex flex-col justify-between h-full max-h-24 text-[6px] font-mono text-zinc-600 select-none">
                  <span>0</span>
                  <span>-10</span>
                  <span>-25</span>
                  <span>-50</span>
                </div>
                <div className="w-2 h-full max-h-24 bg-[#121212] border border-[#292929] rounded-xs overflow-hidden flex flex-col justify-end">
                  <div
                    style={{ height: `${meterHeightPct}%` }}
                    className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-100"
                  />
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={avgVol}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    clips.forEach((c) => updateAudioClip(c.id, { volume: v }));
                  }}
                  title={`Track ${tr.id} Fader (${avgVol}%)`}
                  className="h-full max-h-24 accent-zinc-300 cursor-ns-resize"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                />
              </div>
            </div>
          );
        })}

        {/* Bus 1 Master Strip */}
        <div className="w-[66px] shrink-0 bg-[#171717] border border-[#F87171]/50 rounded-xs flex flex-col justify-between p-1">
          <div className="text-center space-y-1">
            <div className="font-mono font-bold text-[10px] text-[#FCA5A5] border-b border-[#3A242B] pb-0.5">
              Bus 1
            </div>
            <div className="flex justify-center gap-0.5 text-[7px] font-mono">
              <button
                onClick={() => onInspectTrackAudio?.('voiceover', 'audio')}
                className="px-1 rounded-xs bg-emerald-500/15 hover:bg-emerald-500/30 text-emerald-300 cursor-pointer"
                title="Inspect Bus 1 Master Dynamics"
              >
                DY
              </button>
              <button
                onClick={() => onInspectTrackAudio?.('voiceover', 'effects')}
                className="px-1 rounded-xs bg-cyan-500/15 hover:bg-cyan-500/30 text-cyan-300 cursor-pointer"
                title="Inspect Bus 1 Master EQ / FX"
              >
                EQ
              </button>
            </div>
            <div className="mx-auto w-12 h-6 rounded-xs bg-[#171717] border border-[#3A242B] relative flex items-center justify-center">
              <span className="text-[7px] font-mono text-rose-200/75">MAIN</span>
            </div>
            <div className="text-[8px] text-rose-200/80">Bus 1</div>
            <button
              onClick={() => onToggleDim?.()}
              className={`w-full py-0.5 rounded-xs font-bold text-[8px] border flex items-center justify-center gap-1 cursor-pointer ${
                dimAudio
                  ? 'bg-amber-400 border-amber-300 text-zinc-950'
                  : 'bg-[#171717] border-[#3A242B] text-zinc-300 hover:text-white'
              }`}
              title="DIM Master Monitor (-15 dB)"
            >
              {dimAudio ? <VolumeX className="w-2.5 h-2.5" /> : <Volume2 className="w-2.5 h-2.5 text-emerald-400" />}
              <span>{dimAudio ? 'DIM' : 'MON'}</span>
            </button>
          </div>

          <div className="text-center font-mono text-[8px] text-rose-200 bg-[#171717] border border-[#3A242B] py-0.5 rounded-xs my-1">
            {dimAudio ? 'DIM' : volumeToDbLabel(monitorVol, false)}
          </div>

          <div className="flex-1 flex items-center justify-center gap-1.5 min-h-0 px-0.5">
            <div className="w-2 h-full max-h-24 bg-[#121212] border border-[#3A242B] rounded-xs overflow-hidden flex flex-col justify-end">
              <div
                style={{
                  height: `${dimAudio ? 15 : isPlaying ? Math.min(96, monitorVol * 0.94) : Math.round(monitorVol * 0.4)}%`,
                }}
                className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-100"
              />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={monitorVol}
              onChange={(e) => onChangeMonitorVol(Number(e.target.value))}
              title={`Master Bus 1 Level (${monitorVol}%)`}
              className="h-full max-h-24 accent-[#F87171] cursor-ns-resize"
              style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
            />
          </div>
        </div>
      </div>
    </aside>
  );
}
