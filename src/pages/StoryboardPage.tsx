import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckSquare,
  Columns2,
  Copy,
  Download,
  Image,
  LayoutGrid,
  Loader2,
  Plus,
  Sparkles,
  Square,
  Table2,
  Trash2,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIImage } from '../services/aiEngine';
import { exportAllPromptsTxt, exportStoryboardCsv } from '../utils/exporters';

type ViewMode = 'grid' | 'split' | 'table';

export function StoryboardPage() {
  const {
    project,
    engineSettings,
    selectedSceneId,
    setSelectedSceneId,
    addScene,
    updateScene,
    duplicateScene,
    deleteScene,
    reorderScenes,
    batchUpdateScenes,
    setActivePage,
  } = useStudioStore();

  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [checkedIds, setCheckedIds] = useState<string[]>([]);
  const [batchRunning, setBatchRunning] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0] ?? null;

  const toggleCheck = (id: string) => {
    setCheckedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const toggleAll = () => {
    if (checkedIds.length === project.scenes.length) {
      setCheckedIds([]);
    } else {
      setCheckedIds(project.scenes.map((s) => s.id));
    }
  };

  const handleBatchGenerateStartFrames = async () => {
    const targetIds = checkedIds.length > 0 ? checkedIds : project.scenes.map((s) => s.id);
    if (targetIds.length === 0 || batchRunning) return;
    setBatchRunning(true);
    try {
      for (const id of targetIds) {
        const sc = project.scenes.find((s) => s.id === id);
        if (!sc) continue;
        const prompt = sc.startFrame.prompt || sc.visualPrompt || sc.description;
        updateScene(id, { startFrame: { ...sc.startFrame, status: 'generating' } });
        const url = await generateAIImage(prompt, { width: 1280, height: 720 }, engineSettings);
        updateScene(id, {
          startFrame: { ...sc.startFrame, imageUrl: url, status: 'ready' },
        });
      }
    } finally {
      setBatchRunning(false);
    }
  };

  const handleCopyPrompt = (id: string, text: string) => {
    navigator.clipboard?.writeText(text);
    setCopiedId(id);
    setTimeout(() => setCopiedId(null), 1400);
  };

  const totalSec = project.scenes.reduce((acc, s) => acc + s.durationSec, 0);

  return (
    <div className="h-full flex flex-col p-3 gap-3 overflow-hidden">
      {/* Top Toolbar */}
      <div className="studio-panel rounded-xl px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0">
        <div className="flex items-center gap-3">
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-cyan-300">
              2. Multi-Scene Storyboard
            </h2>
            <p className="text-[11px] text-zinc-400">
              {project.scenes.length} scenes • {totalSec}s total • Select multiple scenes for batch AI generation
            </p>
          </div>

          {/* View Switcher */}
          <div className="flex bg-[#0c0e14] p-0.5 rounded-lg border border-[#242937] text-[11px]">
            {(
              [
                { id: 'grid', label: 'Grid', icon: LayoutGrid },
                { id: 'split', label: 'Director', icon: Columns2 },
                { id: 'table', label: 'Shot List', icon: Table2 },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setViewMode(id)}
                className={`flex items-center gap-1 px-2.5 py-1 rounded-md cursor-pointer transition-all ${
                  viewMode === id
                    ? 'bg-cyan-500/20 text-cyan-200 font-semibold border border-cyan-400/30'
                    : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
                }`}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={toggleAll}
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#161a24] border border-[#282e3d] text-[11px] text-zinc-300 hover:border-zinc-500 cursor-pointer"
          >
            {checkedIds.length === project.scenes.length && project.scenes.length > 0 ? (
              <CheckSquare className="w-3.5 h-3.5 text-cyan-400" />
            ) : (
              <Square className="w-3.5 h-3.5 text-zinc-500" />
            )}
            {checkedIds.length > 0 ? `${checkedIds.length} Selected` : 'Select All'}
          </button>

          {checkedIds.length > 0 && (
            <button
              onClick={() => batchUpdateScenes(checkedIds, { durationSec: 5 })}
              className="px-2.5 py-1.5 rounded-lg bg-[#161a24] border border-[#282e3d] text-[11px] text-amber-300 hover:border-amber-400/50 cursor-pointer"
            >
              Set 5s ({checkedIds.length})
            </button>
          )}

          <button
            onClick={handleBatchGenerateStartFrames}
            disabled={batchRunning}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-gradient-to-r from-cyan-500/25 to-violet-500/25 border border-cyan-400/40 text-cyan-200 hover:brightness-110 text-xs font-semibold cursor-pointer"
          >
            {batchRunning ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Sparkles className="w-3.5 h-3.5" />
            )}
            {checkedIds.length > 0
              ? `Batch Gen ${checkedIds.length} Frames`
              : 'Batch Gen All Start Frames'}
          </button>

          <button
            onClick={() => exportStoryboardCsv(project)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#161a24] border border-[#282e3d] text-[11px] text-zinc-300 hover:border-zinc-500 cursor-pointer"
          >
            <Download className="w-3 h-3" /> CSV
          </button>

          <button
            onClick={() => exportAllPromptsTxt(project)}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#161a24] border border-[#282e3d] text-[11px] text-zinc-300 hover:border-zinc-500 cursor-pointer"
          >
            <Download className="w-3 h-3" /> Prompts
          </button>

          <button
            onClick={() => addScene()}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-cyan-400 hover:bg-cyan-300 text-zinc-950 font-bold text-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> Add Scene
          </button>
        </div>
      </div>

      {/* VIEW 1: VISUAL STORYBOARD GRID */}
      {viewMode === 'grid' && (
        <div className="flex-1 overflow-y-auto grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 pb-2">
          {project.scenes.map((scene, idx) => {
            const isSelected = selectedSceneId === scene.id;
            const isChecked = checkedIds.includes(scene.id);
            const thumb = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;

            return (
              <div
                key={scene.id}
                onClick={() => setSelectedSceneId(scene.id)}
                className={`studio-panel rounded-xl overflow-hidden flex flex-col transition-all ${
                  isSelected
                    ? 'border-cyan-400/60 ring-1 ring-cyan-400/20'
                    : 'hover:border-[#363d52]'
                }`}
              >
                {/* Frame Preview Header */}
                <div className="relative h-36 bg-[#0b0d13] border-b border-[#222633] overflow-hidden group">
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={scene.title}
                      className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                    />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 text-[11px] gap-1.5">
                      <Image className="w-5 h-5 opacity-60" />
                      <span>No Start Frame Yet</span>
                    </div>
                  )}

                  {/* Top overlay controls */}
                  <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleCheck(scene.id);
                        }}
                        className="p-1 rounded bg-black/65 backdrop-blur text-zinc-200 hover:text-cyan-300 cursor-pointer"
                      >
                        {isChecked ? (
                          <CheckSquare className="w-3.5 h-3.5 text-cyan-400" />
                        ) : (
                          <Square className="w-3.5 h-3.5" />
                        )}
                      </button>
                      <span className="px-2 py-0.5 rounded bg-black/75 backdrop-blur border border-cyan-400/40 text-cyan-300 font-mono text-[11px] font-bold">
                        S{scene.order}
                      </span>
                      <span className="px-1.5 py-0.5 rounded bg-black/70 backdrop-blur text-zinc-200 font-mono text-[10px]">
                        {scene.durationSec}s
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (idx > 0) reorderScenes(idx, idx - 1);
                        }}
                        disabled={idx === 0}
                        className="p-1 rounded bg-black/65 text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
                        title="Move Earlier"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          if (idx < project.scenes.length - 1) reorderScenes(idx, idx + 1);
                        }}
                        disabled={idx === project.scenes.length - 1}
                        className="p-1 rounded bg-black/65 text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
                        title="Move Later"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          duplicateScene(scene.id);
                        }}
                        className="p-1 rounded bg-black/65 text-zinc-300 hover:text-cyan-300 cursor-pointer"
                        title="Duplicate Scene"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          deleteScene(scene.id);
                        }}
                        className="p-1 rounded bg-black/65 text-zinc-300 hover:text-rose-400 cursor-pointer"
                        title="Delete Scene"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Card Body */}
                <div className="p-3 space-y-2 text-xs flex-1 flex flex-col">
                  <div className="flex items-center gap-2">
                    <input
                      value={scene.title}
                      onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                      className="flex-1 bg-transparent font-semibold text-zinc-100 focus:outline-none focus:bg-[#0c0e14] px-1.5 py-0.5 rounded"
                    />
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={scene.durationSec}
                      onChange={(e) =>
                        updateScene(scene.id, { durationSec: Math.max(1, Number(e.target.value)) })
                      }
                      className="w-12 studio-input rounded px-1.5 py-0.5 text-[11px] text-center text-zinc-200 font-mono"
                    />
                  </div>

                  <textarea
                    rows={2}
                    value={scene.description}
                    onChange={(e) => updateScene(scene.id, { description: e.target.value })}
                    placeholder="Scene action description..."
                    className="w-full studio-input rounded-md p-2 text-[11px] text-zinc-200 resize-none"
                  />

                  <textarea
                    rows={2}
                    value={scene.visualPrompt}
                    onChange={(e) => updateScene(scene.id, { visualPrompt: e.target.value })}
                    placeholder="Visual AI prompt..."
                    className="w-full studio-input rounded-md p-2 text-[11px] text-cyan-200/90 font-mono resize-none"
                  />

                  <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                    <input
                      value={scene.cameraMove}
                      onChange={(e) => updateScene(scene.id, { cameraMove: e.target.value })}
                      placeholder="Camera move"
                      className="studio-input rounded px-2 py-1 text-zinc-300"
                    />
                    <input
                      value={scene.lighting}
                      onChange={(e) => updateScene(scene.id, { lighting: e.target.value })}
                      placeholder="Lighting"
                      className="studio-input rounded px-2 py-1 text-zinc-300"
                    />
                  </div>

                  <div className="pt-1 mt-auto flex items-center justify-between border-t border-[#202432]">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        handleCopyPrompt(scene.id, scene.visualPrompt || scene.description);
                      }}
                      className="text-[10px] text-zinc-400 hover:text-zinc-200 cursor-pointer"
                    >
                      {copiedId === scene.id ? '✓ Copied Prompt' : 'Copy Prompt'}
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedSceneId(scene.id);
                        setActivePage('images');
                      }}
                      className="text-[11px] font-semibold text-cyan-300 hover:text-cyan-200 flex items-center gap-1 cursor-pointer"
                    >
                      Frames & Upscayl <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 2: DIRECTOR SPLIT VIEW */}
      {viewMode === 'split' && (
        <div className="flex-1 grid grid-cols-1 lg:grid-cols-12 gap-3 min-h-0 overflow-hidden">
          <aside className="lg:col-span-4 studio-panel rounded-xl p-2.5 overflow-y-auto space-y-1.5">
            {project.scenes.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedSceneId(s.id)}
                className={`w-full text-left p-2.5 rounded-lg border text-xs transition-all cursor-pointer flex items-center justify-between ${
                  activeScene?.id === s.id
                    ? 'bg-[#1c2333] border-cyan-400/50 text-zinc-100'
                    : 'bg-[#11141c] border-[#232735] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <div className="truncate">
                  <span className="font-mono text-cyan-400 mr-2">S{s.order}</span>
                  <span className="font-semibold">{s.title}</span>
                </div>
                <span className="font-mono text-[10px] text-zinc-500">{s.durationSec}s</span>
              </button>
            ))}
          </aside>

          <section className="lg:col-span-8 studio-panel rounded-xl p-4 overflow-y-auto space-y-3 text-xs">
            {activeScene ? (
              <>
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-bold text-zinc-100">
                    Scene {activeScene.order}: {activeScene.title}
                  </h3>
                  <button
                    onClick={() => setActivePage('images')}
                    className="px-3 py-1.5 rounded-lg bg-cyan-400 text-zinc-950 font-bold text-xs flex items-center gap-1 cursor-pointer"
                  >
                    Open in Image Studio <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-zinc-400">Scene Title</span>
                    <input
                      value={activeScene.title}
                      onChange={(e) => updateScene(activeScene.id, { title: e.target.value })}
                      className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">Duration (seconds)</span>
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={activeScene.durationSec}
                      onChange={(e) =>
                        updateScene(activeScene.id, {
                          durationSec: Math.max(1, Number(e.target.value)),
                        })
                      }
                      className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100"
                    />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-zinc-400">Scene Description</span>
                  <textarea
                    rows={2}
                    value={activeScene.description}
                    onChange={(e) => updateScene(activeScene.id, { description: e.target.value })}
                    className="w-full studio-input rounded-md p-2.5 text-zinc-100 resize-none"
                  />
                </label>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-cyan-300">Start Frame Prompt (Keyframe A)</span>
                    <textarea
                      rows={3}
                      value={activeScene.startFrame.prompt}
                      onChange={(e) =>
                        updateScene(activeScene.id, {
                          startFrame: { ...activeScene.startFrame, prompt: e.target.value },
                        })
                      }
                      className="w-full studio-input rounded-md p-2.5 text-cyan-200 font-mono text-[11px] resize-none"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-violet-300">End Frame Prompt (Keyframe B)</span>
                    <textarea
                      rows={3}
                      value={activeScene.endFrame.prompt}
                      onChange={(e) =>
                        updateScene(activeScene.id, {
                          endFrame: { ...activeScene.endFrame, prompt: e.target.value },
                        })
                      }
                      className="w-full studio-input rounded-md p-2.5 text-violet-200 font-mono text-[11px] resize-none"
                    />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="space-y-1">
                    <span className="text-zinc-400">Voiceover</span>
                    <input
                      value={activeScene.voiceoverText}
                      onChange={(e) =>
                        updateScene(activeScene.id, { voiceoverText: e.target.value })
                      }
                      className="w-full studio-input rounded-md px-2.5 py-1.5 text-amber-200"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">SFX Cues</span>
                    <input
                      value={activeScene.sfxCues}
                      onChange={(e) => updateScene(activeScene.id, { sfxCues: e.target.value })}
                      className="w-full studio-input rounded-md px-2.5 py-1.5 text-emerald-200"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">Music Mood</span>
                    <input
                      value={activeScene.musicMood}
                      onChange={(e) => updateScene(activeScene.id, { musicMood: e.target.value })}
                      className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-200"
                    />
                  </label>
                </div>
              </>
            ) : (
              <div className="text-zinc-500">Select or add a scene.</div>
            )}
          </section>
        </div>
      )}

      {/* VIEW 3: PRO SHOT LIST TABLE */}
      {viewMode === 'table' && (
        <div className="flex-1 studio-panel rounded-xl overflow-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead className="bg-[#0e1017] text-[10px] uppercase tracking-wider text-zinc-400 sticky top-0 z-10 border-b border-[#242836]">
              <tr>
                <th className="p-2.5 w-12">#</th>
                <th className="p-2.5 w-44">Title</th>
                <th className="p-2.5 w-16">Sec</th>
                <th className="p-2.5">Visual Prompt</th>
                <th className="p-2.5 w-44">Camera</th>
                <th className="p-2.5 w-48">Voiceover</th>
                <th className="p-2.5 w-40">SFX</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#1e2230]">
              {project.scenes.map((scene) => (
                <tr key={scene.id} className="hover:bg-[#161a24]/60">
                  <td className="p-2 font-mono text-cyan-400 font-bold">S{scene.order}</td>
                  <td className="p-2">
                    <input
                      value={scene.title}
                      onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                      className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={scene.durationSec}
                      onChange={(e) =>
                        updateScene(scene.id, { durationSec: Math.max(1, Number(e.target.value)) })
                      }
                      className="w-14 studio-input rounded px-1.5 py-1 text-center font-mono"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      value={scene.visualPrompt}
                      onChange={(e) => updateScene(scene.id, { visualPrompt: e.target.value })}
                      className="w-full studio-input rounded px-2 py-1 font-mono text-[11px] text-cyan-200"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      value={scene.cameraMove}
                      onChange={(e) => updateScene(scene.id, { cameraMove: e.target.value })}
                      className="w-full studio-input rounded px-2 py-1 text-zinc-300"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      value={scene.voiceoverText}
                      onChange={(e) => updateScene(scene.id, { voiceoverText: e.target.value })}
                      className="w-full studio-input rounded px-2 py-1 text-amber-200"
                    />
                  </td>
                  <td className="p-2">
                    <input
                      value={scene.sfxCues}
                      onChange={(e) => updateScene(scene.id, { sfxCues: e.target.value })}
                      className="w-full studio-input rounded px-2 py-1 text-emerald-200"
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
