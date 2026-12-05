import type { AudioClipItem, VolumeKeyframe } from '../types/studio';

export type SfxPresetId = 'rain' | 'boom' | 'click' | 'whoosh' | 'drone';

let sharedAudioCtx: AudioContext | null = null;

export function getSharedAudioContext(): AudioContext | null {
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

/**
 * Encodes an AudioBuffer into a genuine PCM 16-bit WAV Blob (downloadable & muxable!).
 */
export function audioBufferToWavBlob(buffer: AudioBuffer): Blob {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const numFrames = buffer.length;
  const bytesPerSample = 2;
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = numFrames * blockAlign;
  const arrBuf = new ArrayBuffer(44 + dataSize);
  const view = new DataView(arrBuf);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);

  let pos = 44;
  for (let i = 0; i < numFrames; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = Math.max(-1, Math.min(1, buffer.getChannelData(ch)[i]));
      view.setInt16(pos, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true);
      pos += 2;
    }
  }
  return new Blob([arrBuf], { type: 'audio/wav' });
}

/**
 * Synthesizes a procedural SFX preset offline into a real AudioBuffer (for both WAV export and video muxing).
 */
export async function synthesizeProceduralSfxBuffer(
  id: SfxPresetId,
  durationSec = 2.0,
  sampleRate = 44100
): Promise<AudioBuffer> {
  const dur = Math.max(0.5, Math.min(12, durationSec));
  const offline = new OfflineAudioContext(2, Math.floor(dur * sampleRate), sampleRate);
  const now = 0;

  if (id === 'boom') {
    const osc = offline.createOscillator();
    const gain = offline.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(115, now);
    osc.frequency.exponentialRampToValueAtTime(30, now + Math.min(1.1, dur));
    gain.gain.setValueAtTime(0.75, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain).connect(offline.destination);
    osc.start(now);
    osc.stop(dur);
  } else if (id === 'click') {
    const osc = offline.createOscillator();
    const gain = offline.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.setValueAtTime(1320, now + 0.08);
    gain.gain.setValueAtTime(0.35, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + Math.min(0.45, dur));
    osc.connect(gain).connect(offline.destination);
    osc.start(now);
    osc.stop(Math.min(0.5, dur));
  } else if (id === 'drone') {
    const osc = offline.createOscillator();
    const osc2 = offline.createOscillator();
    const filter = offline.createBiquadFilter();
    const gain = offline.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(55, now);
    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(82.4, now);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(240, now);
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(0.24, now + 0.35);
    gain.gain.linearRampToValueAtTime(0.2, now + Math.max(0.4, dur - 0.35));
    gain.gain.linearRampToValueAtTime(0.001, now + dur);
    osc.connect(filter);
    osc2.connect(filter);
    filter.connect(gain).connect(offline.destination);
    osc.start(now);
    osc2.start(now);
    osc.stop(dur);
    osc2.stop(dur);
  } else {
    const frameCount = Math.floor(sampleRate * dur);
    const noiseBuf = offline.createBuffer(2, frameCount, sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = noiseBuf.getChannelData(ch);
      for (let i = 0; i < frameCount; i++) data[i] = Math.random() * 2 - 1;
    }
    const src = offline.createBufferSource();
    src.buffer = noiseBuf;
    const filter = offline.createBiquadFilter();
    filter.type = id === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.setValueAtTime(id === 'rain' ? 1400 : 250, now);
    if (id === 'whoosh') {
      filter.frequency.exponentialRampToValueAtTime(2600, now + dur * 0.4);
      filter.frequency.exponentialRampToValueAtTime(160, now + dur * 0.95);
    }
    const gain = offline.createGain();
    gain.gain.setValueAtTime(0.01, now);
    gain.gain.linearRampToValueAtTime(id === 'rain' ? 0.16 : 0.34, now + 0.2);
    gain.gain.linearRampToValueAtTime(0.001, now + dur);
    src.connect(filter).connect(gain).connect(offline.destination);
    src.start(now);
    src.stop(dur);
  }

  return await offline.startRendering();
}

export async function renderProceduralSfxToWavBlob(
  id: SfxPresetId,
  durationSec = 2.0
): Promise<{ blob: Blob; peaks: number[] }> {
  const buf = await synthesizeProceduralSfxBuffer(id, durationSec);
  return {
    blob: audioBufferToWavBlob(buf),
    peaks: extractPeaksFromAudioBuffer(buf, 48),
  };
}

export function extractPeaksFromAudioBuffer(buffer: AudioBuffer, bars = 48): number[] {
  const data = buffer.getChannelData(0);
  const step = Math.max(1, Math.floor(data.length / bars));
  const peaks: number[] = [];
  let maxPeak = 0.001;
  for (let i = 0; i < bars; i++) {
    let peak = 0;
    const start = i * step;
    const end = Math.min(data.length, start + step);
    for (let j = start; j < end; j += Math.max(1, Math.floor(step / 64))) {
      const v = Math.abs(data[j]);
      if (v > peak) peak = v;
    }
    peaks.push(peak);
    if (peak > maxPeak) maxPeak = peak;
  }
  return peaks.map((p) => Math.max(0.08, Math.round((p / maxPeak) * 100) / 100));
}

export async function extractWaveformPeaksFromBlob(blob: Blob, bars = 48): Promise<{
  peaks: number[];
  durationSec: number;
}> {
  try {
    const ctx = getSharedAudioContext();
    if (!ctx) return { peaks: generateFallbackPeaks(bars, blob.size), durationSec: 5 };
    const ab = await blob.arrayBuffer();
    const audioBuf = await ctx.decodeAudioData(ab.slice(0));
    return {
      peaks: extractPeaksFromAudioBuffer(audioBuf, bars),
      durationSec: Math.max(0.5, Math.round(audioBuf.duration * 10) / 10),
    };
  } catch {
    return { peaks: generateFallbackPeaks(bars, blob.size), durationSec: 5 };
  }
}

export function generateFallbackPeaks(bars = 40, seed = 42): number[] {
  const out: number[] = [];
  for (let i = 0; i < bars; i++) {
    const wave = Math.abs(Math.sin(i * 0.45 + seed) * 0.55 + Math.cos(i * 0.92 + seed * 0.3) * 0.35);
    out.push(Math.max(0.12, Math.min(0.95, Math.round(wave * 100) / 100)));
  }
  return out;
}

/**
 * Generates smooth Fairlight Auto-Ducking volume keyframes on a music clip
 * wherever voiceover clips overlap in time!
 */
export function buildAutoDuckKeyframes(
  musicClip: AudioClipItem,
  voClips: AudioClipItem[],
  duckLevel = 28
): VolumeKeyframe[] {
  const baseVol = musicClip.volume;
  const musicStart = musicClip.startTimeSec;
  const musicEnd = musicStart + musicClip.durationSec;
  const kfs: VolumeKeyframe[] = [{ timeSec: 0, value: baseVol }];

  const overlapping = voClips
    .filter((v) => !v.muted && v.startTimeSec < musicEnd && v.startTimeSec + v.durationSec > musicStart)
    .sort((a, b) => a.startTimeSec - b.startTimeSec);

  for (const vo of overlapping) {
    const relStart = Math.max(0, vo.startTimeSec - musicStart);
    const relEnd = Math.min(musicClip.durationSec, vo.startTimeSec + vo.durationSec - musicStart);
    const fade = 0.35;
    if (relStart > fade) kfs.push({ timeSec: Math.round((relStart - fade) * 10) / 10, value: baseVol });
    kfs.push({ timeSec: Math.round(relStart * 10) / 10, value: duckLevel });
    kfs.push({ timeSec: Math.round(relEnd * 10) / 10, value: duckLevel });
    if (relEnd + fade < musicClip.durationSec) {
      kfs.push({ timeSec: Math.round((relEnd + fade) * 10) / 10, value: baseVol });
    }
  }

  kfs.push({ timeSec: musicClip.durationSec, value: baseVol });
  return kfs.sort((a, b) => a.timeSec - b.timeSec);
}

export function inferSfxPreset(nameAndPrompt: string): SfxPresetId {
  const lower = nameAndPrompt.toLowerCase();
  if (lower.includes('rain') || lower.includes('monsoon') || lower.includes('ambien')) return 'rain';
  if (lower.includes('boom') || lower.includes('bass') || lower.includes('impact')) return 'boom';
  if (lower.includes('click') || lower.includes('boot') || lower.includes('chime')) return 'click';
  if (lower.includes('whoosh') || lower.includes('wind') || lower.includes('whip')) return 'whoosh';
  return 'drone';
}
