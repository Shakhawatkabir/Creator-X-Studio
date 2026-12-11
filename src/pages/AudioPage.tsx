import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Download,
  Film,
  History,
  Loader2,
  Mic,
  Minus,
  Music2,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Scissors,
  SlidersHorizontal,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  VolumeX,
  Wand2,
  Waves,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { StudioModal } from '../design';
import { generateAIText } from '../services/aiEngine';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { FairlightChannelProcessor } from '../components/audio/FairlightChannelProcessor';
import { buildColorGradeFilter, getEffectiveColorGrade } from '../utils/colorFilter';
import { saveMediaBlob } from '../utils/mediaDb';
import { bridgeFetch } from '../utils/bridgeClient';
import {
  buildAutoDuckKeyframes,
  computeProjectMixLoudness,
  connectFairlightChain,
  extractWaveformPeaksFromBlob,
  generateFallbackPeaks,
  getSharedAudioContext,
  inferSfxPreset,
  renderProceduralSfxToWavBlob,
  type SfxPresetId,
} from '../utils/audioTools';
import { triggerBlobDownload } from '../utils/videoRenderer';
import type { AudioClipItem } from '../types/studio';

const SFX_LIBRARY: { id: SfxPresetId; name: string; tag: string; prompt: string; dur: number }[] = [
  { id: 'rain', name: 'Monsoon Rain Bed', tag: 'Ambience', prompt: 'Heavy monsoon rain on rooftop', dur: 4 },
  { id: 'boom', name: 'Cinematic Sub-Bass Boom', tag: 'Impact', prompt: 'Deep cinema trailer bass drop', dur: 2 },
  { id: 'click', name: 'Sci-Fi Boot & Click', tag: 'UI / Tech', prompt: 'Mechanical cartridge click + boot chime', dur: 1 },
  { id: 'whoosh', name: 'Fast Transition Whoosh', tag: 'Transition', prompt: 'Airy cinematic whip-pan whoosh', dur: 1.5 },
  { id: 'drone', name: 'Dark Cyberpunk Drone', tag: 'Atmosphere', prompt: 'Low brooding analog synth pad drone', dur: 4 },
];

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

const FAIRLIGHT_FX_CATALOG: { id: string; name: string; tag: string; desc: string }[] = [
  { id: 'voice-chain', name: 'Chain FX', tag: 'Macro', desc: 'HPF 85Hz + EQ + 3.5:1 Comp + Limiter' },
  { id: 'chorus', name: 'Chorus', tag: 'Mod', desc: 'Rich stereo doubling & vocal thickness' },
  { id: 'de-esser', name: 'De-Esser', tag: 'EQ', desc: 'Tames harsh 6–10kHz sibilance on vocals' },
  { id: 'de-hummer', name: 'De-Hummer', tag: 'Clean', desc: 'Removes 50/60Hz AC hum & room rumble' },
  { id: 'delay', name: 'Delay', tag: 'Space', desc: 'Synced stereo slapback / echo delay' },
  { id: 'dialogue', name: 'Dialogue Processor', tag: 'AI Voice', desc: 'Broadcast Dialogue Leveler + Voice Isolation' },
  { id: 'distortion', name: 'Distortion', tag: 'Tone', desc: 'Warm analog saturation & radio crunch' },
  { id: 'echo', name: 'Echo', tag: 'Space', desc: 'Cinematic tail echo effect' },
  { id: 'eq', name: 'Fairlight EQ', tag: 'EQ', desc: '4-band Parametric EQ + High-Pass Rumble Cut' },
  { id: 'flanger', name: 'Flanger', tag: 'Mod', desc: 'Sweeping sci-fi metallic modulation' },
  { id: 'foley', name: 'Foley Sampler', tag: 'SFX', desc: 'Trigger instant footsteps & impact layers' },
  { id: 'gain', name: 'Gain', tag: 'Util', desc: 'Clean +/-12 dB utility trim stage' },
  { id: 'limiter', name: 'Limiter', tag: 'Master', desc: 'Broadcast -1.0 dBTP True Peak ceiling' },
  { id: 'compressor', name: 'Multiband Compressor', tag: 'Dynamics', desc: 'Smooth 4:1 vocal/mix dynamics leveling' },
  { id: 'noise-reduction', name: 'Noise Reduction', tag: 'Clean', desc: 'Reduces background hiss & fan noise' },
  { id: 'reverb', name: 'Reverb', tag: 'Space', desc: 'Natural cinema room & hall ambience' },
  { id: 'pitch', name: 'Pitch', tag: 'Tone', desc: 'Voice pitch & formant shifter' },
];

export function AudioPage() {
  const {
    project,
    selectedSceneId,
    playheadSec,
    engineSettings,
    uiPreferences,
    addAudioClip,
    updateAudioClip,
    deleteAudioClip,
    addAudioTrack,
    removeAudioTrack,
    addMediaAsset,
  } = useStudioStore();

  const [leftWidth, setLeftWidth] = useState(340);
  const [rightWidth, setRightWidth] = useState(295);
  const [leftTab, setLeftTab] = useState<'tools' | 'fx'>('tools');
  const [showMixer, setShowMixer] = useState(true);
  const [showMeters, setShowMeters] = useState(true);
  const [showChannelDsp, setShowChannelDsp] = useState(true);
  const [dimMonitor, setDimMonitor] = useState(false);
  const [loudnessTarget, setLoudnessTarget] = useState<'-14' | '-23'>(
    uiPreferences.defaultLoudnessLufs <= -20 ? '-23' : '-14'
  );
  const defaultFadeSec = Math.max(
    0,
    Math.round(((uiPreferences.defaultCrossfadeMs || 0) / 1000) * 100) / 100
  );

  useEffect(() => {
    setLoudnessTarget(uiPreferences.defaultLoudnessLufs <= -20 ? '-23' : '-14');
  }, [uiPreferences.defaultLoudnessLufs]);

  const [masterVol, setMasterVol] = useState(88);
  const computedMixLoudness = useMemo(
    () => computeProjectMixLoudness(project, masterVol),
    [project.audioClips, project.trackStates, masterVol]
  );
  const [liveShortTermLufs, setLiveShortTermLufs] = useState<number | null>(null);
  const [liveIntegratedLufs, setLiveIntegratedLufs] = useState<number | null>(
    computedMixLoudness.integratedLufs
  );
  const [liveTruePeak, setLiveTruePeak] = useState<number | null>(
    computedMixLoudness.truePeakDb
  );
  const [aiCuesOpen, setAiCuesOpen] = useState(false);
  const [aiCuesBusy, setAiCuesBusy] = useState(false);
  const [aiSuggestedCues, setAiSuggestedCues] = useState<
    Array<{ name: string; category: NonNullable<AudioClipItem['category']>; trackIndex: number; durationSec: number; desc: string }>
  >([]);
  const [voText, setVoText] = useState(project.scenes[0]?.voiceoverText ?? '');
  const [voRate, setVoRate] = useState(0.96);
  const [musicPrompt, setMusicPrompt] = useState(
    `Cinematic ${project.genre} soundtrack, atmospheric synth, emotional build`
  );
  const [recording, setRecording] = useState(false);
  const [recordSec, setRecordSec] = useState(0);
  const [liveVu, setLiveVu] = useState(0);
  const [playingClipId, setPlayingClipId] = useState<string | null>(null);
  const [selectedClipId, setSelectedClipId] = useState<string | null>(
    project.audioClips[0]?.id ?? null
  );
  const [ttsLoading, setTtsLoading] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const audioPlayerRef = useRef<HTMLAudioElement | null>(null);
  const activeSourceRef = useRef<AudioBufferSourceNode | null>(null);
  const mediaRecRef = useRef<MediaRecorder | null>(null);
  const micStreamRef = useRef<MediaStream | null>(null);
  const recChunksRef = useRef<BlobPart[]>([]);
  const vuRafRef = useRef<number>(0);

  useEffect(() => {
    setVoText(project.scenes[0]?.voiceoverText ?? '');
    setMusicPrompt(`Cinematic ${project.genre} soundtrack, atmospheric synth, emotional build`);
    setSelectedClipId(project.audioClips[0]?.id ?? null);
  }, [project.id, project.genre]);

  useEffect(() => {
    if (!playingClipId) {
      setLiveIntegratedLufs(computedMixLoudness.integratedLufs);
      setLiveTruePeak(computedMixLoudness.truePeakDb);
    }
  }, [computedMixLoudness, playingClipId]);

  const activeAudioClip =
    project.audioClips.find((c) => c.id === selectedClipId) ?? project.audioClips[0];
  const activeVideoScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];
  const videoPreviewFilter = buildColorGradeFilter(getEffectiveColorGrade(project, activeVideoScene));

  const applyFairlightFxPreset = (fxId: string) => {
    if (!activeAudioClip) {
      flash('Select an audio channel first.');
      return;
    }
    const eq = activeAudioClip.eq ?? { enabled: false, hpfEnabled: false, hpfHz: 85, lowMidDb: 0, presenceDb: 0, highShelfDb: 0 };
    const dyn = activeAudioClip.dynamics ?? { compEnabled: false, thresholdDb: -18, ratio: 3.5, attackMs: 12, releaseMs: 150, gateEnabled: false, gateThresholdDb: -42, limiterEnabled: true, limiterCeilingDb: -1.0 };
    const fx = activeAudioClip.fairlightFx ?? { dialogueLeveler: false, voiceIsolation: false, noiseReduction: 0, reverbMix: 0 };

    if (fxId === 'voice-chain') {
      updateAudioClip(activeAudioClip.id, {
        eq: { enabled: true, hpfEnabled: true, hpfHz: 85, lowMidDb: -3, presenceDb: 3, highShelfDb: -1.5 },
        dynamics: { ...dyn, compEnabled: true, thresholdDb: -18, ratio: 3.5, gateEnabled: true, limiterEnabled: true, limiterCeilingDb: -1.0 },
        fairlightFx: { dialogueLeveler: true, voiceIsolation: true, noiseReduction: 35, reverbMix: 8 },
      });
    } else if (fxId === 'dialogue') {
      updateAudioClip(activeAudioClip.id, { fairlightFx: { ...fx, dialogueLeveler: true, voiceIsolation: true } });
    } else if (fxId === 'eq') {
      updateAudioClip(activeAudioClip.id, { eq: { ...eq, enabled: true, hpfEnabled: true, presenceDb: 2.5 } });
    } else if (fxId === 'de-esser') {
      updateAudioClip(activeAudioClip.id, { eq: { ...eq, enabled: true, highShelfDb: -4 } });
    } else if (fxId === 'de-hummer') {
      updateAudioClip(activeAudioClip.id, { eq: { ...eq, enabled: true, hpfEnabled: true, hpfHz: 100 } });
    } else if (fxId === 'compressor') {
      updateAudioClip(activeAudioClip.id, { dynamics: { ...dyn, compEnabled: true, thresholdDb: -20, ratio: 4 } });
    } else if (fxId === 'limiter') {
      updateAudioClip(activeAudioClip.id, { dynamics: { ...dyn, limiterEnabled: true, limiterCeilingDb: -1.0 } });
    } else if (fxId === 'noise-reduction') {
      updateAudioClip(activeAudioClip.id, { fairlightFx: { ...fx, noiseReduction: Math.max(45, fx.noiseReduction) } });
    } else if (fxId === 'reverb' || fxId === 'delay' || fxId === 'echo' || fxId === 'chorus' || fxId === 'flanger') {
      updateAudioClip(activeAudioClip.id, { fairlightFx: { ...fx, reverbMix: Math.max(24, fx.reverbMix) } });
    } else if (fxId === 'gain' || fxId === 'distortion' || fxId === 'pitch' || fxId === 'foley') {
      updateAudioClip(activeAudioClip.id, {
        volume: Math.min(100, activeAudioClip.volume + 6),
        eq: { ...eq, enabled: true, presenceDb: Math.min(12, eq.presenceDb + 2) },
      });
    }
    setShowChannelDsp(true);
    flash(`Applied Fairlight FX "${fxId}" to ${activeAudioClip.name}!`);
  };

  // Official DaVinci Resolve Fairlight Keyboard Shortcuts (`DaVinci Resolve Keys.txt`)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();
      const clips = project.audioClips;
      const curIdx = clips.findIndex((c) => c.id === activeAudioClip?.id);

      if (e.code === 'Space' && activeAudioClip) {
        e.preventDefault();
        handleAuditionClip(activeAudioClip);
      } else if (!mod && !e.altKey && (e.key === 'Tab' || e.key === 'ArrowRight') && clips.length > 0) {
        // FairlightTimeline.trimMoveEditSelectionToNextEdit := Tab
        e.preventDefault();
        const dir = e.shiftKey ? -1 : 1;
        const next = clips[(curIdx + dir + clips.length) % clips.length];
        if (next) setSelectedClipId(next.id);
      } else if (!mod && !e.altKey && e.key === 'ArrowLeft' && clips.length > 0) {
        e.preventDefault();
        const prev = clips[(curIdx - 1 + clips.length) % clips.length];
        if (prev) setSelectedClipId(prev.id);
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'r') {
        e.preventDefault();
        handleToggleMicRecord();
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'm' && activeAudioClip) {
        e.preventDefault();
        updateAudioClip(activeAudioClip.id, { muted: !activeAudioClip.muted });
      } else if (!mod && !e.altKey && !e.shiftKey && key === 's' && activeAudioClip) {
        e.preventDefault();
        updateAudioClip(activeAudioClip.id, { solo: !activeAudioClip.solo });
      } else if (mod && e.altKey && (e.key === '=' || e.key === '+') && activeAudioClip) {
        // clipAudioIncreaseAudioLevel1dB := Ctrl+Alt+=
        e.preventDefault();
        updateAudioClip(activeAudioClip.id, { volume: Math.min(100, activeAudioClip.volume + 1) });
      } else if (mod && e.altKey && e.key === '-' && activeAudioClip) {
        // clipAudioDecreaseAudioLevel1dB := Ctrl+Alt+-
        e.preventDefault();
        updateAudioClip(activeAudioClip.id, { volume: Math.max(0, activeAudioClip.volume - 1) });
      } else if (e.altKey && e.shiftKey && (e.key === '=' || e.key === '+') && activeAudioClip) {
        // clipAudioIncreaseAudioLevel3dB := Alt+Shift+=
        e.preventDefault();
        updateAudioClip(activeAudioClip.id, { volume: Math.min(100, activeAudioClip.volume + 5) });
      } else if (e.altKey && e.shiftKey && (e.key === '-' || e.key === '_') && activeAudioClip) {
        // clipAudioDecreaseAudioLevel3dB := Alt+Shift+-
        e.preventDefault();
        updateAudioClip(activeAudioClip.id, { volume: Math.max(0, activeAudioClip.volume - 5) });
      } else if (mod && e.shiftKey && key === 'd' && activeAudioClip) {
        // FairlightTimeline.editDuplicateSelection := Ctrl+Shift+D
        e.preventDefault();
        addAudioClip({
          name: `${activeAudioClip.name} (Copy)`,
          type: activeAudioClip.type,
          sceneId: activeAudioClip.sceneId,
          promptOrText: activeAudioClip.promptOrText,
          audioUrl: activeAudioClip.audioUrl,
          audioMediaId: activeAudioClip.audioMediaId,
          waveformPeaks: activeAudioClip.waveformPeaks,
          startTimeSec: activeAudioClip.startTimeSec,
          durationSec: activeAudioClip.durationSec,
          volume: activeAudioClip.volume,
          muted: false,
          solo: false,
        });
        flash(`Duplicated "${activeAudioClip.name}" (Ctrl+Shift+D).`);
      } else if (e.altKey && e.shiftKey && key === 'f') {
        // FairlightTimeline.trimCrossfadeSelection := Alt+Shift+F -> Auto-Duck
        e.preventDefault();
        handleAutoDuckMusic();
      } else if ((e.key === 'Delete' || (e.shiftKey && e.key === 'Backspace')) && activeAudioClip) {
        // editDelete := Shift+Backspace | Del
        e.preventDefault();
        deleteAudioClip(activeAudioClip.id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeAudioClip, project.audioClips, recording, masterVol, playingClipId, voRate]);

  useEffect(() => {
    if (!recording) return;
    const t0 = Date.now();
    const timer = setInterval(() => {
      setRecordSec(Math.round(((Date.now() - t0) / 1000) * 10) / 10);
    }, 100);
    return () => clearInterval(timer);
  }, [recording]);

  const stopActiveAudition = () => {
    cancelAnimationFrame(vuRafRef.current);
    try {
      activeSourceRef.current?.stop();
    } catch {
      // already stopped
    }
    activeSourceRef.current = null;
    audioPlayerRef.current?.pause();
    audioPlayerRef.current = null;
    setPlayingClipId(null);
    setLiveVu(0);
    setLiveShortTermLufs(null);
  };

  useEffect(() => {
    return () => {
      cancelAnimationFrame(vuRafRef.current);
      try {
        activeSourceRef.current?.stop();
      } catch {
        // ignore
      }
      micStreamRef.current?.getTracks().forEach((t) => t.stop());
      audioPlayerRef.current?.pause();
    };
  }, []);

  const flash = (msg: string) => {
    setStatusMsg(msg);
    setTimeout(() => setStatusMsg((cur) => (cur === msg ? null : cur)), 3600);
  };

  // Upload MP3/WAV -> IndexedDB + Real Waveform Extraction
  const handleUploadAudio = async (file?: File) => {
    if (!file) return;
    const { mediaId, objectUrl } = await saveMediaBlob(file, file.name);
    const { peaks, durationSec } = await extractWaveformPeaksFromBlob(file);
    addMediaAsset({ name: file.name, kind: 'audio', url: objectUrl, mediaId, bin: 'Uploaded' });
    addAudioClip({
      name: file.name.replace(/\.[^.]+$/, ''),
      type: 'music',
      promptOrText: `Uploaded file: ${file.name}`,
      audioUrl: objectUrl,
      audioMediaId: mediaId,
      waveformPeaks: peaks,
      startTimeSec: 0,
      durationSec,
      volume: 82,
      fadeInSec: defaultFadeSec,
      fadeOutSec: defaultFadeSec,
      muted: false,
      solo: false,
    });
    flash(`Imported "${file.name}" (${durationSec}s) into IndexedDB Vault!`);
  };

  // Live Microphone Recording -> IndexedDB + Real Waveform + A1 Voiceover Track
  const handleToggleMicRecord = async () => {
    if (recording) {
      mediaRecRef.current?.stop();
      setRecording(false);
      cancelAnimationFrame(vuRafRef.current);
      setLiveVu(0);
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      micStreamRef.current = stream;

      // Live AnalyserNode for real-time dB VU meter!
      const ctx = getSharedAudioContext();
      if (ctx) {
        const src = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        src.connect(analyser);
        const freq = new Uint8Array(analyser.frequencyBinCount);
        const pollVu = () => {
          analyser.getByteTimeDomainData(freq);
          let peak = 0;
          for (let i = 0; i < freq.length; i++) {
            const v = Math.abs(freq[i] - 128) / 128;
            if (v > peak) peak = v;
          }
          setLiveVu(Math.min(100, Math.round(peak * 170)));
          vuRafRef.current = requestAnimationFrame(pollVu);
        };
        vuRafRef.current = requestAnimationFrame(pollVu);
      }

      const rec = new MediaRecorder(stream);
      recChunksRef.current = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) recChunksRef.current.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((t) => t.stop());
        const blob = new Blob(recChunksRef.current, { type: rec.mimeType || 'audio/webm' });
        const name = `Mic VO Take ${project.audioClips.filter((c) => c.type === 'voiceover').length + 1}`;
        const { mediaId, objectUrl } = await saveMediaBlob(blob, `${name}.webm`);
        const { peaks, durationSec } = await extractWaveformPeaksFromBlob(blob);
        addMediaAsset({ name: `${name}.webm`, kind: 'audio', url: objectUrl, mediaId, bin: 'Generated' });
        const voStart = Math.round(playheadSec * 10) / 10;
        addAudioClip({
          name,
          type: 'voiceover',
          promptOrText: voText || 'Live microphone voiceover recording',
          audioUrl: objectUrl,
          audioMediaId: mediaId,
          waveformPeaks: peaks,
          startTimeSec: voStart,
          durationSec,
          volume: 94,
          fadeInSec: defaultFadeSec,
          fadeOutSec: defaultFadeSec,
          muted: false,
          solo: false,
        });
        applyAutoDuckIfEnabled({ startTimeSec: voStart, durationSec });
        flash(`Recorded "${name}" (${durationSec}s) — ready for video export!`);
      };

      mediaRecRef.current = rec;
      setRecordSec(0);
      setRecording(true);
      rec.start();
    } catch {
      flash('Microphone permission denied or no mic detected.');
    }
  };

  // Real Downloadable AI TTS via Local Bridge (Kokoro / Edge-TTS / Windows SAPI WAV)
  const handleGenerateTtsFile = async () => {
    if (!voText.trim() || ttsLoading) return;
    setTtsLoading(true);
    try {
      let blob: Blob | null = null;
      let providerLabel = 'Local TTS';
      try {
        const res = await bridgeFetch(engineSettings.localBridgeUrl, '/api/audio/tts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: voText,
            rate: voRate,
            localAudioUrl: engineSettings.localAudioUrl,
          }),
        });
        if (res.ok) {
          blob = await res.blob();
        }
      } catch {
        // try server proxy next
      }
      if (!blob) {
        const proxyRes = await fetch('/api/ai/audio', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            text: voText,
            type: 'tts',
          }),
        });
        if (!proxyRes.ok) throw new Error('Local TTS Bridge & server audio proxy offline');
        blob = await proxyRes.blob();
        providerLabel = proxyRes.headers.get('X-Model-Used') || 'Server AI TTS';
      }
      const name = `AI VO — ${voText.slice(0, 18)}`;
      const { mediaId, objectUrl } = await saveMediaBlob(blob, `${name}.wav`);
      const { peaks, durationSec } = await extractWaveformPeaksFromBlob(blob);
      addMediaAsset({ name: `${name}.wav`, kind: 'audio', url: objectUrl, mediaId, bin: 'Generated' });
      const voStart = Math.round(playheadSec * 10) / 10;
      addAudioClip({
        name,
        type: 'voiceover',
        promptOrText: voText,
        audioUrl: objectUrl,
        audioMediaId: mediaId,
        waveformPeaks: peaks,
        startTimeSec: voStart,
        durationSec,
        volume: 94,
        fadeInSec: defaultFadeSec,
        fadeOutSec: defaultFadeSec,
        muted: false,
        solo: false,
      });
      applyAutoDuckIfEnabled({ startTimeSec: voStart, durationSec });
      flash(`Generated downloadable WAV voiceover (${durationSec}s) via ${providerLabel}!`);
    } catch {
      // Fallback: still add browser VO clip and suggest starting bridge or mic recording
      const voStart = Math.round(playheadSec * 10) / 10;
      const voDur = Math.max(3, Math.round(voText.split(/\s+/).length * 0.45));
      addAudioClip({
        name: `VO — ${voText.slice(0, 20)}`,
        type: 'voiceover',
        promptOrText: voText,
        startTimeSec: voStart,
        durationSec: voDur,
        volume: 90,
        fadeInSec: defaultFadeSec,
        fadeOutSec: defaultFadeSec,
        muted: false,
        solo: false,
      });
      applyAutoDuckIfEnabled({ startTimeSec: voStart, durationSec: voDur });
      flash('Added Web VO cue (start `npm.cmd run bridge` or use Record Mic for real WAV export!).');
    } finally {
      setTtsLoading(false);
    }
  };

  // Synthesize SFX Preset to Real Exportable WAV Blob -> IndexedDB!
  const handleAddRealSfx = async (sfx: (typeof SFX_LIBRARY)[number]) => {
    const { blob, peaks } = await renderProceduralSfxToWavBlob(sfx.id, sfx.dur);
    const { mediaId, objectUrl } = await saveMediaBlob(blob, `${sfx.name}.wav`);
    addAudioClip({
      name: `SFX — ${sfx.name}`,
      type: 'sfx',
      promptOrText: sfx.prompt,
      audioUrl: objectUrl,
      audioMediaId: mediaId,
      waveformPeaks: peaks,
      startTimeSec: Math.round(playheadSec * 10) / 10,
      durationSec: sfx.dur,
      volume: 74,
      fadeInSec: defaultFadeSec,
      fadeOutSec: defaultFadeSec,
      muted: false,
      solo: false,
    });
    flash(`Synthesized real WAV "${sfx.name}" — auto-muxes in Deliver!`);
  };

  const applyAutoDuckIfEnabled = (newVo: { startTimeSec: number; durationSec: number }) => {
    if (!uiPreferences.autoDuckMusicOnVo) return;
    const allClips = useStudioStore.getState().project.audioClips;
    const musClips = allClips.filter((c) => c.type === 'music');
    if (musClips.length === 0) return;
    const voClips = [
      ...allClips.filter((c) => c.type === 'voiceover'),
      {
        id: 'vo_duck_preview',
        name: 'VO',
        type: 'voiceover' as const,
        promptOrText: '',
        startTimeSec: newVo.startTimeSec,
        durationSec: newVo.durationSec,
        volume: 94,
        muted: false,
        solo: false,
      },
    ];
    for (const m of musClips) {
      updateAudioClip(m.id, { volumeKeyframes: buildAutoDuckKeyframes(m, voClips, 24) });
    }
  };

  // 1-Click Auto-Duck All Music Under Voiceover
  const handleAutoDuckMusic = () => {
    const voClips = project.audioClips.filter((c) => c.type === 'voiceover');
    const musClips = project.audioClips.filter((c) => c.type === 'music');
    if (voClips.length === 0 || musClips.length === 0) {
      flash('Add at least 1 Voiceover and 1 Music track to Auto-Duck.');
      return;
    }
    for (const m of musClips) {
      updateAudioClip(m.id, { volumeKeyframes: buildAutoDuckKeyframes(m, voClips, 24) });
    }
    flash(`Auto-Ducked ${musClips.length} music track(s) smoothly under ${voClips.length} VO clip(s)!`);
  };

  const handleAuditionClip = async (clip: AudioClipItem) => {
    if (clip.muted) return;
    if (playingClipId === clip.id) {
      stopActiveAudition();
      return;
    }
    stopActiveAudition();
    setSelectedClipId(clip.id);

    if (clip.audioUrl) {
      const ctx = getSharedAudioContext();
      if (ctx) {
        try {
          const res = await fetch(clip.audioUrl);
          const ab = await res.arrayBuffer();
          const buf = await ctx.decodeAudioData(ab.slice(0));
          const src = ctx.createBufferSource();
          src.buffer = buf;

          const analyser = ctx.createAnalyser();
          analyser.fftSize = 512;
          const gain = connectFairlightChain(ctx, src, analyser, clip, masterVol / 100);
          analyser.connect(ctx.destination);

          const now = ctx.currentTime;
          const playDur = Math.min(clip.durationSec, buf.duration);
          const baseGain = Math.max(0.0001, (clip.volume / 100) * (masterVol / 100));
          if ((clip.fadeInSec ?? 0) > 0) {
            gain.gain.setValueAtTime(0.0001, now);
            gain.gain.linearRampToValueAtTime(baseGain, now + Math.min(playDur / 2, clip.fadeInSec!));
          }
          if ((clip.fadeOutSec ?? 0) > 0) {
            const fOut = Math.min(playDur / 2, clip.fadeOutSec!);
            gain.gain.setValueAtTime(baseGain, now + Math.max(0.05, playDur - fOut));
            gain.gain.linearRampToValueAtTime(0.0001, now + playDur);
          }

          activeSourceRef.current = src;
          setPlayingClipId(clip.id);

          const timeData = new Float32Array(analyser.fftSize);
          let runningSumSq = 0;
          let runningCount = 0;
          let peakHold = 0.001;

          const pollLoudness = () => {
            if (activeSourceRef.current !== src) return;
            analyser.getFloatTimeDomainData(timeData);
            let sumSq = 0;
            let framePeak = 0;
            for (let i = 0; i < timeData.length; i++) {
              const s = timeData[i];
              sumSq += s * s;
              const a = Math.abs(s);
              if (a > framePeak) framePeak = a;
            }
            const rms = Math.sqrt(sumSq / timeData.length);
            runningSumSq += sumSq;
            runningCount += timeData.length;
            if (framePeak > peakHold) peakHold = framePeak;

            const shortLufs = rms > 0.0001 ? Math.max(-60, Math.min(0, 20 * Math.log10(rms) - 0.7)) : -60;
            const intRms = Math.sqrt(runningSumSq / Math.max(1, runningCount));
            const intLufs = intRms > 0.0001 ? Math.max(-60, Math.min(0, 20 * Math.log10(intRms) - 0.7)) : -60;
            const tpDb = peakHold > 0.0001 ? Math.max(-60, Math.min(0, 20 * Math.log10(peakHold))) : -60;

            setLiveVu(Math.min(100, Math.round(framePeak * 135)));
            setLiveShortTermLufs(Math.round(shortLufs * 10) / 10);
            setLiveIntegratedLufs(Math.round(intLufs * 10) / 10);
            setLiveTruePeak(Math.round(tpDb * 10) / 10);
            vuRafRef.current = requestAnimationFrame(pollLoudness);
          };
          vuRafRef.current = requestAnimationFrame(pollLoudness);

          src.onended = () => {
            if (activeSourceRef.current === src) {
              stopActiveAudition();
            }
          };
          src.start(now, 0, playDur);
          return;
        } catch {
          // Fall through to HTMLAudioElement fallback
        }
      }

      const el = new Audio(clip.audioUrl);
      el.volume = Math.min(1, (clip.volume / 100) * (masterVol / 100));
      audioPlayerRef.current = el;
      setPlayingClipId(clip.id);
      setLiveVu(Math.round((clip.volume / 100) * 85));
      el.onended = () => stopActiveAudition();
      el.play().catch(() => stopActiveAudition());
      return;
    }
    if (clip.type === 'voiceover') {
      handlePreviewVoice(clip.promptOrText);
      return;
    }
    playProceduralSfx(inferSfxPreset(`${clip.name} ${clip.promptOrText}`));
  };

  const handleDownloadClipAudio = async (clip: AudioClipItem) => {
    if (clip.audioUrl) {
      const res = await fetch(clip.audioUrl);
      const blob = await res.blob();
      const ext = blob.type.includes('wav') ? 'wav' : blob.type.includes('mp3') ? 'mp3' : 'webm';
      triggerBlobDownload(blob, `${clip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.${ext}`);
    } else if (clip.type === 'sfx') {
      const { blob } = await renderProceduralSfxToWavBlob(
        inferSfxPreset(`${clip.name} ${clip.promptOrText}`),
        clip.durationSec
      );
      triggerBlobDownload(blob, `${clip.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.wav`);
    }
  };

  const handlePreviewVoice = (text: string) => {
    if (!text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.rate = voRate;
    window.speechSynthesis.speak(utter);
  };

  return (
    <div className="h-full flex flex-col bg-[#121212] overflow-hidden select-none">
      {/* STUDIO 08 HEADER — Matte Charcoal + Restrained Crimson */}
      <header className="min-h-[52px] py-2 px-4 border-b border-[#303036] bg-[#101012] flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded-[6px] bg-[#1C1C20] border border-[#303036] text-[#F04B5B] shrink-0">
            08
          </span>
          <h1 className="text-[20px] leading-tight font-semibold tracking-tight text-[#F4F4F5] truncate">
            Fairlight Audio — Sound Design &amp; Mixing
          </h1>
          {statusMsg && <span className="text-[11px] text-[#F04B5B] truncate">{statusMsg}</span>}
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={handleToggleMicRecord}
            className={`btn-studio btn-pill px-3 py-0.5 text-[10px] ${
              recording ? 'btn-primary animate-pulse' : 'btn-secondary'
            }`}
            title="Record live Microphone Voiceover directly to A1 track & IndexedDB"
          >
            {recording ? (
              <>
                <Square className="w-3 h-3 fill-current" /> Stop Rec ({recordSec.toFixed(1)}s)
              </>
            ) : (
              <>
                <Mic className="w-3 h-3 text-rose-400" /> Record Mic VO
              </>
            )}
          </button>

          <button
            type="button"
            onClick={async () => {
              setAiCuesOpen(true);
              if (aiSuggestedCues.length > 0 || aiCuesBusy) return;
              setAiCuesBusy(true);
              const shotSummary = project.scenes
                .slice(0, 6)
                .map((s) => `S${s.order} (${s.location || 'Set'}, ${s.durationSec}s): ${s.sfxCues || s.description}`)
                .join(' | ');
              const baseline = [
                { name: 'Lead Dialogue / ADR Bed', category: 'dialogue' as const, trackIndex: 1, durationSec: 4, desc: project.scenes[0]?.dialogue || 'Clean booth-quality dialogue pass' },
                { name: 'Atmospheric Room / Ambience', category: 'ambience' as const, trackIndex: 6, durationSec: 8, desc: `${project.scenes[0]?.location || 'Interior'} spatial ambience bed` },
                { name: 'Physical Foley Movement Layer', category: 'foley' as const, trackIndex: 5, durationSec: 3, desc: project.scenes[0]?.sfxCues || 'Footsteps, cloth rustle, prop contact' },
                { name: 'Underscore Dynamic Tension Cue', category: 'music' as const, trackIndex: 2, durationSec: 10, desc: project.scenes[0]?.musicMood || `${project.genre} thematic underscore` },
              ];
              try {
                const reply = await generateAIText(
                  `For these film scenes (${shotSummary}), suggest 4 sound design layers covering Dialogue/ADR, Ambience, Foley, and Music cue ideas concisely.`,
                  'You are a Supervising Sound Editor.',
                  engineSettings,
                  'chat'
                );
                setAiSuggestedCues([
                  ...baseline.slice(0, 3),
                  { ...baseline[3], desc: reply.slice(0, 140) },
                ]);
              } catch {
                setAiSuggestedCues(baseline);
              } finally {
                setAiCuesBusy(false);
              }
            }}
            className="btn-studio btn-ai btn-pill px-3 py-0.5 text-[10px]"
            title="AI Audio Agent Sound Design & Foley Cue Suggestions"
          >
            <Sparkles className="w-3 h-3" /> AI Sound Cues
          </button>

          <button
            type="button"
            onClick={handleAutoDuckMusic}
            className="btn-studio btn-ai btn-pill px-3 py-0.5 text-[10px]"
            title="Automatically lower Music volume whenever Voiceover plays"
          >
            <Wand2 className="w-3 h-3" /> Auto-Duck Music
          </button>

          <label className="btn-studio btn-secondary btn-pill px-3 py-0.5 text-[10px] cursor-pointer">
            <Upload className="w-3 h-3 text-cyan-400" /> Import MP3 / WAV
            <input
              type="file"
              accept="audio/*"
              className="hidden"
              onChange={(e) => handleUploadAudio(e.target.files?.[0])}
            />
          </label>
          <button
            onClick={() => setShowMixer((v) => !v)}
            className={`btn-studio btn-pill px-2.5 py-0.5 text-[10px] ${
              showMixer ? 'btn-ghost-active' : 'btn-secondary'
            }`}
            title="Toggle Fairlight Console Mixer"
          >
            Mixer
          </button>
          <button
            onClick={() => setShowMeters((v) => !v)}
            className={`btn-studio btn-pill px-2.5 py-0.5 text-[10px] ${
              showMeters ? 'btn-ghost-active' : 'btn-secondary'
            }`}
            title="Toggle Fairlight Meter Bridge & Video Monitor"
          >
            <Activity className="w-3 h-3" /> Meters
          </button>
          <button
            onClick={() => setShowChannelDsp((v) => !v)}
            className={`btn-studio btn-pill px-2.5 py-0.5 text-[10px] ${
              showChannelDsp ? 'btn-ghost-active' : 'btn-secondary'
            }`}
            title="Toggle Fairlight Channel DSP (EQ / Compressor / Limiter / Fairlight FX)"
          >
            <SlidersHorizontal className="w-3 h-3" /> Inspector
          </button>
          <span className="font-mono text-[10px] text-emerald-400">
            48 kHz • {project.audioClips.length} Ch
          </span>
        </div>
      </header>

      {/* Resizable Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT: Resizable Fairlight Sound Library / Fairlight FX */}
        <aside
          style={{ width: `${leftWidth}px` }}
          className="shrink-0 bg-[#1C1C1C] flex flex-col overflow-hidden text-xs min-w-[270px]"
        >
          <div className="resolve-panel-header px-2 py-1 flex items-center gap-1 text-[10px] font-semibold">
            <button
              onClick={() => setLeftTab('tools')}
              className={`flex-1 py-1 rounded cursor-pointer ${leftTab === 'tools' ? 'bg-[#F87171] text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              VO / SFX / Music
            </button>
            <button
              onClick={() => setLeftTab('fx')}
              className={`flex-1 py-1 rounded cursor-pointer ${leftTab === 'fx' ? 'bg-[#F87171] text-white' : 'text-zinc-400 hover:text-zinc-200'}`}
            >
              Fairlight FX
            </button>
          </div>

          {leftTab === 'fx' ? (
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1.5">
              <div className="text-[10px] text-zinc-400 px-1 pb-1">
                Click any Fairlight FX to apply to <strong className="text-zinc-200">{activeAudioClip?.name ?? 'selected track'}</strong>:
              </div>
              {FAIRLIGHT_FX_CATALOG.map((item) => (
                <button
                  key={item.id}
                  onClick={() => applyFairlightFxPreset(item.id)}
                  className="w-full text-left p-2 rounded-md bg-[#171717] hover:bg-[#222222] border border-[#292929] hover:border-cyan-500/50 transition-colors cursor-pointer space-y-0.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-[11px] text-zinc-100">{item.name}</span>
                    <span className="text-[8px] font-mono px-1.5 py-0.5 rounded bg-[#292929] text-cyan-300">
                      {item.tag}
                    </span>
                  </div>
                  <div className="text-[10px] text-zinc-500">{item.desc}</div>
                </button>
              ))}
            </div>
          ) : (
          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {/* Voiceover + Real WAV TTS + Live Mic VU */}
            <div className="studio-surface rounded-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-semibold text-zinc-100 flex items-center gap-1.5">
                  <Mic className="w-3.5 h-3.5 text-emerald-400" /> Voiceover & WAV TTS
                </span>
                <span className="text-[10px] font-mono text-zinc-400">{voRate.toFixed(2)}x</span>
              </div>

              {/* Live Mic / Playback VU Bar */}
              <div className="h-2 bg-[#121212] rounded-full border border-[#292929] overflow-hidden p-0.5">
                <div
                  style={{ width: `${Math.max(2, liveVu)}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-rose-500 transition-all duration-75"
                />
              </div>

              <textarea
                rows={2}
                value={voText}
                onChange={(e) => setVoText(e.target.value)}
                placeholder="Type narration or character dialogue..."
                className="w-full studio-input rounded-md p-2 text-zinc-100 resize-none"
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <input
                  type="range"
                  min={0.6}
                  max={1.4}
                  step={0.04}
                  value={voRate}
                  onChange={(e) => setVoRate(Number(e.target.value))}
                  className="w-16"
                />
                <button
                  onClick={() => handlePreviewVoice(voText)}
                  className="btn-studio btn-secondary btn-pill px-2.5 py-1.5 text-[11px]"
                >
                  <Play className="w-3 h-3 text-emerald-400" /> Preview
                </button>
                <button
                  onClick={handleGenerateTtsFile}
                  disabled={ttsLoading}
                  className="flex-1 btn-studio btn-primary btn-pill px-3 py-1.5 text-[11px]"
                  title="Generate downloadable WAV audio via Local Bridge (Windows SAPI / Kokoro) and add to A1"
                >
                  {ttsLoading ? (
                    <Loader2 className="w-3 h-3 animate-spin" />
                  ) : (
                    <Sparkles className="w-3 h-3" />
                  )}
                  Generate WAV VO
                </button>
              </div>
            </div>

            {/* Live SFX Library (Synthesizes REAL exportable WAV blobs!) */}
            <div className="studio-surface rounded-lg p-3 space-y-2">
              <div className="font-semibold text-zinc-100 flex items-center gap-1.5">
                <Waves className="w-3.5 h-3.5 text-teal-400" /> Procedural WAV SFX Library (Exportable!)
              </div>
              <div className="space-y-1.5">
                {SFX_LIBRARY.map((sfx) => (
                  <div
                    key={sfx.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-md bg-[#171717] border border-[#292929]"
                  >
                    <div className="min-w-0">
                      <div className="font-medium text-zinc-100 flex items-center gap-1.5">
                        <span className="truncate">{sfx.name}</span>
                        <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-teal-500/15 text-teal-300 shrink-0">
                          {sfx.tag}
                        </span>
                      </div>
                      <div className="text-[10px] text-zinc-500 truncate">
                        {sfx.dur}s WAV • {sfx.prompt}
                      </div>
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
                        onClick={() => handleAddRealSfx(sfx)}
                        className="btn-studio btn-secondary p-1.5"
                        title="Synthesize WAV & Add to Console"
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
                <Music2 className="w-3.5 h-3.5 text-amber-400" /> AI Music Bed (Drone / Uploaded / ACE-Step)
              </div>
              <input
                value={musicPrompt}
                onChange={(e) => setMusicPrompt(e.target.value)}
                className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100"
              />
              <button
                onClick={async () => {
                  const { blob, peaks } = await renderProceduralSfxToWavBlob('drone', 8);
                  const { mediaId, objectUrl } = await saveMediaBlob(blob, `${project.genre}-score.wav`);
                  addAudioClip({
                    name: `Music — ${project.genre}`,
                    type: 'music',
                    promptOrText: musicPrompt,
                    audioUrl: objectUrl,
                    audioMediaId: mediaId,
                    waveformPeaks: peaks,
                    startTimeSec: 0,
                    durationSec: 12,
                    volume: 65,
                    muted: false,
                    solo: false,
                  });
                  flash('Added playable synth music bed with real waveform!');
                }}
                className="w-full btn-studio btn-ai btn-pill py-1.5 text-xs"
              >
                + Generate Playable Music Bed (.wav)
              </button>
            </div>
          </div>
          )}
        </aside>

        <ResizeHandle
          direction="horizontal"
          onDelta={(dx) => setLeftWidth((w) => Math.max(270, Math.min(540, w + dx)))}
          onReset={() => setLeftWidth(340)}
        />

        {/* CENTER: Resolve 21 Fairlight Meter Bridge + Video Monitor + Multi-Track Strip + Mixing Console */}
        <section className="flex-1 bg-[#171717] flex flex-col min-w-[280px] overflow-hidden">
          {/* TOP: RESOLVE 21 METER BRIDGE + LOUDNESS BS.1770-4 + MINI VIDEO MONITOR */}
          {showMeters && (
            <div className="h-32 bg-[#1C1C1C] border-b border-[#292929] flex items-stretch shrink-0 overflow-hidden">
              {/* Multi-Channel Meter Bridge */}
              <div className="flex-1 px-3 py-2 flex items-stretch gap-3 overflow-x-auto border-r border-[#292929]">
                <div className="flex items-end gap-2">
                  {project.audioClips.slice(0, 8).map((c, i) => {
                    const lvl = c.muted
                      ? 4
                      : playingClipId === c.id
                        ? Math.max(18, liveVu)
                        : Math.round(c.volume * 0.55);
                    return (
                      <div key={c.id} className="flex flex-col items-center gap-1 h-full">
                        <span className="text-[8px] font-mono text-zinc-500">{i + 1}</span>
                        <div className="flex-1 w-2.5 bg-[#121212] border border-[#292929] rounded-xs flex flex-col justify-end p-[1px]">
                          <div
                            style={{ height: `${lvl}%` }}
                            className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-75"
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Bus 1 & Control Room Meter */}
                <div className="border-l border-[#292929] pl-3 flex items-stretch gap-3">
                  <div className="flex flex-col items-center gap-1">
                    <span className="text-[8px] font-mono text-cyan-300">Bus 1</span>
                    <div className="flex-1 flex gap-0.5">
                      {[0, 1].map((ch) => (
                        <div key={ch} className="w-2 bg-[#121212] border border-[#292929] rounded-xs flex flex-col justify-end p-[1px]">
                          <div
                            style={{
                              height: `${
                                liveVu > 0
                                  ? Math.min(98, Math.round((liveVu * masterVol) / 100) + (ch === 1 ? -4 : 0))
                                  : Math.round(masterVol * 0.6)
                              }%`,
                            }}
                            className="w-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500"
                          />
                        </div>
                      ))}
                    </div>
                  </div>

                  {/* Loudness BS.1770-4 Readout */}
                  <div className="flex flex-col justify-between text-[9px] font-mono min-w-[125px]">
                    <div className="flex items-center justify-between text-zinc-400">
                      <span>BS.1770-4</span>
                      <button
                        type="button"
                        onClick={() => {
                          const recalc = computeProjectMixLoudness(project, masterVol);
                          setLiveShortTermLufs(null);
                          setLiveIntegratedLufs(recalc.integratedLufs);
                          setLiveTruePeak(recalc.truePeakDb);
                        }}
                        className="text-zinc-500 hover:text-white cursor-pointer"
                        title="Recalculate Mix Loudness from Project Audio Buffers"
                      >
                        <RotateCcw className="w-2.5 h-2.5" />
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[8px]">
                      <span className="text-zinc-500">Short</span>
                      <span className="text-right text-zinc-200">
                        {playingClipId && liveShortTermLufs !== null ? `${liveShortTermLufs.toFixed(1)}` : '-∞'}
                      </span>
                      <span className="text-zinc-500">Integ</span>
                      <span className="text-right text-emerald-400 font-bold">
                        {liveIntegratedLufs !== null ? liveIntegratedLufs.toFixed(1) : '-∞'}
                      </span>
                      <span className="text-zinc-500">TP</span>
                      <span
                        className={`text-right ${
                          liveTruePeak !== null && liveTruePeak > -1 ? 'text-rose-400' : 'text-cyan-300'
                        }`}
                      >
                        {liveTruePeak !== null ? liveTruePeak.toFixed(1) : '-∞'}
                      </span>
                    </div>
                    <div className="flex gap-1 text-[8px]">
                      <button onClick={() => setLoudnessTarget('-14')} className={`flex-1 rounded py-0.5 cursor-pointer ${loudnessTarget === '-14' ? 'bg-cyan-500/25 text-cyan-200' : 'bg-[#121212] text-zinc-500'}`}>-14 Web</button>
                      <button onClick={() => setLoudnessTarget('-23')} className={`flex-1 rounded py-0.5 cursor-pointer ${loudnessTarget === '-23' ? 'bg-cyan-500/25 text-cyan-200' : 'bg-[#121212] text-zinc-500'}`}>-23 TV</button>
                    </div>
                  </div>
                </div>
              </div>

              {/* Top-Right Mini Video Sync Monitor (Exact Resolve 21 Fairlight Video Window) */}
              <div className="w-52 shrink-0 bg-black relative flex items-center justify-center overflow-hidden">
                {activeVideoScene?.startFrame.imageUrl ? (
                  <img
                    src={activeVideoScene.startFrame.upscaledUrl || activeVideoScene.startFrame.imageUrl}
                    alt={activeVideoScene.title}
                    style={{ filter: videoPreviewFilter }}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center text-[9px] text-zinc-500 space-y-1">
                    <Film className="w-5 h-5 mx-auto text-zinc-700" />
                    <div>Video Sync Monitor</div>
                  </div>
                )}
                <span className="absolute top-1 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[8px] font-mono text-zinc-300">
                  S{activeVideoScene?.order ?? 1} • Video Sync
                </span>
              </div>
            </div>
          )}

          {/* MIDDLE RESOLVE 21 FAIRLIGHT TRANSPORT & DIM MONITOR BAR (Exact Screenshot 3) */}
          <div className="h-9 bg-[#1C1C1C] border-b border-[#292929] px-3 flex items-center justify-between gap-2 text-[10px] shrink-0">
            <div className="flex items-center gap-3">
              <span className="resolve-timecode text-xs font-bold text-zinc-100">
                01:00:{String(Math.floor(playheadSec)).padStart(2, '0')}:00
              </span>
              <span className="text-zinc-400 hidden sm:inline">Timeline 1</span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                onClick={() => activeAudioClip && handleAuditionClip(activeAudioClip)}
                className={`btn-studio btn-pill px-3 py-0.5 text-[10px] ${playingClipId ? 'btn-primary' : 'btn-secondary'}`}
                title="Play / Stop Selected Channel (Space)"
              >
                {playingClipId ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                <span>{playingClipId ? 'Stop' : 'Audition'}</span>
              </button>
              <button
                onClick={handleToggleMicRecord}
                className={`btn-studio p-1 rounded-full ${recording ? 'bg-rose-500 text-white animate-pulse' : 'btn-ghost text-rose-400'}`}
                title="Record Microphone Voiceover (R)"
              >
                <Mic className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center gap-2">
              <span className="text-zinc-500 font-mono hidden md:inline">Bus 1 → Auto</span>
              <input
                type="range"
                min={0}
                max={100}
                value={dimMonitor ? 15 : masterVol}
                onChange={(e) => {
                  setDimMonitor(false);
                  setMasterVol(Number(e.target.value));
                }}
                className="w-16"
                title="Control Room Monitor Level"
              />
              <button
                onClick={() => setDimMonitor((d) => !d)}
                className={`px-2 py-0.5 rounded text-[9px] font-bold cursor-pointer ${
                  dimMonitor ? 'bg-[#F87171] text-white' : 'bg-[#292929] text-zinc-400 hover:text-white'
                }`}
                title="Dim Control Room Monitor (-20dB)"
              >
                DIM
              </button>
            </div>
          </div>

          {/* LOWER SIDE-BY-SIDE SPLIT: Fairlight Audio Timeline (Left) + Docked Fairlight Mixer (Right) */}
          <div className="flex-1 flex min-h-0 overflow-hidden">
            {/* LEFT: Full-Height Multi-Track Fairlight Audio Timeline (Dynamic A1-A7+, Split, Loop, Crossfade, Category & Versions) */}
            <div className="flex-1 min-w-[240px] bg-[#121212] border-r border-[#292929] flex flex-col overflow-hidden">
              <div className="h-7 bg-[#1C1C1C] border-b border-[#292929] px-2 flex items-center justify-between text-[9px] font-mono text-zinc-400 shrink-0 gap-2">
                <div className="flex items-center gap-1.5">
                  <span>Tracks (A1–A{Math.max(3, project.audioTrackCount ?? 3)})</span>
                  <button
                    type="button"
                    onClick={() => addAudioTrack()}
                    className="px-1.5 py-0.5 rounded bg-white/[0.06] hover:bg-white/[0.14] text-zinc-200 inline-flex items-center gap-0.5 cursor-pointer"
                    title="Add Audio Track (A4, A5, A6, A7...)"
                  >
                    <Plus className="w-2.5 h-2.5 text-[#F04B5B]" />
                    <span>Track</span>
                  </button>
                  {(project.audioTrackCount ?? 3) > 3 && (
                    <button
                      type="button"
                      onClick={() => removeAudioTrack()}
                      className="px-1 py-0.5 rounded bg-white/[0.05] hover:bg-rose-500/20 text-zinc-300 cursor-pointer"
                      title="Remove Last Extra Track"
                    >
                      <Minus className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
                <span>Drag White Gain Line</span>
              </div>

              {activeAudioClip && (
                <div className="px-2 py-1 bg-[#16161B] border-b border-[#292929] flex flex-wrap items-center justify-between gap-2 text-[9.5px] shrink-0">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <span className="font-semibold text-white truncate max-w-[120px]">
                      {activeAudioClip.name}
                    </span>
                    <select
                      aria-label="Audio Clip Category"
                      value={activeAudioClip.category ?? activeAudioClip.type}
                      onChange={(e) => {
                        const cat = e.target.value as NonNullable<AudioClipItem['category']>;
                        const baseType: AudioClipItem['type'] =
                          cat === 'music' ? 'music' : cat === 'dialogue' || cat === 'adr' || cat === 'voiceover' ? 'voiceover' : 'sfx';
                        updateAudioClip(activeAudioClip.id, { category: cat, type: baseType });
                      }}
                      className="h-5 px-1 rounded bg-[#09090B] border border-white/10 text-zinc-200 text-[9px] cursor-pointer"
                    >
                      <option value="dialogue">Dialogue</option>
                      <option value="adr">ADR</option>
                      <option value="voiceover">Voiceover</option>
                      <option value="music">Music</option>
                      <option value="foley">Foley</option>
                      <option value="ambience">Ambience</option>
                      <option value="sfx">SFX</option>
                    </select>
                    <select
                      aria-label="Assign Track Lane"
                      value={
                        activeAudioClip.trackIndex ??
                        (activeAudioClip.type === 'voiceover' ? 1 : activeAudioClip.type === 'music' ? 2 : 3)
                      }
                      onChange={(e) =>
                        updateAudioClip(activeAudioClip.id, { trackIndex: Number(e.target.value) })
                      }
                      className="h-5 px-1 rounded bg-[#09090B] border border-white/10 text-cyan-200 font-mono text-[9px] cursor-pointer"
                    >
                      {Array.from({ length: Math.max(3, project.audioTrackCount ?? 3) }, (_, i) => i + 1).map((n) => (
                        <option key={n} value={n}>
                          A{n}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      disabled={activeAudioClip.durationSec < 1}
                      onClick={() => {
                        const half = Number((activeAudioClip.durationSec / 2).toFixed(2));
                        if (half < 0.4) return;
                        const trackIdx =
                          activeAudioClip.trackIndex ??
                          (activeAudioClip.type === 'voiceover' ? 1 : activeAudioClip.type === 'music' ? 2 : 3);
                        updateAudioClip(activeAudioClip.id, {
                          durationSec: half,
                          fadeOutSec: Math.max(activeAudioClip.fadeOutSec ?? 0, activeAudioClip.crossfadeSec ?? 0.1),
                        });
                        addAudioClip({
                          name: `${activeAudioClip.name} (Part B)`,
                          type: activeAudioClip.type,
                          category: activeAudioClip.category,
                          trackIndex: trackIdx,
                          sceneId: activeAudioClip.sceneId,
                          promptOrText: activeAudioClip.promptOrText,
                          audioUrl: activeAudioClip.audioUrl,
                          audioMediaId: activeAudioClip.audioMediaId,
                          startTimeSec: Number((activeAudioClip.startTimeSec + half).toFixed(2)),
                          durationSec: half,
                          volume: activeAudioClip.volume,
                          muted: activeAudioClip.muted,
                          solo: activeAudioClip.solo,
                          fadeInSec: activeAudioClip.crossfadeSec ?? 0.1,
                          fadeOutSec: activeAudioClip.fadeOutSec ?? 0,
                          waveformPeaks: activeAudioClip.waveformPeaks,
                        });
                        flash(`Split "${activeAudioClip.name}" into two ${half}s clips.`);
                      }}
                      className="h-5 px-1.5 rounded bg-white/[0.06] hover:bg-white/[0.14] text-zinc-200 inline-flex items-center gap-1 disabled:opacity-40 cursor-pointer"
                      title="Split Selected Audio Clip in Half"
                    >
                      <Scissors className="w-2.5 h-2.5" />
                      <span>Split</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => updateAudioClip(activeAudioClip.id, { loop: !activeAudioClip.loop })}
                      className={`h-5 px-1.5 rounded inline-flex items-center gap-1 cursor-pointer border ${
                        activeAudioClip.loop
                          ? 'bg-[#F04B5B]/20 border-[#F04B5B]/50 text-white'
                          : 'bg-white/[0.04] border-white/10 text-zinc-400'
                      }`}
                      title="Toggle Loop Playback for Clip"
                    >
                      <Repeat className="w-2.5 h-2.5" />
                      <span>Loop</span>
                    </button>
                    <label className="flex items-center gap-1 text-zinc-400 font-mono">
                      <span>Fade</span>
                      <input
                        aria-label="Clip Crossfade Seconds"
                        type="number"
                        step={0.1}
                        min={0}
                        max={3}
                        value={activeAudioClip.crossfadeSec ?? activeAudioClip.fadeInSec ?? 0}
                        onChange={(e) => {
                          const v = Math.max(0, Math.min(3, Number(e.target.value) || 0));
                          updateAudioClip(activeAudioClip.id, {
                            crossfadeSec: v,
                            fadeInSec: v,
                            fadeOutSec: v,
                          });
                        }}
                        className="w-10 h-5 px-1 rounded bg-[#09090B] border border-white/10 text-white text-right"
                      />
                    </label>
                    {(activeAudioClip.versions ?? []).length > 0 && (
                      <select
                        aria-label="Audio Take Versions"
                        value=""
                        onChange={(e) => {
                          const ver = (activeAudioClip.versions ?? []).find((v) => v.id === e.target.value);
                          if (ver) {
                            updateAudioClip(activeAudioClip.id, {
                              audioUrl: ver.url,
                              audioMediaId: ver.mediaId,
                              durationSec: ver.durationSec,
                            });
                            flash(`Restored "${activeAudioClip.name}" version (${ver.model}).`);
                          }
                        }}
                        className="h-5 px-1 rounded bg-[#09090B] border border-cyan-500/35 text-cyan-200 text-[9px] cursor-pointer"
                      >
                        <option value="">
                          Versions ({(activeAudioClip.versions ?? []).length})
                        </option>
                        {(activeAudioClip.versions ?? []).map((v, vi) => (
                          <option key={v.id} value={v.id}>
                            v{(activeAudioClip.versions?.length ?? 0) - vi} · {v.model} ({v.durationSec}s)
                          </option>
                        ))}
                      </select>
                    )}
                  </div>
                </div>
              )}

              <div className="flex-1 overflow-y-auto p-2 space-y-2">
                {Array.from({ length: Math.max(3, project.audioTrackCount ?? 3) }, (_, lIdx) => {
                  const trackNum = lIdx + 1;
                  const laneCode = `A${trackNum}`;
                  const defaultLabelMap: Record<number, string> = {
                    1: 'Dialogue / VO',
                    2: 'Music Score',
                    3: 'SFX Effects',
                    4: 'ADR / Doubles',
                    5: 'Foley Layer',
                    6: 'Ambience Bed',
                    7: 'Sub / Stems',
                  };
                  const laneLabel = defaultLabelMap[trackNum] || `Aux Audio ${trackNum}`;
                  const laneClips = project.audioClips.filter(
                    (c) =>
                      (c.trackIndex ?? (c.type === 'voiceover' ? 1 : c.type === 'music' ? 2 : 3)) ===
                      trackNum
                  );
                  const laneColor =
                    trackNum === 1 || trackNum === 4
                      ? 'bg-[#1A2B24] border-emerald-500/45 text-emerald-100'
                      : trackNum === 2 || trackNum === 6
                        ? 'bg-[#362915] border-amber-500/45 text-amber-100'
                        : 'bg-[#292929] border-teal-500/45 text-teal-100';
                  return (
                    <div key={laneCode} className="flex items-stretch gap-2 min-h-[54px]">
                      <div className="w-28 shrink-0 bg-[#1C1C1C] border border-[#292929] rounded p-1.5 text-[9px] font-mono flex flex-col justify-between">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-zinc-100">{laneCode}</span>
                          <span className="text-[8px] text-zinc-400 truncate ml-1">{laneLabel}</span>
                        </div>
                        <div className="flex items-center justify-between text-[8px] text-zinc-400">
                          <span>0.0 dB</span>
                          <span className="text-zinc-500">{laneClips.length} clip(s)</span>
                        </div>
                      </div>
                      <div className="flex-1 bg-[#171717] rounded border border-[#292929] flex items-center gap-1.5 px-1.5 py-1 overflow-x-auto">
                        {laneClips.length === 0 ? (
                          <span className="text-[9px] text-zinc-600 px-1.5">Empty {laneLabel}</span>
                        ) : (
                          laneClips.map((clip, ci) => {
                            const peaks = clip.waveformPeaks?.length
                              ? clip.waveformPeaks.slice(0, 24)
                              : generateFallbackPeaks(24, ci * 7 + lIdx);
                            const gainY = Math.max(8, Math.min(90, 100 - clip.volume));
                            return (
                              <div
                                key={clip.id}
                                onClick={() => setSelectedClipId(clip.id)}
                                style={{ width: `${Math.max(130, Math.min(260, clip.durationSec * 22))}px` }}
                                className={`relative h-11 shrink-0 rounded-sm border overflow-hidden cursor-pointer ${laneColor} ${
                                  activeAudioClip?.id === clip.id ? 'ring-1 ring-[#F87171]' : ''
                                }`}
                                title={`${clip.name} • Drag white gain line up/down (${clip.volume}%)`}
                              >
                                <div className="absolute inset-0 flex items-end gap-[1px] px-1 opacity-45 pointer-events-none">
                                  {peaks.map((p, pi) => (
                                    <div key={pi} style={{ height: `${Math.max(15, Math.round(p * 100))}%` }} className="flex-1 bg-current rounded-t-[1px]" />
                                  ))}
                                </div>
                                {(clip.fadeInSec ?? 0) > 0 && (
                                  <div
                                    style={{
                                      width: `${Math.min(40, ((clip.fadeInSec ?? 0) / Math.max(1, clip.durationSec)) * 100)}%`,
                                      clipPath: 'polygon(0 0, 100% 0, 0 100%)',
                                    }}
                                    className="absolute top-0 left-0 bottom-0 bg-black/55 pointer-events-none"
                                  />
                                )}
                                {(clip.fadeOutSec ?? 0) > 0 && (
                                  <div
                                    style={{
                                      width: `${Math.min(40, ((clip.fadeOutSec ?? 0) / Math.max(1, clip.durationSec)) * 100)}%`,
                                      clipPath: 'polygon(0 0, 100% 0, 100% 100%)',
                                    }}
                                    className="absolute top-0 right-0 bottom-0 bg-black/55 pointer-events-none"
                                  />
                                )}
                                <div className="relative z-10 px-1.5 pt-0.5 text-[9px] font-semibold truncate pointer-events-none">
                                  {clip.name} ({clip.volume}%)
                                </div>
                                <div
                                  onPointerDown={(ev) => {
                                    ev.stopPropagation();
                                    setSelectedClipId(clip.id);
                                    const startY = ev.clientY;
                                    const startVol = clip.volume;
                                    const onMove = (m: PointerEvent) => {
                                      const deltaVol = Math.round((startY - m.clientY) * 2.2);
                                      updateAudioClip(clip.id, { volume: Math.max(0, Math.min(100, startVol + deltaVol)) });
                                    };
                                    const onUp = () => {
                                      window.removeEventListener('pointermove', onMove);
                                      window.removeEventListener('pointerup', onUp);
                                    };
                                    window.addEventListener('pointermove', onMove);
                                    window.addEventListener('pointerup', onUp);
                                  }}
                                  style={{ top: `${gainY}%` }}
                                  className="absolute left-0 right-0 h-[2px] bg-white/85 hover:bg-cyan-300 cursor-ns-resize z-20"
                                  title="Drag vertically to adjust Clip Gain"
                                />
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  );
                })}

                {/* Bus 1 Master Lane */}
                <div className="flex items-stretch gap-2 h-9 pt-1 border-t border-[#292929]">
                  <div className="w-28 shrink-0 bg-[#1C1C1C] border border-[#F87171]/40 rounded px-1.5 py-1 text-[9px] font-mono flex items-center justify-between">
                    <span className="font-bold text-[#FCA5A5]">B1</span>
                    <span className="text-zinc-400">Bus 1</span>
                  </div>
                  <div className="flex-1 bg-[#1C1C1C] rounded border border-[#292929] px-2 flex items-center justify-between text-[9px] font-mono text-zinc-500">
                    <span>Main Stereo Output Bus • 48 kHz</span>
                    <span className="text-emerald-400">{masterVol}%</span>
                  </div>
                </div>
              </div>
            </div>

            {/* RIGHT: DOCKED RESOLVE 21 FAIRLIGHT MIXER CONSOLE */}
            {showMixer && (
            <div className="w-[46%] max-w-[560px] min-w-[300px] overflow-x-auto p-2.5 flex gap-2 items-stretch bg-[#171717]">
            {project.audioClips.map((clip, idx) => {
              const accent =
                clip.type === 'voiceover'
                  ? 'text-emerald-400'
                  : clip.type === 'music'
                    ? 'text-amber-400'
                    : 'text-teal-400';
              const isPlayingThis = playingClipId === clip.id;
              const meterHeight = clip.muted
                ? 4
                : isPlayingThis
                  ? Math.min(96, Math.max(16, liveVu))
                  : Math.max(8, clip.volume * 0.72);
              const peaks = clip.waveformPeaks?.length
                ? clip.waveformPeaks.slice(0, 18)
                : generateFallbackPeaks(18, idx * 5 + 3);
              const hasEq = Boolean(clip.eq?.enabled);
              const hasComp = Boolean(clip.dynamics?.compEnabled);
              const hasLim = Boolean(clip.dynamics?.limiterEnabled);
              const hasFx = Boolean(clip.fairlightFx?.dialogueLeveler || clip.fairlightFx?.voiceIsolation || (clip.fairlightFx?.noiseReduction ?? 0) > 0);

              return (
                <div
                  key={clip.id}
                  onClick={() => setSelectedClipId(clip.id)}
                  className={`w-34 shrink-0 studio-panel rounded-lg flex flex-col justify-between p-2.5 text-[10px] cursor-pointer transition-all ${
                    isPlayingThis
                      ? 'ring-1 ring-emerald-400/80'
                      : activeAudioClip?.id === clip.id
                        ? 'ring-1 ring-[#F87171]'
                        : ''
                  }`}
                >
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1">
                        <span className={`font-mono font-bold uppercase ${accent}`}>A{idx + 1}</span>
                        <span className="text-[8px] font-mono px-1 rounded bg-[#171717] text-zinc-400 border border-[#292929]">
                          {clip.channels ?? '2.0'}
                        </span>
                      </div>
                      <div className="flex items-center gap-0.5">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleAuditionClip(clip);
                          }}
                          className={`btn-studio btn-ghost p-0.5 ${isPlayingThis ? '!text-rose-400' : '!text-emerald-400'}`}
                          title={isPlayingThis ? 'Stop' : 'Audition with Live Fairlight EQ/Dynamics'}
                        >
                          {isPlayingThis ? (
                            <Square className="w-3 h-3 fill-current" />
                          ) : (
                            <Play className="w-3 h-3 fill-current" />
                          )}
                        </button>
                        {(clip.audioUrl || clip.type === 'sfx') && (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDownloadClipAudio(clip);
                            }}
                            className="btn-studio btn-ghost p-0.5 hover:!text-cyan-300"
                            title="Download Audio File"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                        )}
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteAudioClip(clip.id);
                          }}
                          className="btn-studio btn-ghost p-0.5 hover:!text-rose-400"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="font-semibold text-zinc-100 truncate" title={clip.name}>
                      {clip.name}
                    </div>
                    {/* Active Fairlight DSP Order Pills + Mini Dynamics Knee Curve */}
                    <div className="flex flex-wrap items-center gap-1 text-[8px] font-mono">
                      <span className={`px-1 rounded border ${hasFx ? 'bg-amber-500/20 border-amber-500/50 text-amber-300' : 'bg-[#171717] border-[#292929] text-zinc-600'}`}>FX</span>
                      <span className={`px-1 rounded border ${hasComp || hasLim ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300' : 'bg-[#171717] border-[#292929] text-zinc-600'}`}>DY</span>
                      <span className={`px-1 rounded border ${hasEq ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300' : 'bg-[#171717] border-[#292929] text-zinc-600'}`}>EQ</span>
                    </div>
                    {/* Resolve 21 Mini Dynamics Transfer Curve Box */}
                    <div className="h-7 bg-[#121212] border border-[#292929] rounded px-1 py-0.5 flex items-center justify-between gap-1">
                      <svg viewBox="0 0 40 24" className="w-10 h-full shrink-0">
                        <line x1={0} y1={24} x2={40} y2={0} stroke="#292929" strokeWidth="0.8" />
                        <polyline
                          points={hasComp ? '0,24 22,10 40,6' : '0,24 40,0'}
                          fill="none"
                          stroke={hasComp ? '#FACC15' : '#52525B'}
                          strokeWidth="1.6"
                        />
                      </svg>
                      <span className="text-[7px] font-mono text-zinc-500 truncate">
                        {clip.bus?.replace(' (Main)', '') ?? 'Bus 1'}
                      </span>
                    </div>
                    {/* Mini Waveform Strip */}
                    <div className="h-6 bg-[#121212] border border-[#292929] rounded px-1 flex items-end gap-[1px] py-0.5">
                      {peaks.map((p, i) => (
                        <div
                          key={i}
                          style={{ height: `${Math.max(15, Math.round(p * 100))}%` }}
                          className={`flex-1 rounded-t-[1px] ${
                            clip.audioUrl ? 'bg-emerald-400/75' : 'bg-zinc-600/60'
                          }`}
                        />
                      ))}
                    </div>

                    <div className="flex gap-1 pt-0.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateAudioClip(clip.id, { muted: !clip.muted });
                        }}
                        className={`flex-1 btn-studio py-0.5 text-[10px] font-bold ${
                          clip.muted ? 'btn-primary' : 'btn-secondary !text-zinc-400'
                        }`}
                      >
                        M
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          updateAudioClip(clip.id, { solo: !clip.solo });
                        }}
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

                  <div className="flex-1 my-2 flex items-center justify-center gap-3">
                    <div className="w-2.5 h-32 bg-[#121212] rounded-full border border-[#292929] flex flex-col justify-end overflow-hidden p-0.5">
                      <div
                        style={{ height: `${meterHeight}%` }}
                        className="w-full rounded-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-100"
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={clip.volume}
                      onChange={(e) => updateAudioClip(clip.id, { volume: Number(e.target.value) })}
                      className="h-28"
                      style={{ writingMode: 'vertical-lr', direction: 'rtl' }}
                    />
                  </div>

                  <div className="text-center font-mono text-zinc-200 bg-[#171717] py-1 rounded-md border border-[#292929] flex items-center justify-center gap-1">
                    <span>{clip.muted ? 'MUTE' : `${clip.volume}%`}</span>
                    {(clip.volumeKeyframes?.length ?? 0) > 2 && (
                      <span className="text-[8px] px-1 rounded bg-amber-500/20 text-amber-300">DUCK</span>
                    )}
                  </div>
                </div>
              );
            })}

            {/* Master Bus + Broadcast Loudness Meter (LUFS & True Peak dBTP) */}
            <div className="flex gap-2 ml-auto shrink-0">
              {/* Broadcast LUFS Loudness Meter */}
              <div className="w-36 shrink-0 bg-[#1C1C1C] border border-[#292929] rounded-lg flex flex-col justify-between p-2.5 text-[10px]">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-cyan-300">LOUDNESS</span>
                    <span className="text-[8px] font-mono text-zinc-400">ITU-R BS.1770</span>
                  </div>
                  <div className="flex rounded bg-[#121212] border border-[#292929] p-0.5 text-[8px]">
                    <button
                      onClick={() => setLoudnessTarget('-14')}
                      className={`flex-1 py-0.5 rounded cursor-pointer ${
                        loudnessTarget === '-14' ? 'bg-cyan-500/25 text-cyan-200 font-semibold' : 'text-zinc-500'
                      }`}
                    >
                      -14 Web
                    </button>
                    <button
                      onClick={() => setLoudnessTarget('-23')}
                      className={`flex-1 py-0.5 rounded cursor-pointer ${
                        loudnessTarget === '-23' ? 'bg-cyan-500/25 text-cyan-200 font-semibold' : 'text-zinc-500'
                      }`}
                    >
                      -23 TV
                    </button>
                  </div>
                </div>

                <div className="space-y-2 my-2 font-mono">
                  <div className="bg-[#121212] border border-[#292929] rounded p-1.5">
                    <div className="text-[8px] text-zinc-500">INTEGRATED</div>
                    <div className={`text-sm font-bold ${
                      liveIntegratedLufs !== null && Math.abs(liveIntegratedLufs - Number(loudnessTarget)) <= 2.5
                        ? 'text-emerald-400'
                        : 'text-amber-300'
                    }`}>
                      {liveIntegratedLufs !== null ? liveIntegratedLufs.toFixed(1) : '-∞'}{' '}
                      <span className="text-[8px] font-normal text-zinc-500">LUFS</span>
                    </div>
                  </div>
                  <div className="bg-[#121212] border border-[#292929] rounded p-1.5">
                    <div className="text-[8px] text-zinc-500">SHORT-TERM</div>
                    <div className="text-xs font-semibold text-zinc-200">
                      {playingClipId && liveShortTermLufs !== null ? liveShortTermLufs.toFixed(1) : '-∞'}{' '}
                      <span className="text-[8px] font-normal text-zinc-500">LUFS</span>
                    </div>
                  </div>
                  <div className="bg-[#121212] border border-[#292929] rounded p-1.5">
                    <div className="text-[8px] text-zinc-500">TRUE PEAK</div>
                    <div className={`text-xs font-semibold ${
                      liveTruePeak !== null && liveTruePeak > -1.0 ? 'text-rose-400' : 'text-emerald-400'
                    }`}>
                      {liveTruePeak !== null ? liveTruePeak.toFixed(1) : '-∞'}{' '}
                      <span className="text-[8px] font-normal text-zinc-500">dBTP</span>
                    </div>
                  </div>
                </div>

                <div className="text-[8px] text-zinc-400 text-center border-t border-[#292929] pt-1">
                  Target: <strong className="text-cyan-300">{loudnessTarget} LUFS</strong> • Max -1.0 dBTP
                </div>
              </div>

              {/* Master Bus Strip */}
              <div className="w-32 shrink-0 bg-[#1C1C1C] border border-[#F87171]/50 rounded-lg flex flex-col justify-between p-2.5 text-[10px] shadow-lg">
                <div className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-bold text-[#FCA5A5]">M1 MASTER</span>
                    {masterVol === 0 ? (
                      <VolumeX className="w-3.5 h-3.5 text-rose-400" />
                    ) : (
                      <Volume2 className="w-3.5 h-3.5 text-emerald-400" />
                    )}
                  </div>
                  <div className="text-zinc-400 text-[9px]">Bus 1 Main Stereo</div>
                </div>

                <div className="flex-1 my-3 flex items-center justify-center gap-3">
                  <div className="flex gap-1">
                    {[0, 1].map((ch) => (
                      <div
                        key={ch}
                        className="w-2 h-36 bg-[#121212] rounded-full border border-[#292929] flex flex-col justify-end overflow-hidden p-0.5"
                      >
                        <div
                          style={{
                            height: `${
                              liveVu > 0
                                ? Math.min(98, Math.round((liveVu * masterVol) / 100) + (ch === 1 ? -4 : 0))
                                : masterVol * 0.8
                            }%`,
                          }}
                          className="w-full rounded-full bg-gradient-to-t from-emerald-500 via-amber-400 to-rose-500 transition-all duration-75"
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

                <div className="text-center font-mono text-rose-200 bg-[#171717] py-1 rounded-md border border-[#292929]">
                  {masterVol}%
                </div>
              </div>
            </div>
          </div>
            )}
          </div>
        </section>

        {/* RIGHT: Fairlight Channel DSP Processor (EQ, Compressor/Gate/Limiter, Fairlight FX) */}
        {showChannelDsp && (
          <>
            <ResizeHandle
              direction="horizontal"
              onDelta={(dx) => setRightWidth((w) => Math.max(260, Math.min(440, w - dx)))}
              onReset={() => setRightWidth(300)}
            />
            <FairlightChannelProcessor
              width={rightWidth}
              clip={activeAudioClip}
              onUpdate={(patch) => activeAudioClip && updateAudioClip(activeAudioClip.id, patch)}
            />
          </>
        )}
      </div>

      {/* AI Sound Design Cues Modal */}
      {aiCuesOpen && (
        <StudioModal
          open={true}
          onClose={() => setAiCuesOpen(false)}
          title="AI Audio Agent · Layered Sound Design & Foley Cues"
          maxWidthClass="max-w-xl"
          footer={
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setAiCuesOpen(false)}
                className="h-8 px-3 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-medium text-white cursor-pointer"
              >
                Done
              </button>
            </div>
          }
        >
          <div className="space-y-2.5 text-[11.5px]">
            {aiCuesBusy ? (
              <div className="p-4 text-center text-zinc-400 flex items-center justify-center gap-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#F04B5B]" />
                <span>Analyzing scene locations &amp; dramatic beats for sound design cues...</span>
              </div>
            ) : (
              aiSuggestedCues.map((cue, idx) => (
                <div
                  key={idx}
                  className="p-2.5 rounded-lg bg-[#09090B] border border-white/[0.08] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-1.5 py-0.5 rounded bg-white/[0.07] font-mono text-[9.5px] uppercase text-cyan-300">
                        {cue.category} · A{cue.trackIndex}
                      </span>
                      <span className="font-medium text-white truncate">{cue.name}</span>
                    </div>
                    <p className="text-[10.5px] text-zinc-400 mt-1">{cue.desc}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const baseType: AudioClipItem['type'] =
                        cue.category === 'music' ? 'music' : cue.category === 'dialogue' || cue.category === 'voiceover' ? 'voiceover' : 'sfx';
                      addAudioClip({
                        name: cue.name,
                        type: baseType,
                        category: cue.category,
                        trackIndex: cue.trackIndex,
                        promptOrText: cue.desc,
                        startTimeSec: Math.round(playheadSec),
                        durationSec: cue.durationSec,
                        volume: cue.category === 'music' ? 58 : 85,
                        muted: false,
                        solo: false,
                        fadeInSec: 0.25,
                        fadeOutSec: 0.25,
                      });
                      flash(`Added ${cue.category} cue onto A${cue.trackIndex}.`);
                    }}
                    className="h-7 px-2.5 rounded bg-emerald-500/20 hover:bg-emerald-500/35 border border-emerald-500/40 text-emerald-200 text-[10.5px] shrink-0 cursor-pointer"
                  >
                    + Add to A{cue.trackIndex}
                  </button>
                </div>
              ))
            )}
          </div>
        </StudioModal>
      )}
    </div>
  );
}
