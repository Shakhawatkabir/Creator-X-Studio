import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  History,
  Layers,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { StudioPageId } from '../../types/studio';
import { MediaGalleryModal } from '../ui/MediaGalleryModal';

const PIPELINE_CHAIN: { id: StudioPageId; label: string }[] = [
  { id: 'brainstorm', label: 'Idea Lab' },
  { id: 'characters', label: 'Cast & Assets' },
  { id: 'storyboard', label: 'Storyboard' },
  { id: 'images', label: 'Image Studio' },
  { id: 'video', label: 'Video' },
];

export function GlobalSyncVersionBar() {
  const {
    activePage,
    project,
    setActivePage,
    syncPipelineAcrossPages,
    createPipelineSnapshot,
    restorePipelineSnapshot,
  } = useStudioStore();

  const [historyOpen, setHistoryOpen] = useState(false);
  const [galleryOpen, setGalleryOpen] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setHistoryOpen(false);
      }
    };
    document.addEventListener('mousedown', onOutside);
    return () => document.removeEventListener('mousedown', onOutside);
  }, []);

  const syncMeta = project.syncMeta;
  const outdatedStages = syncMeta?.outdatedStages ?? [];
  const currentOutdated = outdatedStages.includes(activePage);
  const anyOutdated = outdatedStages.length > 0;
  const snapshots = project.pipelineSnapshots ?? [];
  const currentVersionLabel = snapshots[0]?.versionLabel || `v1.${syncMeta?.ideaVersion ?? 1}`;

  const flashNotice = (msg: string) => {
    setSyncNotice(msg);
    window.setTimeout(() => setSyncNotice((prev) => (prev === msg ? null : prev)), 2600);
  };

  const handleGlobalSync = () => {
    const src =
      activePage === 'characters'
        ? 'cast'
        : activePage === 'storyboard'
          ? 'storyboard'
          : activePage === 'images'
            ? 'image'
            : activePage === 'video'
              ? 'video'
              : 'idea';
    const res = syncPipelineAcrossPages(src);
    flashNotice(`Synced all modules (+${res.syncedCharacters} cast, ${res.syncedScenes} shots)`);
  };

  const handleCreateSnapshot = () => {
    const snap = createPipelineSnapshot(`Manual Snapshot (${activePage})`, activePage);
    flashNotice(`Saved ${snap.versionLabel}`);
  };

  return (
    <>
      <div className="h-8 shrink-0 border-b border-white/[0.07] bg-[#101013]/95 backdrop-blur-md px-3 flex items-center justify-between gap-2 text-[11px] select-none z-20">
        {/* LEFT: Pipeline Dependency Chain & Sync State */}
        <div className="flex items-center gap-1.5 min-w-0 overflow-x-auto">
          <span
            className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium shrink-0 ${
              currentOutdated || anyOutdated
                ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
            }`}
          >
            {currentOutdated || anyOutdated ? (
              <AlertTriangle className="w-3 h-3 text-amber-300" />
            ) : (
              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            )}
            <span>
              {currentOutdated
                ? 'Outdated · Sync Available'
                : anyOutdated
                  ? 'Downstream Sync Available'
                  : `Synced with Idea Lab ${currentVersionLabel}`}
            </span>
          </span>

          <div className="hidden xl:flex items-center gap-1 text-[10px] text-zinc-400 shrink-0">
            {PIPELINE_CHAIN.map((node, idx) => {
              const isCurrent = activePage === node.id;
              const isOutdated = outdatedStages.includes(node.id);
              return (
                <div key={node.id} className="flex items-center gap-1">
                  {idx > 0 && <span className="text-zinc-600">-&gt;</span>}
                  <button
                    onClick={() => setActivePage(node.id)}
                    className={`px-1.5 py-0.5 rounded transition-colors cursor-pointer ${
                      isCurrent
                        ? 'bg-white/15 text-white font-semibold'
                        : isOutdated
                          ? 'text-amber-300 hover:bg-amber-500/15'
                          : 'hover:text-zinc-200 hover:bg-white/[0.06]'
                    }`}
                  >
                    {node.label}
                  </button>
                </div>
              );
            })}
          </div>

          {anyOutdated && (
            <button
              onClick={handleGlobalSync}
              className="h-6 px-2 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-white text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              <span>Sync Now</span>
            </button>
          )}

          {syncNotice && (
            <span className="hidden sm:inline text-[10px] text-emerald-300 font-mono truncate">
              {syncNotice}
            </span>
          )}
        </div>

        {/* RIGHT: Snapshot Version Dropdown & Unified Media Gallery */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            onClick={handleCreateSnapshot}
            className="h-6 px-2 rounded bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[10px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
            title="Save an immutable snapshot version of all modules"
          >
            <BookmarkPlus className="w-3 h-3 text-[#F04B5B]" />
            <span className="hidden sm:inline">Snapshot</span>
          </button>

          <div ref={dropdownRef} className="relative">
            <button
              onClick={() => setHistoryOpen((v) => !v)}
              className="h-6 px-2 rounded bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[10px] font-mono text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
              title="Open Pipeline Version History & Rollback"
            >
              <History className="w-3 h-3 text-cyan-300" />
              <span>{currentVersionLabel} ({snapshots.length})</span>
              <ChevronDown className="w-3 h-3" />
            </button>

            {historyOpen && (
              <div className="absolute right-0 top-7 w-80 rounded-lg bg-[#16161B] border border-white/15 shadow-2xl p-2 space-y-1.5 z-50">
                <div className="flex items-center justify-between px-1.5 py-1 border-b border-white/[0.08]">
                  <span className="font-semibold text-white text-[11px]">
                    Pipeline Version Snapshots
                  </span>
                  <button
                    onClick={handleCreateSnapshot}
                    className="text-[10px] text-[#FCA5A5] hover:underline cursor-pointer"
                  >
                    + Save Now
                  </button>
                </div>
                {snapshots.length === 0 ? (
                  <p className="text-[10.5px] text-zinc-400 px-1.5 py-2">
                    No snapshots saved yet. Click Snapshot to save an immutable restore point.
                  </p>
                ) : (
                  <div className="max-h-60 overflow-y-auto space-y-1">
                    {snapshots.map((snap) => (
                      <div
                        key={snap.id}
                        className="p-2 rounded bg-black/40 border border-white/[0.07] flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-[11px] font-medium text-white truncate">
                            <span className="font-mono text-cyan-300 mr-1.5">{snap.versionLabel}</span>
                            {snap.label}
                          </div>
                          <div className="text-[9.5px] text-zinc-400 font-mono">
                            {snap.characterCount} cast · {snap.sceneCount} shots · {new Date(snap.createdAt).toLocaleTimeString()}
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            restorePipelineSnapshot(snap.id);
                            setHistoryOpen(false);
                            flashNotice(`Restored ${snap.versionLabel} (backup saved)`);
                          }}
                          className="h-6 px-2 rounded bg-amber-500/20 hover:bg-amber-500/35 border border-amber-400/35 text-amber-200 text-[10px] inline-flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          <RotateCcw className="w-2.5 h-2.5" />
                          <span>Restore</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            onClick={() => setGalleryOpen(true)}
            className="h-6 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.14] border border-white/12 text-[10.5px] text-white font-medium inline-flex items-center gap-1 cursor-pointer"
            title="Open Unified Media Gallery with Project/Scene/Shot filters"
          >
            <Layers className="w-3 h-3 text-[#F04B5B]" />
            <span>Media Gallery ({(project.mediaLibrary ?? []).length})</span>
          </button>
        </div>
      </div>

      <MediaGalleryModal open={galleryOpen} onClose={() => setGalleryOpen(false)} />
    </>
  );
}
