import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  Check,
  Clock,
  Copy,
  Download,
  Film,
  FolderOpen,
  HardDrive,
  LayoutGrid,
  List,
  Music,
  Palette,
  Pencil,
  Play,
  Plus,
  Search,
  Sliders,
  Sparkles,
  Subtitles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { exportFullProjectJson } from '../../utils/exporters';
import {
  exportNativeCxStudioPackage,
  importNativeCxStudioOrJsonFile,
} from '../../utils/projectBundle';
import type { PreProdStageId, StudioProject } from '../../types/studio';

type AspectFilter = 'all' | StudioProject['aspectRatio'];

const ASPECT_PRESETS: {
  id: StudioProject['aspectRatio'];
  label: string;
  sub: string;
  res: string;
  fps: 24 | 30 | 60;
  genre: string;
}[] = [
  {
    id: '16:9',
    label: 'YouTube / Film',
    sub: '16:9 · 1080p · 24fps',
    res: '1920 x 1080 HD',
    fps: 24,
    genre: 'Cinematic Film',
  },
  {
    id: '9:16',
    label: 'Reels / Shorts',
    sub: '9:16 · Vertical · 30fps',
    res: '1080 x 1920 Vertical',
    fps: 30,
    genre: 'Short Reel / Viral',
  },
  {
    id: '2.39:1',
    label: 'Cinema Scope',
    sub: '2.39:1 · Anamorphic · 24fps',
    res: '2560 x 1080 Cinemascope',
    fps: 24,
    genre: 'Cinematic Film',
  },
  {
    id: '1:1',
    label: 'Social Square',
    sub: '1:1 · Feed Ad · 30fps',
    res: '1080 x 1080 Square',
    fps: 30,
    genre: 'Commercial / Ad',
  },
];

const GENRE_OPTIONS = [
  'Cinematic Film',
  'Commercial / Ad',
  'YouTube Documentary',
  'Short Reel / Viral',
  'Music Video',
  'Sci-Fi / Cyberpunk',
  'Horror / Thriller',
  'Animation / Anime',
  'Product Showcase',
  'Vlog / Lifestyle',
];

const STAGE_IDS: PreProdStageId[] = [
  'brainstorm',
  'characters',
  'storyboard',
  'images',
  'video',
];

function countApprovedStages(p: StudioProject): number {
  if (!p.stageApprovals) return 0;
  return STAGE_IDS.filter((id) => p.stageApprovals?.[id]?.approved).length;
}

function formatUpdatedAt(iso?: string): string {
  if (!iso) return 'Just now';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return 'Recent';
    return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
  } catch {
    return 'Recent';
  }
}

export function ProjectManagerModal({
  open,
  onClose,
  onOpenProjectSettings,
}: {
  open: boolean;
  onClose: () => void;
  onOpenProjectSettings?: () => void;
}) {
  const {
    projects,
    project: activeProject,
    agentRunLogs,
    createProject,
    switchProject,
    duplicateProject,
    deleteProject,
    renameProject,
    toggleArchiveProject,
    importProjectJson,
  } = useStudioStore();

  const [selectedId, setSelectedId] = useState<string>(activeProject.id);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [aspectFilter, setAspectFilter] = useState<AspectFilter>('all');
  const [showArchived, setShowArchived] = useState(false);
  const [sortBy, setSortBy] = useState<'recent' | 'name' | 'scenes'>('recent');
  const [search, setSearch] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState('');
  const [packageNotice, setPackageNotice] = useState<string | null>(null);
  const [creatingNew, setCreatingNew] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAspect, setNewAspect] = useState<StudioProject['aspectRatio']>('16:9');
  const [newFps, setNewFps] = useState<24 | 30 | 60>(24);
  const [newGenre, setNewGenre] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setSelectedId(activeProject.id);
  }, [activeProject.id]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (creatingNew) setCreatingNew(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, creatingNew, onClose]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = projects.filter((p) => {
      if (!showArchived && p.archived) return false;
      if (showArchived && !p.archived) return false;
      if (aspectFilter !== 'all' && p.aspectRatio !== aspectFilter) return false;
      if (!q) return true;
      return `${p.title} ${p.genre} ${p.logline} ${p.aspectRatio}`.toLowerCase().includes(q);
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title);
      if (sortBy === 'scenes') return b.scenes.length - a.scenes.length;
      return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    });
  }, [projects, search, aspectFilter, sortBy, showArchived]);

  if (!open) return null;

  const selectedProject =
    projects.find((p) => p.id === selectedId) ?? activeProject ?? projects[0];

  const selectedThumb = selectedProject?.scenes.find(
    (s) => s.startFrame.upscaledUrl || s.startFrame.imageUrl
  );
  const selectedThumbUrl =
    selectedThumb?.startFrame.upscaledUrl || selectedThumb?.startFrame.imageUrl;
  const selectedTotalSec = Math.round(
    selectedProject?.scenes.reduce((acc, s) => acc + s.durationSec, 0) ?? 0
  );
  const selectedApprovedCount = selectedProject ? countApprovedStages(selectedProject) : 0;

  const activeCount = projects.filter((p) => !p.archived).length;
  const archivedCount = projects.filter((p) => p.archived).length;

  const handleOpenProject = (id: string) => {
    switchProject(id);
    onClose();
  };

  const handleOpenSettingsForProject = (id: string) => {
    if (id !== activeProject.id) {
      switchProject(id);
    }
    setSelectedId(id);
    onOpenProjectSettings?.();
  };

  const handleStartFromTemplate = (preset: (typeof ASPECT_PRESETS)[number]) => {
    setNewAspect(preset.id);
    setNewFps(preset.fps);
    setNewGenre(preset.genre);
    setCreatingNew(true);
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createProject({
      title: newTitle.trim() || `Untitled Project ${projects.length + 1}`,
      genre: newGenre.trim(),
      aspectRatio: newAspect,
      fps: newFps,
      idea: '',
    });
    setSelectedId(created.id);
    setNewTitle('');
    setNewGenre('');
    setCreatingNew(false);
    onClose();
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await importNativeCxStudioOrJsonFile(
        file,
        projects.map((p) => p.id)
      );
      if (res.ok) {
        importProjectJson(res.project);
        setSelectedId(res.project.id);
        setPackageNotice(
          `Imported "${res.project.title}"${res.restoredMediaCount > 0 ? ` with ${res.restoredMediaCount} binary media files.` : '.'}`
        );
      } else {
        setPackageNotice(res.error);
      }
    } catch {
      setPackageNotice('Failed to import project package.');
    } finally {
      e.target.value = '';
    }
  };

  const handleExportPackage = async (p: StudioProject) => {
    try {
      const res = await exportNativeCxStudioPackage(p);
      setPackageNotice(
        `Exported "${p.title}" (.cxstudio)${res.mediaCount > 0 ? ` with ${res.mediaCount} embedded media files.` : '.'}`
      );
    } catch {
      setPackageNotice('Failed to export .cxstudio package.');
    }
  };

  const handleCommitRename = () => {
    if (selectedProject && draftTitle.trim()) {
      renameProject(selectedProject.id, draftTitle.trim());
    }
    setEditingTitle(false);
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-2xl flex items-center justify-center p-3 sm:p-5 select-none"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[1380px] h-[88vh] max-h-[860px] lg-glass rounded-xl shadow-2xl border border-white/[0.12] flex flex-col overflow-hidden text-xs"
      >
        {/* Top Studio Home Header */}
        <header className="h-14 bg-black/55 border-b border-white/[0.08] px-5 flex items-center justify-between gap-4 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-8 h-8 rounded-lg bg-[#F04B5B]/20 border border-[#F04B5B]/45 flex items-center justify-center shrink-0">
              <Film className="w-4 h-4 text-[#F04B5B]" />
            </div>
            <div className="min-w-0">
              <div className="text-sm font-semibold text-white tracking-tight truncate">
                Creator X Studio — Home &amp; Project Manager
              </div>
              <div className="text-[11px] text-zinc-400 flex items-center gap-2 truncate">
                <span className="flex items-center gap-1">
                  <HardDrive className="w-3.5 h-3.5 text-zinc-500" />
                  Local Studio Database
                </span>
                <span>·</span>
                <span>{activeCount} active</span>
                {archivedCount > 0 && (
                  <>
                    <span>·</span>
                    <span>{archivedCount} archived</span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative hidden md:block w-60">
              <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search projects..."
                className="w-full studio-input rounded-lg pl-9 pr-3 py-1.5 text-xs text-zinc-100"
              />
            </div>

            {onOpenProjectSettings && selectedProject && (
              <button
                type="button"
                onClick={() => handleOpenSettingsForProject(selectedProject.id)}
                className="px-3 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.12] border border-white/[0.1] text-zinc-100 font-medium flex items-center gap-2 cursor-pointer transition-colors"
                title="Open Video Project Settings"
              >
                <Sliders className="w-4 h-4 text-[#F04B5B]" />
                <span className="hidden sm:inline">Project Settings</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="px-3 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.1] text-zinc-200 flex items-center gap-2 cursor-pointer transition-colors"
            >
              <Upload className="w-4 h-4 text-zinc-300" />
              <span className="hidden sm:inline">Import</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".cxstudio,.json"
              onChange={handleImportFile}
              className="hidden"
            />

            <button
              type="button"
              onClick={() => setCreatingNew((v) => !v)}
              className="px-3.5 py-1.5 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] text-white font-semibold flex items-center gap-1.5 cursor-pointer shadow-lg shadow-[#F04B5B]/20 transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>New Project</span>
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close Home"
              className="w-8 h-8 rounded-lg bg-white/[0.05] hover:bg-white/[0.12] border border-white/[0.08] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Main 3-Zone Body */}
        <div className="flex-1 flex min-h-0 overflow-hidden">
          {/* Left Library Sidebar */}
          <aside className="w-52 shrink-0 bg-black/35 border-r border-white/[0.08] p-3.5 hidden lg:flex flex-col gap-4">
            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 px-2 pb-1">
                Workspace Library
              </div>
              <button
                type="button"
                onClick={() => setShowArchived(false)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                  !showArchived
                    ? 'bg-[#F04B5B]/15 text-white font-semibold border border-[#F04B5B]/40'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2">
                  <FolderOpen className="w-4 h-4 text-[#F04B5B]" />
                  Active Projects
                </span>
                <span className="font-mono text-[11px]">{activeCount}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowArchived(true)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs transition-colors cursor-pointer ${
                  showArchived
                    ? 'bg-[#F04B5B]/15 text-white font-semibold border border-[#F04B5B]/40'
                    : 'text-zinc-400 hover:text-white hover:bg-white/[0.06] border border-transparent'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Archive className="w-4 h-4 text-zinc-400" />
                  Archived
                </span>
                <span className="font-mono text-[11px]">{archivedCount}</span>
              </button>
            </div>

            <div className="space-y-1">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500 px-2 pb-1">
                Filter Format
              </div>
              {(['all', '16:9', '9:16', '2.39:1', '1:1'] as AspectFilter[]).map((af) => (
                <button
                  key={af}
                  type="button"
                  onClick={() => setAspectFilter(af)}
                  className={`w-full flex items-center justify-between px-3 py-1.5 rounded-lg text-xs transition-colors cursor-pointer ${
                    aspectFilter === af
                      ? 'bg-white/[0.1] text-white font-medium border border-white/[0.14]'
                      : 'text-zinc-400 hover:text-white hover:bg-white/[0.05] border border-transparent'
                  }`}
                >
                  <span>{af === 'all' ? 'All Formats' : af}</span>
                  <span className="font-mono text-[10px] text-zinc-500">
                    {
                      projects.filter(
                        (p) =>
                          (showArchived ? p.archived : !p.archived) &&
                          (af === 'all' || p.aspectRatio === af)
                      ).length
                    }
                  </span>
                </button>
              ))}
            </div>

            <div className="mt-auto p-3 rounded-lg bg-white/[0.03] border border-white/[0.07] space-y-1.5 text-[11px] text-zinc-400">
              <div className="flex items-center gap-1.5 text-zinc-200 font-medium">
                <Sparkles className="w-3.5 h-3.5 text-[#F04B5B]" />
                Studio Telemetry
              </div>
              <div className="flex justify-between">
                <span>Total Projects</span>
                <span className="font-mono text-zinc-200">{projects.length}</span>
              </div>
              <div className="flex justify-between">
                <span>AI Agent Runs</span>
                <span className="font-mono text-zinc-200">{agentRunLogs.length}</span>
              </div>
            </div>
          </aside>

          {/* Center Projects Stage */}
          <main className="flex-1 min-w-0 flex flex-col bg-white/[0.015] overflow-hidden">
            {/* Quick-Start Video Templates Strip */}
            <div className="px-5 pt-4 pb-3 border-b border-white/[0.06] bg-black/20 shrink-0">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                  Quick-Start Video Templates
                </span>
                <span className="text-[11px] text-zinc-500">
                  Click any format to configure a new timeline
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {ASPECT_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleStartFromTemplate(preset)}
                    className="p-2.5 rounded-lg bg-white/[0.035] hover:bg-white/[0.08] border border-white/[0.08] hover:border-[#F04B5B]/45 text-left transition-all cursor-pointer group"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold text-zinc-100 group-hover:text-white truncate">
                        {preset.label}
                      </span>
                      <Plus className="w-3.5 h-3.5 text-zinc-500 group-hover:text-[#F04B5B] shrink-0" />
                    </div>
                    <div className="text-[10px] text-zinc-400 mt-0.5 truncate">{preset.sub}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Inline New Project Creator */}
            {creatingNew && (
              <form
                onSubmit={handleCreateSubmit}
                className="mx-5 mt-3 p-4 rounded-xl bg-black/55 border border-[#F04B5B]/40 space-y-3 shrink-0"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-white flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#F04B5B]" />
                    Create New Video Project
                  </span>
                  <button
                    type="button"
                    onClick={() => setCreatingNew(false)}
                    className="text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
                  <input
                    autoFocus
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder="Project title (e.g. Cyberpunk Trailer)"
                    className="sm:col-span-5 studio-input rounded-lg px-3 py-2 text-xs text-zinc-100"
                  />
                  <select
                    value={newGenre}
                    onChange={(e) => setNewGenre(e.target.value)}
                    className="sm:col-span-3 studio-input rounded-lg px-2.5 py-2 text-xs text-zinc-100"
                  >
                    <option value="">Genre (Blank / Optional)</option>
                    {GENRE_OPTIONS.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                  <select
                    value={newAspect}
                    onChange={(e) =>
                      setNewAspect(e.target.value as StudioProject['aspectRatio'])
                    }
                    className="sm:col-span-2 studio-input rounded-lg px-2.5 py-2 text-xs text-zinc-100 font-mono"
                  >
                    <option value="16:9">16:9 HD</option>
                    <option value="9:16">9:16 Reels</option>
                    <option value="2.39:1">2.39:1 Scope</option>
                    <option value="1:1">1:1 Square</option>
                  </select>
                  <select
                    value={newFps}
                    onChange={(e) => setNewFps(Number(e.target.value) as 24 | 30 | 60)}
                    className="sm:col-span-2 studio-input rounded-lg px-2.5 py-2 text-xs text-zinc-100 font-mono"
                  >
                    <option value={24}>24 fps</option>
                    <option value={30}>30 fps</option>
                    <option value={60}>60 fps</option>
                  </select>
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreatingNew(false)}
                    className="px-3.5 py-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] text-zinc-300 cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-1.5 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] text-white font-semibold cursor-pointer"
                  >
                    Create &amp; Open
                  </button>
                </div>
              </form>
            )}

            {/* Package Notice */}
            {packageNotice && (
              <div className="mx-5 mt-3 px-3.5 py-2 rounded-lg bg-[#F04B5B]/12 border border-[#F04B5B]/35 text-xs text-zinc-100 flex items-center justify-between gap-2 shrink-0">
                <span className="truncate">{packageNotice}</span>
                <button
                  type="button"
                  onClick={() => setPackageNotice(null)}
                  className="text-zinc-400 hover:text-white cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {/* Toolbar: Filter / Sort / View Mode */}
            <div className="px-5 py-3 flex flex-wrap items-center justify-between gap-3 shrink-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-zinc-200">
                  {showArchived ? 'Archived Projects' : 'Your Projects'}
                </span>
                <span className="px-2 py-0.5 rounded-md bg-white/[0.06] text-zinc-400 font-mono text-[11px]">
                  {filtered.length}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as 'recent' | 'name' | 'scenes')}
                  className="studio-input rounded-lg px-2.5 py-1.5 text-xs text-zinc-200"
                >
                  <option value="recent">Sort: Recently Updated</option>
                  <option value="name">Sort: Name (A–Z)</option>
                  <option value="scenes">Sort: Most Scenes</option>
                </select>

                <div className="flex items-center rounded-lg bg-black/40 border border-white/[0.08] p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    aria-label="Grid View"
                    className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                      viewMode === 'grid'
                        ? 'bg-white/[0.12] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    aria-label="List View"
                    className={`p-1.5 rounded-md cursor-pointer transition-colors ${
                      viewMode === 'list'
                        ? 'bg-white/[0.12] text-white'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    <List className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>

            {/* Projects Grid / List */}
            <div className="flex-1 overflow-y-auto px-5 pb-5">
              {filtered.length === 0 ? (
                <div className="h-56 rounded-xl border border-dashed border-white/[0.12] bg-black/25 flex flex-col items-center justify-center gap-3 text-center p-6">
                  <FolderOpen className="w-8 h-8 text-zinc-500" />
                  <div className="text-sm font-medium text-zinc-200">
                    No matching projects found
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSearch('');
                      setAspectFilter('all');
                      setShowArchived(false);
                    }}
                    className="px-3.5 py-1.5 rounded-lg bg-white/[0.08] hover:bg-white/[0.14] text-zinc-100 cursor-pointer"
                  >
                    Reset Filters
                  </button>
                </div>
              ) : viewMode === 'grid' ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
                  {filtered.map((p) => {
                    const isSelected = selectedProject?.id === p.id;
                    const isActive = activeProject.id === p.id;
                    const thumbScene = p.scenes.find(
                      (s) => s.startFrame.upscaledUrl || s.startFrame.imageUrl
                    );
                    const thumbUrl =
                      thumbScene?.startFrame.upscaledUrl || thumbScene?.startFrame.imageUrl;
                    const totalSec = Math.round(
                      p.scenes.reduce((acc, s) => acc + s.durationSec, 0)
                    );
                    const approvedStages = countApprovedStages(p);

                    return (
                      <div
                        key={p.id}
                        onClick={() => setSelectedId(p.id)}
                        onDoubleClick={() => handleOpenProject(p.id)}
                        className={`rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col bg-black/40 ${
                          isSelected
                            ? 'border-[#F04B5B] ring-1 ring-[#F04B5B]/40'
                            : 'border-white/[0.08] hover:border-white/25'
                        }`}
                      >
                        {/* Thumbnail */}
                        <div className="relative aspect-video bg-zinc-950 overflow-hidden shrink-0">
                          {thumbUrl ? (
                            <img
                              src={thumbUrl}
                              alt={p.title}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-zinc-900 to-black text-zinc-600 gap-1.5">
                              <Film className="w-7 h-7" />
                              <span className="text-[11px] font-mono">{p.aspectRatio}</span>
                            </div>
                          )}
                          <div className="absolute inset-x-0 bottom-0 h-12 bg-gradient-to-t from-black/90 to-transparent" />
                          <div className="absolute top-2 left-2 flex items-center gap-1.5">
                            {isActive && (
                              <span className="px-2 py-0.5 rounded-md bg-[#F04B5B] text-white text-[10px] font-semibold">
                                OPEN
                              </span>
                            )}
                            <span className="px-2 py-0.5 rounded-md bg-black/75 border border-white/10 text-zinc-200 text-[10px] font-mono">
                              {p.aspectRatio} · {p.fps}fps
                            </span>
                          </div>
                          <div className="absolute bottom-2 right-2 px-2 py-0.5 rounded-md bg-black/75 text-zinc-200 text-[10px] font-mono">
                            {totalSec}s · {p.scenes.length} scenes
                          </div>
                        </div>

                        {/* Card Info */}
                        <div className="p-3 flex-1 flex flex-col gap-2">
                          <div className="min-w-0">
                            <div className="text-sm font-semibold text-white truncate">
                              {p.title}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate mt-0.5">
                              {p.genre} · Updated {formatUpdatedAt(p.updatedAt)}
                            </div>
                          </div>

                          {/* Stage progress */}
                          <div className="space-y-1">
                            <div className="flex justify-between text-[10px] text-zinc-400">
                              <span>Pipeline Progress</span>
                              <span className="font-mono text-zinc-300">
                                {approvedStages}/5 approved
                              </span>
                            </div>
                            <div className="h-1.5 rounded-sm bg-white/[0.06] overflow-hidden">
                              <div
                                className="h-full bg-[#F04B5B] transition-all"
                                style={{ width: `${(approvedStages / 5) * 100}%` }}
                              />
                            </div>
                          </div>

                          {/* Card Footer Actions */}
                          <div className="pt-1.5 mt-auto border-t border-white/[0.06] flex items-center justify-between gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenProject(p.id);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-white/[0.07] hover:bg-[#F04B5B] text-zinc-100 hover:text-white font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
                            >
                              <Play className="w-3.5 h-3.5" />
                              Open
                            </button>

                            <div className="flex items-center gap-1">
                              {onOpenProjectSettings && (
                                <button
                                  type="button"
                                  title="Project Settings"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleOpenSettingsForProject(p.id);
                                  }}
                                  className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.14] text-zinc-300 hover:text-white cursor-pointer transition-colors"
                                >
                                  <Sliders className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                title="Duplicate Project"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  duplicateProject(p.id);
                                }}
                                className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.14] text-zinc-300 hover:text-white cursor-pointer transition-colors"
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                title={p.archived ? 'Restore Project' : 'Archive Project'}
                                onClick={(e) => {
                                  e.stopPropagation();
                                  toggleArchiveProject(p.id);
                                }}
                                className="p-1.5 rounded-lg bg-white/[0.05] hover:bg-white/[0.14] text-zinc-300 hover:text-white cursor-pointer transition-colors"
                              >
                                <Archive className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="space-y-2">
                  {filtered.map((p) => {
                    const isSelected = selectedProject?.id === p.id;
                    const isActive = activeProject.id === p.id;
                    const totalSec = Math.round(
                      p.scenes.reduce((acc, s) => acc + s.durationSec, 0)
                    );
                    return (
                      <div
                        key={p.id}
                        onClick={() => setSelectedId(p.id)}
                        onDoubleClick={() => handleOpenProject(p.id)}
                        className={`px-3.5 py-2.5 rounded-xl border flex items-center justify-between gap-3 cursor-pointer transition-colors bg-black/35 ${
                          isSelected
                            ? 'border-[#F04B5B] bg-[#F04B5B]/10'
                            : 'border-white/[0.08] hover:border-white/20'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <Film className="w-4 h-4 text-[#F04B5B] shrink-0" />
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-white truncate flex items-center gap-2">
                              <span className="truncate">{p.title}</span>
                              {isActive && (
                                <span className="px-1.5 py-0.5 rounded bg-[#F04B5B] text-white text-[9px]">
                                  OPEN
                                </span>
                              )}
                            </div>
                            <div className="text-[11px] text-zinc-400 truncate">
                              {p.genre} · {p.aspectRatio} · {p.fps}fps · {p.scenes.length} scenes ·{' '}
                              {totalSec}s
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-1.5 shrink-0">
                          {onOpenProjectSettings && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleOpenSettingsForProject(p.id);
                              }}
                              className="px-2.5 py-1.5 rounded-lg bg-white/[0.06] hover:bg-white/[0.14] text-zinc-200 flex items-center gap-1.5 cursor-pointer"
                            >
                              <Sliders className="w-3.5 h-3.5" />
                              Settings
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenProject(p.id);
                            }}
                            className="px-3 py-1.5 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] text-white font-semibold cursor-pointer"
                          >
                            Open
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </main>

          {/* Right Selected Project Inspector */}
          {selectedProject && (
            <aside className="w-80 shrink-0 bg-black/45 border-l border-white/[0.08] p-4 hidden md:flex flex-col gap-4 overflow-y-auto">
              {/* Preview */}
              <div className="relative aspect-video rounded-xl overflow-hidden bg-zinc-950 border border-white/[0.08] shrink-0">
                {selectedThumbUrl ? (
                  <img
                    src={selectedThumbUrl}
                    alt={selectedProject.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center text-zinc-600 gap-1">
                    <Film className="w-8 h-8" />
                    <span className="text-[11px] font-mono">
                      {selectedProject.timelineResolution || '1920 x 1080 HD'}
                    </span>
                  </div>
                )}
              </div>

              {/* Title + Rename */}
              <div className="space-y-1">
                {editingTitle ? (
                  <div className="flex items-center gap-1.5">
                    <input
                      autoFocus
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCommitRename();
                        if (e.key === 'Escape') setEditingTitle(false);
                      }}
                      className="flex-1 min-w-0 studio-input rounded-lg px-2.5 py-1.5 text-xs text-white"
                    />
                    <button
                      type="button"
                      onClick={handleCommitRename}
                      className="p-1.5 rounded-lg bg-[#F04B5B] text-white cursor-pointer"
                    >
                      <Check className="w-4 h-4" />
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-white truncate">
                      {selectedProject.title}
                    </h3>
                    <button
                      type="button"
                      onClick={() => {
                        setDraftTitle(selectedProject.title);
                        setEditingTitle(true);
                      }}
                      className="p-1.5 rounded-lg hover:bg-white/[0.08] text-zinc-400 hover:text-white cursor-pointer shrink-0"
                      title="Rename Project"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <p className="text-[11px] text-zinc-400 line-clamp-2">
                  {selectedProject.logline || `${selectedProject.genre} video project`}
                </p>
              </div>

              {/* Primary CTAs */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => handleOpenProject(selectedProject.id)}
                  className="py-2 px-3 rounded-lg bg-[#F04B5B] hover:bg-[#e13c4d] text-white font-semibold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <Play className="w-4 h-4" />
                  Open
                </button>
                {onOpenProjectSettings && (
                  <button
                    type="button"
                    onClick={() => handleOpenSettingsForProject(selectedProject.id)}
                    className="py-2 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/[0.12] text-white font-medium flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                  >
                    <Sliders className="w-4 h-4 text-[#F04B5B]" />
                    Settings
                  </button>
                )}
              </div>

              {/* Video Specs Grid */}
              <div className="p-3 rounded-xl bg-white/[0.03] border border-white/[0.07] space-y-2 text-[11px]">
                <div className="text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                  Video Project Settings Summary
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div className="p-2 rounded-lg bg-black/40 border border-white/[0.06]">
                    <div className="text-zinc-500 text-[10px]">Format</div>
                    <div className="text-zinc-100 font-mono font-medium mt-0.5 truncate">
                      {selectedProject.aspectRatio} · {selectedProject.fps}fps
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-black/40 border border-white/[0.06]">
                    <div className="text-zinc-500 text-[10px]">Resolution</div>
                    <div className="text-zinc-100 font-mono font-medium mt-0.5 truncate">
                      {selectedProject.timelineResolution?.split(' ').slice(0, 3).join('') ||
                        '1920x1080'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-black/40 border border-white/[0.06]">
                    <div className="text-zinc-500 text-[10px] flex items-center gap-1">
                      <Clock className="w-3 h-3" /> Duration
                    </div>
                    <div className="text-zinc-100 font-mono font-medium mt-0.5">
                      {selectedTotalSec}s ({selectedProject.scenes.length} sc)
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-black/40 border border-white/[0.06]">
                    <div className="text-zinc-500 text-[10px] flex items-center gap-1">
                      <Palette className="w-3 h-3" /> Color Look
                    </div>
                    <div className="text-zinc-100 font-medium mt-0.5 truncate">
                      {selectedProject.colorGrade?.preset || 'Neutral'}
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-black/40 border border-white/[0.06]">
                    <div className="text-zinc-500 text-[10px] flex items-center gap-1">
                      <Music className="w-3 h-3" /> Audio
                    </div>
                    <div className="text-zinc-100 font-mono font-medium mt-0.5">
                      {selectedProject.audioClips.length} clips
                    </div>
                  </div>
                  <div className="p-2 rounded-lg bg-black/40 border border-white/[0.06]">
                    <div className="text-zinc-500 text-[10px] flex items-center gap-1">
                      <Subtitles className="w-3 h-3" /> Subtitles
                    </div>
                    <div className="text-zinc-100 font-mono font-medium mt-0.5">
                      {selectedProject.subtitles?.length ?? 0} cues
                    </div>
                  </div>
                </div>
                <div className="pt-1 flex items-center justify-between text-zinc-400">
                  <span>Approved Stages</span>
                  <span className="font-mono text-zinc-200">{selectedApprovedCount}/5</span>
                </div>
              </div>

              {/* Export & Maintenance */}
              <div className="space-y-1.5 mt-auto">
                <button
                  type="button"
                  onClick={() => handleExportPackage(selectedProject)}
                  className="w-full py-2 px-3 rounded-lg bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 flex items-center justify-center gap-2 cursor-pointer transition-colors"
                >
                  <Download className="w-4 h-4" />
                  Export .cxstudio Package
                </button>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => exportFullProjectJson(selectedProject)}
                    className="py-1.5 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300 cursor-pointer text-[11px]"
                  >
                    Export JSON
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateProject(selectedProject.id)}
                    className="py-1.5 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300 cursor-pointer text-[11px]"
                  >
                    Duplicate
                  </button>
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => toggleArchiveProject(selectedProject.id)}
                    className="py-1.5 px-2.5 rounded-lg bg-white/[0.04] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-300 cursor-pointer text-[11px]"
                  >
                    {selectedProject.archived ? 'Restore' : 'Archive'}
                  </button>
                  <button
                    type="button"
                    disabled={projects.length <= 1}
                    onClick={() => deleteProject(selectedProject.id)}
                    className="py-1.5 px-2.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 disabled:opacity-40 border border-rose-500/25 text-rose-300 flex items-center justify-center gap-1 cursor-pointer text-[11px]"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    Delete
                  </button>
                </div>
              </div>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
