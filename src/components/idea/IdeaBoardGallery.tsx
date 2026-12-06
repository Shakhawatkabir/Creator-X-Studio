import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Copy,
  Download,
  FileText,
  LayoutGrid,
  Plus,
  Search,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { exportIdeaBoardItemFile } from '../../utils/exporters';
import type { IdeaBoardItem } from '../../types/studio';

const STATUS_BADGE: Record<IdeaBoardItem['status'], string> = {
  spark: 'border-amber-400/40 bg-amber-400/10 text-amber-300',
  developing: 'border-cyan-400/40 bg-cyan-400/10 text-cyan-300',
  active: 'border-emerald-400/45 bg-emerald-400/15 text-emerald-300',
  archived: 'border-zinc-600/40 bg-zinc-700/20 text-zinc-400',
};

const NEXT_STATUS: Record<IdeaBoardItem['status'], IdeaBoardItem['status']> = {
  spark: 'developing',
  developing: 'active',
  active: 'archived',
  archived: 'spark',
};

export function IdeaBoardGallery({
  formats,
  onSaveCurrentToBoard,
  onLoadToCanvas,
  onNotify,
}: {
  formats: string[];
  onSaveCurrentToBoard: () => void;
  onLoadToCanvas: (item: IdeaBoardItem) => void;
  onNotify: (msg: string) => void;
}) {
  const { project, addIdeaBoardItem, updateIdeaBoardItem, deleteIdeaBoardItem } = useStudioStore();
  const board = project.ideaBoard ?? [];

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | IdeaBoardItem['status']>('all');
  const [formatFilter, setFormatFilter] = useState<string>('all');
  const [showCreate, setShowCreate] = useState(false);

  const [draftTitle, setDraftTitle] = useState('');
  const [draftFormat, setDraftFormat] = useState(formats[0] ?? 'Short Film');
  const [draftDuration, setDraftDuration] = useState(90);
  const [draftScenes, setDraftScenes] = useState(6);
  const [draftLogline, setDraftLogline] = useState('');
  const [draftNotes, setDraftNotes] = useState('');
  const [draftTags, setDraftTags] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return board.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (formatFilter !== 'all' && item.format !== formatFilter) return false;
      if (!q) return true;
      return (
        item.title.toLowerCase().includes(q) ||
        item.logline.toLowerCase().includes(q) ||
        item.ideaNotes.toLowerCase().includes(q) ||
        item.format.toLowerCase().includes(q) ||
        item.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
  }, [board, search, statusFilter, formatFilter]);

  const handleCreateCard = () => {
    if (!draftTitle.trim() && !draftNotes.trim()) {
      onNotify('Enter an idea title or notes before creating a card.');
      return;
    }
    addIdeaBoardItem({
      title: draftTitle.trim() || `Idea Branch ${board.length + 1}`,
      format: draftFormat,
      logline: draftLogline.trim(),
      ideaNotes: draftNotes.trim(),
      targetDurationSec: draftDuration,
      estimatedScenes: draftScenes,
      status: 'spark',
      tags: draftTags
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean),
    });
    setDraftTitle('');
    setDraftLogline('');
    setDraftNotes('');
    setDraftTags('');
    setShowCreate(false);
    onNotify('Added new idea card to project Idea Board.');
  };

  return (
    <div className="max-w-6xl mx-auto space-y-4">
      {/* Header Toolbar */}
      <div className="p-4 rounded-xl bg-[#171717]/90 border border-white/[0.08] flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[14px] font-semibold text-white flex items-center gap-2">
            <LayoutGrid className="w-4 h-4 text-[#F04B5B]" />
            Project Idea Board &amp; Story Gallery
          </h2>
          <p className="text-[11px] text-[#A1A1AA]">
            Capture alternate pitches, mid-project ideas, and multi-episode concepts inside this same project — switch or export anytime.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={onSaveCurrentToBoard}
            className="h-8 px-3 rounded-lg bg-[#222222] hover:bg-[#292929] border border-white/10 text-[12px] text-[#F4F4F5] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Save Current Canvas</span>
          </button>
          <button
            onClick={() => setShowCreate((v) => !v)}
            className="h-8 px-3.5 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-medium text-white inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New Idea Card</span>
          </button>
        </div>
      </div>

      {/* Inline New Idea Card Form */}
      {showCreate && (
        <div className="p-4 rounded-xl bg-[#1C1C1C] border border-[#F04B5B]/45 space-y-3">
          <div className="text-[12px] font-semibold text-white">Create New Idea Card</div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-2.5">
            <input
              value={draftTitle}
              onChange={(e) => setDraftTitle(e.target.value)}
              placeholder="Concept Title..."
              className="md:col-span-2 h-9 px-3 rounded-lg bg-[#121212] border border-white/10 text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
            />
            <select
              value={draftFormat}
              onChange={(e) => setDraftFormat(e.target.value)}
              className="h-9 px-2.5 rounded-lg bg-[#121212] border border-white/10 text-[12px] text-[#F4F4F5]"
            >
              {formats.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </select>
            <div className="grid grid-cols-2 gap-1.5">
              <input
                type="number"
                min={5}
                value={draftDuration}
                onChange={(e) => setDraftDuration(Math.max(5, Number(e.target.value) || 60))}
                title="Target Duration (sec)"
                className="h-9 px-2 rounded-lg bg-[#121212] border border-white/10 text-[12px] text-[#F4F4F5] font-mono"
              />
              <input
                type="number"
                min={1}
                value={draftScenes}
                onChange={(e) => setDraftScenes(Math.max(1, Number(e.target.value) || 4))}
                title="Estimated Scenes"
                className="h-9 px-2 rounded-lg bg-[#121212] border border-white/10 text-[12px] text-[#F4F4F5] font-mono"
              />
            </div>
          </div>
          <input
            value={draftLogline}
            onChange={(e) => setDraftLogline(e.target.value)}
            placeholder="One-line hook / premise..."
            className="w-full h-9 px-3 rounded-lg bg-[#121212] border border-white/10 text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
          />
          <textarea
            value={draftNotes}
            onChange={(e) => setDraftNotes(e.target.value)}
            rows={3}
            placeholder="Write the full alternate idea, visual mood, twists, or episode outline..."
            className="w-full p-3 rounded-lg bg-[#121212] border border-white/10 text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <input
              value={draftTags}
              onChange={(e) => setDraftTags(e.target.value)}
              placeholder="Tags (comma-separated: sci-fi, trailer, alternate-ending)..."
              className="flex-1 min-w-[200px] h-8 px-3 rounded-lg bg-[#121212] border border-white/10 text-[11px] text-[#F4F4F5]"
            />
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowCreate(false)}
                className="h-8 px-3 rounded-lg bg-[#222222] text-[11px] text-zinc-300 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={handleCreateCard}
                className="h-8 px-4 rounded-lg bg-[#F04B5B] hover:bg-[#DC2626] text-[12px] font-medium text-white cursor-pointer"
              >
                Save Card
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-3.5 h-3.5 text-[#A1A1AA] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search saved ideas, tags, or formats..."
            className="w-full h-8 pl-8 pr-3 rounded-lg bg-[#1C1C1C] border border-[#292929] text-[12px] text-[#F4F4F5] focus:outline-none focus:border-[#F04B5B]"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | IdeaBoardItem['status'])}
          className="h-8 px-2.5 rounded-lg bg-[#1C1C1C] border border-[#292929] text-[11px] text-[#F4F4F5]"
        >
          <option value="all">All Status ({board.length})</option>
          <option value="spark">Spark</option>
          <option value="developing">Developing</option>
          <option value="active">Active</option>
          <option value="archived">Archived</option>
        </select>
        <select
          value={formatFilter}
          onChange={(e) => setFormatFilter(e.target.value)}
          className="h-8 px-2.5 rounded-lg bg-[#1C1C1C] border border-[#292929] text-[11px] text-[#F4F4F5]"
        >
          <option value="all">All Formats</option>
          {formats.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>

      {/* Cards Grid */}
      {filtered.length === 0 ? (
        <div className="p-10 rounded-xl bg-[#1C1C1C]/60 border border-dashed border-[#292929] text-center space-y-2.5">
          <LayoutGrid className="w-7 h-7 text-[#A1A1AA] mx-auto" />
          <p className="text-[13px] font-medium text-[#F4F4F5]">
            {board.length === 0
              ? 'Your Project Idea Board is ready'
              : 'No idea cards match your filters'}
          </p>
          <p className="text-[11px] text-[#A1A1AA] max-w-md mx-auto">
            Store multiple alternate concepts, sequel pitches, or episode ideas side-by-side without losing your current timeline or script.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="p-4 rounded-xl bg-[#171717] border border-white/[0.08] hover:border-white/[0.16] flex flex-col justify-between gap-3 transition-colors"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-zinc-400">
                      {item.format}
                      {item.targetDurationSec ? ` · ${item.targetDurationSec}s` : ''}
                      {item.estimatedScenes ? ` · ~${item.estimatedScenes} sc` : ''}
                    </span>
                    <h3 className="text-[13.5px] font-semibold text-white leading-snug truncate">
                      {item.title}
                    </h3>
                  </div>
                  <button
                    onClick={() =>
                      updateIdeaBoardItem(item.id, { status: NEXT_STATUS[item.status] })
                    }
                    title="Click to cycle status"
                    className={`text-[9.5px] font-mono uppercase px-2 py-0.5 rounded-full border shrink-0 cursor-pointer ${
                      STATUS_BADGE[item.status]
                    }`}
                  >
                    {item.status}
                  </button>
                </div>

                {item.logline && (
                  <p className="text-[11.5px] text-amber-200/90 italic line-clamp-2">
                    &ldquo;{item.logline}&rdquo;
                  </p>
                )}
                <p className="text-[11.5px] text-[#A1A1AA] line-clamp-3 leading-relaxed">
                  {item.ideaNotes || 'No detailed notes yet.'}
                </p>

                {item.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1 pt-0.5">
                    {item.tags.map((tag) => (
                      <span
                        key={tag}
                        className="text-[9.5px] px-1.5 py-0.5 rounded bg-[#222222] border border-white/[0.06] text-zinc-300"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-2.5 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-1.5">
                <button
                  onClick={() => onLoadToCanvas(item)}
                  className="h-7 px-2.5 rounded-lg bg-[#F04B5B]/20 hover:bg-[#F04B5B]/30 border border-[#F04B5B]/45 text-[11px] font-medium text-[#FCA5A5] inline-flex items-center gap-1 cursor-pointer"
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Load to Canvas</span>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    onClick={() => {
                      addIdeaBoardItem({
                        title: `${item.title} (Alt)`,
                        format: item.format,
                        logline: item.logline,
                        ideaNotes: item.ideaNotes,
                        storyScript: item.storyScript,
                        targetDurationSec: item.targetDurationSec,
                        estimatedScenes: item.estimatedScenes,
                        status: 'spark',
                        tags: item.tags,
                      });
                      onNotify(`Duplicated "${item.title}"`);
                    }}
                    title="Duplicate Idea Card"
                    className="p-1.5 rounded bg-[#222222] hover:bg-[#292929] border border-white/[0.06] text-zinc-300 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => exportIdeaBoardItemFile(item, 'md')}
                    title="Download Markdown (.md)"
                    className="h-7 px-1.5 rounded bg-[#222222] hover:bg-[#292929] border border-white/[0.06] text-[10px] font-mono text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Download className="w-3 h-3" />
                    .MD
                  </button>
                  <button
                    onClick={() => exportIdeaBoardItemFile(item, 'txt')}
                    title="Download Text (.txt)"
                    className="h-7 px-1.5 rounded bg-[#222222] hover:bg-[#292929] border border-white/[0.06] text-[10px] font-mono text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <FileText className="w-3 h-3" />
                    .TXT
                  </button>
                  <button
                    onClick={() => {
                      deleteIdeaBoardItem(item.id);
                      onNotify(`Removed "${item.title}" from Idea Board.`);
                    }}
                    title="Delete Card"
                    className="p-1.5 rounded bg-[#222222] hover:bg-[#F87171]/20 border border-white/[0.06] text-zinc-400 hover:text-[#FCA5A5] cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
