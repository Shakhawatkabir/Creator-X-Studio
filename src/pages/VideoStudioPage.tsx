import { useState } from 'react';
import { Clapperboard, Download, Film, Loader2, Play, Sparkles } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { renderScenesToVideoBlob, triggerBlobDownload } from '../utils/videoRenderer';

const MOTION_PRESETS = [
  'Slow Dolly-In (Cinematic Push)',
  'Smooth Pan Left → Right',
  'Ken Burns Zoom Out Reveal',
  'Handheld Documentary Drift',
  'Dynamic Action Whip-Pan',
];

export function VideoStudioPage() {
  const { project, selectedSceneId, setSelectedSceneId, updateScene } = useStudioStore();
  const [engine, setEngine] = useState('Web Motion Animator (Instant Real WebM)');
  const [progress, setProgress] = useState(0);
  const [rendering, setRendering] = useState(false);

  const scene = project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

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
        onProgress: setProgress,
      });
      const url = URL.createObjectURL(blob);
      updateScene(scene.id, { videoUrl: url, videoStatus: 'ready' });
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
    <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-1.5 p-1.5 overflow-hidden select-none">
      {/* Left: Scene Bin */}
      <aside className="lg:col-span-3 studio-panel rounded flex flex-col overflow-hidden">
        <div className="resolve-panel-header px-3 py-1.5 text-[11px] font-semibold text-zinc-200">
          5. AI Video Clip Bin
        </div>
        <div className="flex-1 overflow-y-auto p-2 space-y-1.5">
          {project.scenes.map((s) => (
            <button
              key={s.id}
              onClick={() => setSelectedSceneId(s.id)}
              className={`w-full text-left p-2 rounded border text-xs cursor-pointer ${
                scene?.id === s.id
                  ? 'bg-[#242731] border-[#e5484d] text-zinc-100'
                  : 'bg-[#14151a] border-[#282b35] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="font-semibold truncate">
                  S{s.order}: {s.title}
                </span>
                <span
                  className={`text-[9px] font-mono px-1.5 rounded ${
                    s.videoUrl
                      ? 'bg-emerald-500/20 text-emerald-300'
                      : 'bg-zinc-800 text-zinc-500'
                  }`}
                >
                  {s.videoUrl ? 'CLIP OK' : 'IDLE'}
                </span>
              </div>
              <div className="text-[10px] text-zinc-500 mt-0.5">
                {s.durationSec}s • {s.cameraMove}
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* Right: Video Generator & Live HTML5 Clip Player */}
      <section className="lg:col-span-9 studio-panel rounded flex flex-col overflow-hidden">
        <div className="resolve-panel-header px-3 py-1.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
          <div className="flex items-center gap-2 font-semibold text-zinc-200">
            <Clapperboard className="w-3.5 h-3.5 text-[#e5484d]" />
            <span>{scene ? `Scene ${scene.order}: ${scene.title}` : 'AI Video Studio'}</span>
          </div>

          <div className="flex items-center gap-2">
            <select
              value={engine}
              onChange={(e) => setEngine(e.target.value)}
              className="studio-input rounded px-2 py-1 text-[11px] text-zinc-200"
            >
              <option>Web Motion Animator (Instant Real WebM)</option>
              <option>Local ComfyUI — Wan 2.2 (Apache 2.0)</option>
              <option>Local ComfyUI — LTX-Video / LTX-2</option>
              <option>Local ComfyUI — HunyuanVideo</option>
            </select>

            <button
              onClick={handleGenerateClip}
              disabled={!scene || rendering}
              className="px-3 py-1 rounded bg-[#e5484d] hover:brightness-110 disabled:opacity-50 text-white font-semibold flex items-center gap-1.5 cursor-pointer"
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
              <button
                onClick={handleDownloadClip}
                className="px-2.5 py-1 rounded bg-[#252834] border border-[#353948] text-zinc-100 hover:border-cyan-400 flex items-center gap-1 cursor-pointer"
                title="Download this scene clip (.webm)"
              >
                <Download className="w-3.5 h-3.5" /> Clip
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
          {scene ? (
            <>
              {/* Live Video Player or Start Frame Preview */}
              <div className="aspect-video max-h-[390px] rounded bg-[#0a0b0f] border border-[#2a2d37] flex items-center justify-center relative overflow-hidden">
                {scene.videoUrl ? (
                  <video
                    key={scene.videoUrl}
                    src={scene.videoUrl}
                    controls
                    autoPlay
                    loop
                    className="w-full h-full object-contain"
                  />
                ) : scene.startFrame.imageUrl ? (
                  <img
                    src={scene.startFrame.upscaledUrl || scene.startFrame.imageUrl}
                    alt={scene.title}
                    className="w-full h-full object-contain"
                  />
                ) : (
                  <div className="text-center text-xs text-zinc-500 space-y-2 p-6">
                    <Film className="w-8 h-8 mx-auto text-zinc-600" />
                    <p>
                      Click <strong>Generate Scene Video</strong> to animate Start → End frames into a real playable clip!
                    </p>
                  </div>
                )}

                {rendering && (
                  <div className="absolute inset-0 bg-black/70 backdrop-blur-xs flex flex-col items-center justify-center gap-2">
                    <Loader2 className="w-6 h-6 text-[#e5484d] animate-spin" />
                    <div className="text-xs font-semibold text-zinc-100">
                      Encoding Scene {scene.order} Video ({progress}%)...
                    </div>
                  </div>
                )}
              </div>

              {/* Motion & Camera Controls */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="studio-surface rounded p-3 space-y-1.5">
                  <div className="text-[10px] uppercase text-zinc-400 font-semibold">
                    Camera Motion Preset
                  </div>
                  <select
                    value={scene.cameraMove}
                    onChange={(e) => updateScene(scene.id, { cameraMove: e.target.value })}
                    className="w-full studio-input rounded px-2 py-1.5 text-zinc-100"
                  >
                    <option value={scene.cameraMove}>{scene.cameraMove}</option>
                    {MOTION_PRESETS.map((m) => (
                      <option key={m} value={m}>
                        {m}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="studio-surface rounded p-3 space-y-1.5">
                  <div className="text-[10px] uppercase text-zinc-400 font-semibold">
                    Clip Duration (sec)
                  </div>
                  <input
                    type="number"
                    min={2}
                    max={30}
                    value={scene.durationSec}
                    onChange={(e) =>
                      updateScene(scene.id, { durationSec: Math.max(2, Number(e.target.value)) })
                    }
                    className="w-full studio-input rounded px-2.5 py-1.5 font-mono text-zinc-100"
                  />
                </div>

                <div className="studio-surface rounded p-3 space-y-1.5">
                  <div className="text-[10px] uppercase text-zinc-400 font-semibold">
                    Out Transition
                  </div>
                  <select
                    value={scene.transition}
                    onChange={(e) =>
                      updateScene(scene.id, {
                        transition: e.target.value as typeof scene.transition,
                      })
                    }
                    className="w-full studio-input rounded px-2 py-1.5 text-zinc-100"
                  >
                    <option value="cut">Hard Cut</option>
                    <option value="crossfade">Crossfade</option>
                    <option value="fade-black">Fade to Black</option>
                    <option value="whip-pan">Whip Pan</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-between text-[11px] text-zinc-400">
                <span className="flex items-center gap-1.5">
                  <Play className="w-3 h-3 text-cyan-400" />
                  Start Frame: {scene.startFrame.imageUrl ? 'Loaded' : 'Title Card'} → End Frame:{' '}
                  {scene.endFrame.imageUrl ? 'Loaded' : 'Ken Burns Motion'}
                </span>
                <span className="font-mono">{project.aspectRatio} • {project.fps}fps</span>
              </div>
            </>
          ) : (
            <div className="text-xs text-zinc-500">No scenes available.</div>
          )}
        </div>
      </section>
    </div>
  );
}
