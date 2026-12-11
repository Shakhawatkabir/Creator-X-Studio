import { bridgeFetch } from '../utils/bridgeClient';
import {
  audioBufferToWavBlob,
  extractPeaksFromAudioBuffer,
  getPreferredAudioSampleRate,
  synthesizeProceduralSfxBuffer,
  type SfxPresetId,
} from '../utils/audioTools';
import { saveMediaBlob } from '../utils/mediaDb';
import type { EngineSettings } from '../types/studio';

export interface GeneratedAudioResult {
  audioUrl: string;
  mediaId: string;
  waveformPeaks: number[];
  durationSec: number;
  modelUsed: string;
}

/**
 * Generates real 16-bit PCM WAV Voiceover audio via Local Bridge (`/api/audio/tts`)
 * or cadence-matched formant guide WAV offline, stored persistently in IndexedDB.
 */
export async function generateStageVoiceover(params: {
  text: string;
  voiceProfile?: string;
  languageAccent?: string;
  speakingRate?: number;
  emotion?: string;
  targetDurationSec: number;
  settings: EngineSettings;
  bridgeOnline: boolean;
  onStatus?: (msg: string) => void;
}): Promise<GeneratedAudioResult> {
  const cleanText = params.text.trim();
  if (!cleanText) {
    throw new Error('Voiceover script cannot be empty.');
  }

  // 1. Try authentic Local Bridge TTS (Windows SAPI / Kokoro Neural TTS -> real WAV bytes)
  if (params.bridgeOnline && params.settings.localBridgeUrl) {
    params.onStatus?.('Rendering Voiceover via Local TTS Bridge...');
    try {
      const res = await bridgeFetch(params.settings.localBridgeUrl, '/api/audio/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: cleanText,
          voice: params.voiceProfile || 'af_bella',
          speed: params.speakingRate ?? 1.0,
          rate: Math.max(-5, Math.min(5, Math.round(((params.speakingRate ?? 1) - 1) * 8))),
        }),
      });
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size > 44) {
          const modelHdr = res.headers.get('X-Model-Used') || 'Local Bridge Kokoro/System TTS';
          const { mediaId, objectUrl } = await saveMediaBlob(blob, `vo_${Date.now()}.wav`);
          const arr = await blob.arrayBuffer();
          const ctx = new AudioContext();
          try {
            const decoded = await ctx.decodeAudioData(arr);
            const peaks = extractPeaksFromAudioBuffer(decoded, 48);
            return {
              audioUrl: objectUrl,
              mediaId,
              waveformPeaks: peaks,
              durationSec: Number(decoded.duration.toFixed(2)),
              modelUsed: modelHdr,
            };
          } finally {
            await ctx.close().catch(() => {});
          }
        }
      }
    } catch {
      // fall through cleanly to syllable-paced Web Audio speech guide
    }
  }

  // 2. Real offline syllable-cadence formant synthesizer -> valid playable/downloadable WAV in IndexedDB
  params.onStatus?.('Synthesizing speech cadence guide WAV (Browser Offline)...');
  const words = cleanText.split(/\s+/).filter(Boolean);
  const rate = params.speakingRate ?? 1.0;
  const estDuration = Math.max(
    1.5,
    Math.min(30, Math.max(params.targetDurationSec, words.length / (2.4 * rate)))
  );
  const sampleRate = getPreferredAudioSampleRate();
  const offline = new OfflineAudioContext(1, Math.floor(estDuration * sampleRate), sampleRate);

  const isFemale = /female|soprano|alto|aria|maya|warm woman/i.test(params.voiceProfile || '');
  const basePitch = isFemale ? 205 : 128;
  let cursor = 0.08;
  const step = Math.max(0.18, (estDuration - 0.16) / Math.max(1, words.length));

  for (let i = 0; i < words.length && cursor < estDuration - 0.12; i += 1) {
    const wordDur = Math.min(step * 0.82, 0.45);
    const osc = offline.createOscillator();
    const formant = offline.createBiquadFilter();
    const gain = offline.createGain();
    osc.type = 'sawtooth';
    const inflection = 1 + Math.sin(i * 1.1) * (params.emotion === 'intense' ? 0.14 : 0.06);
    osc.frequency.setValueAtTime(basePitch * inflection, cursor);
    osc.frequency.exponentialRampToValueAtTime(basePitch * inflection * 0.92, cursor + wordDur);

    formant.type = 'bandpass';
    formant.frequency.setValueAtTime(isFemale ? 1150 : 780, cursor);
    formant.Q.setValueAtTime(3.2, cursor);

    gain.gain.setValueAtTime(0.001, cursor);
    gain.gain.linearRampToValueAtTime(0.18, cursor + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, cursor + wordDur);

    osc.connect(formant).connect(gain).connect(offline.destination);
    osc.start(cursor);
    osc.stop(cursor + wordDur + 0.02);
    cursor += step;
  }

  const rendered = await offline.startRendering();
  const wavBlob = audioBufferToWavBlob(rendered);
  const { mediaId, objectUrl } = await saveMediaBlob(wavBlob, `vo_guide_${Date.now()}.wav`);
  return {
    audioUrl: objectUrl,
    mediaId,
    waveformPeaks: extractPeaksFromAudioBuffer(rendered, 48),
    durationSec: Number(rendered.duration.toFixed(2)),
    modelUsed: 'Offline Cadence Formant Guide (WAV)',
  };
}

/**
 * Generates real 16-bit PCM WAV cinematic underscore music matching mood, BPM, and intensity.
 */
export async function generateStageMusicTrack(params: {
  prompt: string;
  bpm?: number;
  durationSec?: number;
  intensity?: 'low' | 'medium' | 'high';
  settings?: EngineSettings;
  bridgeOnline?: boolean;
  onStatus?: (msg: string) => void;
}): Promise<GeneratedAudioResult> {
  const dur = Math.max(3, Math.min(30, params.durationSec ?? 10));
  const bpm = Math.max(60, Math.min(170, params.bpm ?? 95));

  // 1. Try Local GPU Music Diffusion via ComfyUI ACE-Step 3.5B
  if (params.bridgeOnline && params.settings?.localBridgeUrl) {
    params.onStatus?.('Rendering Local GPU Music via ACE-Step...');
    try {
      const res = await bridgeFetch(params.settings.localBridgeUrl, '/api/audio/music', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          comfyUiUrl: params.settings.comfyUiUrl,
          prompt: `${params.prompt}, ${bpm} bpm, ${params.intensity || 'medium'} intensity, cinematic instrumental score`,
          durationSec: dur,
        }),
      });
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size > 128) {
          const modelHdr = res.headers.get('X-Model-Used') || 'ComfyUI ACE-Step 3.5B (Local GPU)';
          const ext = blob.type.includes('flac') ? 'flac' : 'wav';
          const { mediaId, objectUrl } = await saveMediaBlob(blob, `music_gpu_${Date.now()}.${ext}`);
          const arr = await blob.arrayBuffer();
          const ctx = new AudioContext();
          try {
            const decoded = await ctx.decodeAudioData(arr);
            return {
              audioUrl: objectUrl,
              mediaId,
              waveformPeaks: extractPeaksFromAudioBuffer(decoded, 48),
              durationSec: Number(decoded.duration.toFixed(2)),
              modelUsed: modelHdr,
            };
          } finally {
            await ctx.close().catch(() => {});
          }
        }
      }
    } catch {
      // fall through cleanly to WebAudio underscore synth
    }
  }

  const sampleRate = getPreferredAudioSampleRate();
  const offline = new OfflineAudioContext(2, Math.floor(dur * sampleRate), sampleRate);

  const isDarkMinor = /dark|noir|tension|cyberpunk|thriller|minor|sad|suspense/i.test(params.prompt);
  const rootHz = isDarkMinor ? 55 : 65.41; // A1 vs C2
  const chordRatios = isDarkMinor ? [1, 1.189, 1.498, 1.782] : [1, 1.26, 1.498, 1.888];

  // Warm analog pad chord layers
  for (let c = 0; c < chordRatios.length; c += 1) {
    const osc = offline.createOscillator();
    const filter = offline.createBiquadFilter();
    const gain = offline.createGain();
    osc.type = c === 0 ? 'triangle' : 'sawtooth';
    osc.frequency.setValueAtTime(rootHz * chordRatios[c] * 2, 0);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(params.intensity === 'high' ? 1400 : 680, 0);
    gain.gain.setValueAtTime(0.001, 0);
    gain.gain.linearRampToValueAtTime(c === 0 ? 0.16 : 0.06, Math.min(1.2, dur * 0.2));
    gain.gain.linearRampToValueAtTime(c === 0 ? 0.12 : 0.05, Math.max(0.5, dur - 1.0));
    gain.gain.exponentialRampToValueAtTime(0.001, dur);
    osc.connect(filter).connect(gain).connect(offline.destination);
    osc.start(0);
    osc.stop(dur);
  }

  // Rhythmic BPM arpeggio / sub pulse
  const beatSec = 60 / bpm;
  const eighthSec = beatSec / 2;
  let t = 0;
  let step = 0;
  const intensityGain = params.intensity === 'high' ? 0.14 : params.intensity === 'low' ? 0.06 : 0.1;

  while (t < dur - 0.15) {
    const noteHz = rootHz * chordRatios[step % chordRatios.length] * 4;
    const osc = offline.createOscillator();
    const gain = offline.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(noteHz, t);
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.linearRampToValueAtTime(intensityGain, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, Math.min(dur, t + eighthSec * 0.9));
    osc.connect(gain).connect(offline.destination);
    osc.start(t);
    osc.stop(Math.min(dur, t + eighthSec));

    // Sub-kick every quarter beat
    if (step % 2 === 0 && params.intensity !== 'low') {
      const kick = offline.createOscillator();
      const kGain = offline.createGain();
      kick.type = 'sine';
      kick.frequency.setValueAtTime(98, t);
      kick.frequency.exponentialRampToValueAtTime(36, Math.min(dur, t + 0.18));
      kGain.gain.setValueAtTime(0.24, t);
      kGain.gain.exponentialRampToValueAtTime(0.001, Math.min(dur, t + 0.22));
      kick.connect(kGain).connect(offline.destination);
      kick.start(t);
      kick.stop(Math.min(dur, t + 0.24));
    }

    t += eighthSec;
    step += 1;
  }

  const buffer = await offline.startRendering();
  const blob = audioBufferToWavBlob(buffer);
  const { mediaId, objectUrl } = await saveMediaBlob(blob, `music_${Date.now()}.wav`);
  return {
    audioUrl: objectUrl,
    mediaId,
    waveformPeaks: extractPeaksFromAudioBuffer(buffer, 48),
    durationSec: Number(buffer.duration.toFixed(2)),
    modelUsed: `WebAudio Underscore Synth (${bpm} BPM)`,
  };
}

/**
 * Generates real 16-bit PCM WAV Sound Effects matched to foley/ambience cue text.
 */
export async function generateStageSfxTrack(params: {
  cue: string;
  durationSec?: number;
  settings?: EngineSettings;
  bridgeOnline?: boolean;
  onStatus?: (msg: string) => void;
}): Promise<GeneratedAudioResult> {
  // 1. Try Local GPU Diffusion SFX via AudioLDM (Intel Arc XPU)
  if (params.bridgeOnline && params.settings?.localBridgeUrl) {
    params.onStatus?.('Synthesizing Local GPU SFX via AudioLDM...');
    try {
      const res = await bridgeFetch(params.settings.localBridgeUrl, '/api/audio/sfx', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: params.cue,
          duration: Math.max(1.5, Math.min(10, params.durationSec ?? 3.0)),
          steps: 20,
        }),
      });
      if (res.ok) {
        const blob = await res.blob();
        if (blob.size > 128) {
          const modelHdr = res.headers.get('X-Model-Used') || 'AudioLDM SFX (Local GPU)';
          const { mediaId, objectUrl } = await saveMediaBlob(blob, `sfx_gpu_${Date.now()}.wav`);
          const arr = await blob.arrayBuffer();
          const ctx = new AudioContext();
          try {
            const decoded = await ctx.decodeAudioData(arr);
            return {
              audioUrl: objectUrl,
              mediaId,
              waveformPeaks: extractPeaksFromAudioBuffer(decoded, 48),
              durationSec: Number(decoded.duration.toFixed(2)),
              modelUsed: modelHdr,
            };
          } finally {
            await ctx.close().catch(() => {});
          }
        }
      }
    } catch {
      // fall through cleanly to procedural Web Audio SFX generator
    }
  }

  const lower = params.cue.toLowerCase();
  let preset: SfxPresetId = 'whoosh';
  if (/rain|water|storm|wind|ambien|city|hum/.test(lower)) preset = 'rain';
  else if (/boom|explosion|drop|thunder|slam|hit|impact/.test(lower)) preset = 'boom';
  else if (/click|switch|mechanical|beep|chime|boot/.test(lower)) preset = 'click';
  else if (/drone|engine|hover|sci-fi|room tone/.test(lower)) preset = 'drone';

  const buffer = await synthesizeProceduralSfxBuffer(preset, params.durationSec ?? 3.0);
  const blob = audioBufferToWavBlob(buffer);
  const { mediaId, objectUrl } = await saveMediaBlob(blob, `sfx_${preset}_${Date.now()}.wav`);
  return {
    audioUrl: objectUrl,
    mediaId,
    waveformPeaks: extractPeaksFromAudioBuffer(buffer, 48),
    durationSec: Number(buffer.duration.toFixed(2)),
    modelUsed: `Procedural SFX Engine (${preset})`,
  };
}
