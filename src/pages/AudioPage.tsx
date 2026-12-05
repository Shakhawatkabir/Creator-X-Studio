import { useEffect, useRef, useState } from 'react';
import { Mic, Music2, Play, Plus, Trash2, Upload, Volume2, VolumeX, Waves } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import type { AudioClipItem } from '../types/studio';

type SfxPresetId = 'rain' | 'boom' | 'click' | 'whoosh' | 'drone';

const SFX_LIBRARY: { id: SfxPresetId; name: string; tag: string; prompt: string }[] = [
  { id: 'rain', name: 'Monsoon Rain Bed', tag: 'Ambience', prompt: 'Heavy monsoon rain on rooftop' },
  { id: 'boom', name: 'Cinematic Sub-Bass Boom', tag: 'Impact', prompt: 'Deep cinema trailer bass drop' },
  { id: 'click', name: 'Sci-Fi Boot & Click', tag: 'UI / Tech', prompt: 'Mechanical cartridge click + boot chime' },
  { id: 'whoosh', name: 'Fast Transition Whoosh', tag: 'Transition', prompt: 'Airy cinematic whip-pan whoosh' },
  { id: 'drone', name: 'Dark Cyberpunk Drone', tag: 'Atmosphere', prompt: 'Low brooding analog synth pad drone' },
];

let sharedAudioCtx: AudioContext | null = null;

function getSharedAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playProceduralSfx(id: SfxPresetId) {
  const ctx = getSharedAudioContext();
  if (!ctx) return;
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
  const { project, addAudioClip, updateAudioClip, deleteAudioClip, addMediaAsset } = useStudioStore();
  const [leftWidth, setLeftWidth] = useState(410);
  const [voText, setVoText] = useState(project.scenes[0]?.voiceoverText ?? '');
  const [voRate, setVoRate] = useState(0.96);
  const [musicPrompt, setMusicPrompt] = useState(
    `Cinematic ${project.genre} soundtrack, atmospheric synth, emotional build`
  );
  const [masterVol, setMasterVol] = useState(88);
  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    setVoText(project.scenes[0]?.voiceoverText ?? '');
    setMusicPrompt(`Cinematic ${project.genre} soundtrack, atmospheric synth, emotional build`);
  }, [project.id, project.genre]);

  const handleUploadAudio = (file?: File) => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    addMediaAsset({ name: file.name, kind: 'audio', url, bin: 'Uploaded' });
    addAudioClip({
      name: file.name.replace(/\.[^.]+$/, ''),
      type: 'music',
      promptOrText: `Uploaded file: ${file.name}`,
      audioUrl: url,
      startTimeSec: 0,
      durationSec: 15,
      volume: 82,
      muted: false,
      solo: false,
    });
  };

  const handleAuditionClip = (clip: AudioClipItem) => {
    if (clip.muted) return;
    if (clip.audioUrl) {
      audioPlayerRef.current?.pause();
      const el = new Audio(clip.audioUrl);
      el.volume = Math.min(1, (clip.volume / 100) * (masterVol / 100));
      audioPlayerRef.current = el;
      el.play().catch(() => {});
      return;
    }
    if (clip.type === 'voiceover') {
      handlePreviewVoice(clip.promptOrText);
      return;
    }
    const lower = `${clip.name} ${clip.promptOrText}`.toLowerCase();
    if (lower.includes('rain')) playProceduralSfx('rain');
    else if (lower.includes('boom') || lower.includes('bass')) playProceduralSfx('boom');
    else if (lower.includes('click') || lower.includes('boot')) playProceduralSfx('click');
    else if (lower.includes('whoosh') || lower.includes('wind')) playProceduralSfx('whoosh');
    else playProceduralSfx('drone');
  };

  const handlePreviewVoice = (text: string) => {
    if (!text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = voRate;
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="h-full flex flex-col bg-[#0f1014] overflow-hidden select-none">
      {/* Unified Resolve 21 Sub-Header */}
      <div className="min-h-9 resolve-subbar px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <span className="font-semibold text-zinc-200">
          8. Fairlight Sound Studio — Voiceover • Music • Live SFX Library • Console
        </span>
        <div className="flex items-center gap-2">
          <label className="btn-studio btn-secondary btn-pill px-3 py-0.5 text-[10px] cursor-pointer">
            <Upload className="w-3 h-3 text-cyan-400" /> Import MP3 / WAV
            <input
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => handleUploadAudio(e.target.files?.[0])}
            />
          </label>
          <span className="font-mono text-[10px] text-emerald-400">
            48 kHz • {project.audioClips.length} Ch
          </span>
        </div>
      </div>

      {/* Resizable Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT: Resizable Sound Library & Generators */}
        <aside
          style={{ width: `${leftWidth}px` }}
          className="shrink-0 bg-[#16171c] flex flex-col overflow-hidden text-xs min-w-[280px]"
        >
          <div className="resolve-panel-header px-3 py-1.5 font-semibold text-zinc-300 text-[10px] uppercase tracking-wider">
            VO, Music & Playable SFX Library
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {/* Voiceover */}
            <div className="studio-surface rounded-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-100 flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-emerald-400" /> Voiceover (Kokoro / F5-TTS / Web)
                </span>
                <span className="text-[10px] font-mono text-zinc-400">{voRate.toFixed(2)}x</span>
              </div>
              <textarea
                rows={2}
                value={voText}
                onChange={(e) => setVoText(e.target.value)}
                placeholder="Type narration or character dialogue..."
                className="w-full studio-input rounded-md p-2 text-zinc-100 resize-none"
              />
              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="range"
                  min={0.6}
                  max={1.4}
                  step={0.04}
                  value={voRate}
                  onChange={(e) => setVoRate(Number(e.target.value))}
                  className="w-20"
                />
                <button
                  onClick={() => handlePreviewVoice(voText)}
                  className="flex-1 btn-studio btn-secondary btn-pill py-1.5 text-[11px]"
                >
                  <Play className="w-3 h-3 text-emerald-400" /> Audition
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
                  className="btn-studio btn-primary btn-pill px-3 py-1.5 text-[11px]"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
            </div>

            {/* Live SFX Library */}
            <div className="studio-surface rounded-lg p-3 space-y-2">
              <div className="font-semibold text-zinc-100 flex items-center gap-1.5">
                <Waves className="w-3.5 h-3.5 text-teal-400" /> Instant SFX Library (Click ▶ to Hear)
              </div>
              <div className="space-y-1.5">
                {SFX_LIBRARY.map((sfx) => (
                  <div
                    key={sfx.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-md bg-[#121318] border border-[#282b36]"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-100 flex items-center gap-1.5">
                        <span className="truncate">{sfx.name}</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-teal-500/15 text-teal-300 shrink-0">
                          {sfx.tag}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-500 truncate">{sfx.prompt}</div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => playProceduralSfx(sfx.id)}
                        className="btn-studio btn-secondary p-1.5 !text-teal-300"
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
                        className="btn-studio btn-secondary p-1.5"
                        title="Add to Console"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* AI Music */}
            <div className="studio-surface rounded-lg p-3 space-y-2">
              <div className="font-semibold text-zinc-100 flex items-center gap-1.5">
                <Music2 className="w-3.5 h-3.5 text-amber-400" /> AI Music (ACE-Step / MusicGen)
              </div>
              <input
                value={musicPrompt}
                onChange={(e) => setMusicPrompt(e.target.value)}
                className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100"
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
                className="w-full btn-studio btn-ai btn-pill py-1.5 text-xs"
              >
                + Add AI Music Track
              </button>
            </div>
          </div>
        </aside>

        <ResizeHandle
          direction="horizontal"
          onDelta={(dx) => setLeftWidth((w) => Math.max(280, Math.min(620, w + dx)))}
          onReset={() => setLeftWidth(410)}
        />

        {/* RIGHT: Fairlight Vertical Mixing Console */}
        <section className="flex-1 bg-[#111216] flex flex-col min-w-[280px] overflow-hidden">
          <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between text-[10px] uppercase tracking-wider font-semibold text-zinc-300">
            <span>Fairlight Mixing Console</span>
            <span className="text-zinc-500">M = Mute • S = Solo</span>
          </div>

          <div className="flex-1 overflow-x-auto p-3 flex gap-2.5 items-stretch">
            {project.audioClips.map((clip, idx) => {
              const accent =
                clip.type === 'voiceover'
                  ? 'text-emerald-400'
                  : clip.type === 'music'
                    ? 'text-amber-400'
                    : 'text-teal-400';
              const meterHeight = clip.muted ? 4 : Math.max(8, clip.volume * 0.88);

              return (
                <div
                  key={clip.id}
                  className="w-28 shrink-0 studio-panel rounded-lg flex flex-col justify-between p-2.5 text-[10px]"
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <span className={`font-mono font-bold uppercase ${accent}`}>A{idx + 1}</span>
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={() => handleAuditionClip(clip)}
                          className="btn-studio btn-ghost p-0.5 !text-emerald-400"
                          title="Audition / Play Channel"
                        >
                          <Play className="w-3 h-3 fill-current" />
                        </button>
                        <button onClick={() => deleteAudioClip(clip.id)} className="btn-studio btn-ghost p-0.5 hover:!text-rose-400">
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="font-semibold text-zinc-100 truncate" title={clip.name}>
                      {clip.name}
                    </div>
                    <div className="flex gap-1 pt-0.5">
                      <button
                        onClick={() => updateAudioClip(clip.id, { muted: !clip.muted })}
                        className={`flex-1 btn-studio py-0.5 text-[10px] font-bold ${
                          clip.muted ? 'btn-primary' : 'btn-secondary !text-zinc-400'
                        }`}
                      >
                        M
                      </button>
                      <button
                        onClick={() => updateAudioClip(clip.id, { solo: !clip.solo })}
                        className={`flex-1 btn-studio py-0.5 text-[10px] font-bold ${
                          clip.solo
                            ? 'bg-amber-400 border border-amber-300 text-zinc-950'
                            : 'btn-secondary !text-zinc-400'
                        }`}
                      >
                        S
                      </button>
                    </div>
                  </div>

                  <div className="flex-1 my-3 flex items-center justify-center gap-3">
                    <div className="w-2.5 h-36 bg-[#0a0b0e] rounded-full border border-[#262933] flex flex-col justify-end overflow-hidden p-0.5">
                      <div
                        style={{ height: `${meterHeight}%` }}
                        className="w-full rounded-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-150"
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={clip.volume}
                      onChange={(e) => updateAudioClip(clip.id, { volume: Number(e.target.value) })}
                      className="h-32"
                      style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                    />
                  </div>

                  <div className="text-center font-mono text-zinc-200 bg-[#101116] py-1 rounded-md border border-[#262933]">
                    {clip.muted ? 'MUTE' : `${clip.volume}%`}
                  </div>
                </div>
              );
            })}

            {/* Master Bus Strip */}
            <div className="w-32 shrink-0 bg-[#1d181a] border border-[#e5484d]/50 rounded-lg flex flex-col justify-between p-2.5 text-[10px] ml-auto shadow-lg">
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-bold text-[#f25f64]">M1 MASTER</span>
                  {masterVol === 0 ? (
                    <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                  ) : (
                    <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                  )}
                </div>
                <div className="text-zinc-400 text-[9px]">Main Stereo Bus</div>
              </div>

              <div className="flex-1 my-3 flex items-center justify-center gap-3">
                <div className="flex gap-1">
                  {[0, 1].map((ch) => (
                    <div
                      key={ch}
                      className="w-2 h-36 bg-[#0a0b0e] rounded-full border border-[#262933] flex flex-col justify-end overflow-hidden p-0.5"
                    >
                      <div
                        style={{ height: `${masterVol * 0.85}%` }}
                        className="w-full rounded-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all"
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
                  className="h-32"
                  style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                />
              </div>

              <div className="text-center font-mono text-rose-200 bg-[#101116] py-1 rounded-md border border-[#3a282c]">
                {masterVol}%
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}
