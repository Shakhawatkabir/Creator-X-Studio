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
import { buildColorGradeFilter } from '../utils/colorFilter';
import { renderScenesToVideoBlob, triggerBlobDownload } from '../utils/videoRenderer';
import {
  exportAllPromptsTxt,
  exportCharacterBibleJson,
  exportColorPresetJson,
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
  const { project, localBridgeOnline, selectedSceneId, setSelectedSceneId } = useStudioStore();
  const totalSec = Math.max(1, project.scenes.reduce((acc, s) => acc + s.durationSec, 0));

  const [settingsTab, setSettingsTab] = useState<'video' | 'audio' | 'file' | 'assets'>('video');
  const [preset, setPreset] = useState('Custom Export');
  const [fileName, setFileName] = useState(
    project.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'untitled'
  );
  const [location, setLocation] = useState('C:/CreatorX/Exports');
  const [renderMode, setRenderMode] = useState<'single' | 'individual'>('single');
  const [exportVideo, setExportVideo] = useState(true);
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

  const activeIdx = Math.max(
    0,
    project.scenes.findIndex((s) => s.id === selectedSceneId)
  );
  const activeScene = project.scenes[activeIdx] ?? project.scenes[0];
  const cssFilter = buildColorGradeFilter(project.colorGrade);
  const estMb = (totalSec * (resolution.includes('3840') ? 3.8 : 1.4)).toFixed(2);

  const stepClip = (delta: number) => {
    if (project.scenes.length === 0) return;
    const nextIdx = (activeIdx + delta + project.scenes.length) % project.scenes.length;
    setSelectedSceneId(project.scenes[nextIdx].id);
  };

  useEffect(() => {
    if (!isPlaying || project.scenes.length === 0) return;
    const timer = setTimeout(() => {
      if (activeIdx + 1 < project.scenes.length) {
        setSelectedSceneId(project.scenes[activeIdx + 1].id);
      } else if (loop) {
        setSelectedSceneId(project.scenes[0].id);
      } else {
        setIsPlaying(false);
      }
    }, Math.max(1200, (activeScene?.durationSec ?? 3) * 500));
    return () => clearTimeout(timer);
  }, [isPlaying, activeIdx, activeScene, project.scenes, loop, setSelectedSceneId]);

  const applyPreset = (name: string) => {
    setPreset(name);
    if (name === 'YouTube 1080p') {
      setFormat('MP4');
      setCodec('H.264');
      setResolution('1920x1080');
    } else if (name === 'YouTube 4K') {
      setFormat('MP4');
      setCodec('H.265');
      setResolution('3840x2160');
    } else if (name === 'Reels / TikTok 9:16') {
      setFormat('MP4');
      setCodec('H.264');
      setResolution('1080x1920');
    } else if (name === 'ProRes Master') {
      setFormat('QuickTime');
      setCodec('ProRes 422');
      setResolution('1920x1080');
    }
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

  const handleRenderAll = async () => {
    if (rendering || queue.length === 0) return;
    setRendering(true);
    for (const job of queue) {
      if (job.status === 'done') continue;
      setQueue((prev) =>
        prev.map((j) => (j.id === job.id ? { ...j, status: 'rendering', progress: 2 } : j))
      );

      const [wStr, hStr] = job.resolution.split('x');
      const width = Math.min(1920, Number(wStr) || 1280);
      const height = Math.min(1080, Number(hStr) || 720);
      const targetScenes =
        renderRange === 'Selected Scene Only' && activeScene ? [activeScene] : project.scenes;

      try {
        if (job.mode === 'individual') {
          for (let i = 0; i < targetScenes.length; i++) {
            const sc = targetScenes[i];
            const blob = await renderScenesToVideoBlob(project, [sc], {
              width,
              height,
              fps: job.fps,
              includeSubtitles: true,
              onProgress: (p) => {
                const overall = Math.round(((i + p / 100) / targetScenes.length) * 100);
                setQueue((prev) =>
                  prev.map((j) => (j.id === job.id ? { ...j, progress: overall } : j))
                );
              },
            });
            triggerBlobDownload(blob, `${job.fileName.replace(/\.[^.]+$/, '')}-scene-${sc.order}.webm`);
          }
        } else {
          const blob = await renderScenesToVideoBlob(project, targetScenes, {
            width,
            height,
            fps: job.fps,
            includeSubtitles: true,
            onProgress: (p) =>
              setQueue((prev) => prev.map((j) => (j.id === job.id ? { ...j, progress: p } : j))),
          });
          triggerBlobDownload(blob, `${job.fileName.replace(/\.[^.]+$/, '')}.webm`);
        }

        setQueue((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, progress: 100, status: 'done' } : j))
        );
      } catch {
        setQueue((prev) =>
          prev.map((j) => (j.id === job.id ? { ...j, status: 'queued', progress: 0 } : j))
        );
      }
    }
    setRendering(false);
  };

  return (
    <div className="h-full flex flex-col bg-[#121316] overflow-hidden select-none">
      {/* RESOLVE 21 DELIVER SUB-HEADER */}
      <div className="h-8 bg-[#1c1d22] border-b border-[#2a2d36] px-2.5 flex items-center justify-between text-[11px] shrink-0">
        <div className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-xs bg-[#2a2d38] text-zinc-100 font-medium">
            <Settings2 className="w-3.5 h-3.5" /> Render Settings
          </span>
          <span className="text-[10px] text-zinc-500">
            Engine: {localBridgeOnline ? 'Local FFmpeg Hardware' : 'Web Export / FFmpeg.wasm'}
          </span>
        </div>
        <div className="flex items-center gap-1.5 text-zinc-200 font-medium">
          <ListChecks className="w-3.5 h-3.5 text-[#e5484d]" /> Render Queue ({queue.length})
        </div>
      </div>

      {/* UPPER 3-PANE WORKSPACE: Render Settings | Deliver Viewer | Render Queue */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT: Render Settings Panel (exact Resolve 21 layout) */}
        <aside className="w-80 xl:w-96 shrink-0 bg-[#18191e] border-r border-[#2a2d36] flex flex-col overflow-hidden text-xs">
          <div className="resolve-panel-header px-3 py-1.5 text-[11px] font-semibold text-zinc-200">
            Render Settings — {preset}
          </div>

          <div className="flex-1 overflow-y-auto p-3 space-y-3">
            {/* Preset + File Name + Location */}
            <div className="space-y-2">
              <div className="grid grid-cols-12 items-center gap-2">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">Preset</span>
                <select
                  value={preset}
                  onChange={(e) => applyPreset(e.target.value)}
                  className="col-span-9 studio-input rounded px-2 py-1 text-zinc-100"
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
                  className="col-span-9 studio-input rounded px-2 py-1 text-zinc-100"
                />
              </div>

              <div className="grid grid-cols-12 items-center gap-2">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">Location</span>
                <input
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="col-span-9 studio-input rounded px-2 py-1 text-zinc-300 font-mono text-[10px]"
                />
              </div>

              {/* Render Mode Radio */}
              <div className="grid grid-cols-12 items-center gap-2 pt-1">
                <span className="col-span-3 text-right text-[11px] text-zinc-400">Render</span>
                <div className="col-span-9 flex items-center gap-3 text-[11px] text-zinc-200">
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      checked={renderMode === 'single'}
                      onChange={() => setRenderMode('single')}
                      className="accent-[#e5484d]"
                    />
                    Single clip
                  </label>
                  <label className="flex items-center gap-1 cursor-pointer">
                    <input
                      type="radio"
                      checked={renderMode === 'individual'}
                      onChange={() => setRenderMode('individual')}
                      className="accent-[#e5484d]"
                    />
                    Individual clips
                  </label>
                </div>
              </div>
            </div>

            {/* Settings Tabs: Video | Audio | File | AI Assets */}
            <div className="grid grid-cols-4 bg-[#121317] border border-[#2a2d36] rounded-xs text-[10px]">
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
                  className={`py-1.5 text-center cursor-pointer transition-colors ${
                    settingsTab === id
                      ? 'bg-[#282b36] text-white font-semibold'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {settingsTab === 'video' && (
              <div className="space-y-2.5 text-[11px]">
                <label className="flex items-center gap-2 text-zinc-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={exportVideo}
                    onChange={(e) => setExportVideo(e.target.checked)}
                    className="accent-[#e5484d]"
                  />
                  Export Video
                </label>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Format</span>
                  <select
                    value={format}
                    onChange={(e) => setFormat(e.target.value)}
                    className="col-span-8 studio-input rounded px-2 py-1 text-zinc-100"
                  >
                    <option>MP4</option>
                    <option>QuickTime</option>
                    <option>WebM</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Codec</span>
                  <select
                    value={codec}
                    onChange={(e) => setCodec(e.target.value)}
                    className="col-span-8 studio-input rounded px-2 py-1 text-zinc-100"
                  >
                    <option>H.264</option>
                    <option>H.265</option>
                    <option>VP9</option>
                    <option>ProRes 422</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Resolution</span>
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value)}
                    className="col-span-8 studio-input rounded px-2 py-1 text-zinc-100"
                  >
                    <option value="1920x1080">1920 x 1080 (Full HD)</option>
                    <option value="3840x2160">3840 x 2160 (4K UHD)</option>
                    <option value="1080x1920">1080 x 1920 (9:16 Vertical)</option>
                    <option value="1280x720">1280 x 720 (Fast Preview)</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">Frame Rate</span>
                  <select
                    value={fps}
                    onChange={(e) => setFps(Number(e.target.value))}
                    className="col-span-8 studio-input rounded px-2 py-1 text-zinc-100"
                  >
                    <option value={24}>24 fps (Cinema)</option>
                    <option value={30}>30 fps (Web)</option>
                    <option value={60}>60 fps (Smooth)</option>
                  </select>
                </div>

                <div className="grid grid-cols-12 items-center gap-2">
                  <span className="col-span-4 text-right text-zinc-400">ICQ Quality</span>
                  <input
                    value={quality}
                    onChange={(e) => setQuality(e.target.value)}
                    className="col-span-8 studio-input rounded px-2 py-1 font-mono text-zinc-100"
                  />
                </div>
              </div>
            )}

            {settingsTab === 'audio' && (
              <div className="space-y-2 text-[11px] text-zinc-300">
                <div className="p-2.5 rounded bg-[#131419] border border-[#282b35]">
                  <div>Codec: AAC / Linear PCM</div>
                  <div className="text-zinc-500">Sample Rate: 48000 Hz • Stereo Bus</div>
                  <div className="text-zinc-500 mt-1">
                    Active Channels: {project.audioClips.length} tracks
                  </div>
                </div>
              </div>
            )}

            {settingsTab === 'file' && (
              <div className="space-y-2 text-[11px] text-zinc-300">
                <p className="text-zinc-400">
                  Export individual metadata & subtitle files alongside your video render:
                </p>
                <button
                  onClick={() => exportSubtitlesSrt(project)}
                  className="w-full py-1.5 rounded bg-[#222530] border border-[#323645] hover:border-cyan-400 text-zinc-100 cursor-pointer"
                >
                  Download Subtitles (.srt)
                </button>
                <button
                  onClick={() => exportFullProjectJson(project)}
                  className="w-full py-1.5 rounded bg-[#222530] border border-[#323645] hover:border-cyan-400 text-zinc-100 cursor-pointer"
                >
                  Download Project File (.json)
                </button>
              </div>
            )}

            {settingsTab === 'assets' && (
              <div className="space-y-1.5 text-[11px]">
                <div className="text-[10px] text-zinc-400 pb-1">
                  1-Click Individual Export for every AI stage:
                </div>
                {[
                  { label: 'Idea, Story & Scenes (.md)', icon: FileText, fn: () => exportIdeaAndStoryMarkdown(project) },
                  { label: 'All AI Prompts Pack (.txt)', icon: FileText, fn: () => exportAllPromptsTxt(project) },
                  { label: 'Storyboard Sheet (.csv)', icon: FileSpreadsheet, fn: () => exportStoryboardCsv(project) },
                  { label: 'Character Bible (.json)', icon: Users, fn: () => exportCharacterBibleJson(project) },
                  { label: 'Subtitles / VO (.srt)', icon: Subtitles, fn: () => exportSubtitlesSrt(project) },
                  { label: 'Color LUT Preset (.json)', icon: Palette, fn: () => exportColorPresetJson(project) },
                  { label: 'Full Studio Backup (.json)', icon: FileJson, fn: () => exportFullProjectJson(project) },
                ].map(({ label, icon: Icon, fn }) => (
                  <button
                    key={label}
                    onClick={fn}
                    className="w-full px-2.5 py-2 rounded bg-[#131419] border border-[#2a2d37] hover:border-cyan-400/60 flex items-center justify-between text-zinc-200 cursor-pointer"
                  >
                    <span className="flex items-center gap-1.5">
                      <Icon className="w-3.5 h-3.5 text-cyan-400" />
                      {label}
                    </span>
                    <Download className="w-3 h-3 text-zinc-500" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Bottom Estimated Size + Add to Render Queue */}
          <div className="p-2.5 border-t border-[#2a2d36] bg-[#15161b] flex items-center justify-between gap-2">
            <span className="text-[10px] text-zinc-400">
              Estimated Size: <strong className="text-zinc-200 font-mono">{estMb} MB</strong>
            </span>
            <button
              onClick={handleAddToQueue}
              className="px-3 py-1.5 rounded-xs bg-[#2a2d38] hover:bg-[#353948] border border-[#3e4354] text-zinc-100 font-semibold text-[11px] cursor-pointer"
            >
              Add to Render Queue
            </button>
          </div>
        </aside>

        {/* CENTER: Deliver Viewer with IN / OUT / DURATION */}
        <section className="flex-1 bg-[#141519] flex flex-col min-w-0 overflow-hidden">
          <div className="h-7 bg-[#1a1b20] border-b border-[#272a33] px-3 flex items-center justify-between text-[10px] resolve-timecode text-zinc-400">
            <div className="flex gap-4">
              <span>IN <strong className="text-zinc-200">00:00:00:00</strong></span>
              <span>OUT <strong className="text-zinc-200">{toTc(totalSec, fps)}</strong></span>
            </div>
            <span>DURATION <strong className="text-zinc-200">{toTc(totalSec, fps)}</strong></span>
          </div>

          <div className="flex-1 bg-[#0b0c0f] flex items-center justify-center p-3 overflow-hidden relative">
            {activeScene?.startFrame.imageUrl ? (
              <img
                src={activeScene.startFrame.upscaledUrl || activeScene.startFrame.imageUrl}
                alt={activeScene.title}
                style={{ filter: cssFilter }}
                className="max-h-full max-w-full object-contain"
              />
            ) : (
              <div
                style={{ filter: cssFilter }}
                className="w-full max-w-lg aspect-video bg-[#13151b] border border-[#262a34] flex flex-col items-center justify-center text-center text-xs text-zinc-400 p-4 space-y-1"
              >
                <Film className="w-7 h-7 text-zinc-600" />
                <div className="text-zinc-100 font-semibold">
                  {activeScene ? `S${activeScene.order}: ${activeScene.title}` : 'Deliver Preview'}
                </div>
                <div className="text-[11px]">
                  Master Output — {resolution} @ {fps}fps (Real WebM Video Render)
                </div>
              </div>
            )}
            {activeScene?.voiceoverText && (
              <div className="absolute bottom-3 left-6 right-6 flex justify-center pointer-events-none">
                <div className="bg-black/75 px-3 py-1 rounded text-xs text-zinc-100 border border-white/10">
                  {activeScene.voiceoverText}
                </div>
              </div>
            )}
          </div>

          <div className="h-8 bg-[#18191e] border-t border-[#262932] flex items-center justify-center gap-2 text-zinc-400">
            <button
              onClick={() => project.scenes[0] && setSelectedSceneId(project.scenes[0].id)}
              className="p-1 hover:text-white cursor-pointer"
              title="First Clip"
            >
              <SkipBack className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => stepClip(-1)}
              className="p-1 hover:text-white cursor-pointer"
              title="Previous Clip"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setIsPlaying(false)}
              className="p-1 hover:text-white cursor-pointer"
              title="Stop"
            >
              <Square className="w-3 h-3 fill-current" />
            </button>
            <button
              onClick={() => setIsPlaying((p) => !p)}
              className={`p-1 rounded cursor-pointer ${
                isPlaying ? 'bg-[#e5484d] text-white' : 'hover:text-white text-zinc-200'
              }`}
              title="Play / Pause Preview"
            >
              {isPlaying ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5 fill-current" />}
            </button>
            <button
              onClick={() => stepClip(1)}
              className="p-1 hover:text-white cursor-pointer"
              title="Next Clip"
            >
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() =>
                project.scenes.length > 0 &&
                setSelectedSceneId(project.scenes[project.scenes.length - 1].id)
              }
              className="p-1 hover:text-white cursor-pointer"
              title="Last Clip"
            >
              <SkipForward className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={() => setLoop((l) => !l)}
              className={`p-1 rounded cursor-pointer ${loop ? 'text-cyan-400' : 'text-zinc-500'}`}
              title="Loop Preview"
            >
              <Repeat className="w-3.5 h-3.5" />
            </button>
          </div>
        </section>

        {/* RIGHT: Render Queue */}
        <aside className="w-64 xl:w-72 shrink-0 bg-[#18191e] border-l border-[#2a2d36] flex flex-col overflow-hidden text-xs">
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
                <div
                  key={job.id}
                  className="p-2.5 rounded bg-[#131419] border border-[#2a2d38] space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-zinc-100 truncate text-[11px]">
                      {job.fileName}
                    </span>
                    <button
                      onClick={() => setQueue((prev) => prev.filter((j) => j.id !== job.id))}
                      className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                  <div className="text-[10px] text-zinc-400">
                    {job.format} • {job.codec} • {job.resolution} @ {job.fps}fps
                  </div>
                  <div className="h-1.5 bg-[#0b0c10] rounded overflow-hidden">
                    <div
                      style={{ width: `${job.progress}%` }}
                      className={`h-full transition-all duration-200 ${
                        job.status === 'done' ? 'bg-emerald-400' : 'bg-[#e5484d]'
                      }`}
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

          <div className="p-2.5 border-t border-[#2a2d36] bg-[#15161b] flex justify-end">
            <button
              onClick={handleRenderAll}
              disabled={queue.length === 0 || rendering}
              className="w-full py-1.5 rounded-xs bg-[#e5484d] hover:brightness-110 disabled:opacity-40 text-white font-bold text-xs cursor-pointer"
            >
              {rendering ? 'Rendering...' : 'Render All'}
            </button>
          </div>
        </aside>
      </div>

      {/* BOTTOM: Deliver Timeline Range Strip (exact Resolve 21 bottom strip) */}
      <section className="h-32 bg-[#121317] border-t border-[#2a2d36] flex flex-col shrink-0">
        <div className="h-7 bg-[#1a1b20] border-b border-[#272a33] px-3 flex items-center justify-center gap-3 text-[11px]">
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
          <div className="w-36 shrink-0 bg-[#18191e] border-r border-[#2a2d36] flex items-center justify-center resolve-timecode text-sm font-bold text-zinc-200">
            01:00:00:00
          </div>
          <div className="flex-1 p-2 flex items-center gap-1.5 min-w-max">
            {project.scenes.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedSceneId(s.id)}
                style={{ width: `${Math.max(96, s.durationSec * 28)}px` }}
                className={`h-12 rounded-xs px-2 text-left border cursor-pointer truncate ${
                  activeScene?.id === s.id
                    ? 'bg-[#2a4a6b] border-[#e5484d] text-white'
                    : 'bg-[#1d3247] border-[#335476] text-sky-100'
                }`}
              >
                <div className="text-[10px] font-semibold truncate">S{s.order} {s.title}</div>
                <div className="text-[9px] font-mono opacity-70">{s.durationSec}s</div>
              </button>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
