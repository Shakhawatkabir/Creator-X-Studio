import { Volume2, VolumeX, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { TrackId } from '../../types/studio';

const AUDIO_TRACKS: { id: TrackId; label: string; type: 'voiceover' | 'music' | 'sfx'; color: string }[] = [
  { id: 'A1', label: 'A1 VO', type: 'voiceover', color: 'text-emerald-400' },
  { id: 'A2', label: 'A2 MUS', type: 'music', color: 'text-amber-400' },
  { id: 'A3', label: 'A3 SFX', type: 'sfx', color: 'text-teal-400' },
];

export function EditMixerPanel({
  height,
  monitorVol,
  dimAudio,
  onChangeMonitorVol,
  onClose,
}: {
  height: number;
  monitorVol: number;
  dimAudio: boolean;
  onChangeMonitorVol: (v: number) => void;
  onClose: () => void;
}) {
  const { project, updateAudioClip, updateTrackState } = useStudioStore();

  return (
    <aside
      style={{ height: `${height}px` }}
      className="w-72 shrink-0 bg-[#18191f] border-l border-[#2d303c] flex flex-col overflow-hidden text-[10px] select-none"
    >
      <div className="resolve-panel-header px-2.5 py-1 flex items-center justify-between text-[10px]">
        <span className="font-semibold text-zinc-200">Mixer</span>
        <button onClick={onClose} className="btn-studio btn-ghost p-0.5" title="Close Mixer (Shift+5)">
          <X className="w-3 h-3" />
        </button>
      </div>

      <div className="flex-1 p-1.5 flex gap-1 overflow-x-auto bg-[#121318]">
        {AUDIO_TRACKS.map((tr) => {
          const clips = project.audioClips.filter((c) => c.type === tr.type);
          const avgVol = clips.length
            ? Math.round(clips.reduce((a, c) => a + c.volume, 0) / clips.length)
            : 75;
          const st = project.trackStates?.[tr.id] ?? { locked: false, visible: true, muted: false, solo: false };
          const hasEq = clips.some((c) => c.eq?.enabled);
          const hasDyn = clips.some((c) => c.dynamics?.compEnabled || c.dynamics?.limiterEnabled);
          const hasFx = clips.some((c) => c.fairlightFx?.dialogueLeveler || c.fairlightFx?.voiceIsolation);

          return (
            <div
              key={tr.id}
              className="flex-1 min-w-[58px] studio-panel rounded-xs flex flex-col justify-between p-1"
            >
              <div className="text-center space-y-1">
                <div className={`font-mono font-bold text-[9px] ${tr.color}`}>{tr.id}</div>
                {/* Resolve 21 FX / DY / EQ order badges */}
                <div className="flex justify-center gap-0.5 text-[7px] font-mono">
                  <span className={hasFx ? 'text-amber-300' : 'text-zinc-600'}>FX</span>
                  <span className={hasDyn ? 'text-emerald-300' : 'text-zinc-600'}>DY</span>
                  <span className={hasEq ? 'text-cyan-300' : 'text-zinc-600'}>EQ</span>
                </div>
                <div className="flex gap-0.5">
                  <button
                    onClick={() => updateTrackState(tr.id, { solo: !st.solo })}
                    className={`flex-1 py-0.5 rounded-xs font-bold text-[8px] cursor-pointer ${
                      st.solo ? 'bg-amber-400 text-zinc-950' : 'bg-[#121318] text-zinc-500'
                    }`}
                  >
                    S
                  </button>
                  <button
                    onClick={() => updateTrackState(tr.id, { muted: !st.muted })}
                    className={`flex-1 py-0.5 rounded-xs font-bold text-[8px] cursor-pointer ${
                      st.muted ? 'bg-[#e5484d] text-white' : 'bg-[#121318] text-zinc-500'
                    }`}
                  >
                    M
                  </button>
                </div>
              </div>

              <div className="flex-1 my-1 flex items-center justify-center gap-1 min-h-0">
                <div className="w-1.5 h-full max-h-24 bg-[#0a0b0e] rounded-full overflow-hidden flex flex-col justify-end">
                  <div
                    style={{ height: `${st.muted ? 3 : avgVol * 0.85}%` }}
                    className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all"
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
                  className="h-full max-h-24"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                />
              </div>

              <div className="text-center font-mono text-[8px] text-zinc-400 bg-[#101116] py-0.5 rounded-xs">
                {st.muted ? 'MUTE' : `${avgVol}`}
              </div>
            </div>
          );
        })}

        {/* Bus 1 Master Strip */}
        <div className="w-16 shrink-0 bg-[#1f191b] border border-[#e5484d]/50 rounded-xs flex flex-col justify-between p-1">
          <div className="text-center space-y-1">
            <div className="font-mono font-bold text-[9px] text-[#f25f64]">Bus 1</div>
            <div className="flex justify-center gap-1 text-[7px] font-mono">
              <span className="text-emerald-300">DY</span>
              <span className="text-cyan-300">EQ</span>
            </div>
            <div className="flex justify-center">
              {dimAudio ? <VolumeX className="w-3 h-3 text-amber-400" /> : <Volume2 className="w-3 h-3 text-emerald-400" />}
            </div>
          </div>
          <div className="flex-1 my-1 flex items-center justify-center gap-1 min-h-0">
            <div className="w-1.5 h-full max-h-24 bg-[#0a0b0e] rounded-full overflow-hidden flex flex-col justify-end">
              <div
                style={{ height: `${dimAudio ? 15 : monitorVol * 0.85}%` }}
                className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all"
              />
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={monitorVol}
              onChange={(e) => onChangeMonitorVol(Number(e.target.value))}
              className="h-full max-h-24"
              style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
            />
          </div>
          <div className="text-center font-mono text-[8px] text-rose-200 bg-[#101116] py-0.5 rounded-xs">
            {dimAudio ? 'DIM' : `${monitorVol}`}
          </div>
        </div>
      </div>
    </aside>
  );
}
