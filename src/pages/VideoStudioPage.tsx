import { useState } from 'react';
import { Clapperboard, Download, Film, Layers, Loader2, Play, Sparkles, Upload } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { renderScenesToVideoBlob, triggerBlobDownload } from '../utils/videoRenderer';
import { saveMediaBlob } from '../utils/mediaDb';
import { ResizeHandle } from '../components/ui/ResizeHandle';

const MOTION_PRESETS = [
  'Slow Dolly-In (Cinematic Push)',
  'Smooth Pan Left → Right',
  'Ken Burns Zoom Out Reveal',
  'Handheld Documentary Drift',
  'Dynamic Action Whip-Pan',
];

export function VideoStudioPage() {
  const { project, selectedSceneId, setSelectedSceneId, updateScene, addMediaAsset } = useStudioStore();
  const [leftWidth, setLeftWidth] = useState(255);
  const [engine, setEngine] = useState('Web Motion Animator (Instant Real WebM)');
  const [progress, setProgress] = useState(0);
  const [rendering, setRendering] = useState(false);

  const scene = project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

  const handleUploadLocalVideo = async (file?: File) => {
    if (!scene || !file) return;
    const { mediaId, objectUrl } = await saveMediaBlob(file, file.name);
    addMediaAsset({ name: file.name, kind: 'video', url: objectUrl, mediaId, bin: 'Uploaded' });
    updateScene(scene.id, { videoUrl: objectUrl, videoMediaId: mediaId, videoStatus: 'ready' });
  };

  const handleBatchGenerateAll = async () => {
    if (rendering || project.scenes.length === 0) return;
    setRendering(true);
    try {
      for (let i = 0; i < project.scenes.length; i++) {
        const sc = project.scenes[i];
        updateScene(sc.id, { videoStatus: 'generating' });
        const blob = await renderScenesToVideoBlob(project, [sc], {
          width: project.aspectRatio === '9:16' ? 720 : 1280,
          height: project.aspectRatio === '9:16' ? 1280 : 720,
          fps: project.fps,
          includeSubtitles: true,
          includeAudio: false,
          onProgress: (p) =>
            setProgress(Math.round(((i + p / 100) / project.scenes.length) * 100)),
        });
        const { mediaId, objectUrl } = await saveMediaBlob(blob, `scene-${sc.order}.webm`);
        updateScene(sc.id, { videoUrl: objectUrl, videoMediaId: mediaId, videoStatus: 'ready' });
      }
    } finally {
      setRendering(false);
    }
  };

  const handleGenerateClip = async () => {
    if (!scene || rendering) return;
    setRendering(true);
    setProgress(5);
    updateScene(scene.id, { videoStatus: 'generating' });
    try {
      const blob = await renderScenesToVideoBlob(project, [scene], {
        width: project.aspectRatio === '9:16' ? 720 : 1280,
        height: project.aspectRatio === '9:16' ? 1280 : 720,
        fps: project.fps,
        includeSubtitles: true,
        includeAudio: false,
        onProgress: setProgress,
      });
      const { mediaId, objectUrl } = await saveMediaBlob(blob, `scene-${scene.order}.webm`);
      updateScene(scene.id, { videoUrl: objectUrl, videoMediaId: mediaId, videoStatus: 'ready' });
    } catch {
      updateScene(scene.id, { videoStatus: 'error' });
    } finally {
      setRendering(false);
    }
  };

  const handleDownloadClip = async () => {
    if (!scene?.videoUrl) return;
    const res = await fetch(scene.videoUrl);
    const blob = await res.blob();
    triggerBlobDownload(blob, `scene-${scene.order}-${scene.title.toLowerCase().replace(/\s+/g, '-')}.webm`);
  };

  return (
    <div className="h-full flex flex-col bg-[#0f1014] overflow-hidden select-none">
      {/* Unified Sub-Header */}
      <div className="min-h-9 resolve-subbar px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex items-center gap-2 font-semibold text-zinc-200">
          <Clapperboard className="w-3.5 h-3.5 text-[#f25f64]" />
          <span>5. AI Video Studio {scene ? `— S${scene.order}: ${scene.title}` : ''}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <select
            value={engine}
            onChange={(e) => setEngine(e.target.value)}
            className="studio-input rounded-full px-3 py-1 text-[11px] text-zinc-200"
          >
            <option>Web Motion Animator (Instant Real WebM)</option>
            <option>Local ComfyUI — Wan 2.2 (Apache 2.0)</option>
            <option>Local ComfyUI — LTX-Video / LTX-2</option>
            <option>Local ComfyUI — HunyuanVideo</option>
          </select>

          <label className="btn-studio btn-secondary btn-pill px-3 py-1 text-[11px] cursor-pointer" title="Upload MP4 / WebM Clip from PC">
            <Upload className="w-3.5 h-3.5 text-cyan-400" /> Upload
            <input
              type="file"
              accept="video/*"
              className="hidden"
              onChange={(e) => handleUploadLocalVideo(e.target.files?.[0])}
            />
          </label>

          <button
            onClick={handleBatchGenerateAll}
            disabled={rendering}
            className="btn-studio btn-ai btn-pill px-3 py-1 text-[11px]"
            title="Generate video clips for every scene in this project"
          >
            <Layers className="w-3.5 h-3.5" /> Batch All
          </button>

          <button
            onClick={handleGenerateClip}
            disabled={!scene || rendering}
            className="btn-studio btn-primary btn-pill px-3.5 py-1 text-[11px]"
          >
            {rendering ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" /> Rendering {progress}%
              </>
            ) : (
              <>
                <Sparkles className="w-3.5 h-3.5" /> Generate Scene Video
              </>
            )}
          </button>

          {scene?.videoUrl && (
            <button onClick={handleDownloadClip} className="btn-studio btn-secondary btn-pill px-3 py-1 text-[11px]">
              <Download className="w-3.5 h-3.5" /> Clip (.webm)
            </button>
          )}
        </div>
      </div>

      {/* Resizable Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <aside
          style={{ width: `${leftWidth}px` }}
          className="shrink-0 bg-[#16171c] flex flex-col overflow-hidden min-w-[190px]"
        >
          <div className="resolve-panel-header px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            AI Video Clip Bin
          </div>
          <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
            {project.scenes.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedSceneId(s.id)}
                className={`w-full text-left p-2.5 rounded-lg border text-xs transition-all cursor-pointer ${
                  scene?.id === s.id
                    ? 'bg-[#242733] border-[#e5484d] text-white'
                    : 'bg-[#121318] border-[#282b36] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="font-semibold truncate">
                    S{s.order}: {s.title}
                  </span>
                  <span
                    className={`text-[9px] font-mono px-1.5 py-0.5 rounded-full ${
                      s.videoUrl ? 'bg-emerald-500/20 text-emerald-300' : 'bg-zinc-800 text-zinc-500'
                    }`}
                  >
                    {s.videoUrl ? 'READY' : 'IDLE'}
                  </span>
                </div>
                <div className="text-[10px] text-zinc-500 mt-0.5 truncate">
                  {s.durationSec}s • {s.cameraMove}
                </div>
              </button>
            ))}
          </div>
        </aside>

        <ResizeHandle
          direction="horizontal"
          onDelta={(dx) => setLeftWidth((w) => Math.max(190, Math.min(420, w + dx)))}
          onReset={() => setLeftWidth(255)}
        />

        <section className="flex-1 bg-[#121317] overflow-y-auto p-4 flex flex-col gap-4 min-w-[280px]">
          {scene ? (
            <>
              <div className="aspect-video max-h-[390px] rounded-lg bg-[#0a0b0e] border border-[#2a2d37] flex items-center justify-center relative overflow-hidden">
                {scene.videoUrl ? (
                  <video key={scene.videoUrl} src={scene.videoUrl} controls autoPlay loop className="w-full h-full object-contain" />
                ) : scene.startFrame.imageUrl ? (
                  <img src={scene.startFrame.upscaledUrl || scene.startFrame.imageUrl} alt={scene.title} className="w-full h-full object-contain" />
                ) : (
                  <div className="text-center text-xs text-zinc-500 space-y-2 p-6">
                    <Film className="w-8 h-8 mx-auto text-zinc-600" />
                    <p>Click <strong>Generate Scene Video</strong> to animate Start → End frames into a real playable clip.</p>
                  </div>
                )}

                {rendering && (
                  <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-6 h-6 text-[#f25f64] animate-spin" />
                    <div className="text-xs font-semibold text-zinc-100">Encoding Scene {scene.order} ({progress}%)...</div>
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="studio-surface rounded-lg p-3 space-y-1.5">
                  <div className="text-[10px] uppercase text-zinc-400 font-semibold">Camera Motion Preset</div>
                  <select
                    value={scene.cameraMove}
                    onChange={(e) => updateScene(scene.id, { cameraMove: e.target.value })}
                    className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100"
                  >
                    <option value={scene.cameraMove}>{scene.cameraMove}</option>
                    {MOTION_PRESETS.map((m) => <option key={m} value={m}>{m}</option>)}
                  </select>
                </div>

                <div className="studio-surface rounded-lg p-3 space-y-1.5">
                  <div className="text-[10px] uppercase text-zinc-400 font-semibold">Clip Duration (sec)</div>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={scene.durationSec}
                    onChange={(e) => updateScene(scene.id, { durationSec: Math.max(2, Number(e.target.value)) })}
                    className="w-full studio-input rounded-md px-2.5 py-1.5 font-mono text-zinc-100"
                  />
                </div>

                <div className="studio-surface rounded-lg p-3 space-y-1.5">
                  <div className="text-[10px] uppercase text-zinc-400 font-semibold">Out Transition</div>
                  <select
                    value={scene.transition}
                    onChange={(e) => updateScene(scene.id, { transition: e.target.value as typeof scene.transition })}
                    className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100"
                  >
                    <option value="cut">Hard Cut</option>
                    <option value="crossfade">Crossfade</option>
                    <option value="fade-black">Fade to Black</option>
                    <option value="whip-pan">Whip Pan</option>
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <Play className="w-3 h-3 text-cyan-400" />
                  Start: {scene.startFrame.imageUrl ? 'Loaded' : 'Title Card'} → End: {scene.endFrame.imageUrl ? 'Loaded' : 'Motion'}
                </span>
                <span className="font-mono">{project.aspectRatio} • {project.fps}fps</span>
              </div>
            </>
          ) : (
            <div className="text-xs text-zinc-500">No scenes available.</div>
          )}
        </section>
      </div>
    </div>
  );
}
