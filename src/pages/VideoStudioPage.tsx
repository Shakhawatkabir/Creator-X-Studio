import { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clapperboard,
  Download,
  Film,
  Layers,
  Loader2,
  Play,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { renderScenesToVideoBlob, triggerBlobDownload } from '../utils/videoRenderer';
import { saveMediaBlob } from '../utils/mediaDb';

const CAMERA_MOTIONS = [
  'Zoom In',
  'Zoom Out',
  'Pan Left',
  'Pan Right',
  'Tilt Up',
  'Drone Orbit',
  'Handheld Drift',
];

const VIDEO_MODELS = [
  'Veo / Flow Motion Engine',
  'Wan 2.1 / 2.2 (ComfyUI)',
  'LTX-Video (ComfyUI)',
  'Instant WebM Motion Animator',
];

interface ClipVersion {
  id: string;
  label: string;
  url: string;
  mediaId?: string;
  model: string;
  createdAt: string;
}

export function VideoStudioPage() {
  const {
    project,
    selectedSceneId,
    setSelectedSceneId,
    updateScene,
    addMediaAsset,
    setActivePage,
  } = useStudioStore();

  const [videoModel, setVideoModel] = useState(VIDEO_MODELS[0]);
  const [outputFps, setOutputFps] = useState<24 | 30 | 60>(project.fps);
  const [motionStrength, setMotionStrength] = useState(6);
  const [motionPrompt, setMotionPrompt] = useState('');
  const [progress, setProgress] = useState(0);
  const [rendering, setRendering] = useState(false);
  const [versionsByScene, setVersionsByScene] = useState<Record<string, ClipVersion[]>>({});

  const scene = project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];
  const sceneVersions = scene ? versionsByScene[scene.id] ?? [] : [];

  const pushVersion = (sceneId: string, url: string, mediaId?: string) => {
    setVersionsByScene((prev) => {
      const existing = prev[sceneId] ?? [];
      const next: ClipVersion = {
        id: `v_${Date.now()}`,
        label: `v${existing.length + 1}`,
        url,
        mediaId,
        model: videoModel.split(' ')[0],
        createdAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };
      return { ...prev, [sceneId]: [next, ...existing].slice(0, 6) };
    });
  };

  const handleUploadLocalVideo = async (file?: File) => {
    if (!scene || !file) return;
    const { mediaId, objectUrl } = await saveMediaBlob(file, file.name);
    addMediaAsset({ name: file.name, kind: 'video', url: objectUrl, mediaId, bin: 'Uploaded' });
    updateScene(scene.id, { videoUrl: objectUrl, videoMediaId: mediaId, videoStatus: 'ready' });
    pushVersion(scene.id, objectUrl, mediaId);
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
        fps: outputFps,
        includeSubtitles: true,
        includeAudio: false,
        onProgress: setProgress,
      });
      const { mediaId, objectUrl } = await saveMediaBlob(blob, `scene-${scene.order}.webm`);
      updateScene(scene.id, { videoUrl: objectUrl, videoMediaId: mediaId, videoStatus: 'ready' });
      pushVersion(scene.id, objectUrl, mediaId);
    } catch {
      updateScene(scene.id, { videoStatus: 'error' });
    } finally {
      setRendering(false);
    }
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
          fps: outputFps,
          includeSubtitles: true,
          includeAudio: false,
          onProgress: (p) =>
            setProgress(Math.round(((i + p / 100) / project.scenes.length) * 100)),
        });
        const { mediaId, objectUrl } = await saveMediaBlob(blob, `scene-${sc.order}.webm`);
        updateScene(sc.id, { videoUrl: objectUrl, videoMediaId: mediaId, videoStatus: 'ready' });
        pushVersion(sc.id, objectUrl, mediaId);
      }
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
    <div className="h-full flex flex-col bg-black text-white overflow-hidden relative select-none">
      <div className="pointer-events-none absolute -top-24 left-1/3 w-96 h-96 bg-rose-600/10 rounded-full blur-3xl" />

      {/* TOP STUDIO HEADER */}
      <header className="h-11 border-b border-white/10 bg-zinc-950/90 backdrop-blur-md px-4 flex items-center justify-between gap-3 shrink-0 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-rose-600 shadow-[0_0_10px_#e11d48]" />
          <Clapperboard className="w-3.5 h-3.5 text-rose-400 shrink-0" />
          <span className="text-xs font-semibold tracking-wide text-white truncate">
            5. Video — Image-to-Video & Motion Direction Studio
          </span>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={handleBatchGenerateAll}
            disabled={rendering}
            className="px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-rose-600/20 border border-white/10 hover:border-rose-500/50 text-[11px] text-zinc-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Layers className="w-3.5 h-3.5 text-rose-400" /> Render All ({project.scenes.length})
          </button>
          <button
            onClick={() => setActivePage('edit')}
            className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-[0_0_18px_rgba(225,29,72,0.45)] flex items-center gap-1.5 transition cursor-pointer"
          >
            <span>Approve Clip & Send to Edit Timeline</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* TOP SCENE TIMELINE STRIP */}
      <div className="h-16 border-b border-white/10 bg-zinc-950/60 px-4 flex items-center gap-2.5 overflow-x-auto shrink-0 z-10">
        {project.scenes.map((sc) => {
          const active = sc.id === scene?.id;
          const thumb = sc.startFrame.upscaledUrl || sc.startFrame.imageUrl;
          return (
            <button
              key={sc.id}
              onClick={() => setSelectedSceneId(sc.id)}
              className={`h-11 px-2.5 rounded-xl border flex items-center gap-2.5 shrink-0 transition cursor-pointer ${
                active
                  ? 'bg-rose-600/15 border-rose-500/70 text-white shadow-[0_0_14px_rgba(225,29,72,0.2)]'
                  : 'bg-black/60 border-white/10 text-zinc-400 hover:text-white hover:border-white/25'
              }`}
            >
              <div className="w-12 h-7 rounded bg-zinc-900 overflow-hidden shrink-0 flex items-center justify-center">
                {thumb ? <img src={thumb} alt="" className="w-full h-full object-cover" /> : <Film className="w-3.5 h-3.5 text-zinc-600" />}
              </div>
              <div className="text-left">
                <div className="text-[10px] font-semibold truncate max-w-[110px]">
                  S{String(sc.order).padStart(2, '0')} • {sc.title}
                </div>
                <div className="text-[9px] font-mono flex items-center gap-1">
                  <span>{sc.durationSec}s</span>
                  {sc.videoUrl ? (
                    <span className="text-emerald-400 flex items-center gap-0.5">
                      • <CheckCircle2 className="w-2.5 h-2.5" /> Ready
                    </span>
                  ) : (
                    <span className="text-zinc-500">• Idle</span>
                  )}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* MAIN SPLIT: 70% Cinema Viewport (8 cols) + 30% Motion & Physics Engine (4 cols) */}
      <div className="flex-1 min-h-0 p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden z-10">
        {/* CENTER CINEMA VIEWPORT (70% / 8 cols) */}
        <section className="lg:col-span-8 rounded-2xl bg-white/[0.02] border border-white/10 backdrop-blur-xl p-4 flex flex-col justify-between gap-3 overflow-hidden">
          <div className="flex items-center justify-between text-xs shrink-0">
            <div className="flex items-center gap-2">
              <span className="font-semibold text-white">
                {scene ? `Shot ${String(scene.order).padStart(2, '0')} — ${scene.title}` : 'Cinema Viewport'}
              </span>
              <span className="px-2 py-0.5 rounded-full bg-white/5 border border-white/10 text-[10px] font-mono text-zinc-300">
                {project.aspectRatio} • {outputFps}fps
              </span>
            </div>
            <div className="flex items-center gap-2">
              <label className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10px] text-zinc-200 flex items-center gap-1 cursor-pointer">
                <Upload className="w-3 h-3 text-cyan-400" /> Upload MP4/WebM
                <input type="file" accept="video/*" className="hidden" onChange={(e) => handleUploadLocalVideo(e.target.files?.[0])} />
              </label>
              {scene?.videoUrl && (
                <button
                  onClick={handleDownloadClip}
                  className="px-2.5 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10px] text-zinc-200 flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3 h-3 text-emerald-400" /> Download
                </button>
              )}
            </div>
          </div>

          {/* 16:9 Cinema Video Player */}
          <div className="flex-1 min-h-0 rounded-2xl bg-black border border-white/10 overflow-hidden relative flex items-center justify-center">
            {scene?.videoUrl ? (
              <video
                key={scene.videoUrl}
                src={scene.videoUrl}
                controls
                loop
                playsInline
                className="w-full h-full object-contain"
              />
            ) : scene?.startFrame.imageUrl ? (
              <div className="relative w-full h-full flex items-center justify-center">
                <img
                  src={scene.startFrame.upscaledUrl || scene.startFrame.imageUrl}
                  alt={scene.title}
                  className="w-full h-full object-contain opacity-85"
                />
                <div className="absolute inset-0 flex items-center justify-center bg-black/35">
                  <button
                    onClick={handleGenerateClip}
                    disabled={rendering}
                    className="px-5 py-2.5 rounded-full bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-[0_0_28px_rgba(225,29,72,0.55)] flex items-center gap-2 cursor-pointer"
                  >
                    {rendering ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4 fill-current" />}
                    {rendering ? `Rendering ${progress}%...` : 'Animate Shot to Video'}
                  </button>
                </div>
              </div>
            ) : (
              <div className="text-center space-y-2 text-zinc-500 p-6">
                <Film className="w-10 h-10 mx-auto text-zinc-700" />
                <div className="text-xs text-zinc-300">Generate or upload Start/End Keyframes in Images first</div>
                <button
                  onClick={() => setActivePage('images')}
                  className="px-3.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 text-[11px] text-white cursor-pointer"
                >
                  Open Images Studio →
                </button>
              </div>
            )}

            {rendering && (
              <div className="absolute bottom-3 left-4 right-4 bg-black/85 border border-rose-500/40 rounded-xl p-2.5 space-y-1">
                <div className="flex justify-between text-[10px] font-mono text-rose-300">
                  <span>Rendering {videoModel}...</span>
                  <span>{progress}%</span>
                </div>
                <div className="h-1.5 bg-zinc-900 rounded-full overflow-hidden">
                  <div style={{ width: `${progress}%` }} className="h-full bg-rose-500 transition-all" />
                </div>
              </div>
            )}
          </div>

          {/* VERSION HISTORY STRIP (v1, v2, v3) */}
          <div className="pt-2 border-t border-white/10 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 overflow-x-auto">
              <span className="text-[10px] uppercase tracking-wider text-zinc-500 font-semibold shrink-0">
                Versions:
              </span>
              {sceneVersions.length === 0 ? (
                <span className="text-[10px] text-zinc-600">
                  Generate or upload takes to compare v1 / v2 / v3 here
                </span>
              ) : (
                sceneVersions.map((ver) => (
                  <button
                    key={ver.id}
                    onClick={() =>
                      scene && updateScene(scene.id, { videoUrl: ver.url, videoMediaId: ver.mediaId, videoStatus: 'ready' })
                    }
                    className={`px-2.5 py-1 rounded-lg border text-[10px] font-mono shrink-0 transition cursor-pointer ${
                      scene?.videoUrl === ver.url
                        ? 'bg-rose-600/20 border-rose-500/60 text-rose-200 font-bold'
                        : 'bg-black/60 border-white/10 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {ver.label} • {ver.model} ({ver.createdAt})
                  </button>
                ))
              )}
            </div>
          </div>
        </section>

        {/* RIGHT PANEL (30% / 4 cols): Motion & Physics Engine */}
        <aside className="lg:col-span-4 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-xl p-4 flex flex-col justify-between gap-3 overflow-y-auto">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-zinc-400 font-semibold">
              <span>Motion & Physics Engine</span>
              <span className="font-mono text-rose-400">Strength {motionStrength}/10</span>
            </div>

            {/* Auto-Loaded Start Frame (A) & End Frame (B) */}
            {scene && (
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['Start Frame (A)', scene.startFrame.upscaledUrl || scene.startFrame.imageUrl],
                    ['End Frame (B)', scene.endFrame.upscaledUrl || scene.endFrame.imageUrl],
                  ] as const
                ).map(([lbl, url]) => (
                  <div key={lbl} className="rounded-xl bg-black/70 border border-white/10 overflow-hidden">
                    <div className="aspect-video bg-zinc-950 flex items-center justify-center relative">
                      {url ? (
                        <img src={url} alt={lbl} className="w-full h-full object-cover" />
                      ) : (
                        <span className="text-[9px] text-zinc-600">Empty</span>
                      )}
                      <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/75 text-[8px] font-mono text-zinc-300">
                        {lbl}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {/* Video Model & FPS */}
            <div className="grid grid-cols-12 gap-2 text-xs">
              <label className="col-span-8 space-y-1">
                <span className="text-[10px] text-zinc-400">Video Model</span>
                <select
                  value={videoModel}
                  onChange={(e) => setVideoModel(e.target.value)}
                  className="w-full rounded-xl bg-black/70 border border-white/10 px-2.5 py-2 text-[11px] text-white focus:outline-none focus:border-rose-500/60"
                >
                  {VIDEO_MODELS.map((m) => (
                    <option key={m} value={m} className="bg-zinc-950">
                      {m}
                    </option>
                  ))}
                </select>
              </label>
              <label className="col-span-4 space-y-1">
                <span className="text-[10px] text-zinc-400">FPS</span>
                <select
                  value={outputFps}
                  onChange={(e) => setOutputFps(Number(e.target.value) as 24 | 30 | 60)}
                  className="w-full rounded-xl bg-black/70 border border-white/10 px-2 py-2 text-[11px] font-mono text-white focus:outline-none focus:border-rose-500/60"
                >
                  <option value={24} className="bg-zinc-950">24 fps</option>
                  <option value={30} className="bg-zinc-950">30 fps</option>
                  <option value={60} className="bg-zinc-950">60 fps</option>
                </select>
              </label>
            </div>

            {/* Camera Motion Presets */}
            <div className="space-y-1.5">
              <span className="text-[10px] text-zinc-400">Camera Motion Control</span>
              <div className="flex flex-wrap gap-1.5">
                {CAMERA_MOTIONS.map((cm) => (
                  <button
                    key={cm}
                    onClick={() => scene && updateScene(scene.id, { cameraMove: cm })}
                    className={`px-2.5 py-1 rounded-lg text-[10px] border transition cursor-pointer ${
                      scene?.cameraMove === cm
                        ? 'bg-rose-600/20 border-rose-500/60 text-rose-300 font-semibold'
                        : 'bg-black/55 border-white/10 text-zinc-400 hover:text-white'
                    }`}
                  >
                    {cm}
                  </button>
                ))}
              </div>
            </div>

            {/* Motion Strength Slider (1-10) */}
            <div className="space-y-1">
              <div className="flex justify-between text-[10px]">
                <span className="text-zinc-400">Motion Strength</span>
                <span className="font-mono text-rose-300">{motionStrength} / 10</span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={motionStrength}
                onChange={(e) => setMotionStrength(Number(e.target.value))}
                className="w-full accent-rose-600"
              />
            </div>

            {/* Motion Prompt */}
            <label className="block space-y-1">
              <span className="text-[10px] text-zinc-400">Motion Direction Prompt</span>
              <textarea
                rows={3}
                value={motionPrompt}
                onChange={(e) => setMotionPrompt(e.target.value)}
                placeholder="Subtle wind in hair, smooth cinematic push-in, rain droplets falling..."
                className="w-full rounded-xl bg-black/70 border border-white/10 p-2.5 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-rose-500/60 resize-none"
              />
            </label>
          </div>

          <button
            onClick={handleGenerateClip}
            disabled={!scene || rendering}
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white shadow-[0_0_24px_rgba(225,29,72,0.45)] flex items-center justify-center gap-2 cursor-pointer"
          >
            {rendering ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Generating Clip ({progress}%)...
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" /> Generate Video Clip
              </>
            )}
          </button>
        </aside>
      </div>
    </div>
  );
}
