import { useState } from 'react';
import { Download, Loader2, Sparkles, Upload, UserPlus, Wand2, ZoomIn } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIImage, upscaleImageLocal } from '../services/aiEngine';

export function ImageStudioPage() {
  const { project, selectedSceneId, setSelectedSceneId, updateScene, engineSettings } =
    useStudioStore();
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [compareSplit, setCompareSplit] = useState(50);
  const [imgLoading, setImgLoading] = useState<{ startFrame: boolean; endFrame: boolean }>({
    startFrame: false,
    endFrame: false,
  });

  const scene = project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

  const handleUploadLocalImage = (which: 'startFrame' | 'endFrame', file?: File) => {
    if (!scene || !file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateScene(scene.id, {
          [which]: { ...scene[which], imageUrl: reader.result, status: 'ready' },
        });
        setStatusMsg(`Uploaded local image to ${which === 'startFrame' ? 'Start' : 'End'} Frame!`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateFrame = async (which: 'startFrame' | 'endFrame') => {
    if (!scene) return;
    const frame = scene[which];
    updateScene(scene.id, {
      [which]: { ...frame, status: 'generating' },
    });
    setImgLoading((prev) => ({ ...prev, [which]: true }));
    setStatusMsg(`Generating ${which === 'startFrame' ? 'Start' : 'End'} Frame...`);
    try {
      const prompt = frame.prompt || scene.visualPrompt || scene.description;
      const url = await generateAIImage(prompt, { width: 1280, height: 720 }, engineSettings);
      updateScene(scene.id, {
        [which]: { ...frame, imageUrl: url, status: 'ready' },
      });
      setStatusMsg('Frame generated!');
    } catch (err) {
      updateScene(scene.id, {
        [which]: { ...frame, status: 'error' },
      });
      setStatusMsg(err instanceof Error ? err.message : 'Generation failed');
    }
  };

  const handleUpscayl = async (which: 'startFrame' | 'endFrame') => {
    if (!scene) return;
    const frame = scene[which];
    if (!frame.imageUrl) return;
    setStatusMsg('Running Local Upscayl-NCNN 4x Super-Resolution...');
    try {
      const res = await upscaleImageLocal(frame.imageUrl, engineSettings);
      updateScene(scene.id, {
        [which]: { ...frame, upscaledUrl: res.upscaledUrl },
      });
      setStatusMsg(`Upscaled 4x via ${res.engine}! Drag slider to compare.`);
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : 'Start local bridge (`npm run bridge`) + Upscayl binary.'
      );
    }
  };

  const injectCharacterIntoFrame = (which: 'startFrame' | 'endFrame', charPrompt: string) => {
    if (!scene || !charPrompt) return;
    const frame = scene[which];
    const next = frame.prompt ? `${frame.prompt}, featuring ${charPrompt}` : charPrompt;
    updateScene(scene.id, { [which]: { ...frame, prompt: next } });
  };

  return (
    <div className="h-full grid grid-cols-1 lg:grid-cols-12 gap-1.5 p-1.5 overflow-hidden">
      {/* Left: Scene Bin */}
      <aside className="lg:col-span-3 studio-panel rounded flex flex-col overflow-hidden">
        <div className="resolve-panel-header px-3 py-1.5 text-[11px] font-semibold text-zinc-200">
          Scene Keyframe Bin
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
              <div className="font-semibold truncate">
                S{s.order}: {s.title}
              </div>
              <div className="text-[10px] text-zinc-500 mt-0.5 flex justify-between">
                <span>Start: {s.startFrame.imageUrl ? '● Ready' : '○ Empty'}</span>
                <span>End: {s.endFrame.imageUrl ? '● Ready' : '○ Empty'}</span>
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* Right: Dual Monitor Start/End Frame Studio */}
      <section className="lg:col-span-9 studio-panel rounded flex flex-col overflow-hidden">
        <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between text-[11px]">
          <div className="flex items-center gap-2">
            <span className="font-semibold text-zinc-200">
              Dual Keyframe Studio — {scene ? `S${scene.order}: ${scene.title}` : ''}
            </span>
            {statusMsg && <span className="text-cyan-300 text-[10px]">{statusMsg}</span>}
          </div>
          {scene && (
            <button
              onClick={() => {
                handleGenerateFrame('startFrame');
                handleGenerateFrame('endFrame');
              }}
              className="flex items-center gap-1 px-2.5 py-1 rounded bg-[#e5484d] hover:brightness-110 text-white font-semibold text-[11px] cursor-pointer"
            >
              <Sparkles className="w-3 h-3" /> Generate Start + End
            </button>
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3">
          {scene ? (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 h-full">
              {(['startFrame', 'endFrame'] as const).map((which) => {
                const label = which === 'startFrame' ? 'A — Start Frame' : 'B — End Frame';
                const frame = scene[which];
                const hasCompare = Boolean(frame.imageUrl && frame.upscaledUrl);

                return (
                  <div key={which} className="studio-surface rounded p-3 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-zinc-200">{label}</span>
                      <div className="flex items-center gap-1.5">
                        {frame.upscaledUrl && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 font-semibold">
                            Upscayl 4x
                          </span>
                        )}
                        {frame.imageUrl && (
                          <a
                            href={frame.upscaledUrl || frame.imageUrl}
                            target="_blank"
                            rel="noreferrer"
                            download={`scene-${scene.order}-${which}.png`}
                            className="p-1 rounded bg-[#181a20] text-zinc-300 hover:text-white"
                            title="Download Frame"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Monitor with Optional Upscayl Before/After Compare */}
                    <div className="aspect-video rounded bg-[#0a0b0f] border border-[#2d303a] overflow-hidden relative flex items-center justify-center">
                      {hasCompare ? (
                        <>
                          <img
                            src={frame.imageUrl}
                            alt="Original"
                            className="w-full h-full object-cover absolute inset-0"
                          />
                          <img
                            src={frame.upscaledUrl}
                            alt="Upscaled 4x"
                            style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                            className="w-full h-full object-cover absolute inset-0"
                          />
                          <input
                            type="range"
                            min={5}
                            max={95}
                            value={compareSplit}
                            onChange={(e) => setCompareSplit(Number(e.target.value))}
                            className="absolute bottom-2 left-3 right-3 z-20 accent-amber-400"
                          />
                        </>
                      ) : frame.imageUrl ? (
                        <>
                          <img
                            src={frame.imageUrl}
                            alt={label}
                            onLoad={() => setImgLoading((p) => ({ ...p, [which]: false }))}
                            onError={() => setImgLoading((p) => ({ ...p, [which]: false }))}
                            className="w-full h-full object-cover"
                          />
                          {imgLoading[which] && (
                            <div className="absolute inset-0 bg-black/65 flex flex-col items-center justify-center gap-1.5 text-[11px] text-cyan-300">
                              <Loader2 className="w-5 h-5 animate-spin" />
                              <span>Rendering AI Frame...</span>
                            </div>
                          )}
                        </>
                      ) : (
                        <span className="text-xs text-zinc-600">No keyframe generated</span>
                      )}
                    </div>

                    {/* Character Quick Inject Pills */}
                    {project.characters.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 text-[10px]">
                        <span className="text-zinc-500 flex items-center gap-0.5">
                          <UserPlus className="w-3 h-3" /> Cast:
                        </span>
                        {project.characters.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => injectCharacterIntoFrame(which, `${c.name} (${c.appearance}, ${c.outfit})`)}
                            className="px-1.5 py-0.5 rounded bg-[#16181e] border border-[#2d313d] text-zinc-300 hover:border-cyan-400 cursor-pointer"
                          >
                            + {c.name}
                          </button>
                        ))}
                      </div>
                    )}

                    <textarea
                      rows={3}
                      value={frame.prompt}
                      onChange={(e) =>
                        updateScene(scene.id, {
                          [which]: { ...frame, prompt: e.target.value },
                        })
                      }
                      placeholder={`Prompt for ${label}...`}
                      className="w-full studio-input rounded p-2 text-[11px] text-zinc-200 font-mono resize-none"
                    />

                    <div className="flex gap-1.5 mt-auto">
                      <button
                        onClick={() => handleGenerateFrame(which)}
                        className="flex-1 py-1.5 rounded bg-[#1d2028] hover:bg-[#272b36] border border-[#343948] text-cyan-200 text-xs font-medium flex items-center justify-center gap-1.5 cursor-pointer"
                      >
                        <Wand2 className="w-3.5 h-3.5" /> Generate
                      </button>
                      <label className="px-2.5 py-1.5 rounded bg-[#1d2028] hover:bg-[#272b36] border border-[#343948] text-zinc-200 text-xs flex items-center gap-1 cursor-pointer" title="Upload image from PC">
                        <Upload className="w-3.5 h-3.5" />
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => handleUploadLocalImage(which, e.target.files?.[0])}
                        />
                      </label>
                      <button
                        onClick={() => handleUpscayl(which)}
                        disabled={!frame.imageUrl}
                        className="px-3 py-1.5 rounded bg-amber-500/20 hover:bg-amber-500/30 disabled:opacity-40 border border-amber-500/40 text-amber-200 text-xs font-medium flex items-center gap-1.5 cursor-pointer"
                      >
                        <ZoomIn className="w-3.5 h-3.5" /> Upscayl 4x
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="text-xs text-zinc-500">Add a scene in Storyboard first.</div>
          )}
        </div>
      </section>
    </div>
  );
}
