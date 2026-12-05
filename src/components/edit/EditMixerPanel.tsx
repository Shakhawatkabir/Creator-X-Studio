import { Volume2, VolumeX, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { TrackId } from '../../types/studio';

const AUDIO_TRACKS: { id: TrackId; label: string; type: 'voiceover' | 'music' | 'sfx'; color: string }[] = [
  { id: 'A1', label: 'A1 VO', type: 'voiceover', color: 'text-emerald-400' },
  { id: 'A2', label: 'A2 MUS', type: 'music', color: 'text-amber-400' },
  { id: 'A3', label: 'A3 SFX', type: 'sfx', color: 'text-teal-400' },
];

export function EditMixerPanel({
  monitorVol,
  dimAudio,
  onChangeMonitorVol,
  onClose,
}: {
  monitorVol: number;
  dimAudio: boolean;
  onChangeMonitorVol: (v: number) => void;
  onClose: () => void;
}) {
  const { project, updateAudioClip, updateTrackState } = useStudioStore();

  return (
    <aside className="w-64 shrink-0 bg-[#18191f] border-l border-[#2d303c] flex flex-col overflow-hidden text-[10px] select-none">
      <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-zinc-200">Mixer (Edit)</span>
        <button onClick={onClose} className="btn-studio btn-ghost p-0.5">
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="flex-1 p-2 flex gap-1.5 overflow-x-auto bg-[#121318]">
        {AUDIO_TRACKS.map((tr) => {
          const clips = project.audioClips.filter((c) => c.type === tr.type);
          const avgVol = clips.length
            ? Math.round(clips.reduce((a, c) => a + c.volume, 0) / clips.length)
            : 75;
          const st = project.trackStates?.[tr.id] ?? { locked: false, visible: true, muted: false, solo: false };

          return (
            <div
              key={tr.id}
              className="flex-1 min-w-[54px] studio-panel rounded flex flex-col justify-between p-1.5"
            >
              <div className="text-center space-y-1">
                <div className={`font-mono font-bold ${tr.color}`}>{tr.id}</div>
                <div className="flex gap-0.5">
                  <button
                    onClick={() => updateTrackState(tr.id, { muted: !st.muted })}
                    className={`flex-1 py-0.5 rounded font-bold cursor-pointer ${
                      st.muted ? 'bg-[#e5484d] text-white' : 'bg-[#121318] text-zinc-500'
                    }`}
                  >
                    M
                  </button>
                  <button
                    onClick={() => updateTrackState(tr.id, { solo: !st.solo })}
                    className={`flex-1 py-0.5 rounded font-bold cursor-pointer ${
                      st.solo ? 'bg-amber-400 text-zinc-950' : 'bg-[#121318] text-zinc-500'
                    }`}
                  >
                    S
                  </button>
                </div>
              </div>

              <div className="flex-1 my-2 flex items-center justify-center gap-1.5">
                <div className="w-1.5 h-32 bg-[#0a0b0e] rounded-full overflow-hidden flex flex-col justify-end">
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
                  className="h-28"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                />
              </div>

              <div className="text-center font-mono text-[9px] text-zinc-400 bg-[#101116] py-0.5 rounded">
                {st.muted ? 'MUTE' : `${avgVol}`}
              </div>
            </div>
          );
        })}

        {/* M1 Master Strip */}
        <div className="w-16 shrink-0 bg-[#1f191b] border border-[#e5484d]/50 rounded flex flex-col justify-between p-1.5">
          <div className="text-center space-y-1">
            <div className="font-mono font-bold text-[#f25f64]">M1</div>
            <div className="flex justify-center">
              {dimAudio ? <VolumeX className="w-3 h-3 text-amber-400" /> : <Volume2 className="w-3 h-3 text-emerald-400" />}
            </div>
          </div>
          <div className="flex-1 my-2 flex items-center justify-center gap-1.5">
            <div className="w-1.5 h-32 bg-[#0a0b0e] rounded-full overflow-hidden flex flex-col justify-end">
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
              className="h-28"
              style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
            />
          </div>
          <div className="text-center font-mono text-[9px] text-rose-200 bg-[#101116] py-0.5 rounded">
            {dimAudio ? 'DIM' : `${monitorVol}`}
          </div>
        </div>
      </div>
    </aside>
  );
}
