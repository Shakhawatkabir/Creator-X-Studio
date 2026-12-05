import { Clapperboard, Film, Play, Sparkles } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';

export function VideoStudioPage() {
  const { project, selectedSceneId, setSelectedSceneId, updateScene } = useStudioStore();
  const scene = project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

  return (
    <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-3 p-3 overflow-hidden">
      <aside className="lg:col-span-3 studio-panel rounded-lg p-3 overflow-y-auto space-y-2">
        <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-400">
          5. AI Video Studio
        </h2>
        <p className="text-[11px] text-zinc-400">
          Animate Start → End frames using Local ComfyUI (Wan 2.2 / LTX-Video / HunyuanVideo) or Web APIs.
        </p>
        {project.scenes.map((s) => (
          <button
            key={s.id}
            onClick={() => setSelectedSceneId(s.id)}
            className={`w-full text-left p-2.5 rounded-md border text-xs cursor-pointer ${
              scene?.id === s.id
                ? 'bg-[#202633] border-cyan-500/50 text-zinc-100'
                : 'bg-[#14161c] border-[#262a34] text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <div className="font-semibold">
              S{s.order}: {s.title}
            </div>
            <div className="text-[10px] text-zinc-500">
              {s.durationSec}s • {s.cameraMove}
            </div>
          </button>
        ))}
      </aside>

      <section className="lg:col-span-9 studio-panel rounded-lg p-4 flex flex-col gap-4 overflow-y-auto">
        {scene ? (
          <>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Clapperboard className="w-4 h-4 text-cyan-400" />
                <h3 className="text-sm font-bold text-zinc-100">
                  Scene {scene.order}: {scene.title}
                </h3>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <select className="bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-200">
                  <option>Local ComfyUI — Wan 2.2 (Apache 2.0)</option>
                  <option>Local ComfyUI — LTX-Video / LTX-2</option>
                  <option>Local ComfyUI — HunyuanVideo</option>
                  <option>Web Free — Ken Burns / Frame Animator</option>
                </select>
                <button
                  onClick={() => updateScene(scene.id, { videoStatus: 'ready' })}
                  className="px-3 py-1.5 rounded bg-cyan-500 hover:bg-cyan-400 text-zinc-950 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" /> Generate Scene Video
                </button>
              </div>
            </div>

            <div className="aspect-video max-h-[380px] rounded-lg bg-[#0d0f14] border border-[#2c303a] flex flex-col items-center justify-center relative overflow-hidden">
              {scene.startFrame.imageUrl ? (
                <img
                  src={scene.startFrame.upscaledUrl || scene.startFrame.imageUrl}
                  alt={scene.title}
                  className="w-full h-full object-contain"
                />
              ) : (
                <div className="text-center text-xs text-zinc-500 space-y-2">
                  <Film className="w-8 h-8 mx-auto text-zinc-600" />
                  <p>Generate Start & End frames in Image Studio, then animate them here.</p>
                </div>
              )}
              <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between bg-black/60 backdrop-blur px-3 py-1.5 rounded text-[11px]">
                <span className="text-zinc-300">Camera: {scene.cameraMove}</span>
                <span className="flex items-center gap-1 text-cyan-300">
                  <Play className="w-3 h-3" /> {scene.durationSec}s @ {project.fps}fps
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="studio-surface rounded p-3 space-y-1.5">
                <div className="text-zinc-400 font-medium">Motion & Camera Prompt</div>
                <input
                  value={scene.cameraMove}
                  onChange={(e) => updateScene(scene.id, { cameraMove: e.target.value })}
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                />
              </div>
              <div className="studio-surface rounded p-3 space-y-1.5">
                <div className="text-zinc-400 font-medium">Transition to Next Scene</div>
                <select
                  value={scene.transition}
                  onChange={(e) =>
                    updateScene(scene.id, {
                      transition: e.target.value as typeof scene.transition,
                    })
                  }
                  className="w-full bg-[#12141a] border border-[#2c303a] rounded px-2.5 py-1.5 text-zinc-100"
                >
                  <option value="cut">Hard Cut</option>
                  <option value="crossfade">Crossfade</option>
                  <option value="fade-black">Fade to Black</option>
                  <option value="whip-pan">Whip Pan</option>
                </select>
              </div>
            </div>
          </>
        ) : (
          <div className="text-xs text-zinc-500">No scenes available.</div>
        )}
      </section>
    </div>
  );
}
