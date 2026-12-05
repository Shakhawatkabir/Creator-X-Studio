import { useState } from 'react';
import { Mic, Music2, Play, Plus, Trash2, Volume2, VolumeX, Waves } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

type SfxPresetId = 'rain' | 'boom' | 'click' | 'whoosh' | 'drone';

const SFX_LIBRARY: { id: SfxPresetId; name: string; tag: string; prompt: string }[] = [
  { id: 'rain', name: 'Monsoon Rain Bed', tag: 'Ambience', prompt: 'Heavy monsoon rain on rooftop' },
  { id: 'boom', name: 'Cinematic Sub-Bass Boom', tag: 'Impact', prompt: 'Deep cinema trailer bass drop' },
  { id: 'click', name: 'Sci-Fi Boot & Click', tag: 'UI / Tech', prompt: 'Mechanical cartridge click + boot chime' },
  { id: 'whoosh', name: 'Fast Transition Whoosh', tag: 'Transition', prompt: 'Airy cinematic whip-pan whoosh' },
  { id: 'drone', name: 'Dark Cyberpunk Drone', tag: 'Atmosphere', prompt: 'Low brooding analog synth pad drone' },
];

function playProceduralSfx(id: SfxPresetId) {
  if (typeof window === 'undefined') return;
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return;
  const ctx = new AudioCtx();
  const now = ctx.currentTime;

  if (id === 'boom') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(110, now);
    osc.frequency.exponentialRampToValueAtTime(32, now + 0.9);
    gain.gain.setValueAtTime(0.6, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.1);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.15);
  } else if (id === 'click') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1320, now + 0.08);
    gain.gain.setValueAtTime(0.25, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.32);
  } else if (id === 'drone') {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(220, now);
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.22, now + 0.4);
    gain.gain.linearRampToValueAtTime(0.001, now + 1.8);
    osc.connect(filter).connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 1.85);
  } else {
    // Filtered white noise for rain or whoosh
    const bufferSize = ctx.sampleRate * 1.4;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = id === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(id === 'rain' ? 1400 : 250, now);
    if (id === 'whoosh') {
      filter.frequency.exponentialRampToValueAtTime(2400, now + 0.45);
      filter.frequency.exponentialRampToValueAtTime(180, now + 1.0);
    }
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(id === 'rain' ? 0.14 : 0.3, now + 0.25);
    gain.gain.linearRampToValueAtTime(0.001, now + 1.35);
    src.connect(filter).connect(gain).connect(ctx.destination);
    src.start(now);
    src.stop(now + 1.4);
  }
}

export function AudioPage() {
  const { project, addAudioClip, updateAudioClip, deleteAudioClip } = useStudioStore();
  const [voText, setVoText] = useState(project.scenes[0]?.voiceoverText ?? '');
  const [voRate, setVoRate] = useState(0.96);
  const [musicPrompt, setMusicPrompt] = useState(
    `Cinematic ${project.genre} soundtrack, atmospheric synth, emotional build`
  );
  const [masterVol, setMasterVol] = useState(88);

  const handlePreviewVoice = (text: string) => {
    if (!text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = voRate;
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-1.5 p-1.5 overflow-hidden select-none">
      {/* LEFT: Voiceover + Music + Playable SFX Library */}
      <aside className="lg:col-span-5 studio-panel rounded flex flex-col overflow-hidden text-xs">
        <div className="resolve-panel-header px-3 py-1.5 font-semibold text-zinc-200 text-[11px]">
          Fairlight Sound Library — VO • Music • SFX
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {/* Voiceover TTS */}
          <div className="studio-surface rounded p-3 space-y-2">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100 flex items-center gap-1.5">
                <Mic className="w-3.5 h-3.5 text-emerald-400" /> Voiceover (Kokoro-82M / F5-TTS / Web)
              </span>
              <span className="text-[10px] font-mono text-zinc-400">Speed {voRate.toFixed(2)}x</span>
            </div>
            <textarea
              rows={2}
              value={voText}
              onChange={(e) => setVoText(e.target.value)}
              placeholder="Type narration or character dialogue..."
              className="w-full studio-input rounded p-2 text-zinc-100 resize-none"
            />
            <div className="flex items-center gap-2">
              <input
                type="range"
                min={0.6}
                max={1.4}
                step={0.04}
                value={voRate}
                onChange={(e) => setVoRate(Number(e.target.value))}
                className="w-24 accent-emerald-400"
              />
              <button
                onClick={() => handlePreviewVoice(voText)}
                className="flex-1 py-1.5 rounded bg-[#1a1c22] border border-[#343846] hover:border-emerald-400 text-zinc-100 flex items-center justify-center gap-1 cursor-pointer"
              >
                <Play className="w-3 h-3 text-emerald-400" /> Audition Voice
              </button>
              <button
                onClick={() => {
                  if (!voText.trim()) return;
                  addAudioClip({
                    name: `VO — ${voText.slice(0, 20)}`,
                    type: 'voiceover',
                    promptOrText: voText,
                    startTimeSec: 0,
                    durationSec: 5,
                    volume: 90,
                    muted: false,
                    solo: false,
                  });
                }}
                className="px-3 py-1.5 rounded bg-emerald-500 text-zinc-950 font-bold flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Track
              </button>
            </div>
          </div>

          {/* Playable Free SFX Library */}
          <div className="studio-surface rounded p-3 space-y-2">
            <div className="font-semibold text-zinc-100 flex items-center gap-1.5">
              <Waves className="w-3.5 h-3.5 text-teal-400" /> Instant SFX Library (Click ▶ to Hear Live)
            </div>
            <div className="space-y-1.5">
              {SFX_LIBRARY.map((sfx) => (
                <div
                  key={sfx.id}
                  className="flex items-center justify-between gap-2 p-2 rounded bg-[#14161b] border border-[#282b36]"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-zinc-100 flex items-center gap-1.5">
                      <span>{sfx.name}</span>
                      <span className="text-[9px] px-1.5 py-0.2 rounded bg-teal-500/15 text-teal-300">
                        {sfx.tag}
                      </span>
                    </div>
                    <div className="text-[10px] text-zinc-500 truncate">{sfx.prompt}</div>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      onClick={() => playProceduralSfx(sfx.id)}
                      className="p-1.5 rounded bg-[#222631] hover:bg-teal-500/25 text-teal-300 cursor-pointer"
                      title="Play Live SFX Preview"
                    >
                      <Play className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() =>
                        addAudioClip({
                          name: `SFX — ${sfx.name}`,
                          type: 'sfx',
                          promptOrText: sfx.prompt,
                          startTimeSec: 0,
                          durationSec: 4,
                          volume: 70,
                          muted: false,
                          solo: false,
                        })
                      }
                      className="p-1.5 rounded bg-[#222631] hover:bg-cyan-500/25 text-zinc-200 cursor-pointer"
                      title="Add to Mixer"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* AI Music */}
          <div className="studio-surface rounded p-3 space-y-2">
            <div className="font-semibold text-zinc-100 flex items-center gap-1.5">
              <Music2 className="w-3.5 h-3.5 text-amber-400" /> AI Music Score (ACE-Step / MusicGen)
            </div>
            <input
              value={musicPrompt}
              onChange={(e) => setMusicPrompt(e.target.value)}
              className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100"
            />
            <button
              onClick={() =>
                addAudioClip({
                  name: `Music — ${project.genre}`,
                  type: 'music',
                  promptOrText: musicPrompt,
                  startTimeSec: 0,
                  durationSec: 15,
                  volume: 68,
                  muted: false,
                  solo: false,
                })
              }
              className="w-full py-1.5 rounded bg-amber-500/20 border border-amber-500/40 text-amber-200 hover:bg-amber-500/30 font-semibold cursor-pointer"
            >
              + Add Music Track to Console
            </button>
          </div>
        </div>
      </aside>

      {/* RIGHT: Authentic Fairlight Vertical Mixing Console */}
      <section className="lg:col-span-7 studio-panel rounded flex flex-col overflow-hidden">
        <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-zinc-200">
            Fairlight Mixing Console ({project.audioClips.length} Channels + Master Bus)
          </span>
          <span className="font-mono text-[10px] text-emerald-400">48 kHz • 24-bit Stereo</span>
        </div>

        <div className="flex-1 overflow-x-auto p-3 flex gap-2 items-stretch bg-[#121317]">
          {project.audioClips.map((clip, idx) => {
            const accent =
              clip.type === 'voiceover'
                ? 'text-emerald-400 border-emerald-500/40'
                : clip.type === 'music'
                  ? 'text-amber-400 border-amber-500/40'
                  : 'text-teal-400 border-teal-500/40';
            const meterHeight = clip.muted ? 4 : Math.max(8, clip.volume * 0.88);

            return (
              <div
                key={clip.id}
                className="w-28 shrink-0 bg-[#1a1c21] border border-[#2b2e38] rounded flex flex-col justify-between p-2 text-[10px]"
              >
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className={`font-mono font-bold uppercase ${accent.split(' ')[0]}`}>
                      A{idx + 1}
                    </span>
                    <button
                      onClick={() => deleteAudioClip(clip.id)}
                      className="text-zinc-600 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="font-semibold text-zinc-100 truncate" title={clip.name}>
                    {clip.name}
                  </div>
                  <div className="flex gap-1 pt-1">
                    <button
                      onClick={() => updateAudioClip(clip.id, { muted: !clip.muted })}
                      className={`flex-1 py-0.5 rounded font-bold border cursor-pointer ${
                        clip.muted
                          ? 'bg-[#e5484d] border-[#e5484d] text-white'
                          : 'bg-[#121317] border-[#303440] text-zinc-400'
                      }`}
                    >
                      M
                    </button>
                    <button
                      onClick={() => updateAudioClip(clip.id, { solo: !clip.solo })}
                      className={`flex-1 py-0.5 rounded font-bold border cursor-pointer ${
                        clip.solo
                          ? 'bg-amber-400 border-amber-400 text-zinc-950'
                          : 'bg-[#121317] border-[#303440] text-zinc-400'
                      }`}
                    >
                      S
                    </button>
                  </div>
                </div>

                {/* Vertical VU Meter + Fader */}
                <div className="flex-1 my-3 flex items-center justify-center gap-3">
                  <div className="w-2.5 h-36 bg-[#0b0c10] rounded-xs border border-[#262933] flex flex-col justify-end overflow-hidden p-0.5">
                    <div
                      style={{ height: `${meterHeight}%` }}
                      className="w-full rounded-xs bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-150"
                    />
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    value={clip.volume}
                    onChange={(e) => updateAudioClip(clip.id, { volume: Number(e.target.value) })}
                    className="h-32 accent-cyan-400 cursor-pointer"
                    style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                  />
                </div>

                <div className="text-center font-mono text-zinc-300 bg-[#111216] py-1 rounded border border-[#262933]">
                  {clip.muted ? 'MUTE' : `${clip.volume}%`}
                </div>
              </div>
            );
          })}

          {/* Master Bus Strip */}
          <div className="w-32 shrink-0 bg-[#201c1d] border border-[#e5484d]/50 rounded flex flex-col justify-between p-2 text-[10px] ml-auto">
            <div className="space-y-1">
              <div className="flex items-center justify-between">
                <span className="font-mono font-bold text-[#e5484d]">M1 MASTER</span>
                {masterVol === 0 ? (
                  <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                )}
              </div>
              <div className="text-zinc-400 text-[9px]">Main Stereo Out</div>
            </div>

            <div className="flex-1 my-3 flex items-center justify-center gap-3">
              <div className="flex gap-1">
                {[0, 1].map((ch) => (
                  <div
                    key={ch}
                    className="w-2 h-36 bg-[#0b0c10] rounded-xs border border-[#262933] flex flex-col justify-end overflow-hidden p-0.5"
                  >
                    <div
                      style={{ height: `${masterVol * 0.85}%` }}
                      className="w-full rounded-xs bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all"
                    />
                  </div>
                ))}
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={masterVol}
                onChange={(e) => setMasterVol(Number(e.target.value))}
                className="h-32 accent-[#e5484d] cursor-pointer"
                style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
              />
            </div>

            <div className="text-center font-mono text-rose-200 bg-[#111216] py-1 rounded border border-[#3a282c]">
              {masterVol}%
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
