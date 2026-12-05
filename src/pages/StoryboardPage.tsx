import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Camera,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  LayoutGrid,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  Unlock,
} from 'lucide-react';
import { useStudioStore } from '../store/useStudioStore';
import { generateAIImage } from '../services/aiEngine';
import { exportStoryboardCsv } from '../utils/exporters';

const CAMERA_MOVES = [
  'Slow Dolly In',
  'Drone Orbit',
  'Close-Up Push',
  'Handheld Drift',
  'Static Tripod',
  'Crane Reveal Up',
  'Tracking Side Pan',
  'Whip Pan',
];

const LENS_OPTIONS = ['24mm Wide', '35mm Cinema', '50mm Natural', '85mm Portrait', '135mm Tele'];

function fmtRange(startSec: number, durSec: number) {
  const f = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
  };
  return `${f(startSec)} – ${f(startSec + durSec)}`;
}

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
    setActivePage,
  } = useStudioStore();

  const [viewMode, setViewMode] = useState<'grid' | 'strip'>('grid');
  const [filterMode, setFilterMode] = useState<'all' | 'locked' | 'missing'>('all');
  const [lensMap, setLensMap] = useState<Record<string, string>>({});
  const [batchRunning, setBatchRunning] = useState(false);

  const sceneTimings = useMemo(() => {
    let cursor = 0;
    return project.scenes.map((sc, idx) => {
      const start = cursor;
      cursor += sc.durationSec;
      return { sc, idx, start };
    });
  }, [project.scenes]);

  const filtered = sceneTimings.filter(({ sc }) => {
    if (filterMode === 'locked') return Boolean(sc.flagged);
    if (filterMode === 'missing') return !sc.startFrame.imageUrl;
    return true;
  });

  const handleBatchGenerateFrames = async () => {
    if (batchRunning) return;
    const targets = project.scenes.filter((s) => !s.startFrame.imageUrl);
    const list = targets.length > 0 ? targets : project.scenes;
    setBatchRunning(true);
    try {
      for (const sc of list) {
        const prompt = sc.startFrame.prompt || sc.visualPrompt || sc.description || sc.title;
        updateScene(sc.id, { startFrame: { ...sc.startFrame, status: 'generating' } });
        const url = await generateAIImage(prompt, { width: 1280, height: 720 }, engineSettings);
        updateScene(sc.id, { startFrame: { ...sc.startFrame, imageUrl: url, status: 'ready' } });
      }
    } finally {
      setBatchRunning(false);
    }
  };

  const totalSec = Math.round(project.scenes.reduce((a, s) => a + s.durationSec, 0));
  const lockedCount = project.scenes.filter((s) => s.flagged).length;

  return (
    <div className="h-full flex flex-col bg-black text-white overflow-hidden relative select-none">
      <div className="pointer-events-none absolute -top-24 right-1/4 w-96 h-96 bg-rose-600/10 rounded-full blur-3xl" />

      {/* TOP FILTER & CONTROL BAR */}
      <header className="min-h-11 border-b border-white/10 bg-zinc-950/90 backdrop-blur-md px-4 py-1.5 flex flex-wrap items-center justify-between gap-2.5 shrink-0 z-10">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-white/[0.04] p-0.5 rounded-lg border border-white/10 text-[11px]">
            <button
              onClick={() => setViewMode('grid')}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === 'grid' ? 'bg-rose-600/25 text-rose-300 font-semibold' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" /> Grid View
            </button>
            <button
              onClick={() => setViewMode('strip')}
              className={`px-2.5 py-1 rounded-md flex items-center gap-1.5 transition cursor-pointer ${
                viewMode === 'strip' ? 'bg-rose-600/25 text-rose-300 font-semibold' : 'text-zinc-400 hover:text-white'
              }`}
            >
              <Film className="w-3.5 h-3.5" /> Timeline Strip
            </button>
          </div>

          <div className="flex items-center gap-1 text-[10px]">
            {(
              [
                ['all', `All (${project.scenes.length})`],
                ['locked', `Locked (${lockedCount})`],
                ['missing', `No Frame (${project.scenes.filter((s) => !s.startFrame.imageUrl).length})`],
              ] as const
            ).map(([id, lbl]) => (
              <button
                key={id}
                onClick={() => setFilterMode(id)}
                className={`px-2.5 py-1 rounded-full border transition cursor-pointer ${
                  filterMode === id
                    ? 'bg-rose-600/20 border-rose-500/50 text-rose-300 font-semibold'
                    : 'bg-white/[0.03] border-white/10 text-zinc-400 hover:text-white'
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>

          <span className="text-[10px] font-mono text-zinc-500 hidden xl:inline">
            {totalSec}s • {project.aspectRatio}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => addScene()}
            className="px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[11px] text-white flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 text-rose-400" /> Add Custom Shot
          </button>

          <button
            onClick={handleBatchGenerateFrames}
            disabled={batchRunning}
            className="px-3 py-1 rounded-lg bg-white/[0.05] hover:bg-rose-600/20 border border-white/10 hover:border-rose-500/50 text-[11px] text-zinc-200 flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            {batchRunning ? <Loader2 className="w-3.5 h-3.5 animate-spin text-rose-400" /> : <Sparkles className="w-3.5 h-3.5 text-rose-400" />}
            Generate Frames
          </button>

          <button
            onClick={() => exportStoryboardCsv(project)}
            className="px-2.5 py-1 rounded-lg bg-white/[0.04] hover:bg-white/[0.09] border border-white/10 text-[11px] text-zinc-300 flex items-center gap-1 cursor-pointer"
            title="Export Shot List CSV"
          >
            <Download className="w-3 h-3" /> CSV
          </button>

          <button
            onClick={() => setActivePage('characters')}
            className="px-3.5 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-500 text-xs font-semibold text-white shadow-[0_0_18px_rgba(225,29,72,0.45)] flex items-center gap-1.5 transition cursor-pointer"
          >
            <span>Sync Characters</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </header>

      {/* MAIN VISUAL SHOT CANVAS (4-Column Grid OR Horizontal Timeline Strip) */}
      <div className="flex-1 overflow-auto p-4 z-10">
        <div
          className={
            viewMode === 'grid'
              ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4'
              : 'flex items-stretch gap-4 min-w-max pb-4'
          }
        >
          {filtered.map(({ sc, idx, start }) => {
            const isSelected = sc.id === selectedSceneId;
            const isLocked = Boolean(sc.flagged);
            const thumb = sc.startFrame.upscaledUrl || sc.startFrame.imageUrl;
            const lens = lensMap[sc.id] || '35mm Cinema';

            return (
              <div
                key={sc.id}
                onClick={() => setSelectedSceneId(sc.id)}
                className={`rounded-2xl bg-white/[0.03] border backdrop-blur-xl overflow-hidden flex flex-col transition-all ${
                  viewMode === 'strip' ? 'w-80 shrink-0' : ''
                } ${
                  isSelected
                    ? 'border-rose-500/80 shadow-[0_0_24px_rgba(225,29,72,0.2)]'
                    : 'border-white/10 hover:border-white/25'
                }`}
              >
                {/* 16:9 Thumbnail Preview Frame */}
                <div className="aspect-video bg-zinc-950 relative overflow-hidden group">
                  {thumb ? (
                    <img src={thumb} alt={sc.title} className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-zinc-900 via-black to-rose-950/20 p-4 text-center">
                      {sc.startFrame.status === 'generating' ? (
                        <Loader2 className="w-6 h-6 text-rose-500 animate-spin" />
                      ) : (
                        <ImageIcon className="w-6 h-6 text-zinc-600" />
                      )}
                      <span className="text-[10px] text-zinc-500">
                        {sc.startFrame.status === 'generating' ? 'Generating Frame...' : 'No Keyframe Yet'}
                      </span>
                    </div>
                  )}

                  {/* Top-Left Shot Number & TC Range */}
                  <div className="absolute top-2 left-2 flex items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded-md bg-black/80 border border-white/15 text-[10px] font-mono font-bold text-white">
                      SHOT {String(sc.order).padStart(2, '0')}
                    </span>
                    <span className="px-1.5 py-0.5 rounded-md bg-black/75 text-[9px] font-mono text-zinc-300">
                      {fmtRange(start, sc.durationSec)}
                    </span>
                  </div>

                  {/* Top-Right Lock Shot Toggle */}
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      updateScene(sc.id, { flagged: !isLocked });
                    }}
                    className={`absolute top-2 right-2 px-2 py-0.5 rounded-md text-[9px] font-semibold flex items-center gap-1 border transition cursor-pointer ${
                      isLocked
                        ? 'bg-rose-600 border-rose-400 text-white shadow-[0_0_12px_rgba(225,29,72,0.5)]'
                        : 'bg-black/75 border-white/15 text-zinc-300 hover:text-white'
                    }`}
                    title="Lock Shot for Production"
                  >
                    {isLocked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                    {isLocked ? 'Locked' : 'Lock Shot'}
                  </button>

                  {/* Bottom Hover Quick Open in Images */}
                  <div className="absolute bottom-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedSceneId(sc.id);
                        setActivePage('images');
                      }}
                      className="px-2 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-[10px] font-semibold text-white cursor-pointer"
                    >
                      Open in Images →
                    </button>
                  </div>
                </div>

                {/* Card Body: Title, Camera/Lens Blocking, Action & Dialogue */}
                <div className="p-3 space-y-2.5 flex-1 flex flex-col justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <input
                        value={sc.title}
                        onChange={(e) => updateScene(sc.id, { title: e.target.value })}
                        className="flex-1 min-w-0 bg-transparent text-xs font-semibold text-white focus:outline-none border-b border-transparent focus:border-rose-500/60"
                      />
                      <div className="flex items-center gap-1 text-[10px] font-mono bg-black/60 border border-white/10 rounded-md px-1.5 py-0.5 shrink-0">
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            updateScene(sc.id, { durationSec: Math.max(1, sc.durationSec - 1) });
                          }}
                          className="text-zinc-400 hover:text-white px-0.5 cursor-pointer"
                        >
                          −
                        </button>
                        <span className="text-rose-300">{sc.durationSec}s</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            updateScene(sc.id, { durationSec: Math.min(30, sc.durationSec + 1) });
                          }}
                          className="text-zinc-400 hover:text-white px-0.5 cursor-pointer"
                        >
                          +
                        </button>
                      </div>
                    </div>

                    {/* Camera Movement & Lens Selectors */}
                    <div className="grid grid-cols-2 gap-1.5 text-[10px]">
                      <div className="flex items-center gap-1 bg-black/70 border border-white/10 rounded-lg px-2 py-1">
                        <Camera className="w-3 h-3 text-rose-400 shrink-0" />
                        <select
                          value={CAMERA_MOVES.includes(sc.cameraMove) ? sc.cameraMove : CAMERA_MOVES[0]}
                          onChange={(e) => updateScene(sc.id, { cameraMove: e.target.value })}
                          className="w-full bg-transparent text-zinc-200 focus:outline-none cursor-pointer"
                        >
                          {CAMERA_MOVES.map((cm) => (
                            <option key={cm} value={cm} className="bg-zinc-950 text-white">
                              {cm}
                            </option>
                          ))}
                        </select>
                      </div>
                      <select
                        value={lens}
                        onChange={(e) => setLensMap((m) => ({ ...m, [sc.id]: e.target.value }))}
                        className="bg-black/70 border border-white/10 rounded-lg px-2 py-1 text-zinc-300 focus:outline-none cursor-pointer"
                      >
                        {LENS_OPTIONS.map((l) => (
                          <option key={l} value={l} className="bg-zinc-950 text-white">
                            {l}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* Action Description */}
                    <textarea
                      rows={2}
                      value={sc.description}
                      onChange={(e) => updateScene(sc.id, { description: e.target.value })}
                      placeholder="Visual blocking & shot action..."
                      className="w-full rounded-lg bg-black/60 border border-white/5 px-2.5 py-1.5 text-[11px] text-zinc-300 focus:outline-none focus:border-rose-500/50 resize-none"
                    />
                  </div>

                  {/* Card Footer: Reorder, Duplicate, Delete */}
                  <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[10px] text-zinc-500">
                    <div className="flex items-center gap-1">
                      <button
                        disabled={idx === 0}
                        onClick={(e) => {
                          e.stopPropagation();
                          reorderScenes(idx, idx - 1);
                        }}
                        className="p-1 rounded hover:bg-white/10 hover:text-white disabled:opacity-25 cursor-pointer"
                        title="Move Shot Left"
                      >
                        <ArrowLeft className="w-3 h-3" />
                      </button>
                      <button
                        disabled={idx === project.scenes.length - 1}
                        onClick={(e) => {
                          e.stopPropagation();
                          reorderScenes(idx, idx + 1);
                        }}
                        className="p-1 rounded hover:bg-white/10 hover:text-white disabled:opacity-25 cursor-pointer"
                        title="Move Shot Right"
                      >
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          duplicateScene(sc.id);
                        }}
                        className="p-1 rounded hover:bg-white/10 hover:text-white cursor-pointer"
                        title="Duplicate Shot"
                      >
                        <Copy className="w-3 h-3" />
                      </button>
                      {project.scenes.length > 1 && (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            deleteScene(sc.id);
                          }}
                          className="p-1 rounded hover:bg-white/10 hover:text-rose-400 cursor-pointer"
                          title="Delete Shot"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
