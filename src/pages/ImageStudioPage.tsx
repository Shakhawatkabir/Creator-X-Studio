import { useState } from 'react';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  Dices,
  Download,
  Image as ImageIcon,
  Loader2,
  Sparkles,
  Upload,
  UserCheck,
  Wand2,
  ZoomIn,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIImage, upscaleImageLocal } from '../services/aiEngine';

const IMAGE_MODELS = [
  'FLUX.1 Dev (Cinematic)',
  'Midjourney v7 Style',
  '3D Pixar Render Engine',
  'Photoreal Studio 8K',
];

export function ImageStudioPage() {
  const {
    project,
    selectedSceneId,
    setSelectedSceneId,
    updateScene,
    addMediaAsset,
    setActivePage,
    engineSettings,
  } = useStudioStore();

  const [activeSlot, setActiveSlot] = useState<'startFrame' | 'endFrame'>('startFrame');
  const [modelEngine, setModelEngine] = useState(IMAGE_MODELS[0]);
  const [resolution, setResolution] = useState<'2K' | '4K'>('2K');
  const [seed, setSeed] = useState(42077);
  const [compareSplit, setCompareSplit] = useState(50);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busySlot, setBusySlot] = useState<{ startFrame: boolean; endFrame: boolean }>({
    startFrame: false,
    endFrame: false,
  });

  const scene = project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];
  const readyCount = (scene?.startFrame.imageUrl ? 1 : 0) + (scene?.endFrame.imageUrl ? 1 : 0);

  const handleUploadLocalImage = (which: 'startFrame' | 'endFrame', file?: File) => {
    if (!scene || !file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        updateScene(scene.id, {
          [which]: { ...scene[which], imageUrl: reader.result, status: 'ready' },
        });
        addMediaAsset({ name: file.name, kind: 'image', url: reader.result, bin: 'Uploaded' });
        setStatusMsg(`Uploaded local image to ${which === 'startFrame' ? 'Start Frame A' : 'End Frame B'}!`);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleGenerateFrame = async (which: 'startFrame' | 'endFrame', faceFix = false) => {
    if (!scene) return;
    const frame = scene[which];
    updateScene(scene.id, { [which]: { ...frame, status: 'generating' } });
    setBusySlot((p) => ({ ...p, [which]: true }));
    setStatusMsg(faceFix ? 'Running Inpaint / Face Detail Fix...' : `Generating ${which === 'startFrame' ? 'Start Frame A' : 'End Frame B'} via ${modelEngine}...`);
    try {
      const basePrompt = frame.prompt || scene.visualPrompt || scene.description || scene.title;
      const styledPrompt = `${basePrompt}, ${modelEngine}${faceFix ? ', crisp detailed facial features, sharp eyes, studio portrait clarity' : ''}`;
      const dims = resolution === '4K' ? { width: 1536, height: 864 } : { width: 1280, height: 720 };
      const url = await generateAIImage(styledPrompt, { ...dims, seed: faceFix ? seed + 7 : seed }, engineSettings);
      updateScene(scene.id, { [which]: { ...frame, imageUrl: url, status: 'ready' } });
      setStatusMsg(faceFix ? 'Face detail pass complete!' : 'Keyframe generated!');
    } catch (err) {
      updateScene(scene.id, { [which]: { ...frame, status: 'error' } });
      setStatusMsg(err instanceof Error ? err.message : 'Generation failed');
    } finally {
      setBusySlot((p) => ({ ...p, [which]: false }));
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
      setStatusMsg(`Upscaled 4x via ${res.engine}!`);
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : 'Start Local Bridge + Upscayl binary.');
    }
  };

  const injectCharacterRef = (charPrompt: string, charName: string) => {
    if (!scene) return;
    const frame = scene[activeSlot];
    const addition = charPrompt || charName;
    const next = frame.prompt ? `${frame.prompt}, featuring ${addition}` : addition;
    updateScene(scene.id, { [activeSlot]: { ...frame, prompt: next } });
    setStatusMsg(`Injected ${charName} reference into ${activeSlot === 'startFrame' ? 'Start Frame A' : 'End Frame B'}`);
  };

  return (
    <div className="h-full flex flex-col bg-black text-white overflow-hidden relative select-none">
      <div className="pointer-events-none absolute -top-24 right-1/3 w-96 h-96 bg-rose-600/10 rounded-full blur-3xl" />

      {/* TOP STUDIO BAR */}
      <header className="h-11 border-b border-white/10 bg-zinc-950/90 backdrop-blur-md px-4 flex items-center justify-between gap-3 shrink-0 z-10">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="w-2 h-2 rounded-full bg-rose-600 shadow-[0_0_10px_#e11d48]" />
          <span className="text-xs font-semibold tracking-wide text-white truncate">
            4. Images — Keyframe Generation & In-Painting Studio
          </span>
          <span className="px-2 py-0.5 rounded-full bg-rose-600/20 border border-rose-500/40 text-[10px] font-mono text-rose-300">
            {readyCount}/2 Selected
          </span>
          {statusMsg && <span className="text-[10px] text-zinc-400 truncate hidden lg:inline">{statusMsg}</span>}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {scene && (
            <button
              onClick={() => {
                handleGenerateFrame('startFrame');
                handleGenerateFrame('endFrame');
              }}
              disabled={busySlot.startFrame || busySlot.endFrame}
              className="px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-rose-600/20 border border-white/10 hover:border-rose-500/50 text-[11px] text-zinc-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 text-rose-400" /> Generate Both (A + B)
            </button>
          )}
          <button
            onClick={() => setActivePage('video')}
            className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-[0_0_18px_rgba(225,29,72,0.45)] flex items-center gap-1.5 transition cursor-pointer"
          >
            <span>Send to Video</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* 3-PANEL WORKSPACE: 25% Generation Controls | 55% Generation Viewport | 20% Scene Keyframe Slots */}
      <div className="flex-1 min-h-0 p-3.5 grid grid-cols-1 lg:grid-cols-12 gap-3.5 overflow-hidden z-10">
        {/* LEFT PANEL (3 cols): Model Engine, Cast Reference Injection, Prompt & Seed */}
        <aside className="lg:col-span-3 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-xl p-4 flex flex-col justify-between gap-3 overflow-y-auto">
          <div className="space-y-3.5">
            <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-zinc-400 font-semibold">
              <span>Generation Controls</span>
              <span className="font-mono text-rose-400">{resolution}</span>
            </div>

            {/* Active Slot Selector */}
            <div className="grid grid-cols-2 gap-1 bg-black/70 p-1 rounded-xl border border-white/10 text-[11px]">
              <button
                onClick={() => setActiveSlot('startFrame')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  activeSlot === 'startFrame' ? 'bg-rose-600/25 text-rose-300 font-semibold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                Start Frame (A)
              </button>
              <button
                onClick={() => setActiveSlot('endFrame')}
                className={`py-1.5 rounded-lg transition cursor-pointer ${
                  activeSlot === 'endFrame' ? 'bg-rose-600/25 text-rose-300 font-semibold' : 'text-zinc-400 hover:text-white'
                }`}
              >
                End Frame (B)
              </button>
            </div>

            {/* Model Engine */}
            <label className="block space-y-1">
              <span className="text-[10px] text-zinc-400">Model Engine</span>
              <select
                value={modelEngine}
                onChange={(e) => setModelEngine(e.target.value)}
                className="w-full rounded-xl bg-black/70 border border-white/10 px-3 py-2 text-xs text-white focus:outline-none focus:border-rose-500/60"
              >
                {IMAGE_MODELS.map((m) => (
                  <option key={m} value={m} className="bg-zinc-950">
                    {m}
                  </option>
                ))}
              </select>
            </label>

            {/* Character Reference Injection */}
            <div className="space-y-1.5">
              <span className="text-[10px] text-zinc-400 flex items-center gap-1">
                <UserCheck className="w-3 h-3 text-rose-400" /> Inject Locked Character Ref
              </span>
              <div className="flex flex-wrap gap-1.5">
                {project.characters.map((ch) => (
                  <button
                    key={ch.id}
                    onClick={() => injectCharacterRef(ch.visualPrompt, ch.name)}
                    className="px-2.5 py-1 rounded-lg bg-black/60 hover:bg-rose-600/20 border border-white/10 hover:border-rose-500/50 text-[10px] text-zinc-200 flex items-center gap-1 cursor-pointer"
                    title={`Inject ${ch.name} DNA into ${activeSlot}`}
                  >
                    <Check className="w-2.5 h-2.5 text-rose-400" /> {ch.name}
                  </button>
                ))}
              </div>
            </div>

            {/* Prompt Editor */}
            {scene && (
              <label className="block space-y-1">
                <span className="text-[10px] text-zinc-400">
                  {activeSlot === 'startFrame' ? 'Start Frame (A) Prompt' : 'End Frame (B) Prompt'}
                </span>
                <textarea
                  rows={5}
                  value={scene[activeSlot].prompt}
                  onChange={(e) =>
                    updateScene(scene.id, {
                      [activeSlot]: { ...scene[activeSlot], prompt: e.target.value },
                    })
                  }
                  placeholder="Describe framing, lighting, character pose, lens..."
                  className="w-full rounded-xl bg-black/70 border border-white/10 p-3 text-xs text-white placeholder-zinc-600 focus:outline-none focus:border-rose-500/60 resize-none"
                />
              </label>
            )}

            {/* Resolution + Seed */}
            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="space-y-1">
                <span className="text-[10px] text-zinc-400">Resolution</span>
                <div className="grid grid-cols-2 gap-1">
                  {(['2K', '4K'] as const).map((r) => (
                    <button
                      key={r}
                      onClick={() => setResolution(r)}
                      className={`py-1.5 rounded-lg text-[10px] font-mono border cursor-pointer ${
                        resolution === r
                          ? 'bg-rose-600/20 border-rose-500/60 text-rose-300 font-bold'
                          : 'bg-black/60 border-white/10 text-zinc-400'
                      }`}
                    >
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1">
                <span className="text-[10px] text-zinc-400">Seed</span>
                <div className="flex items-center gap-1">
                  <input
                    type="number"
                    value={seed}
                    onChange={(e) => setSeed(Number(e.target.value) || 1)}
                    className="w-full rounded-lg bg-black/70 border border-white/10 px-2 py-1.5 font-mono text-[11px] text-white"
                  />
                  <button
                    onClick={() => setSeed(Math.floor(10000 + Math.random() * 89999))}
                    className="p-1.5 rounded-lg bg-white/[0.05] border border-white/10 text-zinc-300 hover:text-white cursor-pointer"
                  >
                    <Dices className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          </div>

          <button
            onClick={() => handleGenerateFrame(activeSlot)}
            disabled={!scene || busySlot[activeSlot]}
            className="w-full py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-xs font-semibold text-white shadow-[0_0_24px_rgba(225,29,72,0.45)] flex items-center justify-center gap-2 cursor-pointer"
          >
            {busySlot[activeSlot] ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" /> Generating...
              </>
            ) : (
              <>
                <Wand2 className="w-4 h-4" /> Generate {activeSlot === 'startFrame' ? 'Start Frame A' : 'End Frame B'}
              </>
            )}
          </button>
        </aside>

        {/* CENTER PANEL (6 cols): Generation Viewport (Start A + End B with Hover Actions & 4x Compare) */}
        <section className="lg:col-span-6 rounded-2xl bg-white/[0.02] border border-white/10 backdrop-blur-xl p-4 flex flex-col gap-3.5 overflow-y-auto">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-white">
              {scene ? `Scene ${String(scene.order).padStart(2, '0')} — ${scene.title}` : 'Keyframe Viewport'}
            </span>
            <span className="text-[10px] font-mono text-zinc-400">
              Hover any frame to Upscale, Fix Face, or Upload
            </span>
          </div>

          {scene && (
            <div className="grid grid-cols-1 gap-4 flex-1">
              {(['startFrame', 'endFrame'] as const).map((slot) => {
                const frame = scene[slot];
                const isSelectedSlot = activeSlot === slot;
                const label = slot === 'startFrame' ? 'Start Keyframe (A)' : 'End Keyframe (B)';
                const hasUpscaled = Boolean(frame.upscaledUrl && frame.imageUrl);

                return (
                  <div
                    key={slot}
                    onClick={() => setActiveSlot(slot)}
                    className={`rounded-2xl bg-black/80 border overflow-hidden transition-all cursor-pointer ${
                      isSelectedSlot
                        ? 'border-rose-500/70 shadow-[0_0_25px_rgba(225,29,72,0.18)]'
                        : 'border-white/10 hover:border-white/25'
                    }`}
                  >
                    <div className="aspect-video relative bg-zinc-950 flex items-center justify-center overflow-hidden group">
                      {hasUpscaled ? (
                        <div className="relative w-full h-full">
                          <img src={frame.imageUrl} alt="Original" className="w-full h-full object-cover absolute inset-0" />
                          <img
                            src={frame.upscaledUrl}
                            alt="4x Upscaled"
                            style={{ clipPath: `inset(0 ${100 - compareSplit}% 0 0)` }}
                            className="w-full h-full object-cover absolute inset-0"
                          />
                          <div style={{ left: `${compareSplit}%` }} className="absolute top-0 bottom-0 w-0.5 bg-rose-500 z-10" />
                          <input
                            type="range"
                            min={5}
                            max={95}
                            value={compareSplit}
                            onChange={(e) => setCompareSplit(Number(e.target.value))}
                            onClick={(e) => e.stopPropagation()}
                            className="absolute bottom-2 left-6 right-6 z-20 accent-rose-600"
                          />
                        </div>
                      ) : frame.imageUrl ? (
                        <img src={frame.imageUrl} alt={label} className="w-full h-full object-cover" />
                      ) : (
                        <div className="text-center space-y-2 p-6">
                          {busySlot[slot] ? (
                            <Loader2 className="w-8 h-8 mx-auto text-rose-500 animate-spin" />
                          ) : (
                            <ImageIcon className="w-8 h-8 mx-auto text-zinc-700" />
                          )}
                          <div className="text-xs text-zinc-400">
                            {busySlot[slot] ? 'Rendering Keyframe...' : `${label} — Click Generate or Upload`}
                          </div>
                        </div>
                      )}

                      {/* Top-left Label */}
                      <span className="absolute top-2.5 left-2.5 px-2.5 py-0.5 rounded-full bg-black/80 border border-white/15 text-[10px] font-semibold text-white">
                        {label}
                      </span>

                      {/* Top-right Keyframe Ready Pill */}
                      {frame.imageUrl && (
                        <span className="absolute top-2.5 right-2.5 px-2.5 py-0.5 rounded-full bg-rose-600 text-white text-[10px] font-semibold flex items-center gap-1 shadow-[0_0_12px_rgba(225,29,72,0.5)]">
                          <Check className="w-3 h-3" /> Keyframe Set
                        </span>
                      )}

                      {/* Hover Toolbar: Upscale | Inpaint / Fix Face | Upload | Download */}
                      <div className="absolute bottom-2.5 left-2.5 right-2.5 opacity-0 group-hover:opacity-100 transition-opacity flex flex-wrap items-center justify-between gap-1.5">
                        <div className="flex items-center gap-1.5">
                          {frame.imageUrl && (
                            <>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleUpscayl(slot);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-black/85 hover:bg-emerald-600 border border-white/15 text-[10px] text-white flex items-center gap-1 cursor-pointer"
                              >
                                <ZoomIn className="w-3 h-3" /> Upscale 4x
                              </button>
                              <button
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleGenerateFrame(slot, true);
                                }}
                                className="px-2.5 py-1 rounded-lg bg-black/85 hover:bg-rose-600 border border-white/15 text-[10px] text-white flex items-center gap-1 cursor-pointer"
                              >
                                <Sparkles className="w-3 h-3" /> Inpaint / Fix Face
                              </button>
                            </>
                          )}
                          <label
                            onClick={(e) => e.stopPropagation()}
                            className="px-2.5 py-1 rounded-lg bg-black/85 hover:bg-white/20 border border-white/15 text-[10px] text-white flex items-center gap-1 cursor-pointer"
                          >
                            <Upload className="w-3 h-3" /> Upload
                            <input
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => handleUploadLocalImage(slot, e.target.files?.[0])}
                            />
                          </label>
                        </div>

                        {frame.imageUrl && (
                          <a
                            href={frame.upscaledUrl || frame.imageUrl}
                            download={`scene-${scene.order}-${slot}.png`}
                            onClick={(e) => e.stopPropagation()}
                            className="p-1.5 rounded-lg bg-black/85 hover:bg-white/20 border border-white/15 text-white"
                            title="Download PNG"
                          >
                            <Download className="w-3.5 h-3.5" />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* RIGHT PANEL (3 cols): Scene Keyframe Slots Queue */}
        <aside className="lg:col-span-3 rounded-2xl bg-white/[0.03] border border-white/10 backdrop-blur-xl p-3.5 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between text-[10px] uppercase tracking-widest text-zinc-400 font-semibold pb-2.5 border-b border-white/10">
            <span>Scene Keyframe Slots</span>
            <span className="font-mono text-white">{project.scenes.length} shots</span>
          </div>

          <div className="flex-1 overflow-y-auto pt-2.5 space-y-2">
            {project.scenes.map((sc) => {
              const cnt = (sc.startFrame.imageUrl ? 1 : 0) + (sc.endFrame.imageUrl ? 1 : 0);
              const active = sc.id === scene?.id;
              const thumb = sc.startFrame.upscaledUrl || sc.startFrame.imageUrl;
              return (
                <button
                  key={sc.id}
                  onClick={() => setSelectedSceneId(sc.id)}
                  className={`w-full p-2 rounded-xl border text-left flex items-center gap-2.5 transition cursor-pointer ${
                    active
                      ? 'bg-rose-600/15 border-rose-500/60 text-white'
                      : 'bg-black/60 border-white/10 text-zinc-300 hover:border-white/25'
                  }`}
                >
                  <div className="w-14 h-9 rounded-lg bg-zinc-950 border border-white/10 overflow-hidden shrink-0 flex items-center justify-center">
                    {thumb ? <img src={thumb} alt="" className="w-full h-full object-cover" /> : <ImageIcon className="w-3.5 h-3.5 text-zinc-700" />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-semibold truncate">
                      S{String(sc.order).padStart(2, '0')} • {sc.title}
                    </div>
                    <div className="flex items-center gap-1.5 mt-0.5 text-[9px] font-mono">
                      <span className={cnt === 2 ? 'text-emerald-400 flex items-center gap-0.5' : cnt === 1 ? 'text-rose-300' : 'text-zinc-500'}>
                        {cnt === 2 && <CheckCircle2 className="w-2.5 h-2.5" />}
                        {cnt}/2 frames
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
