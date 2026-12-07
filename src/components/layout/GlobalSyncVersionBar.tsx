import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookmarkPlus,
  CheckCircle2,
  ChevronDown,
  FolderKanban,
  History,
  Layers,
  Redo2,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { formatTimecode } from '../../utils/studioHelpers';
import { MediaGalleryModal } from '../ui/MediaGalleryModal';

export interface GlobalSyncVersionBarProps {
  onOpenProjects: () => void;
  onOpenProjectSettings: () => void;
}

export function GlobalSyncVersionBar({
  onOpenProjects,
  onOpenProjectSettings,
}: GlobalSyncVersionBarProps) {
  const {
    activePage,
    project,
    playheadSec,
    past,
    future,
    engineSettings,
    undo,
    redo,
    updateProjectMeta,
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
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHistoryOpen(false);
    };
    document.addEventListener('mousedown', onOutside);
    window.addEventListener('keydown', onEsc);
    return () => {
      document.removeEventListener('mousedown', onOutside);
      window.removeEventListener('keydown', onEsc);
    };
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
      {/* Unified Studio Control, Timecode & Pipeline Sync Bar */}
      <div className="h-9 shrink-0 border-b border-white/[0.08] lg-glass-soft px-3 flex items-center justify-between gap-2 text-xs select-none z-30">
        {/* LEFT: Undo/Redo, Projects, Project Setup & Editable Title */}
        <div className="flex items-center gap-1.5 min-w-0">
          <button
            onClick={undo}
            disabled={past.length === 0}
            className="lg-circle-btn w-6 h-6 text-white/80 hover:text-white disabled:opacity-30 cursor-pointer shrink-0"
            title={`Undo (Ctrl+Z) — ${past.length}`}
          >
            <Undo2 className="w-3 h-3" />
          </button>
          <button
            onClick={redo}
            disabled={future.length === 0}
            className="lg-circle-btn w-6 h-6 text-white/80 hover:text-white disabled:opacity-30 cursor-pointer shrink-0"
            title={`Redo (Ctrl+Y) — ${future.length}`}
          >
            <Redo2 className="w-3 h-3" />
          </button>

          <span className="h-4 w-px bg-white/10 mx-0.5 shrink-0" />

          <button
            onClick={onOpenProjects}
            className="h-6 px-2 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/10 text-[10.5px] font-medium text-zinc-200 hover:text-white inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer shrink-0"
            title="Projects / Home Manager"
          >
            <FolderKanban className="w-3 h-3 text-[#F04B5B]" />
            <span className="hidden sm:inline">Projects</span>
          </button>

          <button
            onClick={onOpenProjectSettings}
            className="hidden xl:inline-flex items-center gap-1 h-6 px-2 rounded-md bg-white/[0.04] hover:bg-white/[0.09] border border-white/[0.08] text-[10.5px] text-zinc-300 hover:text-white whitespace-nowrap cursor-pointer shrink-0"
            title="Video Project Settings (Format, Frame Rate, Color & Audio)"
          >
            <SlidersHorizontal className="w-3 h-3 text-zinc-400" />
            <span>Project Setup</span>
          </button>

          <input
            value={project.title}
            onChange={(e) => updateProjectMeta({ title: e.target.value })}
            className="bg-white/[0.04] hover:bg-white/[0.07] focus:bg-white/[0.08] text-[11.5px] font-semibold text-white/95 focus:outline-none px-2 h-6 rounded-md border border-white/[0.08] focus:border-[#F04B5B]/60 w-28 sm:w-36 xl:w-44 truncate transition-all"
            title="Click to rename active project"
          />
        </div>

        {/* CENTER: Live Synced Timecode + Format Badge + Engine Mode */}
        <div className="hidden xl:flex items-center gap-2 min-w-0 shrink-0">
          <div className="flex items-center gap-2 bg-white/[0.05] border border-white/12 rounded-md px-2.5 py-0.5 shadow-[inset_0_1px_0_rgba(255,255,255,0.12)] shrink-0">
            <span className="resolve-timecode text-[10.5px] font-semibold text-white">
              {formatTimecode(playheadSec, project.fps)}
            </span>
            <span className="h-2.5 w-px bg-white/15" />
            <button
              type="button"
              onClick={onOpenProjectSettings}
              className="text-[10.5px] text-white/75 hover:text-white whitespace-nowrap cursor-pointer"
              title="Change Aspect Ratio or FPS"
            >
              {project.aspectRatio} • {project.fps}p
            </button>
            <span className="h-2.5 w-px bg-white/15" />
            <span className="text-[9.5px] font-mono uppercase text-emerald-300/85">
              {engineSettings.mode}
            </span>
          </div>
        </div>

        {/* RIGHT: Sync Status, Sync Now, Snapshot, Version History & Media Gallery */}
        <div className="flex items-center gap-1.5 shrink-0">
          {syncNotice && (
            <span className="hidden 2xl:inline text-[10px] text-emerald-300 font-mono truncate max-w-[180px]">
              {syncNotice}
            </span>
          )}

          <span
            className={`hidden lg:inline-flex items-center gap-1 px-2 h-6 rounded-md border text-[10px] font-medium whitespace-nowrap shrink-0 ${
              currentOutdated || anyOutdated
                ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                : 'bg-emerald-500/12 border-emerald-500/35 text-emerald-200'
            }`}
            title={
              anyOutdated
                ? `Outdated stages: ${outdatedStages.join(', ')}`
                : `All pipeline modules synced at ${currentVersionLabel}`
            }
          >
            {currentOutdated || anyOutdated ? (
              <AlertTriangle className="w-3 h-3 text-amber-300" />
            ) : (
              <CheckCircle2 className="w-3 h-3 text-emerald-400" />
            )}
            <span>
              {currentOutdated
                ? 'Outdated · Sync'
                : anyOutdated
                  ? 'Sync Available'
                  : `Synced ${currentVersionLabel}`}
            </span>
          </span>

          {anyOutdated && (
            <button
              onClick={handleGlobalSync}
              className="h-6 px-2 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-white text-[10px] font-semibold inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
              title="Propagate Idea & Cast changes downstream non-destructively"
            >
              <RefreshCw className="w-2.5 h-2.5" />
              <span>Sync Now</span>
            </button>
          )}

          <button
            onClick={handleCreateSnapshot}
            className="h-6 px-2 rounded bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[10px] text-zinc-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
            title="Save an immutable snapshot version of all modules"
          >
            <BookmarkPlus className="w-3 h-3 text-[#F04B5B]" />
            <span className="hidden sm:inline">Snapshot</span>
          </button>

          <div ref={dropdownRef} className="relative">
            <button
              onClick={() => setHistoryOpen((v) => !v)}
              className="h-6 px-2 rounded bg-white/[0.05] hover:bg-white/[0.12] border border-white/10 text-[10px] font-mono text-zinc-200 inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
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
            className="h-6 px-2.5 rounded bg-white/[0.06] hover:bg-white/[0.14] border border-white/12 text-[10.5px] text-white font-medium inline-flex items-center gap-1 whitespace-nowrap cursor-pointer shrink-0"
            title="Open Unified Media Gallery with Project/Scene/Shot filters"
          >
            <Layers className="w-3 h-3 text-[#F04B5B]" />
            <span className="2xl:hidden">Gallery ({(project.mediaLibrary ?? []).length})</span>
            <span className="hidden 2xl:inline">Media Gallery ({(project.mediaLibrary ?? []).length})</span>
          </button>
        </div>
      </div>

      <MediaGalleryModal open={galleryOpen} onClose={() => setGalleryOpen(false)} />
    </>
  );
}
