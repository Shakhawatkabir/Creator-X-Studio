import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Film,
  ListChecks,
  Palette,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  SkipBack,
  SkipForward,
  Square,
  Subtitles,
  Trash2,
  Users,
  Volume2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import {
  buildColorGradeFilter,
  getClipColorClasses,
  getEffectiveColorGrade,
} from '../utils/colorFilter';
import { renderAnimaticPreviewFallback, triggerBlobDownload } from '../utils/videoRenderer';
import { bridgeFetch } from '../utils/bridgeClient';
import { computeProjectMixLoudness, renderMasterAudioToWavBlob } from '../utils/audioTools';
import { saveMediaBlob } from '../utils/mediaDb';
import { ResizeHandle } from '../components/ui/ResizeHandle';
import { CanvasViewport } from '../components/ui/CanvasViewport';
import { StudioModal } from '../design';
import { getShotSyncStatus } from '../services/projectGraph';
import type {
  CustomExportPreset,
  DataBurnInSettings,
  ExportAssetItem,
  PersistedRenderJob,
} from '../types/studio';
import {
  exportAllPromptsTxt,
  exportCharacterBibleJson,
  exportCmx3600Edl,
  exportColorCubeLut,
  exportColorPresetJson,
  exportDaVinciFcpxml,
  exportFullProjectJson,
  exportIdeaAndStoryMarkdown,
  exportStoryboardCsv,
  exportSubtitlesSrt,
} from '../utils/exporters';

function toTc(sec: number, fps: number) {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  const f = Math.floor((sec - Math.floor(sec)) * fps);
  return [h, m, s, f].map((n) => String(n).padStart(2, '0')).join(':');
}

export function DeliverPage() {
  const {
    project,
    systemPreferences,
    uiPreferences,
    engineSettings,
    localBridgeOnline,
    selectedSceneId,
    setSelectedSceneId,
    setRenderQueue,
    addExportAsset,
    updateExportAsset,
    addCustomExportPreset,
    deleteCustomExportPreset,
    addMediaAsset,
  } = useStudioStore();
  const totalSec = Math.max(1, project.scenes.reduce((acc, s) => acc + s.durationSec, 0));

  // Resizable dimensions
  const [leftWidth, setLeftWidth] = useState(340);
  const [rightWidth, setRightWidth] = useState(275);
  const [bottomHeight, setBottomHeight] = useState(124);

  const [settingsTab, setSettingsTab] = useState<'video' | 'audio' | 'file' | 'assets'>('video');
  const [preset, setPreset] = useState('Custom Export');
  const [fileName, setFileName] = useState(
    project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled'
  );

  useEffect(() => {
    setFileName(
      project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled'
    );
    setFps(project.fps);
  }, [project.id, project.fps]);
  const [location, setLocation] = useState('C:/CreatorX/Exports');
  const [renderMode, setRenderMode] = useState<'single' | 'individual'>('single');
  const [exportVideo, setExportVideo] = useState(true);
  const [exportAudio, setExportAudio] = useState(true);
  const [format, setFormat] = useState('MP4');
  const [codec, setCodec] = useState('H.264');
  const [resolution, setResolution] = useState('1920x1080');
  const [fps, setFps] = useState<number>(project.fps);
  const [quality, setQuality] = useState('26');
  const [renderRange, setRenderRange] = useState('Entire Timeline');
  const [encoder, setEncoder] = useState<'Auto' | 'Native' | 'Intel QuickSync'>('Auto');
  const [networkOptimization, setNetworkOptimization] = useState(true);
  const [chaptersFromMarkers, setChaptersFromMarkers] = useState(false);
  const [encodingProfile, setEncodingProfile] = useState<'Auto' | 'Main' | 'High' | 'High 4:2:2'>('Auto');
  const [keyFrameMode, setKeyFrameMode] = useState<'auto' | 'every'>('auto');
  const [keyFrameEvery, setKeyFrameEvery] = useState(30);
  const [frameReordering, setFrameReordering] = useState(true);
  const [rateControl, setRateControl] = useState<'ICQ' | 'CBR' | 'VBR'>('ICQ');
  const [encodePreset, setEncodePreset] = useState<'Balance' | 'Quality' | 'Speed'>('Balance');
  const [entropyMode, setEntropyMode] = useState<'Auto' | 'CABAC' | 'CAVLC'>('Auto');
  const [deliverZoom, setDeliverZoom] = useState(28);
  const [audioCodec, setAudioCodec] = useState<'AAC' | 'Linear PCM (WAV)' | 'Opus'>('AAC');
  const [audioBitrate, setAudioBitrate] = useState<'192' | '320'>('320');
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [forceHighestSizing, setForceHighestSizing] = useState(true);
  const [forceHighestDebayer, setForceHighestDebayer] = useState(true);
  const [bypassReencode, setBypassReencode] = useState(true);
  const [burnIn, setBurnIn] = useState<DataBurnInSettings>({
    enabled: false,
    showTimecode: true,
    showFrameNumber: true,
    showClipName: true,
    showProjectTitle: false,
    watermarkText: '',
  });
  const [audioOnlyBusy, setAudioOnlyBusy] = useState(false);

  const queue: PersistedRenderJob[] = project.renderQueue ?? [];
  const exportHistory: ExportAssetItem[] = project.exportHistory ?? [];
  const customPresets: CustomExportPreset[] = project.customExportPresets ?? [];
  const queueRef = useRef<PersistedRenderJob[]>(queue);
  queueRef.current = queue;
  const cancelRequestedIdsRef = useRef<Set<string>>(new Set());

  const updateQueue = (updater: (prev: PersistedRenderJob[]) => PersistedRenderJob[]) => {
    const next = updater(queueRef.current);
    queueRef.current = next;
    setRenderQueue(next);
  };

  const [rendering, setRendering] = useState(false);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [targetBucket, setTargetBucket] = useState<'Drafts' | 'Approved' | 'Final'>('Drafts');
  const [expandedLogJobId, setExpandedLogJobId] = useState<string | null>(null);
  const [newPresetName, setNewPresetName] = useState('');
  const [showSavePreset, setShowSavePreset] = useState(false);
  const [overwriteConflict, setOverwriteConflict] = useState<{
    existingName: string;
    nextVersionedBase: string;
  } | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [bypassPreviewGrade, setBypassPreviewGrade] = useState(false);
  const [canvasFullScreen, setCanvasFullScreen] = useState(false);
  const [folderMenuOpen, setFolderMenuOpen] = useState(false);
  const locationInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!canvasFullScreen) return;
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setCanvasFullScreen(false);
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [canvasFullScreen]);

  const activeIdx = Math.max(0, project.scenes.findIndex((s) => s.id === selectedSceneId));
  const activeScene = project.scenes[activeIdx] ?? project.scenes[0];
  const inSec = project.markInSec ?? 0;
  const outSec = project.markOutSec ?? totalSec;
  const rangeDuration = Math.max(1, outSec - inSec);

  const getScenesForRenderRange = () => {
    if (renderRange === 'Selected Scene Only' && activeScene) return [activeScene];
    if (renderRange === 'In/Out Range' && (project.markInSec != null || project.markOutSec != null)) {
      let cur = 0;
      const hit = project.scenes.filter((s) => {
        const start = cur;
        const end = cur + s.durationSec;
        cur = end;
        return end > inSec && start < outSec;
      });
      return hit.length > 0 ? hit : project.scenes;
    }
    return project.scenes;
  };
  const cssFilter = bypassPreviewGrade
    ? 'none'
    : buildColorGradeFilter(getEffectiveColorGrade(project, activeScene));
  const estMb = (totalSec * (resolution.includes('3840') ? 3.8 : 1.4)).toFixed(2);

  const stepClip = (delta: number) => {
    if (project.scenes.length === 0) return;
    const nextIdx = (activeIdx + delta + project.scenes.length) % project.scenes.length;
    setSelectedSceneId(project.scenes[nextIdx].id);
  };

  useEffect(() => {
    if (!isPlaying || project.scenes.length === 0) return;
    const timer = setTimeout(() => {
      if (activeIdx + 1 < project.scenes.length) setSelectedSceneId(project.scenes[activeIdx + 1].id);
      else if (loop) setSelectedSceneId(project.scenes[0].id);
      else setIsPlaying(false);
    }, Math.max(1200, (activeScene?.durationSec ?? 3) * 500));
    return () => clearTimeout(timer);
  }, [isPlaying, activeIdx, activeScene, project.scenes, loop, setSelectedSceneId]);

  // Official DaVinci Resolve Deliver Page Keyboard Shortcuts (`DaVinci Resolve Keys.txt`)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mod = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      if (mod && e.shiftKey && e.key === 'Enter') {
        e.preventDefault();
        handleRenderAll();
      } else if (mod && !e.shiftKey && e.key === 'Enter') {
        e.preventDefault();
        handleAddToQueue();
      } else if (e.shiftKey && !mod && !e.altKey && key === 'd') {
        // viewBypassColorGrades := Shift+D
        e.preventDefault();
        setBypassPreviewGrade((b) => !b);
      } else if (mod && e.key === '/') {
        // controlLoop := Ctrl+/
        e.preventDefault();
        setLoop((l) => !l);
      } else if (e.code === 'Space') {
        e.preventDefault();
        setIsPlaying((p) => !p);
      } else if (!mod && !e.altKey && !e.shiftKey && key === 'k') {
        setIsPlaying(false);
      } else if (!mod && !e.altKey && !e.shiftKey && (e.key === 'ArrowUp' || e.key === 'ArrowLeft' || key === 'j')) {
        e.preventDefault();
        stepClip(-1);
      } else if (!mod && !e.altKey && !e.shiftKey && (e.key === 'ArrowDown' || e.key === 'ArrowRight' || key === 'l')) {
        e.preventDefault();
        stepClip(1);
      } else if (e.key === 'Home' && project.scenes[0]) {
        e.preventDefault();
        setSelectedSceneId(project.scenes[0].id);
      } else if (e.key === 'End' && project.scenes.length > 0) {
        e.preventDefault();
        setSelectedSceneId(project.scenes[project.scenes.length - 1].id);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeIdx, project.scenes, queue, rendering, fileName, format, codec, resolution, fps, renderMode, preset]);

  const applyPreset = (name: string) => {
    setPreset(name);
    const matchedCustom = customPresets.find((cp) => cp.name === name);
    if (matchedCustom) {
      setExportVideo(matchedCustom.exportVideo);
      setExportAudio(matchedCustom.exportAudio);
      setFormat(matchedCustom.format);
      setCodec(matchedCustom.codec);
      setResolution(matchedCustom.resolution);
      setFps(matchedCustom.fps);
      setAudioCodec(matchedCustom.audioCodec);
      setAudioBitrate(matchedCustom.audioBitrate);
      return;
    }
    if (name === 'YouTube 1080p') {
      setExportVideo(true); setExportAudio(true); setFormat('MP4'); setCodec('H.264'); setResolution('1920x1080');
    } else if (name === 'YouTube 4K') {
      setExportVideo(true); setExportAudio(true); setFormat('MP4'); setCodec('H.265'); setResolution('3840x2160');
    } else if (name === 'Reels / TikTok 9:16') {
      setExportVideo(true); setExportAudio(true); setFormat('MP4'); setCodec('H.264'); setResolution('1080x1920');
    } else if (name === 'Square 1:1 (1080x1080)') {
      setExportVideo(true); setExportAudio(true); setFormat('MP4'); setCodec('H.264'); setResolution('1080x1080');
    } else if (name === 'Cinema Scope 2.39:1') {
      setExportVideo(true); setExportAudio(true); setFormat('MP4'); setCodec('H.265'); setResolution('2560x1072');
    } else if (name === 'ProRes Master') {
      setExportVideo(true); setExportAudio(true); setFormat('QuickTime'); setCodec('ProRes 422 HQ'); setResolution('1920x1080');
    } else if (name === 'Audio Only (WAV Master)') {
      setExportVideo(false); setExportAudio(true); setFormat('WAV'); setAudioCodec('Linear PCM (WAV)'); setSettingsTab('audio');
    }
  };

  const inferAspectRatio = (res: string): '16:9' | '9:16' | '1:1' | '2.39:1' => {
    if (res === '1080x1920') return '9:16';
    if (res === '1080x1080') return '1:1';
    if (res === '2560x1072') return '2.39:1';
    return '16:9';
  };

  const handleSaveCustomPreset = () => {
    const trimmed = newPresetName.trim();
    if (!trimmed) return;
    addCustomExportPreset({
      name: trimmed,
      format,
      codec,
      resolution,
      aspectRatio: inferAspectRatio(resolution),
      fps,
      exportVideo,
      exportAudio,
      audioCodec,
      audioBitrate,
    });
    setPreset(trimmed);
    setNewPresetName('');
    setShowSavePreset(false);
  };

  const handleDirectAudioOnlyExport = async () => {
    if (audioOnlyBusy) return;
    setAudioOnlyBusy(true);
    try {
      const rate = systemPreferences.audioSampleRate || 48000;
      const wavBlob = await renderMasterAudioToWavBlob(project, rate);
      triggerBlobDownload(wavBlob, `${fileName || 'master'}-${Math.round(rate / 1000)}khz-master.wav`);
    } finally {
      setAudioOnlyBusy(false);
    }
  };

  const resolvePlannedFileName = (base: string) => {
    const isAudioOnly = !exportVideo && exportAudio;
    if (isAudioOnly) return `${base}-master.wav`;
    const effectiveExt =
      !localBridgeOnline && (format === 'MP4' || format === 'QuickTime')
        ? 'webm'
        : format === 'QuickTime'
          ? 'mov'
          : format.toLowerCase();
    return `${base}.${effectiveExt}`;
  };

  const commitAddToQueue = (overrideBaseName?: string) => {
    const isAudioOnly = !exportVideo && exportAudio;
    const base = (overrideBaseName ?? fileName).trim() || 'untitled';
    const plannedFile = resolvePlannedFileName(base);
    const engineNote =
      !isAudioOnly && !localBridgeOnline && (format === 'MP4' || format === 'QuickTime')
        ? `Requested ${format}/${codec}; Browser renderer delivers native WebM because Local Bridge FFmpeg is offline.`
        : `Queued ${isAudioOnly ? 'WAV 48kHz Audio Master' : `${format}/${codec} @ ${resolution} ${fps}fps`}.`;
    updateQueue((prev) => [
      ...prev,
      {
        id: `job_${Date.now()}`,
        fileName: plannedFile,
        preset,
        format: isAudioOnly ? 'WAV' : !localBridgeOnline && format !== 'WebM' ? 'WebM (Browser)' : format,
        codec: isAudioOnly ? 'Linear PCM 48kHz' : codec,
        resolution: isAudioOnly ? 'Audio Only' : resolution,
        fps,
        mode: renderMode,
        exportVideo,
        exportAudio,
        status: 'queued',
        progress: 0,
        logs: [`[${new Date().toLocaleTimeString()}] ${engineNote}`],
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const handleAddToQueue = () => {
    const base = fileName.trim() || 'untitled';
    const plannedFile = resolvePlannedFileName(base);
    const existingDuplicate =
      exportHistory.some((h) => h.status === 'completed' && h.fileName === plannedFile) ||
      queue.some((q) => q.status === 'done' && q.fileName === plannedFile);
    if (existingDuplicate) {
      const stripped = base.replace(/-v\d+$/, '');
      const versionMatch = /-v(\d+)$/.exec(base);
      const nextNum = versionMatch ? Number(versionMatch[1]) + 1 : 2;
      setOverwriteConflict({
        existingName: plannedFile,
        nextVersionedBase: `${stripped}-v${nextNum}`,
      });
      return;
    }
    commitAddToQueue();
  };

  const appendJobLog = (jobId: string, line: string) => {
    const stamped = `[${new Date().toLocaleTimeString()}] ${line}`;
    updateQueue((prev) =>
      prev.map((j) => (j.id === jobId ? { ...j, logs: [...(j.logs ?? []), stamped] } : j))
    );
  };

  const maybeTranscodeViaFfmpeg = async (
    webmBlob: Blob,
    job: PersistedRenderJob,
    baseName: string
  ): Promise<{ blob: Blob; filename: string; containerLabel: string; note?: string }> => {
    if (localBridgeOnline && (job.format === 'MP4' || job.format === 'QuickTime')) {
      try {
        const params = new URLSearchParams({
          format: job.format,
          codec: job.codec,
          fps: String(job.fps),
          quality,
        });
        const res = await bridgeFetch(
          engineSettings.localBridgeUrl,
          `/api/render/transcode?${params.toString()}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'video/webm' },
            body: webmBlob,
          }
        );
        if (res.ok) {
          const outBlob = await res.blob();
          const ext = job.format === 'QuickTime' ? 'mov' : 'mp4';
          return {
            blob: outBlob,
            filename: `${baseName}.${ext}`,
            containerLabel: job.format,
            note: `Transcoded to ${job.format} via Local Bridge FFmpeg.`,
          };
        }
        return {
          blob: webmBlob,
          filename: `${baseName}.webm`,
          containerLabel: 'WebM (Fallback)',
          note: `Local Bridge FFmpeg returned HTTP ${res.status}; delivered native WebM container.`,
        };
      } catch (err) {
        return {
          blob: webmBlob,
          filename: `${baseName}.webm`,
          containerLabel: 'WebM (Fallback)',
          note: `Local Bridge FFmpeg unavailable (${err instanceof Error ? err.message : 'network error'}); delivered native WebM.`,
        };
      }
    }
    return {
      blob: webmBlob,
      filename: `${baseName}.webm`,
      containerLabel: 'WebM',
      note: 'Rendered natively in browser WebM container.',
    };
  };

  const persistExportOutput = async (
    blob: Blob,
    outFileName: string,
    job: PersistedRenderJob,
    durationSec: number,
    renderDurationMs: number,
    width?: number,
    height?: number
  ) => {
    let mediaId: string | undefined;
    let objectUrl: string | undefined;
    try {
      const saved = await saveMediaBlob(blob, outFileName);
      mediaId = saved.mediaId;
      objectUrl = saved.objectUrl;
      addMediaAsset({
        name: outFileName,
        kind: !job.exportVideo && job.exportAudio ? 'audio' : 'video',
        url: objectUrl,
        mediaId,
        bin: 'Generated',
        vaultFolder: `07_Final_Exports/${targetBucket}`,
        sizeBytes: blob.size,
        width,
        height,
        durationSec,
        format: outFileName.split('.').pop()?.toUpperCase(),
        status: targetBucket === 'Drafts' ? 'draft' : 'approved',
      });
    } catch {
      // Export download still proceeds even if IndexedDB quota is constrained
    }

    addExportAsset({
      fileName: outFileName,
      preset: job.preset,
      format: outFileName.split('.').pop()?.toUpperCase() || job.format,
      codec: job.codec,
      resolution: job.resolution,
      fps: job.fps,
      folderBucket: targetBucket,
      sizeBytes: blob.size,
      durationSec,
      sourceSequenceVersion: `seq-${project.scenes.length}shots-v${project.pipelineSchemaVersion ?? 3}`,
      colorVersion: project.colorStills?.length ? `stills-${project.colorStills.length}` : 'default',
      audioVersion: `clips-${project.audioClips.length}`,
      renderDurationMs,
      status: 'completed',
      mediaId,
      url: objectUrl,
    });
  };

  const handleCancelJob = (jobId: string) => {
    const existing = queueRef.current.find((j) => j.id === jobId);
    if (!existing) return;
    if (existing.status === 'rendering') {
      cancelRequestedIdsRef.current.add(jobId);
      appendJobLog(jobId, 'Cancellation requested by user...');
      return;
    }
    updateQueue((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'cancelled',
              etaSec: undefined,
              logs: [...(j.logs ?? []), `[${new Date().toLocaleTimeString()}] Job cancelled while queued.`],
            }
          : j
      )
    );
  };

  const handleRetryJob = (jobId: string) => {
    cancelRequestedIdsRef.current.delete(jobId);
    updateQueue((prev) =>
      prev.map((j) =>
        j.id === jobId
          ? {
              ...j,
              status: 'queued',
              progress: 0,
              etaSec: undefined,
              error: undefined,
              logs: [...(j.logs ?? []), `[${new Date().toLocaleTimeString()}] Re-queued for retry.`],
            }
          : j
      )
    );
  };

  const handleRenderAll = async () => {
    if (rendering || queueRef.current.length === 0) return;
    setRendering(true);
    setRenderError(null);
    const snapshotJobs = [...queueRef.current];

    for (const job of snapshotJobs) {
      if (job.status === 'done' || job.status === 'cancelled') continue;
      const startedAt = performance.now();
      cancelRequestedIdsRef.current.delete(job.id);
      updateQueue((prev) =>
        prev.map((j) =>
          j.id === job.id
            ? {
                ...j,
                status: 'rendering',
                progress: 2,
                etaSec: undefined,
                error: undefined,
                logs: [...(j.logs ?? []), `[${new Date().toLocaleTimeString()}] Started render job (${job.resolution} @ ${job.fps}fps).`],
              }
            : j
        )
      );
      const [wStr, hStr] = job.resolution.split('x');
      const width = Math.min(3840, Math.max(320, Number(wStr) || 1280));
      const height = Math.min(3840, Math.max(320, Number(hStr) || 720));
      const targetScenes = getScenesForRenderRange();
      const targetDurationSec = Math.max(1, targetScenes.reduce((acc, s) => acc + s.durationSec, 0));
      const baseName = job.fileName.replace(/\.[^.]+$/, '');

      const updateJobProgress = (pct: number) => {
        const elapsedSec = (performance.now() - startedAt) / 1000;
        const etaSec =
          pct >= 4 && pct < 100
            ? Math.max(1, Math.round((elapsedSec / pct) * (100 - pct)))
            : undefined;
        updateQueue((prev) => prev.map((j) => (j.id === job.id ? { ...j, progress: pct, etaSec } : j)));
      };

      try {
        // Audio-Only Stereo WAV Master Render
        if (!job.exportVideo && job.exportAudio) {
          updateJobProgress(30);
          const wavBlob = await renderMasterAudioToWavBlob(project, systemPreferences.audioSampleRate || 48000);
          if (cancelRequestedIdsRef.current.has(job.id)) {
            throw new Error('Cancelled by user');
          }
          updateJobProgress(95);
          const outName = `${baseName}.wav`;
          triggerBlobDownload(wavBlob, outName);
          await persistExportOutput(wavBlob, outName, job, targetDurationSec, Math.round(performance.now() - startedAt));
          appendJobLog(job.id, `Saved WAV master (${Math.round(wavBlob.size / 1024)} KB) to 07_Final_Exports/${targetBucket}.`);
        } else if (job.mode === 'individual') {
          for (let i = 0; i < targetScenes.length; i++) {
            if (cancelRequestedIdsRef.current.has(job.id)) {
              throw new Error('Cancelled by user');
            }
            const sc = targetScenes[i];
            const blob = await renderAnimaticPreviewFallback(project, [sc], {
              width,
              height,
              fps: job.fps,
              includeSubtitles: true,
              includeAudio: job.exportAudio,
              burnIn,
              onProgress: (p) => {
                const overall = Math.round(((i + p / 100) / targetScenes.length) * 100);
                updateJobProgress(overall);
              },
            });
            if (cancelRequestedIdsRef.current.has(job.id)) {
              throw new Error('Cancelled by user');
            }
            const finalOut = await maybeTranscodeViaFfmpeg(blob, job, `${baseName}-scene-${sc.order}`);
            triggerBlobDownload(finalOut.blob, finalOut.filename);
            await persistExportOutput(
              finalOut.blob,
              finalOut.filename,
              job,
              sc.durationSec,
              Math.round(performance.now() - startedAt),
              width,
              height
            );
            if (finalOut.note) appendJobLog(job.id, `${finalOut.filename}: ${finalOut.note}`);
          }
        } else {
          const blob = await renderAnimaticPreviewFallback(project, targetScenes, {
            width,
            height,
            fps: job.fps,
            includeSubtitles: true,
            includeAudio: job.exportAudio,
            burnIn,
            onProgress: (p) => updateJobProgress(p),
          });
          if (cancelRequestedIdsRef.current.has(job.id)) {
            throw new Error('Cancelled by user');
          }
          const finalOut = await maybeTranscodeViaFfmpeg(blob, job, baseName);
          triggerBlobDownload(finalOut.blob, finalOut.filename);
          await persistExportOutput(
            finalOut.blob,
            finalOut.filename,
            job,
            targetDurationSec,
            Math.round(performance.now() - startedAt),
            width,
            height
          );
          if (finalOut.note) appendJobLog(job.id, `${finalOut.filename}: ${finalOut.note}`);
        }

        updateQueue((prev) =>
          prev.map((j) =>
            j.id === job.id
              ? {
                  ...j,
                  progress: 100,
                  status: 'done',
                  etaSec: 0,
                  logs: [...(j.logs ?? []), `[${new Date().toLocaleTimeString()}] Completed cleanly.`],
                }
              : j
          )
        );
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Frame or clip processing failed.';
        const wasCancelled = cancelRequestedIdsRef.current.has(job.id) || errMsg === 'Cancelled by user';
        cancelRequestedIdsRef.current.delete(job.id);
        updateQueue((prev) =>
          prev.map((j) =>
            j.id === job.id
              ? {
                  ...j,
                  status: wasCancelled ? 'cancelled' : 'failed',
                  progress: 0,
                  etaSec: undefined,
                  error: errMsg,
                  logs: [...(j.logs ?? []), `[${new Date().toLocaleTimeString()}] ${wasCancelled ? 'Cancelled' : 'Error'}: ${errMsg}`],
                }
              : j
          )
        );
        if (!wasCancelled) {
          addExportAsset({
            fileName: job.fileName,
            preset: job.preset,
            format: job.format,
            codec: job.codec,
            resolution: job.resolution,
            fps: job.fps,
            folderBucket: targetBucket,
            renderDurationMs: Math.round(performance.now() - startedAt),
            status: 'failed',
            errorLog: errMsg,
          });
        }
        if (uiPreferences.stopRenderOnError && !wasCancelled) {
          setRenderError(`Stopped render on "${job.fileName}": ${errMsg}`);
          break;
        }
        if (!wasCancelled) {
          setRenderError(`Skipped error on "${job.fileName}": ${errMsg}`);
        }
      }
    }
    setRendering(false);
  };

  return (
    <div className="h-full flex flex-col bg-[#121212] overflow-hidden select-none">
      {/* STUDIO 09 HEADER — Matte Charcoal + Restrained Crimson */}
      <header className="min-h-[52px] py-2 border-b border-[#303036] bg-[#101012] px-4 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="text-[11px] font-mono uppercase px-2 py-0.5 rounded-[6px] bg-[#1C1C20] border border-[#303036] text-[#F04B5B] shrink-0">
            09
          </span>
          <h1 className="text-[20px] leading-tight font-semibold tracking-tight text-[#F4F4F5] truncate">
            Deliver Studio — Final Render &amp; Export
          </h1>
          <span className="hidden md:inline-block px-2 py-0.5 rounded-[6px] bg-[#151518] border border-[#303036] text-[11px] text-[#A1A1AA]">
            Engine: {localBridgeOnline ? 'Local FFmpeg GPU' : 'Web Video Renderer'}
          </span>
        </div>
        <span className="flex items-center gap-1.5 text-[#F4F4F5] font-medium text-[12px] px-2.5 py-1 rounded-[6px] bg-[#151518] border border-[#303036]">
          <ListChecks className="w-3.5 h-3.5 text-[#F04B5B]" /> Render Queue ({queue.length})
        </span>
      </header>

      {/* UPPER RESIZABLE 3-PANE WORKSPACE */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT: Resizable Render Settings */}
        <aside
          style={{ width: `${leftWidth}px` }}
          className="shrink-0 bg-[#1C1C1C] flex flex-col overflow-hidden text-xs min-w-[260px]"
        >
          <div className="resolve-panel-header px-3 py-1.5 text-[11px] font-semibold text-zinc-200">
            Render Settings — {preset}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            <div className="space-y-2">
              <div className="grid grid-cols-12 items-center gap-2">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">Preset</span>
                <div className="col-span-9 flex items-center gap-1">
                  <select
                    value={preset}
                    onChange={(e) => applyPreset(e.target.value)}
                    className="flex-1 min-w-0 studio-input rounded-md px-2.5 py-1 text-zinc-100"
                  >
                    <option>Custom Export</option>
                    <option>YouTube 1080p</option>
                    <option>YouTube 4K</option>
                    <option>Reels / TikTok 9:16</option>
                    <option>Square 1:1 (1080x1080)</option>
                    <option>Cinema Scope 2.39:1</option>
                    <option>ProRes Master</option>
                    <option>Audio Only (WAV Master)</option>
                    {customPresets.length > 0 && (
                      <optgroup label="Custom Presets">
                        {customPresets.map((cp) => (
                          <option key={cp.id} value={cp.name}>
                            {cp.name}
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </select>
                  <button
                    type="button"
                    onClick={() => setShowSavePreset((v) => !v)}
                    title="Save current settings as custom preset"
                    className="btn-studio btn-ghost p-1.5 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  {customPresets.some((cp) => cp.name === preset) && (
                    <button
                      type="button"
                      onClick={() => {
                        const hit = customPresets.find((cp) => cp.name === preset);
                        if (hit) {
                          deleteCustomExportPreset(hit.id);
                          setPreset('Custom Export');
                        }
                      }}
                      title="Delete selected custom preset"
                      className="btn-studio btn-ghost p-1.5 shrink-0 hover:!text-rose-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              </div>
              {showSavePreset && (
                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-3 text-right text-[10px] text-zinc-400">Name</span>
                  <div className="col-span-9 flex items-center gap-1">
                    <input
                      value={newPresetName}
                      onChange={(e) => setNewPresetName(e.target.value)}
                      placeholder="e.g. Client 4K Draft"
                      className="flex-1 min-w-0 studio-input rounded-md px-2 py-1 text-[11px] text-zinc-100"
                    />
                    <button
                      type="button"
                      onClick={handleSaveCustomPreset}
                      className="btn-studio btn-primary px-2 py-1 text-[10px] shrink-0"
                    >
                      Save
                    </button>
                  </div>
                </div>
              )}

              <div className="grid grid-cols-12 items-center gap-2">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">File Name</span>
                <input
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  className="col-span-9 studio-input rounded-md px-2.5 py-1 text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-12 items-center gap-2 relative">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">Location</span>
                <div className="col-span-9 flex items-center gap-1.5">
                  <input
                    ref={locationInputRef}
                    value={location}
                    onChange={(e) => setLocation(e.target.value)}
                    className="flex-1 min-w-0 studio-input rounded-md px-2.5 py-1 text-zinc-300 font-mono text-[10px]"
                  />
                  <button
                    type="button"
                    onClick={() => setFolderMenuOpen((v) => !v)}
                    className="btn-studio btn-secondary px-2.5 py-1 text-[10px] shrink-0 cursor-pointer"
                    title="Choose Export Location"
                  >
                    Browse
                  </button>
                </div>
                {folderMenuOpen && (
                  <div className="col-start-4 col-span-9 mt-1 p-1.5 rounded-lg bg-[#18191E] border border-white/15 shadow-xl space-y-1 z-30">
                    {[
                      '~/Desktop/CreatorX Exports',
                      '~/Downloads',
                      '~/Videos/Creator X Studio',
                    ].map((presetPath) => (
                      <button
                        key={presetPath}
                        type="button"
                        onClick={() => {
                          setLocation(presetPath);
                          setFolderMenuOpen(false);
                        }}
                        className="w-full text-left px-2 py-1 rounded hover:bg-white/10 text-[10px] font-mono text-zinc-200 cursor-pointer"
                      >
                        {presetPath}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => {
                        setFolderMenuOpen(false);
                        locationInputRef.current?.focus();
                        locationInputRef.current?.select();
                      }}
                      className="w-full text-left px-2 py-1 rounded hover:bg-white/10 text-[10px] text-[#FCA5A5] cursor-pointer"
                    >
                      Type Custom Path...
                    </button>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-12 items-center gap-2 pt-1">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">Render</span>
                <div className="col-span-9 flex flex-wrap items-center gap-3 text-[11px] text-zinc-200">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" checked={renderMode === 'single'} onChange={() => setRenderMode('single')} className="accent-[#F87171]" />
                    Single clip
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" checked={renderMode === 'individual'} onChange={() => setRenderMode('individual')} className="accent-[#F87171]" />
                    Individual clips
                  </label>
                </div>
              </div>
            </div>

            {/* Segmented Settings Tabs */}
            <div className="grid grid-cols-4 bg-[#171717] border border-[#292929] rounded-lg p-0.5 text-[10px]">
              {(
                [
                  ['video', 'Video'],
                  ['audio', 'Audio'],
                  ['file', 'File'],
                  ['assets', 'AI Assets'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setSettingsTab(id)}
                  className={`btn-studio py-1 text-[10px] ${
                    settingsTab === id ? 'btn-ghost-active' : 'btn-ghost'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {settingsTab === 'video' && (
              <div className="space-y-2.5 text-[11px]">
                <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                  <input type="checkbox" checked={exportVideo} onChange={(e) => setExportVideo(e.target.checked)} className="accent-[#F87171]" />
                  Export Video
                </label>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Format</span>
                  <select value={format} onChange={(e) => setFormat(e.target.value)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                    <option>MP4</option><option>QuickTime</option><option>WebM</option>
                  </select>
                </div>
                {exportVideo && !localBridgeOnline && (format === 'MP4' || format === 'QuickTime') && (
                  <div className="ml-[33%] px-2 py-1 rounded bg-amber-500/10 border border-amber-500/30 text-[9px] text-amber-200 leading-snug">
                    Browser engine exports <strong>WebM</strong> natively. Connect Local Bridge FFmpeg for {format} transcoding.
                  </div>
                )}

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Codec</span>
                  <select value={codec} onChange={(e) => setCodec(e.target.value)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                    <option>H.264</option>
                    <option>H.265</option>
                    <option>VP9</option>
                    <option>ProRes 422</option>
                    <option>ProRes 422 HQ</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Encoder</span>
                  <select value={encoder} onChange={(e) => setEncoder(e.target.value as typeof encoder)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                    <option value="Auto">Auto</option>
                    <option value="Native">Native (Software)</option>
                    <option value="Intel QuickSync">Intel QuickSync / Arc GPU</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 pl-[33%] text-[10px] text-zinc-300 cursor-pointer">
                  <input type="checkbox" checked={networkOptimization} onChange={(e) => setNetworkOptimization(e.target.checked)} className="accent-[#F87171]" />
                  Network Optimization
                </label>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Resolution</span>
                  <select value={resolution} onChange={(e) => setResolution(e.target.value)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                    <option value="1920x1080">1920 x 1080 (Full HD 16:9)</option>
                    <option value="3840x2160">3840 x 2160 (4K UHD 16:9)</option>
                    <option value="1080x1920">1080 x 1920 (9:16 Vertical)</option>
                    <option value="1080x1080">1080 x 1080 (1:1 Square)</option>
                    <option value="2560x1072">2560 x 1072 (2.39:1 Scope)</option>
                    <option value="1280x720">1280 x 720 (Fast Preview)</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Vault Folder</span>
                  <select
                    value={targetBucket}
                    onChange={(e) => setTargetBucket(e.target.value as 'Drafts' | 'Approved' | 'Final')}
                    className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100"
                  >
                    <option value="Drafts">07_Final_Exports / Drafts</option>
                    <option value="Approved">07_Final_Exports / Approved</option>
                    <option value="Final">07_Final_Exports / Final</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 pl-[33%] text-[10px] text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={resolution === '1080x1920'}
                    onChange={(e) => setResolution(e.target.checked ? '1080x1920' : '1920x1080')}
                    className="accent-[#F87171]"
                  />
                  Use vertical resolution
                </label>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Frame Rate</span>
                  <select value={fps} onChange={(e) => setFps(Number(e.target.value))} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                    <option value={24}>24 fps (Cinema)</option><option value={30}>30 fps (Web)</option><option value={60}>60 fps (Smooth)</option>
                  </select>
                </div>

                <label className="flex items-center gap-2 pl-[33%] text-[10px] text-zinc-300 cursor-pointer">
                  <input type="checkbox" checked={chaptersFromMarkers} onChange={(e) => setChaptersFromMarkers(e.target.checked)} className="accent-[#F87171]" />
                  Chapters from Markers ({project.markers?.length ?? 0})
                </label>

                <div className="border-t border-[#292929] pt-2 space-y-2">
                  <div className="grid grid-cols-12 items-center gap-2">
                    <span className="col-span-4 text-right text-zinc-400">Profile</span>
                    <select value={encodingProfile} onChange={(e) => setEncodingProfile(e.target.value as typeof encodingProfile)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                      <option value="Auto">Auto</option>
                      <option value="Main">Main</option>
                      <option value="High">High</option>
                      <option value="High 4:2:2">High 4:2:2</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-12 items-start gap-2 text-[10px]">
                    <span className="col-span-4 text-right text-zinc-400 pt-0.5">Key Frames</span>
                    <div className="col-span-8 space-y-1 text-zinc-300">
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="radio" checked={keyFrameMode === 'auto'} onChange={() => setKeyFrameMode('auto')} className="accent-[#F87171]" />
                        Automatic
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer">
                        <input type="radio" checked={keyFrameMode === 'every'} onChange={() => setKeyFrameMode('every')} className="accent-[#F87171]" />
                        Every
                        <input
                          type="number"
                          min={1}
                          max={240}
                          value={keyFrameEvery}
                          onChange={(e) => setKeyFrameEvery(Math.max(1, Number(e.target.value) || 30))}
                          className="w-12 studio-input rounded px-1 py-0.5 font-mono text-center text-zinc-100"
                        />
                        frames
                      </label>
                      <label className="flex items-center gap-1.5 cursor-pointer pt-0.5">
                        <input type="checkbox" checked={frameReordering} onChange={(e) => setFrameReordering(e.target.checked)} className="accent-[#F87171]" />
                        Frame reordering
                      </label>
                    </div>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <span className="col-span-4 text-right text-zinc-400">Rate Control</span>
                    <select value={rateControl} onChange={(e) => setRateControl(e.target.value as typeof rateControl)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                      <option value="ICQ">Intelligent Constant-quality</option>
                      <option value="CBR">Constant Bitrate</option>
                      <option value="VBR">Variable Bitrate</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <span className="col-span-4 text-right text-zinc-400">ICQ Quality</span>
                    <input value={quality} onChange={(e) => setQuality(e.target.value)} className="col-span-8 studio-input rounded-md px-2 py-1 font-mono text-zinc-100" />
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <span className="col-span-4 text-right text-zinc-400">Preset</span>
                    <select value={encodePreset} onChange={(e) => setEncodePreset(e.target.value as typeof encodePreset)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                      <option value="Balance">Balance</option>
                      <option value="Quality">Quality</option>
                      <option value="Speed">Speed</option>
                    </select>
                  </div>

                  <div className="grid grid-cols-12 items-center gap-2">
                    <span className="col-span-4 text-right text-zinc-400">Entropy</span>
                    <select value={entropyMode} onChange={(e) => setEntropyMode(e.target.value as typeof entropyMode)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                      <option value="Auto">Auto</option>
                      <option value="CABAC">CABAC</option>
                      <option value="CAVLC">CAVLC</option>
                    </select>
                  </div>
                </div>

                {/* Data Burn-In Panel (Resolve Workspace -> Data Burn-In) */}
                <div className="rounded-md border border-[#292929] bg-[#171717] p-2.5 space-y-1.5">
                  <label className="flex items-center justify-between text-zinc-200 cursor-pointer font-semibold">
                    <span>Data Burn-In (Timecode / Watermark)</span>
                    <input
                      type="checkbox"
                      checked={burnIn.enabled}
                      onChange={(e) => setBurnIn((b) => ({ ...b, enabled: e.target.checked }))}
                      className="accent-[#F87171]"
                    />
                  </label>
                  {burnIn.enabled && (
                    <div className="space-y-1.5 pt-1 border-t border-[#292929] text-[10px]">
                      <div className="grid grid-cols-2 gap-1.5 text-zinc-300">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="checkbox" checked={burnIn.showTimecode} onChange={(e) => setBurnIn((b) => ({ ...b, showTimecode: e.target.checked }))} className="accent-[#F87171]" />
                          Source Timecode
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="checkbox" checked={burnIn.showFrameNumber} onChange={(e) => setBurnIn((b) => ({ ...b, showFrameNumber: e.target.checked }))} className="accent-[#F87171]" />
                          Frame Counter
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="checkbox" checked={burnIn.showClipName} onChange={(e) => setBurnIn((b) => ({ ...b, showClipName: e.target.checked }))} className="accent-[#F87171]" />
                          Clip Name
                        </label>
                        <label className="flex items-center gap-1.5 cursor-pointer">
                          <input type="checkbox" checked={burnIn.showProjectTitle} onChange={(e) => setBurnIn((b) => ({ ...b, showProjectTitle: e.target.checked }))} className="accent-[#F87171]" />
                          Project Title
                        </label>
                      </div>
                      <input
                        value={burnIn.watermarkText}
                        onChange={(e) => setBurnIn((b) => ({ ...b, watermarkText: e.target.value }))}
                        placeholder="Optional Watermark (e.g. CLIENT REVIEW)"
                        className="w-full studio-input rounded px-2 py-1 text-[10px] text-zinc-100"
                      />
                    </div>
                  )}
                </div>

                {/* Collapsible Advanced Settings (DaVinci Resolve Quality Flags) */}
                <div className="rounded-md border border-[#292929] bg-[#171717] overflow-hidden">
                  <button
                    onClick={() => setShowAdvanced((s) => !s)}
                    className="w-full px-2.5 py-1.5 flex items-center justify-between text-[10px] font-semibold text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <span>Advanced Settings</span>
                    <ChevronDown className={`w-3.5 h-3.5 transition-transform ${showAdvanced ? 'rotate-180' : ''}`} />
                  </button>
                  {showAdvanced && (
                    <div className="px-2.5 pb-2.5 pt-1 border-t border-[#292929] space-y-1.5 text-[10px] text-zinc-300">
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={forceHighestSizing} onChange={(e) => setForceHighestSizing(e.target.checked)} className="accent-[#F87171]" />
                        Force sizing to highest quality
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={forceHighestDebayer} onChange={(e) => setForceHighestDebayer(e.target.checked)} className="accent-[#F87171]" />
                        Force debayer quality to highest
                      </label>
                      <label className="flex items-center gap-2 cursor-pointer">
                        <input type="checkbox" checked={bypassReencode} onChange={(e) => setBypassReencode(e.target.checked)} className="accent-[#F87171]" />
                        Bypass re-encode when possible
                      </label>
                    </div>
                  )}
                </div>
              </div>
            )}

            {settingsTab === 'audio' && (
              <div className="studio-surface rounded-lg p-3 space-y-2.5 text-[11px] text-zinc-300">
                <label className="flex items-center gap-2 text-zinc-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportAudio}
                    onChange={(e) => setExportAudio(e.target.checked)}
                    className="accent-[#F87171]"
                  />
                  Export Audio (Fairlight DSP + EQ/Comp/Limiter)
                </label>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Codec</span>
                  <select
                    value={audioCodec}
                    onChange={(e) => setAudioCodec(e.target.value as typeof audioCodec)}
                    className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100"
                  >
                    <option value="AAC">AAC (Web / YouTube)</option>
                    <option value="Linear PCM (WAV)">Linear PCM (48kHz WAV)</option>
                    <option value="Opus">Opus (WebM Stream)</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Bitrate</span>
                  <select
                    value={audioBitrate}
                    onChange={(e) => setAudioBitrate(e.target.value as '192' | '320')}
                    className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100"
                  >
                    <option value="320">320 kbps (Studio)</option>
                    <option value="192">192 kbps (Standard)</option>
                  </select>
                </div>

                <div className="text-[10px] text-zinc-500">
                  48,000 Hz • 16/24-bit Stereo Bus • {project.audioClips.length} tracks
                </div>

                <button
                  onClick={handleDirectAudioOnlyExport}
                  disabled={audioOnlyBusy}
                  className="w-full btn-studio btn-ai btn-pill py-1.5 text-[11px]"
                  title="Offline-render all active Fairlight tracks (with EQ, Compressor, Limiter & Fades) into a 48kHz Stereo WAV Master"
                >
                  <Volume2 className="w-3.5 h-3.5" />
                  {audioOnlyBusy ? 'Rendering 48kHz WAV...' : 'Export Audio-Only Master (.wav)'}
                </button>
              </div>
            )}

            {settingsTab === 'file' && (
              <div className="space-y-2 text-[11px]">
                <button
                  onClick={() => exportDaVinciFcpxml(project)}
                  className="w-full btn-studio btn-ai justify-between px-3 py-2"
                >
                  <span>Open in DaVinci Resolve (.fcpxml)</span>
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => exportCmx3600Edl(project)}
                  className="w-full btn-studio btn-secondary justify-between px-3 py-2"
                >
                  <span>Export CMX 3600 Edit List (.edl)</span>
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => exportColorCubeLut(project)}
                  className="w-full btn-studio btn-secondary justify-between px-3 py-2"
                >
                  <span>Export 3D Color LUT (.cube)</span>
                  <Download className="w-3.5 h-3.5" />
                </button>
                <button onClick={() => exportSubtitlesSrt(project)} className="w-full btn-studio btn-secondary py-2">
                  Download Subtitles (.srt)
                </button>
                <button onClick={() => exportFullProjectJson(project)} className="w-full btn-studio btn-secondary py-2">
                  Download Project File (.json)
                </button>
              </div>
            )}

            {settingsTab === 'assets' && (
              <div className="space-y-1.5 text-[11px]">
                {[
                  { label: 'DaVinci Resolve Timeline (.fcpxml)', icon: Film, fn: () => exportDaVinciFcpxml(project) },
                  { label: 'CMX 3600 Edit Decision List (.edl)', icon: Film, fn: () => exportCmx3600Edl(project) },
                  { label: 'Industry 3D Color LUT (.cube)', icon: Palette, fn: () => exportColorCubeLut(project) },
                  { label: 'Idea, Story & Scenes (.md)', icon: FileText, fn: () => exportIdeaAndStoryMarkdown(project) },
                  { label: 'All AI Prompts Pack (.txt)', icon: FileText, fn: () => exportAllPromptsTxt(project) },
                  { label: 'Storyboard Sheet (.csv)', icon: FileSpreadsheet, fn: () => exportStoryboardCsv(project) },
                  { label: 'Character Bible (.json)', icon: Users, fn: () => exportCharacterBibleJson(project) },
                  { label: 'Subtitles / ST1 (.srt)', icon: Subtitles, fn: () => exportSubtitlesSrt(project) },
                  { label: 'Color Preset (.json)', icon: Palette, fn: () => exportColorPresetJson(project) },
                  { label: 'Full Studio Backup (.json)', icon: FileJson, fn: () => exportFullProjectJson(project) },
                ].map(({ label, icon: Icon, fn }) => (
                  <button
                    key={label}
                    onClick={fn}
                    className="w-full btn-studio btn-secondary justify-between px-3 py-2 text-[11px]"
                  >
                    <span className="flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 text-cyan-400" />
                      {label}
                    </span>
                    <Download className="w-3 h-3 text-zinc-400" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div className="p-2.5 border-t border-[#292929] bg-[#1C1C1C] flex flex-wrap items-center justify-between gap-2">
            <span className="text-[10px] text-zinc-400">
              Est. Size: <strong className="text-zinc-200 font-mono">{estMb} MB</strong>
            </span>
            <button onClick={handleAddToQueue} className="btn-studio btn-secondary btn-pill px-3.5 py-1.5 text-[11px]">
              Add to Render Queue
            </button>
          </div>
        </aside>

        <ResizeHandle
          direction="horizontal"
          onDelta={(dx) => setLeftWidth((w) => Math.max(260, Math.min(480, w + dx)))}
          onReset={() => setLeftWidth(340)}
        />

        {/* CENTER: Deliver Viewer (Strict Main Canvas + Scroll Zoom + Full Screen) */}
        <section
          className={
            canvasFullScreen
              ? 'fixed inset-0 z-[120] bg-[#050608] flex flex-col overflow-hidden'
              : 'flex-1 bg-[#171717] flex flex-col min-w-[260px] overflow-hidden'
          }
        >
          <div className="h-8 resolve-panel-header px-3 flex items-center justify-between text-[10px] resolve-timecode text-zinc-400">
            <div className="flex gap-4">
              <span>IN <strong className="text-cyan-300">{toTc(inSec, fps)}</strong></span>
              <span>OUT <strong className="text-cyan-300">{toTc(outSec, fps)}</strong></span>
            </div>
            <span>DUR <strong className="text-zinc-200">{toTc(rangeDuration, fps)}</strong></span>
          </div>

          <CanvasViewport
            aspectRatio={project.aspectRatio}
            grayBg={uiPreferences.grayViewerBackground}
            fullScreen={canvasFullScreen}
            onToggleFullScreen={() => setCanvasFullScreen((v) => !v)}
          >
            {uiPreferences.showSafeAreaGuides && (
              <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center">
                <div className="w-[90%] h-[90%] border border-white/25 relative">
                  <div className="absolute inset-[5%] border border-dashed border-cyan-300/35" />
                </div>
              </div>
            )}
            {activeScene?.startFrame.imageUrl ? (
              <img
                src={activeScene.startFrame.upscaledUrl || activeScene.startFrame.imageUrl}
                alt={activeScene.title}
                style={{ filter: cssFilter }}
                className="w-full h-full object-contain"
              />
            ) : (
              <div
                style={{ filter: cssFilter }}
                className="w-full h-full bg-[#1C1C1C] flex flex-col items-center justify-center text-center text-xs text-zinc-400 p-4 space-y-1"
              >
                <Film className="w-7 h-7 text-zinc-600" />
                <div className="text-zinc-100 font-semibold">
                  {activeScene ? `S${activeScene.order}: ${activeScene.title}` : 'Deliver Preview'}
                </div>
                <div className="text-[11px]">Master Output — {resolution} @ {fps}fps</div>
              </div>
            )}
            {activeScene?.voiceoverText && (
              <div className="absolute bottom-3 left-4 right-4 flex justify-center pointer-events-none">
                <div className="bg-black/75 px-3 py-1 rounded-md text-xs text-zinc-100 border border-white/10">
                  {activeScene.voiceoverText}
                </div>
              </div>
            )}

            {/* Live Data Burn-In Preview Overlay (Strictly Inside Main Canvas) */}
            {burnIn.enabled && (
              <div className="pointer-events-none absolute inset-2 z-20 font-mono text-[10px] text-zinc-100">
                {burnIn.showProjectTitle && (
                  <div className="absolute top-1 left-1 bg-black/70 px-1.5 py-0.5 rounded-sm uppercase">
                    {project.title}
                  </div>
                )}
                {burnIn.showClipName && activeScene && (
                  <div className="absolute top-1 right-1 bg-black/70 px-1.5 py-0.5 rounded-sm">
                    S{String(activeScene.order).padStart(2, '0')} • {activeScene.title}
                  </div>
                )}
                {burnIn.showTimecode && (
                  <div className="absolute bottom-1 left-1 bg-black/70 px-1.5 py-0.5 rounded-sm">
                    01:{toTc(activeIdx * (activeScene?.durationSec ?? 3), fps).slice(3)}
                  </div>
                )}
                {burnIn.showFrameNumber && (
                  <div className="absolute bottom-1 right-1 bg-black/70 px-1.5 py-0.5 rounded-sm">
                    F{String(activeIdx * fps * 3 + 1).padStart(4, '0')}
                  </div>
                )}
                {burnIn.watermarkText.trim() && (
                  <div className="absolute inset-0 flex items-center justify-center">
                    <span className="-rotate-12 text-2xl font-black uppercase tracking-widest text-white/25">
                      {burnIn.watermarkText}
                    </span>
                  </div>
                )}
              </div>
            )}
          </CanvasViewport>

          <div className="h-9 bg-[#1C1C1C] border-t border-[#292929] px-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 text-[10px] resolve-timecode text-zinc-200">
              <span className="font-bold">01:{toTc(activeIdx * (activeScene?.durationSec ?? 3), fps).slice(3)}</span>
              <button
                onClick={() => setExportAudio((a) => !a)}
                className={`btn-studio btn-ghost p-1 ${exportAudio ? '!text-zinc-300' : '!text-rose-400'}`}
                title={exportAudio ? 'Audio Export Enabled' : 'Audio Export Muted'}
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>

            <div className="flex items-center justify-center gap-1.5">
              <button onClick={() => project.scenes[0] && setSelectedSceneId(project.scenes[0].id)} className="btn-studio btn-ghost p-1.5" title="First">
                <SkipBack className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => stepClip(-1)} className="btn-studio btn-ghost p-1.5" title="Previous">
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setIsPlaying(false)} className="btn-studio btn-ghost p-1.5" title="Stop">
                <Square className="w-3 h-3 fill-current" />
              </button>
              <button
                onClick={() => setIsPlaying((p) => !p)}
                className={`btn-studio btn-pill px-3.5 py-1 text-xs ${isPlaying ? 'btn-primary' : 'btn-secondary'}`}
              >
                {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
              </button>
              <button onClick={() => stepClip(1)} className="btn-studio btn-ghost p-1.5" title="Next">
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => project.scenes.length > 0 && setSelectedSceneId(project.scenes[project.scenes.length - 1].id)} className="btn-studio btn-ghost p-1.5" title="Last">
                <SkipForward className="w-3.5 h-3.5" />
              </button>
              <button onClick={() => setLoop((l) => !l)} className={`btn-studio p-1.5 ${loop ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'}`} title="Loop">
                <Repeat className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              onClick={() => setBypassPreviewGrade((b) => !b)}
              className={`px-2 py-0.5 rounded text-[9px] font-mono cursor-pointer ${
                bypassPreviewGrade ? 'bg-rose-500/20 text-rose-300' : 'bg-[#292929] text-zinc-400 hover:text-white'
              }`}
              title="Toggle Color Grade Preview (Shift+D)"
            >
              {bypassPreviewGrade ? 'Grade OFF' : 'Grade ON'}
            </button>
          </div>
        </section>

        <ResizeHandle
          direction="horizontal"
          onDelta={(dx) => setRightWidth((w) => Math.max(210, Math.min(420, w - dx)))}
          onReset={() => setRightWidth(275)}
        />

        {/* RIGHT: Resizable Render Queue */}
        <aside
          style={{ width: `${rightWidth}px` }}
          className="shrink-0 bg-[#1C1C1C] flex flex-col overflow-hidden text-xs min-w-[210px]"
        >
          <div className="resolve-panel-header px-3 py-1.5 text-[11px] font-semibold text-zinc-200 flex items-center justify-between">
            <span>Render Queue &amp; QC</span>
            <span className="text-[10px] font-mono text-zinc-400">{project.scenes.length} shots</span>
          </div>

          {/* Pre-Flight Quality Control Checks (100% Real Store Metrics) */}
          {(() => {
            const totalShots = project.scenes.length;
            const visualReady = project.scenes.filter(
              (s) => Boolean(s.videoUrl || s.startFrame.imageUrl)
            ).length;
            const approvedShots = project.scenes.filter(
              (s) => s.approvalStatus === 'approved'
            ).length;
            const outdatedSync = project.scenes.filter(
              (s) => getShotSyncStatus(project, s).isOutdated
            ).length;
            const invalidDurationCount = project.scenes.filter((s) => s.durationSec <= 0).length;
            const missingBlobAssets = (project.mediaLibrary ?? []).filter((m) => m.missingBinary).length;
            const audioCount = project.audioClips.length;
            const mixLoudness = computeProjectMixLoudness(project, 100);
            const audioClipped =
              mixLoudness.hasAudio &&
              ((mixLoudness.truePeakDb ?? -99) > -0.1 ||
                project.audioClips.some((c) => !c.muted && c.volume > 100));
            const allQcClean =
              totalShots > 0 &&
              visualReady === totalShots &&
              outdatedSync === 0 &&
              invalidDurationCount === 0 &&
              missingBlobAssets === 0 &&
              !audioClipped;

            return (
              <div className="mx-2.5 mt-2 p-2 rounded-lg bg-[#121215] border border-white/[0.08] space-y-1 text-[10px] shrink-0">
                <div className="font-semibold text-zinc-200 flex items-center justify-between">
                  <span>Pre-Flight Quality Control</span>
                  <span className={allQcClean ? 'text-emerald-400' : 'text-amber-300'}>
                    {totalShots === 0 ? 'No Shots' : allQcClean ? 'Passed' : 'Review'}
                  </span>
                </div>
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Visual Media</span>
                  <span className={visualReady === totalShots && totalShots > 0 ? 'text-emerald-300' : 'text-amber-300'}>
                    {visualReady}/{totalShots} ready
                  </span>
                </div>
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Approved Shots</span>
                  <span className={approvedShots === totalShots && totalShots > 0 ? 'text-emerald-300' : 'text-zinc-300'}>
                    {approvedShots}/{totalShots}
                  </span>
                </div>
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Cast Sync Status</span>
                  <span className={outdatedSync === 0 ? 'text-emerald-300' : 'text-amber-300'}>
                    {outdatedSync === 0 ? 'Synced' : `${outdatedSync} outdated`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Timeline Timing</span>
                  <span className={invalidDurationCount === 0 ? 'text-emerald-300' : 'text-rose-300'}>
                    {invalidDurationCount === 0 ? 'Contiguous' : `${invalidDurationCount} invalid duration`}
                  </span>
                </div>
                <div className="flex items-center justify-between text-zinc-400">
                  <span>Audio Stems &amp; Peak</span>
                  <span className={audioClipped ? 'text-rose-300' : audioCount > 0 ? 'text-emerald-300' : 'text-amber-300'}>
                    {audioCount} clip{audioCount === 1 ? '' : 's'}
                    {mixLoudness.hasAudio && mixLoudness.truePeakDb != null
                      ? ` • ${mixLoudness.truePeakDb.toFixed(1)} dBTP`
                      : ''}
                    {audioClipped ? ' (CLIP)' : ''}
                  </span>
                </div>
                {missingBlobAssets > 0 && (
                  <div className="flex items-center justify-between text-rose-300">
                    <span>Missing Vault Media</span>
                    <span>{missingBlobAssets} unlinked</span>
                  </div>
                )}
              </div>
            );
          })()}
          {renderError && (
            <div className="mx-2.5 mt-2 px-2.5 py-1.5 rounded border border-rose-500/40 bg-rose-500/10 text-[10px] text-rose-200 flex items-center justify-between gap-2">
              <span className="truncate" title={renderError}>{renderError}</span>
              <button
                type="button"
                onClick={() => setRenderError(null)}
                className="text-rose-300 hover:text-white shrink-0"
              >
                Dismiss
              </button>
            </div>
          )}

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5">
            {queue.length === 0 ? (
              <div className="py-6 flex items-center justify-center text-zinc-600 text-xs">
                No jobs in queue
              </div>
            ) : (
              queue.map((job) => (
                <div key={job.id} className="p-2.5 rounded-lg studio-surface space-y-1.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <span className="font-semibold text-zinc-100 truncate text-[11px]">{job.fileName}</span>
                    <div className="flex items-center gap-0.5 shrink-0">
                      {(job.status === 'failed' || job.status === 'cancelled') && (
                        <button
                          type="button"
                          onClick={() => handleRetryJob(job.id)}
                          title="Retry render job"
                          className="btn-studio btn-ghost p-1 hover:!text-emerald-300"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                      {(job.status === 'queued' || job.status === 'rendering') && (
                        <button
                          type="button"
                          onClick={() => handleCancelJob(job.id)}
                          title="Cancel job"
                          className="btn-studio btn-ghost p-1 hover:!text-amber-300"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      )}
                      {(job.logs?.length ?? 0) > 0 && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedLogJobId((prev) => (prev === job.id ? null : job.id))
                          }
                          title="Toggle job logs"
                          className="btn-studio btn-ghost p-1"
                        >
                          <FileText className="w-3 h-3" />
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => updateQueue((prev) => prev.filter((j) => j.id !== job.id))}
                        title="Remove job from queue"
                        className="btn-studio btn-ghost p-1 hover:!text-rose-400"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    {job.format} • {job.codec} • {job.resolution} @ {job.fps}fps
                  </div>
                  <div className="h-1.5 bg-[#121212] rounded-full overflow-hidden">
                    <div
                      style={{ width: `${job.progress}%` }}
                      className={`h-full transition-all duration-200 ${
                        job.status === 'done'
                          ? 'bg-emerald-400'
                          : job.status === 'failed'
                            ? 'bg-rose-500'
                            : job.status === 'cancelled'
                              ? 'bg-amber-400'
                              : 'bg-[#F87171]'
                      }`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[9px] font-mono">
                    <span
                      className={
                        job.status === 'done'
                          ? 'text-emerald-400 flex items-center gap-1'
                          : job.status === 'failed'
                            ? 'text-rose-400 flex items-center gap-1'
                            : job.status === 'cancelled'
                              ? 'text-amber-300 flex items-center gap-1'
                              : 'text-zinc-400 flex items-center gap-1'
                      }
                    >
                      {job.status === 'done' && <CheckCircle2 className="w-3 h-3" />}
                      {job.status === 'failed' && <AlertTriangle className="w-3 h-3" />}
                      {job.status === 'rendering' && <Clock className="w-3 h-3 text-amber-300 animate-pulse" />}
                      {job.status.toUpperCase()}
                      {job.status === 'rendering' && job.etaSec != null && (
                        <span className="text-amber-300 ml-1">• ETA ~{job.etaSec}s</span>
                      )}
                    </span>
                    <span className="text-zinc-400">{job.progress}%</span>
                  </div>
                  {expandedLogJobId === job.id && (
                    <div className="p-1.5 rounded bg-[#121215] border border-white/[0.06] text-[9px] font-mono text-zinc-300 space-y-0.5 max-h-24 overflow-y-auto">
                      {job.error && <div className="text-rose-300">Error: {job.error}</div>}
                      {(job.logs ?? []).map((line, i) => (
                        <div key={i} className="truncate" title={line}>
                          {line}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              ))
            )}

            {exportHistory.length > 0 && (
              <div className="pt-2 border-t border-white/[0.08] space-y-1.5">
                <div className="text-[10px] font-semibold text-zinc-300 flex items-center justify-between">
                  <span>Export History ({exportHistory.length})</span>
                </div>
                {exportHistory.slice(0, 6).map((item) => (
                  <div
                    key={item.id}
                    className="p-2 rounded bg-[#121215] border border-white/[0.06] space-y-1 text-[10px]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-medium text-zinc-100 truncate">{item.fileName}</span>
                      <span
                        className={
                          item.status === 'completed' ? 'text-emerald-400 text-[9px]' : 'text-rose-400 text-[9px]'
                        }
                      >
                        {item.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[9px] text-zinc-400">
                      <span>
                        {item.resolution} • {item.sizeBytes ? `${Math.round(item.sizeBytes / 1024)} KB` : '0 KB'}
                      </span>
                      <select
                        value={item.folderBucket}
                        onChange={(e) =>
                          updateExportAsset(item.id, {
                            folderBucket: e.target.value as 'Drafts' | 'Approved' | 'Final',
                          })
                        }
                        className="studio-input rounded px-1 py-0.5 text-[9px] text-zinc-200"
                      >
                        <option value="Drafts">Drafts</option>
                        <option value="Approved">Approved</option>
                        <option value="Final">Final</option>
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="p-2.5 border-t border-[#292929] bg-[#1C1C1C]">
            <button
              type="button"
              onClick={handleRenderAll}
              disabled={queue.length === 0 || rendering}
              className="w-full btn-studio btn-primary btn-pill py-1.5 text-xs"
            >
              {rendering ? 'Rendering Video...' : 'Render All'}
            </button>
          </div>
        </aside>

        <StudioModal
          open={Boolean(overwriteConflict)}
          title="Master Export Already Exists"
          onClose={() => setOverwriteConflict(null)}
          maxWidthClass="max-w-md"
          footer={
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setOverwriteConflict(null)}
                className="btn-studio btn-ghost px-3 py-1.5 text-xs"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!overwriteConflict) return;
                  const nextBase = overwriteConflict.nextVersionedBase;
                  setFileName(nextBase);
                  commitAddToQueue(nextBase);
                  setOverwriteConflict(null);
                }}
                className="btn-studio btn-secondary px-3 py-1.5 text-xs"
              >
                Queue as {overwriteConflict?.nextVersionedBase}
              </button>
              <button
                type="button"
                onClick={() => {
                  commitAddToQueue();
                  setOverwriteConflict(null);
                }}
                className="btn-studio btn-primary px-3 py-1.5 text-xs"
              >
                Overwrite Master
              </button>
            </div>
          }
        >
          <p className="text-xs text-zinc-300 leading-relaxed">
            An export named <span className="font-mono text-white">{overwriteConflict?.existingName}</span> already
            exists in this project. Choose whether to save a incremented version or overwrite the master filename.
          </p>
        </StudioModal>
      </div>

      {/* VERTICAL RESIZE HANDLE FOR DELIVER TIMELINE */}
      <ResizeHandle
        direction="vertical"
        onDelta={(dy) => setBottomHeight((h) => Math.max(96, Math.min(240, h - dy)))}
        onReset={() => setBottomHeight(124)}
      />

      {/* RESIZABLE BOTTOM DELIVER TIMELINE (Multi-Track V1 + A1-A3 View like Resolve 21) */}
      <section
        style={{ height: `${Math.max(132, bottomHeight)}px` }}
        className="bg-[#171717] flex flex-col shrink-0 overflow-hidden"
      >
        <div className="h-7 resolve-panel-header px-3 flex items-center justify-between gap-3 text-[11px]">
          <div className="flex items-center gap-2">
            <span className="text-zinc-400">Render</span>
            <select
              value={renderRange}
              onChange={(e) => setRenderRange(e.target.value)}
              className="studio-input rounded px-2 py-0.5 text-zinc-200 text-[11px]"
            >
              <option>Entire Timeline</option>
              <option>In/Out Range</option>
              <option>Selected Scene Only</option>
            </select>
          </div>
          <div className="flex items-center gap-2 text-[10px] text-zinc-400">
            <span>−</span>
            <input
              type="range"
              min={16}
              max={64}
              value={deliverZoom}
              onChange={(e) => setDeliverZoom(Number(e.target.value))}
              className="w-24"
              title="Deliver Timeline Zoom"
            />
            <span>+</span>
          </div>
        </div>

        <div className="flex-1 flex overflow-x-auto overflow-y-auto">
          <div className="w-36 shrink-0 bg-[#1C1C1C] border-r border-[#292929] flex flex-col justify-between py-1.5 px-2 text-[9px] font-mono">
            <div className="resolve-timecode text-xs font-bold text-zinc-200 text-center pb-1 border-b border-[#292929]">
              01:00:00:00
            </div>
            <div className="flex items-center justify-between text-sky-300"><span>V1</span><span className="text-zinc-500">{project.scenes.length} clips</span></div>
            <div className="flex items-center justify-between text-emerald-300"><span>A1–A3</span><span className="text-zinc-500">2.0 • {project.audioClips.length}</span></div>
          </div>
          <div className="flex-1 p-1.5 flex flex-col justify-center gap-1.5 min-w-max">
            {/* V1 Video Row */}
            <div className="flex items-center gap-1">
              {project.scenes.map((s) => {
                const tagCls = getClipColorClasses(s.colorTag);
                return (
                  <button
                    key={s.id}
                    onClick={() => setSelectedSceneId(s.id)}
                    style={{ width: `${Math.max(84, s.durationSec * deliverZoom)}px` }}
                    className={`h-10 rounded-sm px-2 text-left border cursor-pointer truncate flex items-center gap-1.5 ${
                      activeScene?.id === s.id
                        ? 'bg-[#2E1F23] border-[#F87171] text-white'
                        : `${tagCls.bg} text-sky-100`
                    }`}
                  >
                    <span className={`w-1 h-6 rounded-full shrink-0 ${tagCls.bar}`} />
                    <div className="min-w-0 truncate">
                      <div className="text-[10px] font-semibold truncate">S{s.order} {s.title}</div>
                      <div className="text-[8px] font-mono opacity-70">{s.durationSec}s</div>
                    </div>
                  </button>
                );
              })}
            </div>
            {/* A1-A3 Audio Row */}
            <div className="flex items-center gap-1">
              {project.audioClips.length === 0 ? (
                <div className="h-6 px-2 rounded-sm bg-[#1C1C1C] border border-dashed border-[#292929] text-[9px] text-zinc-500 flex items-center">
                  No audio tracks — add VO/Music in Fairlight
                </div>
              ) : (
                project.audioClips.map((c) => (
                  <div
                    key={c.id}
                    style={{ width: `${Math.max(84, c.durationSec * deliverZoom)}px` }}
                    className={`h-6 rounded-sm px-2 border text-[9px] flex items-center justify-between truncate ${
                      c.muted
                        ? 'bg-[#1C1C1C] border-[#292929] text-zinc-500 line-through'
                        : c.type === 'voiceover'
                          ? 'bg-[#1A2B24] border-emerald-500/45 text-emerald-100'
                          : c.type === 'music'
                            ? 'bg-[#362915] border-amber-500/45 text-amber-100'
                            : 'bg-[#292929] border-teal-500/45 text-teal-100'
                    }`}
                  >
                    <span className="truncate">{c.name}</span>
                    <span className="font-mono text-[8px] opacity-75 ml-1">{c.volume}%</span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
