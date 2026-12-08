import { useState } from 'react';
import { AlertTriangle, Lock, RefreshCw, Unlock } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { SceneItem } from '../../types/studio';
import { clipGraphId, getShotSyncStatus, sceneGraphId, shotGraphId } from '../../services/projectGraph';

interface ShotSyncBadgeProps {
  shot: SceneItem;
  /** Show the CLIP-xx id (Video / Edit) instead of the SH-xx id. */
  asClip?: boolean;
  /** Compact variant hides the graph id chip. */
  compact?: boolean;
  className?: string;
}

/**
 * Live cross-page sync indicator (Resolve "Media Offline / Render Cache" style).
 * Shows SCN/SH graph ids and an "Outdated" badge when a Cast look this shot was
 * rendered with has a newer version. One click re-syncs or locks the old look.
 */
export function ShotSyncBadge({ shot, asClip = false, compact = false, className = '' }: ShotSyncBadgeProps) {
  const project = useStudioStore((s) => s.project);
  const resyncShotCharacters = useStudioStore((s) => s.resyncShotCharacters);
  const pinShotCharacterVersion = useStudioStore((s) => s.pinShotCharacterVersion);
  const [open, setOpen] = useState(false);

  const status = getShotSyncStatus(project, shot);
  const idLabel = `${sceneGraphId(project, shot)} · ${asClip ? clipGraphId(shot) : shotGraphId(shot)}`;

  return (
    <span className={`relative inline-flex items-center gap-1 ${className}`}>
      {!compact && (
        <span className="px-1.5 py-0.5 rounded bg-black/70 border border-white/15 font-mono text-[9.5px] text-zinc-200">
          {idLabel}
        </span>
      )}
      {status.pinned.length > 0 && !status.isOutdated && (
        <span
          className="px-1.5 py-0.5 rounded bg-sky-500/80 text-black font-semibold text-[9px] inline-flex items-center gap-0.5"
          title={status.pinned.map((p) => `${p.code} ${p.name} locked to v${p.usedVersion}`).join('\n')}
        >
          <Lock className="w-2.5 h-2.5" />
          Locked
        </span>
      )}
      {status.isOutdated && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            setOpen((v) => !v);
          }}
          title="Cast or upstream look changed — click to Auto-Sync or keep older version"
          className="px-1.5 py-0.5 rounded bg-amber-400 hover:bg-amber-300 text-black font-bold text-[9px] inline-flex items-center gap-0.5 cursor-pointer"
        >
          <AlertTriangle className="w-2.5 h-2.5" />
          {compact ? 'Sync Update' : 'Sync Update Available'}
        </button>
      )}
      {open && status.isOutdated && (
        <span
          onClick={(e) => e.stopPropagation()}
          className="absolute top-full left-0 mt-1 z-50 w-60 p-2 rounded-lg bg-[#121215] border border-white/[0.12] shadow-2xl space-y-1.5 text-left"
        >
          <span className="block text-[10px] font-semibold text-zinc-200">Cast changed since render</span>
          {status.outdated.map((e) => (
            <span key={e.characterId} className="flex items-center justify-between gap-1.5 text-[10px] text-zinc-300">
              <span className="truncate">
                <span className="font-mono text-zinc-400">{e.code}</span> {e.name}: v{e.usedVersion} &rarr; v
                {e.currentVersion}
              </span>
              <button
                onClick={() => {
                  pinShotCharacterVersion(shot.id, e.characterId, e.usedVersion);
                  setOpen(false);
                }}
                title={`Keep this shot on v${e.usedVersion}`}
                className="shrink-0 px-1.5 py-0.5 rounded bg-[#09090B] border border-white/[0.1] hover:bg-white/[0.06] text-[9.5px] text-zinc-200 inline-flex items-center gap-0.5 cursor-pointer"
              >
                <Lock className="w-2.5 h-2.5" />
                Keep v{e.usedVersion}
              </button>
            </span>
          ))}
          <button
            onClick={() => {
              resyncShotCharacters(shot.id);
              setOpen(false);
            }}
            className="w-full h-6 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[10px] font-medium text-white inline-flex items-center justify-center gap-1 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            Auto-Sync
          </button>
        </span>
      )}
      {status.pinned.length > 0 && open === false && status.isOutdated === false && compact === false && (
        <button
          onClick={(e) => {
            e.stopPropagation();
            status.pinned.forEach((p) => pinShotCharacterVersion(shot.id, p.characterId, null));
          }}
          title="Unlock: follow the latest Cast looks again"
          className="px-1 py-0.5 rounded bg-black/70 border border-white/15 hover:bg-white/10 text-zinc-300 cursor-pointer"
        >
          <Unlock className="w-2.5 h-2.5" />
        </button>
      )}
    </span>
  );
}
