import { useState } from 'react';
import { MoreHorizontal, Plus, RotateCcw, Volume2, VolumeX, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { AudioPanModal, DEFAULT_TRACK_PAN, type TrackPanSettings } from './AudioPanModal';
import type { AudioClipItem, TrackId } from '../../types/studio';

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
  const [selectedTrackId, setSelectedTrackId] = useState<string>('A1');
  const [trackPans, setTrackPans] = useState<Record<string, TrackPanSettings>>({});
  const [panModalTrackId, setPanModalTrackId] = useState<string | null>(null);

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
    };
  });

  const handleResetAllFaders = () => {
    project.audioClips.forEach((c) => updateAudioClip(c.id, { volume: 85, muted: false, solo: false }));
    dynamicAudioTracks.forEach((t) => updateTrackState(t.id, { muted: false, solo: false }));
    setTrackPans({});
    onChangeMonitorVol(85);
    setMenuOpen(false);
  };

  const resolvedWidth = width ?? Math.min(560, Math.max(240, (audioTrackCount + 1) * 76));
  const panModalTrack = dynamicAudioTracks.find((t) => t.id === panModalTrackId) ?? null;

  return (
    <aside
      style={{ width: `${resolvedWidth}px`, height: `${height}px` }}
      className="shrink-0 bg-[#1B1C20] border-l border-[#2C2D33] flex flex-col overflow-hidden text-[10px] select-none relative"
    >
      {/* Resolve Fairlight Mixer Header */}
      <div className="h-7 px-2.5 bg-[#1B1C20] border-b border-[#2C2D33] flex items-center justify-between text-[11px] shrink-0">
        <span className="font-semibold text-zinc-200 tracking-wide">Mixer</span>
        <div className="flex items-center gap-1">
          <button
            onClick={addAudioTrack}
            className="p-0.5 text-zinc-400 hover:text-emerald-300 cursor-pointer"
            title="Add Audio Track (syncs with Timeline & Mixer)"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setMenuOpen((v) => !v)}
            className="p-0.5 text-zinc-400 hover:text-white cursor-pointer"
            title="Mixer Options (Reset Faders / Clear Solos)"
          >
            <MoreHorizontal className="w-3.5 h-3.5" />
          </button>
          <button onClick={onClose} className="p-0.5 text-zinc-400 hover:text-white cursor-pointer" title="Hide Mixer (Shift+5)">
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

      {/* Channel Strips (A1..An) + Bus1 Master */}
      <div className="flex-1 flex divide-x divide-[#111216] overflow-x-auto bg-[#1D1E23]">
        {dynamicAudioTracks.map((tr) => {
          const clips = project.audioClips.filter((c) => getAudioTrackIdx(c) === tr.idx);
          const avgVol = clips.length
            ? Math.round(clips.reduce((a, c) => a + c.volume, 0) / clips.length)
            : 80;
          const st = project.trackStates?.[tr.id] ?? { locked: false, visible: true, muted: false, solo: false };
          const hasEq = clips.some((c) => c.eq?.enabled) || tr.idx <= 3;
          const hasDyn = clips.some((c) => c.dynamics?.compEnabled || c.dynamics?.limiterEnabled);
          const hasFx = clips.some((c) => c.fairlightFx?.dialogueLeveler || c.fairlightFx?.voiceIsolation);
          const pan = trackPans[tr.id] ?? DEFAULT_TRACK_PAN;
          const isSelected = selectedTrackId === tr.id;
          const meterHeightPct = st.muted ? 2 : isPlaying ? Math.min(96, avgVol * 0.94) : Math.round(avgVol * 0.35);

          return (
            <div
              key={tr.id}
              onClick={() => setSelectedTrackId(tr.id)}
              className="flex-1 min-w-[66px] bg-[#1E1F24] flex flex-col justify-between pb-1.5"
            >
              {/* Top Green Accent Bar + Track ID */}
              <div className="border-t-2 border-[#4CA66B] bg-[#1A1B20] border-b border-[#111216] py-0.5 text-center text-[10px] font-medium text-zinc-200">
                {tr.shortName}
              </div>

              {/* FX | DY | EQ Pills */}
              <div className="px-1 py-1 border-b border-white/[0.06] flex justify-center gap-0.5 text-[8.5px] font-bold tracking-tight">
                <button
                  onClick={() => onInspectTrackAudio?.(tr.type, 'audio')}
                  title="Inspect Fairlight FX / Voice Isolation"
                  className={`px-1 py-0.5 rounded-[2px] cursor-pointer ${
                    hasFx ? 'bg-amber-500/20 text-amber-300' : 'text-zinc-500 hover:text-zinc-200'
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
                  title="Toggle Dynamics Compressor"
                  className={`px-1 py-0.5 rounded-[2px] cursor-pointer ${
                    hasDyn ? 'bg-emerald-500/20 text-emerald-300' : 'text-zinc-500 hover:text-zinc-200'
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
                  className={`px-1 py-0.5 rounded-[2px] cursor-pointer ${
                    hasEq ? 'bg-[#123842] text-[#38BDF8]' : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                >
                  EQ
                </button>
              </div>

              {/* Interactive Mini 2D Spatial Pan Pad (Click to open Audio Pan Popup) */}
              <div className="py-1.5 px-1 border-b border-white/[0.06] flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedTrackId(tr.id);
                    setPanModalTrackId(tr.id);
                  }}
                  title={`Open Audio Pan Popup for ${tr.trackTitle}`}
                  className="w-[46px] h-[46px] bg-[#1A1B20] border border-white/15 relative cursor-pointer overflow-hidden hover:border-cyan-400/55 transition-colors"
                  style={{
                    backgroundImage:
                      'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
                    backgroundSize: '25% 25%',
                  }}
                >
                  <div className="absolute inset-y-0 left-1/2 w-px bg-white/15" />
                  <div className="absolute inset-x-0 top-1/2 h-px bg-white/15" />
                  <div className="absolute inset-[25%] border border-white/10" />
                  <span className="w-1 h-1 rounded-full bg-[#84CC16] absolute top-[3px] left-[3px]" />
                  <span className="w-1 h-1 rounded-full bg-[#84CC16] absolute top-[3px] right-[3px]" />
                  <span
                    style={{
                      left: `${50 + (pan.leftRight / 100) * 44}%`,
                      top: `${50 - (pan.frontBack / 100) * 44}%`,
                    }}
                    className={`w-1.5 h-1.5 rounded-xs -translate-x-1/2 -translate-y-1/2 absolute ${
                      pan.enabled ? 'bg-[#38BDF8]' : 'bg-zinc-500'
                    }`}
                  />
                </button>
              </div>

              {/* Track Name + Solo / Mute */}
              <div className="py-1.5 px-1 border-b border-white/[0.06] space-y-1.5 text-center">
                <div
                  className={`text-[10px] font-medium truncate ${
                    isSelected ? 'text-[#EAB308]' : 'text-zinc-200'
                  }`}
                >
                  {tr.trackTitle}
                </div>
                <div className="flex justify-center gap-1">
                  <button
                    onClick={() => updateTrackState(tr.id, { solo: !st.solo })}
                    className={`w-5 h-5 rounded-[4px] font-semibold text-[9px] cursor-pointer ${
                      st.solo ? 'bg-amber-400 text-zinc-950' : 'bg-[#2C2D33] text-zinc-300 hover:bg-[#383A42]'
                    }`}
                    title={`Solo ${tr.id}`}
                  >
                    S
                  </button>
                  <button
                    onClick={() => updateTrackState(tr.id, { muted: !st.muted })}
                    className={`w-5 h-5 rounded-[4px] font-semibold text-[9px] cursor-pointer ${
                      st.muted ? 'bg-[#EF4444] text-white' : 'bg-[#2C2D33] text-zinc-300 hover:bg-[#383A42]'
                    }`}
                    title={`Mute ${tr.id}`}
                  >
                    M
                  </button>
                </div>
              </div>

              {/* Calibrated dB Value + Vertical Resolve Fader + dB Scale + Stereo Meter */}
              <div className="px-1.5 pt-1 text-[9.5px] font-mono text-zinc-300">
                {volumeToDbLabel(avgVol, st.muted)}
              </div>
              <div className="flex-1 flex items-center justify-center gap-1 min-h-0 px-1 pt-1">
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
                  className="h-full max-h-24 w-3 accent-zinc-300 cursor-ns-resize"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                />
                <div className="flex flex-col justify-between h-full max-h-24 text-[7px] font-mono text-zinc-500 select-none leading-none">
                  <span>0</span>
                  <span>5</span>
                  <span>10</span>
                  <span>20</span>
                  <span>40</span>
                  <span>50</span>
                </div>
                <div className="flex gap-[1px] h-full max-h-24">
                  <div className="w-[4px] h-full bg-[#121317] border border-black/60 flex flex-col justify-end overflow-hidden">
                    <div
                      style={{ height: `${meterHeightPct}%` }}
                      className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-100"
                    />
                  </div>
                  <div className="w-[4px] h-full bg-[#121317] border border-black/60 flex flex-col justify-end overflow-hidden">
                    <div
                      style={{ height: `${Math.max(2, meterHeightPct - 3)}%` }}
                      className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-100"
                    />
                  </div>
                </div>
              </div>
            </div>
          );
        })}

        {/* Bus 1 Master Strip (Blue Top Accent Stripe matching Resolve) */}
        <div className="w-[70px] shrink-0 bg-[#1B1C21] flex flex-col justify-between pb-1.5">
          <div className="border-t-2 border-[#3B82F6] bg-[#18191E] border-b border-[#111216] py-0.5 text-center text-[10px] font-medium text-zinc-200">
            Bus1
          </div>
          <div className="px-1 py-1 border-b border-white/[0.06] flex justify-center gap-1 text-[8.5px] font-bold">
            <button
              onClick={() => onInspectTrackAudio?.('voiceover', 'audio')}
              className="px-1 py-0.5 rounded-[2px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
              title="Inspect Bus 1 Master Dynamics"
            >
              DY
            </button>
            <button
              onClick={() => onInspectTrackAudio?.('voiceover', 'effects')}
              className="px-1 py-0.5 rounded-[2px] bg-[#123842] text-[#38BDF8] cursor-pointer"
              title="Inspect Bus 1 Master EQ"
            >
              EQ
            </button>
          </div>
          <div className="py-1.5 px-1 border-b border-white/[0.06] h-[59px] flex items-center justify-center">
            <button
              onClick={() => onToggleDim?.()}
              className={`px-2 py-0.5 rounded-[4px] font-semibold text-[8.5px] border flex items-center gap-1 cursor-pointer ${
                dimAudio
                  ? 'bg-amber-400 border-amber-300 text-zinc-950'
                  : 'bg-[#2C2D33] border-white/10 text-zinc-300 hover:text-white'
              }`}
              title="DIM Master Monitor (-15 dB)"
            >
              {dimAudio ? <VolumeX className="w-2.5 h-2.5" /> : <Volume2 className="w-2.5 h-2.5 text-emerald-400" />}
              <span>{dimAudio ? 'DIM' : 'MAIN'}</span>
            </button>
          </div>
          <div className="py-1.5 px-1 border-b border-white/[0.06] space-y-1.5 text-center">
            <div className="text-[10px] font-medium text-zinc-200">Bus 1</div>
            <div className="flex justify-center">
              <button
                onClick={() => onToggleDim?.()}
                className={`w-5 h-5 rounded-[4px] font-semibold text-[9px] cursor-pointer ${
                  dimAudio ? 'bg-[#EF4444] text-white' : 'bg-[#2C2D33] text-zinc-300 hover:bg-[#383A42]'
                }`}
                title="Mute / Dim Bus 1"
              >
                M
              </button>
            </div>
          </div>

          <div className="px-1.5 pt-1 text-[9.5px] font-mono text-zinc-300">
            {dimAudio ? 'DIM' : volumeToDbLabel(monitorVol, false)}
          </div>
          <div className="flex-1 flex items-center justify-center gap-1 min-h-0 px-1 pt-1">
            <input
              type="range"
              min={0}
              max={100}
              value={monitorVol}
              onChange={(e) => onChangeMonitorVol(Number(e.target.value))}
              title={`Master Bus 1 Level (${monitorVol}%)`}
              className="h-full max-h-24 w-3 accent-zinc-300 cursor-ns-resize"
              style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
            />
            <div className="flex flex-col justify-between h-full max-h-24 text-[7px] font-mono text-zinc-500 select-none leading-none">
              <span>0</span>
              <span>5</span>
              <span>10</span>
              <span>20</span>
              <span>40</span>
              <span>50</span>
            </div>
            <div className="flex gap-[1px] h-full max-h-24">
              <div className="w-[4px] h-full bg-[#121317] border border-black/60 flex flex-col justify-end overflow-hidden">
                <div
                  style={{
                    height: `${dimAudio ? 15 : isPlaying ? Math.min(96, monitorVol * 0.94) : Math.round(monitorVol * 0.4)}%`,
                  }}
                  className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-100"
                />
              </div>
              <div className="w-[4px] h-full bg-[#121317] border border-black/60 flex flex-col justify-end overflow-hidden">
                <div
                  style={{
                    height: `${dimAudio ? 12 : isPlaying ? Math.min(94, monitorVol * 0.9) : Math.round(monitorVol * 0.36)}%`,
                  }}
                  className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-100"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Audio Pan Interactive Popup Modal (Image 4) */}
      {panModalTrack && (
        <AudioPanModal
          trackId={panModalTrack.id}
          trackTitle={panModalTrack.trackTitle}
          pan={trackPans[panModalTrack.id] ?? DEFAULT_TRACK_PAN}
          onChange={(patch) =>
            setTrackPans((prev) => ({
              ...prev,
              [panModalTrack.id]: {
                ...(prev[panModalTrack.id] ?? DEFAULT_TRACK_PAN),
                ...patch,
              },
            }))
          }
          onReset={() =>
            setTrackPans((prev) => ({
              ...prev,
              [panModalTrack.id]: DEFAULT_TRACK_PAN,
            }))
          }
          onClose={() => setPanModalTrackId(null)}
        />
      )}
    </aside>
  );
}
