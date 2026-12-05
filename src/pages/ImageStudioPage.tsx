import { useState } from 'react';
import { Download, Loader2, Sparkles, Upload, UserPlus, Wand2, ZoomIn } from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIImage, upscaleImageLocal } from '../services/aiEngine';
import { ResizeHandle } from '../components/ui/ResizeHandle';

export function ImageStudioPage() {
  const { project, selectedSceneId, setSelectedSceneId, updateScene, addMediaAsset, engineSettings } =
    useStudioStore();
  const [leftWidth, setLeftWidth] = useState(255);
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
        addMediaAsset({
          name: file.name,
          kind: 'image',
          url: reader.result,
          bin: 'Uploaded',
        });
        setStatusMsg(`Uploaded local image to ${which === 'startFrame' ? 'Start' : 'End'} Frame & Asset Library!`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateFrame = async (which: 'startFrame' | 'endFrame') => {
    if (!scene) return;
    const frame = scene[which];
    updateScene(scene.id, { [which]: { ...frame, status: 'generating' } });
    setImgLoading((prev) => ({ ...prev, [which]: true }));
    setStatusMsg(`Generating ${which === 'startFrame' ? 'Start' : 'End'} Frame...`);
    try {
      const prompt = frame.prompt || scene.visualPrompt || scene.description;
      const url = await generateAIImage(prompt, { width: 1280, height: 720 }, engineSettings);
      updateScene(scene.id, { [which]: { ...frame, imageUrl: url, status: 'ready' } });
      setStatusMsg('Frame generated!');
    } catch (err) {
      updateScene(scene.id, { [which]: { ...frame, status: 'error' } });
      setImgLoading((prev) => ({ ...prev, [which]: false }));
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
      updateScene(scene.id, { [which]: { ...frame, upscaledUrl: res.upscaledUrl } });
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
    <div className="h-full flex flex-col bg-[#0f1014] overflow-hidden select-none">
      {/* Unified Sub-Header */}
      <div className="min-h-9 resolve-subbar px-3 py-1 flex flex-wrap items-center justify-between gap-2 text-[11px] shrink-0">
        <div className="flex items-center gap-2">
          <span className="font-semibold text-zinc-200">
            4. Dual Keyframe Image Studio {scene ? `— S${scene.order}: ${scene.title}` : ''}
          </span>
          {statusMsg && <span className="text-cyan-300 text-[10px]">{statusMsg}</span>}
        </div>
        {scene && (
          <button
            onClick={() => {
              handleGenerateFrame('startFrame');
              handleGenerateFrame('endFrame');
            }}
            className="btn-studio btn-primary btn-pill px-3.5 py-1 text-[11px]"
          >
            <Sparkles className="w-3.5 h-3.5" /> Generate Start + End
          </button>
        )}
      </div>

      {/* Resizable Split Workspace */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        <aside
          style={{ width: `${leftWidth}px` }}
          className="shrink-0 bg-[#16171c] flex flex-col overflow-hidden min-w-[190px]"
        >
          <div className="resolve-panel-header px-3 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
            Scene Keyframe Bin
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
                <div className="font-semibold truncate">
                  S{s.order}: {s.title}
                </div>
                <div className="text-[10px] text-zinc-500 mt-0.5 flex justify-between">
                  <span>A: {s.startFrame.imageUrl ? '● Ready' : '○ Empty'}</span>
                  <span>B: {s.endFrame.imageUrl ? '● Ready' : '○ Empty'}</span>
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

        <section className="flex-1 bg-[#121317] overflow-y-auto p-3 min-w-[280px]">
          {scene ? (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-3 h-full">
              {(['startFrame', 'endFrame'] as const).map((which) => {
                const label = which === 'startFrame' ? 'A — Start Frame' : 'B — End Frame';
                const frame = scene[which];
                const hasCompare = Boolean(frame.imageUrl && frame.upscaledUrl);

                return (
                  <div key={which} className="studio-surface rounded-lg p-3 flex flex-col gap-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-bold text-zinc-100">{label}</span>
                      <div className="flex items-center gap-1.5">
                        {frame.upscaledUrl && (
                          <span className="text-[10px] px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-semibold">
                            Upscayl 4x
                          </span>
                        )}
                        {frame.imageUrl && (
                          <a
                            href={frame.upscaledUrl || frame.imageUrl}
                            target="_blank"
                            rel="noreferrer"
                            download={`scene-${scene.order}-${which}.png`}
                            className="btn-studio btn-secondary p-1"
                            title="Download Frame"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="aspect-video rounded-md bg-[#0a0b0e] border border-[#2c303b] overflow-hidden relative flex items-center justify-center">
                      {hasCompare ? (
                        <>
                          <img src={frame.imageUrl} alt="Original" className="w-full h-full object-cover absolute inset-0" />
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
                            className="absolute bottom-2 left-3 right-3 z-20"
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

                    {project.characters.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1 text-[10px]">
                        <span className="text-zinc-500 flex items-center gap-0.5 mr-1">
                          <UserPlus className="w-3 h-3" /> Cast:
                        </span>
                        {project.characters.map((c) => (
                          <button
                            key={c.id}
                            onClick={() => injectCharacterIntoFrame(which, `${c.name} (${c.appearance}, ${c.outfit})`)}
                            className="btn-studio btn-secondary btn-pill px-2 py-0.5 text-[10px]"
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
                        updateScene(scene.id, { [which]: { ...frame, prompt: e.target.value } })
                      }
                      placeholder={`Prompt for ${label}...`}
                      className="w-full studio-input rounded-md p-2.5 text-[11px] text-zinc-200 font-mono resize-none"
                    />

                    <div className="flex flex-wrap gap-1.5 mt-auto">
                      <button
                        onClick={() => handleGenerateFrame(which)}
                        className="flex-1 btn-studio btn-ai btn-pill py-1.5 text-xs"
                      >
                        <Wand2 className="w-3.5 h-3.5" /> Generate
                      </button>
                      <label className="btn-studio btn-secondary btn-pill px-3 py-1.5 text-xs cursor-pointer" title="Upload image from PC">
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
                        className="btn-studio btn-secondary btn-pill px-3 py-1.5 text-xs !text-amber-300"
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
        </section>
      </div>
    </div>
  );
}
