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
import { ResizeHandle } from '../components/ui/ResizeHandle';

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
  const [splitLeftWidth, setSplitLeftWidth] = useState(300);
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
    setCheckedIds(
      checkedIds.length === project.scenes.length ? [] : project.scenes.map((s) => s.id)
    );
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
        updateScene(id, { startFrame: { ...sc.startFrame, imageUrl: url, status: 'ready' } });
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
    <div className="h-full flex flex-col bg-[#0f1014] overflow-hidden select-none">
      {/* Unified Resolve 21 Auto-Aligning Sub-Header */}
      <div className="min-h-9 resolve-subbar px-3 py-1 flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex bg-[#101116] p-0.5 rounded-full border border-[#2a2e3a]">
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
                className={`btn-studio btn-pill px-2.5 py-0.5 text-[11px] ${
                  viewMode === id ? 'btn-ghost-active' : 'btn-ghost'
                }`}
              >
                <Icon className="w-3 h-3" /> {label}
              </button>
            ))}
          </div>
          <span className="text-[11px] text-zinc-400">
            {project.scenes.length} Scenes • <span className="font-mono">{totalSec}s</span>
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button onClick={toggleAll} className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[11px]">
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
              className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[11px] !text-amber-300"
            >
              Set 5s ({checkedIds.length})
            </button>
          )}

          <button
            onClick={handleBatchGenerateStartFrames}
            disabled={batchRunning}
            className="btn-studio btn-ai btn-pill px-3 py-1 text-[11px]"
          >
            {batchRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
            {checkedIds.length > 0 ? `Batch Gen (${checkedIds.length})` : 'Batch Gen Frames'}
          </button>

          <button onClick={() => exportStoryboardCsv(project)} className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[11px]">
            <Download className="w-3 h-3" /> CSV
          </button>
          <button onClick={() => exportAllPromptsTxt(project)} className="btn-studio btn-secondary btn-pill px-2.5 py-1 text-[11px]">
            <Download className="w-3 h-3" /> Prompts
          </button>
          <button onClick={() => addScene()} className="btn-studio btn-primary btn-pill px-3 py-1 text-[11px]">
            <Plus className="w-3.5 h-3.5" /> Add Scene
          </button>
        </div>
      </div>

      {/* VIEW 1: VISUAL STORYBOARD GRID */}
      {viewMode === 'grid' && (
        <div className="flex-1 overflow-y-auto p-3 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 content-start">
          {project.scenes.map((scene, idx) => {
            const isSelected = selectedSceneId === scene.id;
            const isChecked = checkedIds.includes(scene.id);
            const thumb = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;

            return (
              <div
                key={scene.id}
                onClick={() => setSelectedSceneId(scene.id)}
                className={`studio-panel rounded-lg overflow-hidden flex flex-col transition-all ${
                  isSelected ? 'border-[#e5484d] ring-1 ring-[#e5484d]/25' : 'hover:border-[#3c4154]'
                }`}
              >
                <div className="relative h-36 bg-[#0a0b0e] border-b border-[#252833] overflow-hidden group">
                  {thumb ? (
                    <img src={thumb} alt={scene.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 text-[11px] gap-1.5">
                      <Image className="w-5 h-5 opacity-60" />
                      <span>No Start Frame Yet</span>
                    </div>
                  )}

                  <div className="absolute top-2 left-2 right-2 flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={(e) => { e.stopPropagation(); toggleCheck(scene.id); }}
                        className="p-1 rounded bg-black/70 backdrop-blur text-zinc-200 hover:text-cyan-300 cursor-pointer"
                      >
                        {isChecked ? <CheckSquare className="w-3.5 h-3.5 text-cyan-400" /> : <Square className="w-3.5 h-3.5" />}
                      </button>
                      <span className="px-2 py-0.5 rounded-full bg-black/75 border border-[#e5484d]/50 text-rose-200 font-mono text-[10px] font-bold">
                        S{scene.order}
                      </span>
                      <span className="px-1.5 py-0.5 rounded-full bg-black/70 text-zinc-200 font-mono text-[10px]">
                        {scene.durationSec}s
                      </span>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => { e.stopPropagation(); if (idx > 0) reorderScenes(idx, idx - 1); }}
                        disabled={idx === 0}
                        className="p-1 rounded bg-black/70 text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
                        title="Move Earlier"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); if (idx < project.scenes.length - 1) reorderScenes(idx, idx + 1); }}
                        disabled={idx === project.scenes.length - 1}
                        className="p-1 rounded bg-black/70 text-zinc-300 hover:text-white disabled:opacity-30 cursor-pointer"
                        title="Move Later"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); duplicateScene(scene.id); }}
                        className="p-1 rounded bg-black/70 text-zinc-300 hover:text-cyan-300 cursor-pointer"
                        title="Duplicate"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      <button
                        onClick={(e) => { e.stopPropagation(); deleteScene(scene.id); }}
                        className="p-1 rounded bg-black/70 text-zinc-300 hover:text-rose-400 cursor-pointer"
                        title="Delete"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                </div>

                <div className="p-3 space-y-2 text-xs flex-1 flex flex-col">
                  <div className="flex items-center gap-2">
                    <input
                      value={scene.title}
                      onChange={(e) => updateScene(scene.id, { title: e.target.value })}
                      className="flex-1 bg-transparent font-semibold text-zinc-100 focus:outline-none focus:bg-[#101116] px-1.5 py-0.5 rounded"
                    />
                    <input
                      type="number"
                      min={1}
                      max={60}
                      value={scene.durationSec}
                      onChange={(e) => updateScene(scene.id, { durationSec: Math.max(1, Number(e.target.value)) })}
                      className="w-12 studio-input rounded px-1.5 py-0.5 text-[11px] text-center font-mono text-zinc-200"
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
                    <input value={scene.cameraMove} onChange={(e) => updateScene(scene.id, { cameraMove: e.target.value })} placeholder="Camera move" className="studio-input rounded-md px-2 py-1 text-zinc-300" />
                    <input value={scene.lighting} onChange={(e) => updateScene(scene.id, { lighting: e.target.value })} placeholder="Lighting" className="studio-input rounded-md px-2 py-1 text-zinc-300" />
                  </div>

                  <div className="pt-2 mt-auto flex items-center justify-between border-t border-[#242733]">
                    <button
                      onClick={(e) => { e.stopPropagation(); handleCopyPrompt(scene.id, scene.visualPrompt || scene.description); }}
                      className="btn-studio btn-ghost px-2 py-0.5 text-[10px]"
                    >
                      {copiedId === scene.id ? '✓ Copied' : 'Copy Prompt'}
                    </button>
                    <button
                      onClick={(e) => { e.stopPropagation(); setSelectedSceneId(scene.id); setActivePage('images'); }}
                      className="btn-studio btn-secondary btn-pill px-2.5 py-0.5 text-[10px]"
                    >
                      Frames <ArrowRight className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* VIEW 2: RESIZABLE DIRECTOR SPLIT VIEW */}
      {viewMode === 'split' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <aside
            style={{ width: `${splitLeftWidth}px` }}
            className="shrink-0 bg-[#16171c] p-2.5 overflow-y-auto space-y-1.5 min-w-[210px]"
          >
            {project.scenes.map((s) => (
              <button
                key={s.id}
                onClick={() => setSelectedSceneId(s.id)}
                className={`w-full btn-studio justify-between px-3 py-2 text-xs ${
                  activeScene?.id === s.id ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                <span className="truncate">
                  <span className="font-mono opacity-75 mr-1.5">S{s.order}</span>
                  {s.title}
                </span>
                <span className="font-mono text-[10px] opacity-75">{s.durationSec}s</span>
              </button>
            ))}
          </aside>

          <ResizeHandle
            direction="horizontal"
            onDelta={(dx) => setSplitLeftWidth((w) => Math.max(210, Math.min(480, w + dx)))}
            onReset={() => setSplitLeftWidth(300)}
          />

          <section className="flex-1 bg-[#121317] p-4 overflow-y-auto space-y-3 text-xs min-w-[280px]">
            {activeScene ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-zinc-100">
                    Scene {activeScene.order}: {activeScene.title}
                  </h3>
                  <button onClick={() => setActivePage('images')} className="btn-studio btn-primary btn-pill px-3.5 py-1.5 text-xs">
                    Open in Image Studio <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="space-y-1">
                    <span className="text-zinc-400">Scene Title</span>
                    <input value={activeScene.title} onChange={(e) => updateScene(activeScene.id, { title: e.target.value })} className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-100" />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">Duration (sec)</span>
                    <input type="number" min={1} max={60} value={activeScene.durationSec} onChange={(e) => updateScene(activeScene.id, { durationSec: Math.max(1, Number(e.target.value)) })} className="w-full studio-input rounded-md px-2.5 py-1.5 font-mono text-zinc-100" />
                  </label>
                </div>

                <label className="block space-y-1">
                  <span className="text-zinc-400">Scene Description</span>
                  <textarea rows={2} value={activeScene.description} onChange={(e) => updateScene(activeScene.id, { description: e.target.value })} className="w-full studio-input rounded-md p-2.5 text-zinc-100 resize-none" />
                </label>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="text-cyan-300">Start Frame Prompt (A)</span>
                    <textarea rows={3} value={activeScene.startFrame.prompt} onChange={(e) => updateScene(activeScene.id, { startFrame: { ...activeScene.startFrame, prompt: e.target.value } })} className="w-full studio-input rounded-md p-2.5 text-cyan-200 font-mono text-[11px] resize-none" />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-violet-300">End Frame Prompt (B)</span>
                    <textarea rows={3} value={activeScene.endFrame.prompt} onChange={(e) => updateScene(activeScene.id, { endFrame: { ...activeScene.endFrame, prompt: e.target.value } })} className="w-full studio-input rounded-md p-2.5 text-violet-200 font-mono text-[11px] resize-none" />
                  </label>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                  <label className="space-y-1"><span className="text-zinc-400">Voiceover</span><input value={activeScene.voiceoverText} onChange={(e) => updateScene(activeScene.id, { voiceoverText: e.target.value })} className="w-full studio-input rounded-md px-2.5 py-1.5 text-amber-200" /></label>
                  <label className="space-y-1"><span className="text-zinc-400">SFX Cues</span><input value={activeScene.sfxCues} onChange={(e) => updateScene(activeScene.id, { sfxCues: e.target.value })} className="w-full studio-input rounded-md px-2.5 py-1.5 text-emerald-200" /></label>
                  <label className="space-y-1"><span className="text-zinc-400">Music Mood</span><input value={activeScene.musicMood} onChange={(e) => updateScene(activeScene.id, { musicMood: e.target.value })} className="w-full studio-input rounded-md px-2.5 py-1.5 text-zinc-200" /></label>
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
        <div className="flex-1 overflow-auto p-3">
          <div className="studio-panel rounded-lg overflow-hidden">
            <table className="w-full text-left text-xs border-collapse">
              <thead className="resolve-panel-header text-[10px] uppercase tracking-wider text-zinc-400 sticky top-0 z-10">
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
              <tbody className="divide-y divide-[#222530]">
                {project.scenes.map((scene) => (
                  <tr key={scene.id} className="hover:bg-white/[0.02]">
                    <td className="p-2 font-mono text-[#f25f64] font-bold">S{scene.order}</td>
                    <td className="p-2"><input value={scene.title} onChange={(e) => updateScene(scene.id, { title: e.target.value })} className="w-full studio-input rounded px-2 py-1 text-zinc-100" /></td>
                    <td className="p-2"><input type="number" min={1} max={60} value={scene.durationSec} onChange={(e) => updateScene(scene.id, { durationSec: Math.max(1, Number(e.target.value)) })} className="w-14 studio-input rounded px-1.5 py-1 text-center font-mono" /></td>
                    <td className="p-2"><input value={scene.visualPrompt} onChange={(e) => updateScene(scene.id, { visualPrompt: e.target.value })} className="w-full studio-input rounded px-2 py-1 font-mono text-[11px] text-cyan-200" /></td>
                    <td className="p-2"><input value={scene.cameraMove} onChange={(e) => updateScene(scene.id, { cameraMove: e.target.value })} className="w-full studio-input rounded px-2 py-1 text-zinc-300" /></td>
                    <td className="p-2"><input value={scene.voiceoverText} onChange={(e) => updateScene(scene.id, { voiceoverText: e.target.value })} className="w-full studio-input rounded px-2 py-1 text-amber-200" /></td>
                    <td className="p-2"><input value={scene.sfxCues} onChange={(e) => updateScene(scene.id, { sfxCues: e.target.value })} className="w-full studio-input rounded px-2 py-1 text-emerald-200" /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
