import { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  Film,
  ListChecks,
  Palette,
  Pause,
  Play,
  Repeat,
  Settings2,
  SkipBack,
  SkipForward,
  Square,
  Subtitles,
  Trash2,
  Users,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import {
  buildColorGradeFilter,
  getClipColorClasses,
  getEffectiveColorGrade,
} from '../utils/colorFilter';
import { renderScenesToVideoBlob, triggerBlobDownload } from '../utils/videoRenderer';
import { ResizeHandle } from '../components/ui/ResizeHandle';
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

interface RenderJob {
  id: string;
  fileName: string;
  preset: string;
  format: string;
  codec: string;
  resolution: string;
  fps: number;
  mode: 'single' | 'individual';
  status: 'queued' | 'rendering' | 'done';
  progress: number;
}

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
    uiPreferences,
    engineSettings,
    localBridgeOnline,
    selectedSceneId,
    setSelectedSceneId,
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
  const [quality, setQuality] = useState('22');
  const [renderRange, setRenderRange] = useState('Entire Timeline');

  const [queue, setQueue] = useState<RenderJob[]>([]);
  const [rendering, setRendering] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [loop, setLoop] = useState(true);
  const [bypassPreviewGrade, setBypassPreviewGrade] = useState(false);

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
    if (name === 'YouTube 1080p') { setFormat('MP4'); setCodec('H.264'); setResolution('1920x1080'); }
    else if (name === 'YouTube 4K') { setFormat('MP4'); setCodec('H.265'); setResolution('3840x2160'); }
    else if (name === 'Reels / TikTok 9:16') { setFormat('MP4'); setCodec('H.264'); setResolution('1080x1920'); }
    else if (name === 'ProRes Master') { setFormat('QuickTime'); setCodec('ProRes 422'); setResolution('1920x1080'); }
  };

  const handleAddToQueue = () => {
    setQueue((prev) => [
      ...prev,
      {
        id: `job_${Date.now()}`,
        fileName: `${fileName}.${format === 'QuickTime' ? 'mov' : format.toLowerCase()}`,
        preset,
        format,
        codec,
        resolution,
        fps,
        mode: renderMode,
        status: 'queued',
        progress: 0,
      },
    ]);
  };

  const maybeTranscodeViaFfmpeg = async (
    webmBlob: Blob,
    job: RenderJob,
    baseName: string
  ): Promise<{ blob: Blob; filename: string }> => {
    if (localBridgeOnline && (job.format === 'MP4' || job.format === 'QuickTime')) {
      try {
        const params = new URLSearchParams({
          format: job.format,
          codec: job.codec,
          fps: String(job.fps),
          quality,
        });
        const res = await fetch(
          `${engineSettings.localBridgeUrl}/api/render/transcode?${params.toString()}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'video/webm' },
            body: webmBlob,
          }
        );
        if (res.ok) {
          const outBlob = await res.blob();
          const ext = job.format === 'QuickTime' ? 'mov' : 'mp4';
          return { blob: outBlob, filename: `${baseName}.${ext}` };
        }
      } catch {
        // Gracefully fall back to direct browser WebM download
      }
    }
    return { blob: webmBlob, filename: `${baseName}.webm` };
  };

  const handleRenderAll = async () => {
    if (rendering || queue.length === 0) return;
    setRendering(true);
    for (const job of queue) {
      if (job.status === 'done') continue;
      setQueue((prev) => prev.map((j) => (j.id === job.id ? { ...j, status: 'rendering', progress: 2 } : j)));
      const [wStr, hStr] = job.resolution.split('x');
      const width = Math.min(1920, Number(wStr) || 1280);
      const height = Math.min(1080, Number(hStr) || 720);
      const targetScenes = getScenesForRenderRange();
      const baseName = job.fileName.replace(/\.[^.]+$/, '');

      try {
        if (job.mode === 'individual') {
          for (let i = 0; i < targetScenes.length; i++) {
            const sc = targetScenes[i];
            const blob = await renderScenesToVideoBlob(project, [sc], {
              width,
              height,
              fps: job.fps,
              includeSubtitles: true,
              includeAudio: exportAudio,
              onProgress: (p) => {
                const overall = Math.round(((i + p / 100) / targetScenes.length) * 100);
                setQueue((prev) => prev.map((j) => (j.id === job.id ? { ...j, progress: overall } : j)));
              },
            });
            const finalOut = await maybeTranscodeViaFfmpeg(blob, job, `${baseName}-scene-${sc.order}`);
            triggerBlobDownload(finalOut.blob, finalOut.filename);
          }
        } else {
          const blob = await renderScenesToVideoBlob(project, targetScenes, {
            width,
            height,
            fps: job.fps,
            includeSubtitles: true,
            includeAudio: exportAudio,
            onProgress: (p) => setQueue((prev) => prev.map((j) => (j.id === job.id ? { ...j, progress: p } : j))),
          });
          const finalOut = await maybeTranscodeViaFfmpeg(blob, job, baseName);
          triggerBlobDownload(finalOut.blob, finalOut.filename);
        }

        setQueue((prev) => prev.map((j) => (j.id === job.id ? { ...j, progress: 100, status: 'done' } : j)));
      } catch {
        setQueue((prev) => prev.map((j) => (j.id === job.id ? { ...j, status: 'queued', progress: 0 } : j)));
      }
    }
    setRendering(false);
  };

  return (
    <div className="h-full flex flex-col bg-[#0f1014] overflow-hidden select-none">
      {/* RESOLVE 21 DELIVER SUB-HEADER */}
      <div className="min-h-9 resolve-subbar px-2.5 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex items-center gap-2">
          <span className="btn-studio btn-ghost-active px-2.5 py-1 text-[11px]">
            <Settings2 className="w-3.5 h-3.5" /> Render Settings
          </span>
          <span className="text-[10px] text-zinc-400">
            Engine: {localBridgeOnline ? 'Local FFmpeg GPU' : 'Built-in Web Video Renderer'}
          </span>
        </div>
        <span className="flex items-center gap-1.5 text-zinc-200 font-medium px-2">
          <ListChecks className="w-3.5 h-3.5 text-[#f25f64]" /> Render Queue ({queue.length})
        </span>
      </div>

      {/* UPPER RESIZABLE 3-PANE WORKSPACE */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT: Resizable Render Settings */}
        <aside
          style={{ width: `${leftWidth}px` }}
          className="shrink-0 bg-[#16171c] flex flex-col overflow-hidden text-xs min-w-[260px]"
        >
          <div className="resolve-panel-header px-3 py-1.5 text-[11px] font-semibold text-zinc-200">
            Render Settings — {preset}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            <div className="space-y-2">
              <div className="grid grid-cols-12 items-center gap-2">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">Preset</span>
                <select
                  value={preset}
                  onChange={(e) => applyPreset(e.target.value)}
                  className="col-span-9 studio-input rounded-md px-2.5 py-1 text-zinc-100"
                >
                  <option>Custom Export</option>
                  <option>YouTube 1080p</option>
                  <option>YouTube 4K</option>
                  <option>Reels / TikTok 9:16</option>
                  <option>ProRes Master</option>
                </select>
              </div>

              <div className="grid grid-cols-12 items-center gap-2">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">File Name</span>
                <input
                  value={fileName}
                  onChange={(e) => setFileName(e.target.value)}
                  className="col-span-9 studio-input rounded-md px-2.5 py-1 text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-12 items-center gap-2">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">Location</span>
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="col-span-9 studio-input rounded-md px-2.5 py-1 text-zinc-300 font-mono text-[10px]"
                />
              </div>

              <div className="grid grid-cols-12 items-center gap-2 pt-1">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">Render</span>
                <div className="col-span-9 flex flex-wrap items-center gap-3 text-[11px] text-zinc-200">
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" checked={renderMode === 'single'} onChange={() => setRenderMode('single')} className="accent-[#e5484d]" />
                    Single clip
                  </label>
                  <label className="flex items-center gap-1.5 cursor-pointer">
                    <input type="radio" checked={renderMode === 'individual'} onChange={() => setRenderMode('individual')} className="accent-[#e5484d]" />
                    Individual clips
                  </label>
                </div>
              </div>
            </div>

            {/* Segmented Settings Tabs */}
            <div className="grid grid-cols-4 bg-[#101116] border border-[#2a2e3a] rounded-lg p-0.5 text-[10px]">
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
                  <input type="checkbox" checked={exportVideo} onChange={(e) => setExportVideo(e.target.checked)} className="accent-[#e5484d]" />
                  Export Video
                </label>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Format</span>
                  <select value={format} onChange={(e) => setFormat(e.target.value)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                    <option>MP4</option><option>QuickTime</option><option>WebM</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Codec</span>
                  <select value={codec} onChange={(e) => setCodec(e.target.value)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                    <option>H.264</option><option>H.265</option><option>VP9</option><option>ProRes 422</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Resolution</span>
                  <select value={resolution} onChange={(e) => setResolution(e.target.value)} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                    <option value="1920x1080">1920 x 1080 (Full HD)</option>
                    <option value="3840x2160">3840 x 2160 (4K UHD)</option>
                    <option value="1080x1920">1080 x 1920 (9:16 Vertical)</option>
                    <option value="1280x720">1280 x 720 (Fast Preview)</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Frame Rate</span>
                  <select value={fps} onChange={(e) => setFps(Number(e.target.value))} className="col-span-8 studio-input rounded-md px-2 py-1 text-zinc-100">
                    <option value={24}>24 fps (Cinema)</option><option value={30}>30 fps (Web)</option><option value={60}>60 fps (Smooth)</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">ICQ Quality</span>
                  <input value={quality} onChange={(e) => setQuality(e.target.value)} className="col-span-8 studio-input rounded-md px-2 py-1 font-mono text-zinc-100" />
                </div>
              </div>
            )}

            {settingsTab === 'audio' && (
              <div className="studio-surface rounded-lg p-3 space-y-2 text-[11px] text-zinc-300">
                <label className="flex items-center gap-2 text-zinc-100 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportAudio}
                    onChange={(e) => setExportAudio(e.target.checked)}
                    className="accent-[#e5484d]"
                  />
                  Export Audio (Mux Fairlight Tracks A1–A3 into Final Video)
                </label>
                <div className="text-zinc-400">Codec: Opus / AAC (via Local FFmpeg) • 192 kbps</div>
                <div className="text-zinc-500">48000 Hz • Stereo Bus • {project.audioClips.length} tracks</div>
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

          <div className="p-2.5 border-t border-[#292c36] bg-[#14151a] flex flex-wrap items-center justify-between gap-2">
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

        {/* CENTER: Deliver Viewer */}
        <section className="flex-1 bg-[#121317] flex flex-col min-w-[260px] overflow-hidden">
          <div className="h-8 resolve-panel-header px-3 flex items-center justify-between text-[10px] resolve-timecode text-zinc-400">
            <div className="flex gap-4">
              <span>IN <strong className="text-cyan-300">{toTc(inSec, fps)}</strong></span>
              <span>OUT <strong className="text-cyan-300">{toTc(outSec, fps)}</strong></span>
            </div>
            <span>DUR <strong className="text-zinc-200">{toTc(rangeDuration, fps)}</strong></span>
          </div>

          <div
            className={`flex-1 flex items-center justify-center p-3 overflow-hidden relative transition-colors ${
              uiPreferences.grayViewerBackground ? 'bg-[#282a30]' : 'bg-[#0a0b0e]'
            }`}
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
                className="max-h-full max-w-full object-contain rounded"
              />
            ) : (
              <div
                style={{ filter: cssFilter }}
                className="w-full max-w-lg aspect-video bg-[#13151c] border border-[#272b37] rounded flex flex-col items-center justify-center text-center text-xs text-zinc-400 p-4 space-y-1"
              >
                <Film className="w-7 h-7 text-zinc-600" />
                <div className="text-zinc-100 font-semibold">
                  {activeScene ? `S${activeScene.order}: ${activeScene.title}` : 'Deliver Preview'}
                </div>
                <div className="text-[11px]">Master Output — {resolution} @ {fps}fps</div>
              </div>
            )}
            {activeScene?.voiceoverText && (
              <div className="absolute bottom-3 left-6 right-6 flex justify-center pointer-events-none">
                <div className="bg-black/75 px-3 py-1 rounded-md text-xs text-zinc-100 border border-white/10">
                  {activeScene.voiceoverText}
                </div>
              </div>
            )}
          </div>

          <div className="h-9 bg-[#17181e] border-t border-[#262933] flex items-center justify-center gap-1.5">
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
        </section>

        <ResizeHandle
          direction="horizontal"
          onDelta={(dx) => setRightWidth((w) => Math.max(210, Math.min(420, w - dx)))}
          onReset={() => setRightWidth(275)}
        />

        {/* RIGHT: Resizable Render Queue */}
        <aside
          style={{ width: `${rightWidth}px` }}
          className="shrink-0 bg-[#16171c] flex flex-col overflow-hidden text-xs min-w-[210px]"
        >
          <div className="resolve-panel-header px-3 py-1.5 text-[11px] font-semibold text-zinc-200">
            Render Queue
          </div>

          <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
            {queue.length === 0 ? (
              <div className="h-full flex items-center justify-center text-zinc-600 text-xs">
                No jobs in queue
              </div>
            ) : (
              queue.map((job) => (
                <div key={job.id} className="p-2.5 rounded-lg studio-surface space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-100 truncate text-[11px]">{job.fileName}</span>
                    <button onClick={() => setQueue((prev) => prev.filter((j) => j.id !== job.id))} className="btn-studio btn-ghost p-1 hover:!text-rose-400">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    {job.format} • {job.codec} • {job.resolution} @ {job.fps}fps
                  </div>
                  <div className="h-1.5 bg-[#0b0c10] rounded-full overflow-hidden">
                    <div
                      style={{ width: `${job.progress}%` }}
                      className={`h-full transition-all duration-200 ${job.status === 'done' ? 'bg-emerald-400' : 'bg-[#e5484d]'}`}
                    />
                  </div>
                  <div className="flex items-center justify-between text-[9px] font-mono">
                    <span className={job.status === 'done' ? 'text-emerald-400 flex items-center gap-1' : 'text-zinc-400'}>
                      {job.status === 'done' && <CheckCircle2 className="w-3 h-3" />}
                      {job.status.toUpperCase()}
                    </span>
                    <span className="text-zinc-400">{job.progress}%</span>
                  </div>
                </div>
              ))
            )}
          </div>

          <div className="p-2.5 border-t border-[#292c36] bg-[#14151a]">
            <button
              onClick={handleRenderAll}
              disabled={queue.length === 0 || rendering}
              className="w-full btn-studio btn-primary btn-pill py-1.5 text-xs"
            >
              {rendering ? 'Rendering Video...' : 'Render All'}
            </button>
          </div>
        </aside>
      </div>

      {/* VERTICAL RESIZE HANDLE FOR DELIVER TIMELINE */}
      <ResizeHandle
        direction="vertical"
        onDelta={(dy) => setBottomHeight((h) => Math.max(96, Math.min(240, h - dy)))}
        onReset={() => setBottomHeight(124)}
      />

      {/* RESIZABLE BOTTOM DELIVER TIMELINE */}
      <section
        style={{ height: `${bottomHeight}px` }}
        className="bg-[#111216] flex flex-col shrink-0 overflow-hidden"
      >
        <div className="h-7 resolve-panel-header px-3 flex items-center justify-center gap-3 text-[11px]">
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

        <div className="flex-1 flex overflow-x-auto">
          <div className="w-36 shrink-0 bg-[#17181e] border-r border-[#292c36] flex items-center justify-center resolve-timecode text-sm font-bold text-zinc-200">
            01:00:00:00
          </div>
          <div className="flex-1 p-2 flex items-center gap-1.5 min-w-max">
            {project.scenes.map((s) => {
              const tagCls = getClipColorClasses(s.colorTag);
              return (
                <button
                  key={s.id}
                  onClick={() => setSelectedSceneId(s.id)}
                  style={{ width: `${Math.max(96, s.durationSec * 28)}px` }}
                  className={`h-12 rounded-sm px-2 text-left border cursor-pointer truncate flex items-center gap-1.5 ${
                    activeScene?.id === s.id
                      ? 'bg-[#2a4a6b] border-[#e5484d] text-white'
                      : `${tagCls.bg} text-sky-100`
                  }`}
                >
                  <span className={`w-1 h-8 rounded-full shrink-0 ${tagCls.bar}`} />
                  <div className="min-w-0 truncate">
                    <div className="text-[10px] font-semibold truncate">S{s.order} {s.title}</div>
                    <div className="text-[9px] font-mono opacity-70">{s.durationSec}s</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
