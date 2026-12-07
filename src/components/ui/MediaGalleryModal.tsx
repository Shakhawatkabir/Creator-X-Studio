import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Layers,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';

type GalleryFilter = 'all' | 'first' | 'last' | 'video' | 'upscaled';

export function MediaGalleryModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const { project, deleteMediaAsset } = useStudioStore();
  const [filter, setFilter] = useState<GalleryFilter>('all');
  const [sceneFilter, setSceneFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const items = useMemo(() => {
    const raw = project.mediaLibrary ?? [];
    return raw.filter((item) => {
      if (filter === 'first' && item.frameType !== 'first') return false;
      if (filter === 'last' && item.frameType !== 'last') return false;
      if (filter === 'video' && item.kind !== 'video' && item.frameType !== 'video') return false;
      if (filter === 'upscaled' && (!item.upscaleStatus || item.upscaleStatus === 'none')) return false;
      if (sceneFilter !== 'all' && String(item.sceneOrder ?? '') !== sceneFilter) return false;
      if (search.trim()) {
        const q = search.toLowerCase();
        const hay = `${item.name} ${item.shotLabel || ''} ${item.promptMetadata || ''} ${item.frameType || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [project.mediaLibrary, filter, sceneFilter, search]);

  const sceneOrders = useMemo(() => {
    const set = new Set<number>();
    (project.mediaLibrary ?? []).forEach((m) => {
      if (typeof m.sceneOrder === 'number') set.add(m.sceneOrder);
    });
    return Array.from(set).sort((a, b) => a - b);
  }, [project.mediaLibrary]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-xl flex items-center justify-center p-4 select-none"
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Unified Media Gallery"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-5xl h-[82vh] max-h-[780px] lg-glass rounded-xl border border-white/[0.12] shadow-2xl flex flex-col overflow-hidden text-xs"
      >
        <header className="h-12 px-4 bg-black/55 border-b border-white/[0.08] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2 min-w-0">
            <Layers className="w-4 h-4 text-[#F04B5B] shrink-0" />
            <span className="font-semibold text-white text-[13px] truncate">
              Unified Media Gallery — {project.title}
            </span>
            <span className="px-2 py-0.5 rounded bg-white/10 font-mono text-[10px] text-zinc-300">
              {(project.mediaLibrary ?? []).length} Indexed Assets
            </span>
          </div>
          <button
            onClick={onClose}
            aria-label="Close Media Gallery"
            className="w-7 h-7 rounded-md bg-white/[0.06] hover:bg-white/[0.14] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </header>

        {/* Filter & Search Toolbar */}
        <div className="px-4 py-2.5 bg-white/[0.02] border-b border-white/[0.08] flex flex-wrap items-center justify-between gap-2 shrink-0">
          <div className="flex flex-wrap items-center gap-1">
            {(
              [
                { id: 'all', label: 'All Assets' },
                { id: 'first', label: 'First Frames' },
                { id: 'last', label: 'Last Frames' },
                { id: 'video', label: 'Rendered Videos' },
                { id: 'upscaled', label: 'Upscaled (2x/4x)' },
              ] as { id: GalleryFilter; label: string }[]
            ).map((tab) => (
              <button
                key={tab.id}
                onClick={() => setFilter(tab.id)}
                className={`h-7 px-2.5 rounded-md text-[11px] font-medium border cursor-pointer transition-colors ${
                  filter === tab.id
                    ? 'border-[#F04B5B]/60 bg-[#F04B5B]/20 text-white'
                    : 'border-white/10 bg-black/35 text-zinc-400 hover:text-white'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {sceneOrders.length > 0 && (
              <select
                value={sceneFilter}
                onChange={(e) => setSceneFilter(e.target.value)}
                className="h-7 px-2 rounded-md bg-black/45 border border-white/10 text-[11px] text-zinc-200"
              >
                <option value="all">All Scenes</option>
                {sceneOrders.map((ord) => (
                  <option key={ord} value={String(ord)}>
                    Scene {ord}
                  </option>
                ))}
              </select>
            )}
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search shot, prompt, metadata..."
                className="h-7 pl-7 pr-2.5 rounded-md bg-black/45 border border-white/10 text-[11px] text-white placeholder:text-zinc-500 w-52 focus:outline-none focus:border-[#F04B5B]"
              />
            </div>
          </div>
        </div>

        {/* Indexed Grid */}
        <div className="flex-1 overflow-y-auto p-4">
          {items.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-zinc-400 gap-2 text-center">
              <ImageIcon className="w-8 h-8 opacity-40" />
              <p className="text-[12px]">
                No matching indexed assets found. Click &ldquo;Save Gallery&rdquo; in Storyboard, Image Studio, or Video Studio.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {items.map((item) => (
                <div
                  key={item.id}
                  className="rounded-lg bg-[#18181B] border border-white/[0.08] overflow-hidden flex flex-col"
                >
                  <div className="aspect-video bg-black relative flex items-center justify-center overflow-hidden">
                    {item.kind === 'video' ? (
                      <video src={item.url} controls className="w-full h-full object-contain" />
                    ) : item.kind === 'image' ? (
                      <img src={item.url} alt={item.name} className="w-full h-full object-cover" />
                    ) : (
                      <Film className="w-6 h-6 text-zinc-500" />
                    )}
                    <div className="absolute top-2 left-2 flex flex-wrap gap-1">
                      {typeof item.sceneOrder === 'number' && (
                        <span className="px-1.5 py-0.5 rounded bg-black/80 border border-white/15 font-mono text-[9.5px] text-white">
                          S{String(item.sceneOrder).padStart(2, '0')}
                        </span>
                      )}
                      {item.frameType && (
                        <span className="px-1.5 py-0.5 rounded bg-[#F04B5B]/85 text-[9.5px] font-semibold uppercase text-white">
                          {item.frameType}
                        </span>
                      )}
                      {item.upscaleStatus && item.upscaleStatus !== 'none' && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-500/85 text-[9.5px] font-semibold text-black inline-flex items-center gap-0.5">
                          <Sparkles className="w-2.5 h-2.5" />
                          {item.upscaleStatus}
                        </span>
                      )}
                      {typeof item.versionNo === 'number' && (
                        <span className="px-1.5 py-0.5 rounded bg-emerald-500/80 text-[9.5px] font-mono text-black font-semibold">
                          v{item.versionNo}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="p-3 space-y-1.5 flex-1 flex flex-col justify-between">
                    <div className="space-y-1">
                      <div className="font-semibold text-zinc-100 text-[11.5px] truncate">{item.name}</div>
                      <div className="text-[10px] font-mono text-zinc-500 truncate">
                        Project: {item.projectId || project.id} {item.shotLabel ? `· ${item.shotLabel}` : ''}
                      </div>
                      {item.promptMetadata && (
                        <p className="text-[10.5px] text-zinc-400 line-clamp-2">{item.promptMetadata}</p>
                      )}
                    </div>

                    <div className="pt-2 border-t border-white/[0.06] flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1">
                        {item.promptMetadata && (
                          <button
                            onClick={() => {
                              navigator.clipboard?.writeText(item.promptMetadata || '').catch(() => {});
                              setCopiedId(item.id);
                              window.setTimeout(() => setCopiedId(null), 1500);
                            }}
                            className="h-6 px-2 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10px] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                          >
                            {copiedId === item.id ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                            <span>{copiedId === item.id ? 'Copied' : 'Prompt'}</span>
                          </button>
                        )}
                        <a
                          href={item.url}
                          download={`${item.name.replace(/[^a-z0-9_-]+/gi, '_')}.${item.kind === 'video' ? 'webm' : 'png'}`}
                          className="h-6 px-2 rounded bg-white/[0.06] hover:bg-white/[0.12] text-[10px] text-zinc-200 inline-flex items-center gap-1"
                        >
                          <Download className="w-3 h-3" />
                          <span>Save File</span>
                        </a>
                      </div>

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            onClick={() => {
                              deleteMediaAsset(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="h-6 px-2 rounded bg-rose-600 text-white text-[10px] font-semibold cursor-pointer"
                          >
                            Confirm
                          </button>
                          <button
                            onClick={() => setConfirmDeleteId(null)}
                            className="h-6 px-1.5 rounded bg-white/10 text-zinc-300 text-[10px] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={() => setConfirmDeleteId(item.id)}
                          aria-label="Delete asset"
                          className="h-6 w-6 rounded bg-white/[0.05] hover:bg-rose-500/20 text-zinc-400 hover:text-rose-300 flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
