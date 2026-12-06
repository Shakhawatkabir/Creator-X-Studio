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
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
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
import type { StudioProject } from '../../types/studio';

type AspectFilter = 'all' | StudioProject['aspectRatio'];

const ASPECT_PRESETS: { id: StudioProject['aspectRatio']; label: string; sub: string; fps: 24 | 30 | 60 }[] = [
  { id: '16:9', label: '16:9 Widescreen', sub: 'YouTube / Film', fps: 24 },
  { id: '9:16', label: '9:16 Vertical', sub: 'Reels / Shorts', fps: 30 },
  { id: '2.39:1', label: '2.39:1 Cinema', sub: 'Anamorphic Scope', fps: 24 },
  { id: '1:1', label: '1:1 Square', sub: 'Social Feed', fps: 30 },
];

export function ProjectManagerModal({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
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
  const [newGenre, setNewGenre] = useState('Cinematic Film');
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

  const handleOpenProject = (id: string) => {
    switchProject(id);
    onClose();
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createProject({
      title: newTitle.trim() || `Untitled Project ${projects.length + 1}`,
      genre: newGenre.trim() || 'Cinematic Film',
      aspectRatio: newAspect,
      fps: newFps,
    });
    setSelectedId(created.id);
    setNewTitle('');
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
      setTimeout(() => setPackageNotice(null), 4000);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-[#0d0e12] text-zinc-100 flex flex-col select-none">
      {/* SLEEK LOCAL-ONLY STUDIO HEADER */}
      <header className="h-14 bg-[#13141a] border-b border-[#252834] px-5 flex items-center justify-between gap-4 shrink-0">
        {/* Brand + Local Badge */}
        <div className="flex items-center gap-3 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-gradient-to-br from-[#232634] to-[#14161e] border border-[#323648] flex items-center justify-center shadow-inner">
            <span className="relative flex items-center justify-center w-4 h-4">
              <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-0 left-1 shadow-[0_0_8px_#f43f5e]" />
              <span className="w-2 h-2 rounded-full bg-emerald-400 absolute bottom-0 left-0 shadow-[0_0_8px_#34d399]" />
              <span className="w-2 h-2 rounded-full bg-cyan-400 absolute bottom-0 right-0 shadow-[0_0_8px_#22d3ee]" />
            </span>
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold tracking-tight text-white">Creator X Studio</span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/30 text-[9px] font-mono text-emerald-300">
                <HardDrive className="w-2.5 h-2.5" /> LOCAL STUDIO
              </span>
            </div>
            <div className="text-[10px] text-zinc-500">
              {projects.length} local project{projects.length === 1 ? '' : 's'} saved on this device
            </div>
          </div>
        </div>

        {/* Center Search Input */}
        <div className="relative flex-1 max-w-md hidden md:block">
          <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by title, genre or aspect ratio..."
            className="w-full bg-[#0b0c10] border border-[#2a2e3d] focus:border-[#e5484d] rounded-full pl-9 pr-8 py-1.5 text-xs text-zinc-100 placeholder:text-zinc-500 focus:outline-none transition-colors"
          />
          {search && (
            <button
              onClick={() => setSearch('')}
              className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Right Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <input
            ref={fileRef}
            type="file"
            accept=".cxstudio,.zip,.json,.cxproj.json"
            onChange={handleImportFile}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="btn-studio btn-secondary btn-pill px-3.5 py-1.5 text-xs"
            title="Import .cxstudio Package or .cxproj.json Backup"
          >
            <Upload className="w-3.5 h-3.5 text-cyan-400" />
            <span className="hidden sm:inline">Import .cxstudio</span>
          </button>

          <button
            onClick={() => setCreatingNew((v) => !v)}
            className="btn-studio btn-primary btn-pill px-4 py-1.5 text-xs shadow-lg shadow-rose-950/40"
          >
            <Plus className="w-3.5 h-3.5" />
            New Project
          </button>

          <button
            onClick={onClose}
            className="p-2 rounded-full bg-[#1b1d25] hover:bg-[#2a2e3b] border border-[#2d3140] text-zinc-400 hover:text-white transition-colors cursor-pointer"
            title="Close Project Hub (Esc)"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* BODY: Main Projects Stage + Right Project Inspector */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* MAIN PROJECTS STAGE */}
        <main className="flex-1 flex flex-col min-w-0 overflow-hidden bg-gradient-to-b from-[#111218] to-[#0d0e12]">
          {/* Filter Pills + Sort + Grid/List Toolbar */}
          <div className="px-5 py-3 border-b border-[#20232e] flex flex-wrap items-center justify-between gap-3 shrink-0">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ['all', 'All Projects'],
                  ['16:9', '16:9 Widescreen'],
                  ['9:16', '9:16 Reels'],
                  ['2.39:1', '2.39:1 Cinema'],
                  ['1:1', '1:1 Square'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  onClick={() => setAspectFilter(id)}
                  className={`px-3 py-1 rounded-full text-[11px] font-medium transition-all cursor-pointer border ${
                    aspectFilter === id
                      ? 'bg-[#e5484d]/15 border-[#e5484d] text-rose-200'
                      : 'bg-[#15171f] border-[#272b38] text-zinc-400 hover:text-zinc-200 hover:border-zinc-500'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <button
                onClick={() => setShowArchived((v) => !v)}
                className={`px-2.5 py-1 rounded-md border text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                  showArchived
                    ? 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                    : 'bg-[#15171f] border-[#282c3a] text-zinc-400 hover:text-zinc-200'
                }`}
              >
                <Archive className="w-3 h-3" />
                <span>{showArchived ? 'Archived' : 'Active'}</span>
              </button>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
                className="bg-[#15171f] border border-[#282c3a] rounded-md px-2.5 py-1 text-[11px] text-zinc-300 focus:outline-none cursor-pointer"
              >
                <option value="recent">Sort: Recently Updated</option>
                <option value="name">Sort: Name (A–Z)</option>
                <option value="scenes">Sort: Most Scenes</option>
              </select>

              <div className="flex items-center bg-[#15171f] border border-[#282c3a] rounded-md p-0.5">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1.5 rounded-xs cursor-pointer ${
                    viewMode === 'grid' ? 'bg-[#2a2e3d] text-white' : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                  title="Grid View"
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-1.5 rounded-xs cursor-pointer ${
                    viewMode === 'list' ? 'bg-[#2a2e3d] text-white' : 'text-zinc-500 hover:text-zinc-200'
                  }`}
                  title="List View"
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          </div>

          {/* Inline Modern New Project Creator Panel */}
          {creatingNew && (
            <form
              onSubmit={handleCreateSubmit}
              className="mx-5 mt-4 p-4 rounded-xl bg-[#161822] border border-[#e5484d]/50 shadow-2xl space-y-3 shrink-0"
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-xs font-semibold text-white">
                  <Sparkles className="w-4 h-4 text-[#e5484d]" />
                  <span>Create New Local Project</span>
                </div>
                <button
                  type="button"
                  onClick={() => setCreatingNew(false)}
                  className="text-zinc-500 hover:text-white cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-12 gap-3 text-xs">
                <label className="md:col-span-5 space-y-1">
                  <span className="text-[10px] text-zinc-400">Project Title</span>
                  <input
                    autoFocus
                    value={newTitle}
                    onChange={(e) => setNewTitle(e.target.value)}
                    placeholder={`Untitled Project ${projects.length + 1}`}
                    className="w-full studio-input rounded-lg px-3 py-2 text-zinc-100"
                  />
                </label>
                <label className="md:col-span-4 space-y-1">
                  <span className="text-[10px] text-zinc-400">Genre / Creative Style</span>
                  <input
                    value={newGenre}
                    onChange={(e) => setNewGenre(e.target.value)}
                    placeholder="Sci-Fi Thriller, Ad Reel, Documentary..."
                    className="w-full studio-input rounded-lg px-3 py-2 text-zinc-100"
                  />
                </label>
                <label className="md:col-span-3 space-y-1">
                  <span className="text-[10px] text-zinc-400">Frame Rate</span>
                  <select
                    value={newFps}
                    onChange={(e) => setNewFps(Number(e.target.value) as 24 | 30 | 60)}
                    className="w-full studio-input rounded-lg px-3 py-2 text-zinc-100"
                  >
                    <option value={24}>24 fps (Cinema)</option>
                    <option value={30}>30 fps (Web / Social)</option>
                    <option value={60}>60 fps (High Motion)</option>
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {ASPECT_PRESETS.map((ap) => (
                  <button
                    key={ap.id}
                    type="button"
                    onClick={() => {
                      setNewAspect(ap.id);
                      setNewFps(ap.fps);
                    }}
                    className={`p-2.5 rounded-lg border text-left transition-all cursor-pointer ${
                      newAspect === ap.id
                        ? 'bg-[#e5484d]/15 border-[#e5484d] text-white'
                        : 'bg-[#101118] border-[#262a38] text-zinc-400 hover:border-zinc-500'
                    }`}
                  >
                    <div className="text-[11px] font-semibold">{ap.label}</div>
                    <div className="text-[9px] text-zinc-500 mt-0.5">{ap.sub}</div>
                  </button>
                ))}
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setCreatingNew(false)}
                  className="btn-studio btn-secondary btn-pill px-4 py-1.5 text-xs"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="btn-studio btn-primary btn-pill px-5 py-1.5 text-xs"
                >
                  Create & Open Studio
                </button>
              </div>
            </form>
          )}

          {/* Projects Grid or List */}
          <div className="flex-1 overflow-y-auto p-5">
            {viewMode === 'grid' ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
                {/* Quick Create Project Tile */}
                <button
                  onClick={() => setCreatingNew(true)}
                  className="group rounded-xl border-2 border-dashed border-[#2b2f3e] hover:border-[#e5484d] bg-[#13151d]/60 hover:bg-[#191b26] transition-all p-5 flex flex-col items-center justify-center gap-2.5 min-h-[210px] cursor-pointer"
                >
                  <div className="w-11 h-11 rounded-full bg-[#1e212d] group-hover:bg-[#e5484d] text-zinc-300 group-hover:text-white flex items-center justify-center transition-colors shadow-lg">
                    <Plus className="w-5 h-5" />
                  </div>
                  <div className="text-xs font-semibold text-zinc-200 group-hover:text-white">
                    New Project
                  </div>
                  <div className="text-[10px] text-zinc-500 text-center max-w-[180px]">
                    Start a fresh 16:9 film, 9:16 reel, or 2.39:1 cinema project
                  </div>
                </button>

                {filtered.map((proj) => {
                  const isSelected = selectedProject?.id === proj.id;
                  const isCurrentOpen = activeProject.id === proj.id;
                  const thumbScene = proj.scenes.find(
                    (s) => s.startFrame.upscaledUrl || s.startFrame.imageUrl
                  );
                  const thumb = thumbScene?.startFrame.upscaledUrl || thumbScene?.startFrame.imageUrl;
                  const durSec = Math.round(proj.scenes.reduce((a, s) => a + s.durationSec, 0));

                  return (
                    <div
                      key={proj.id}
                      onClick={() => setSelectedId(proj.id)}
                      onDoubleClick={() => handleOpenProject(proj.id)}
                      className={`group rounded-xl overflow-hidden border transition-all cursor-pointer flex flex-col bg-[#151720] ${
                        isSelected
                          ? 'border-[#e5484d] ring-1 ring-[#e5484d]/50 shadow-[0_12px_32px_rgba(229,72,77,0.16)]'
                          : 'border-[#252936] hover:border-zinc-500/80 hover:-translate-y-0.5'
                      }`}
                    >
                      {/* 16:9 Cinema Poster */}
                      <div className="w-full aspect-video relative overflow-hidden bg-gradient-to-br from-[#1b2030] via-[#13151e] to-[#0c0d12]">
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={proj.title}
                            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center gap-2 p-4">
                            <Film className="w-8 h-8 text-zinc-600/80" />
                            <span className="text-[10px] font-mono uppercase tracking-widest text-zinc-500">
                              {proj.genre}
                            </span>
                          </div>
                        )}
                        <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-black/25 pointer-events-none" />

                        {/* Top-left Status Badge */}
                        <div className="absolute top-2 left-2 flex items-center gap-1.5">
                          {isCurrentOpen && (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-500/90 text-zinc-950 font-bold text-[9px]">
                              <Check className="w-2.5 h-2.5 stroke-[3]" /> ACTIVE
                            </span>
                          )}
                        </div>

                        {/* Hover Quick Actions */}
                        <div className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 transition-opacity flex items-center gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              duplicateProject(proj.id);
                            }}
                            className="p-1.5 rounded-md bg-black/75 border border-white/10 text-zinc-200 hover:text-cyan-300 cursor-pointer"
                            title="Duplicate Project"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              exportFullProjectJson(proj);
                            }}
                            className="p-1.5 rounded-md bg-black/75 border border-white/10 text-zinc-200 hover:text-emerald-300 cursor-pointer"
                            title="Export Backup (.json)"
                          >
                            <Download className="w-3 h-3" />
                          </button>
                          {projects.length > 1 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteProject(proj.id);
                              }}
                              className="p-1.5 rounded-md bg-black/75 border border-white/10 text-zinc-200 hover:text-rose-400 cursor-pointer"
                              title="Delete Project"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Bottom Specs Badges */}
                        <div className="absolute bottom-2 left-2.5 right-2.5 flex items-center justify-between text-[9px] font-mono text-zinc-200">
                          <span className="px-1.5 py-0.5 rounded bg-black/70 border border-white/10">
                            {proj.aspectRatio} • {proj.fps}p
                          </span>
                          <span className="px-1.5 py-0.5 rounded bg-black/70 border border-white/10">
                            {proj.scenes.length} scenes • {durSec}s
                          </span>
                        </div>
                      </div>

                      {/* Card Footer */}
                      <div className="p-3 flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div
                            className={`text-xs font-semibold truncate ${
                              isSelected ? 'text-white' : 'text-zinc-200'
                            }`}
                          >
                            {proj.title}
                          </div>
                          <div className="text-[10px] text-zinc-500 truncate mt-0.5">
                            {proj.genre}
                          </div>
                        </div>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenProject(proj.id);
                          }}
                          className="shrink-0 px-2.5 py-1 rounded-full bg-[#222533] group-hover:bg-[#e5484d] text-[10px] font-semibold text-zinc-200 group-hover:text-white transition-colors cursor-pointer"
                        >
                          Open
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-2">
                {filtered.map((proj) => {
                  const isSelected = selectedProject?.id === proj.id;
                  const isCurrentOpen = activeProject.id === proj.id;
                  const durSec = Math.round(proj.scenes.reduce((a, s) => a + s.durationSec, 0));
                  return (
                    <div
                      key={proj.id}
                      onClick={() => setSelectedId(proj.id)}
                      onDoubleClick={() => handleOpenProject(proj.id)}
                      className={`px-4 py-2.5 rounded-lg border flex items-center justify-between gap-4 text-xs cursor-pointer transition-colors ${
                        isSelected
                          ? 'bg-[#1c1f2b] border-[#e5484d] text-white'
                          : 'bg-[#14161e] border-[#252836] text-zinc-300 hover:border-zinc-500'
                      }`}
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <Film className="w-4 h-4 text-zinc-500 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold truncate flex items-center gap-2">
                            <span>{proj.title}</span>
                            {isCurrentOpen && (
                              <span className="px-1.5 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[9px] font-mono">
                                ACTIVE
                              </span>
                            )}
                          </div>
                          <div className="text-[10px] text-zinc-500 truncate">{proj.genre}</div>
                        </div>
                      </div>
                      <div className="flex items-center gap-4 text-[11px] font-mono text-zinc-400 shrink-0">
                        <span>{proj.scenes.length} scenes</span>
                        <span>{durSec}s</span>
                        <span>{proj.aspectRatio} • {proj.fps}p</span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenProject(proj.id);
                          }}
                          className="btn-studio btn-primary btn-pill px-3 py-1 text-[10px]"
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

        {/* RIGHT: SELECTED PROJECT INSPECTOR DRAWER */}
        {selectedProject && (
          <aside className="w-76 shrink-0 hidden lg:flex flex-col bg-[#13141a] border-l border-[#242733] p-4 justify-between overflow-y-auto">
            <div className="space-y-4">
              <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-500">
                Selected Project
              </div>

              {/* Preview Poster */}
              <div className="w-full aspect-video rounded-lg overflow-hidden border border-[#2a2e3d] bg-[#0b0c10] relative flex items-center justify-center">
                {selectedThumbUrl ? (
                  <img
                    src={selectedThumbUrl}
                    alt={selectedProject.title}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <Film className="w-8 h-8 text-zinc-700" />
                )}
              </div>

              <div className="space-y-1">
                {editingTitle ? (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      renameProject(selectedProject.id, draftTitle);
                      setEditingTitle(false);
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      autoFocus
                      value={draftTitle}
                      onChange={(e) => setDraftTitle(e.target.value)}
                      className="flex-1 studio-input rounded px-2 py-1 text-xs text-white"
                    />
                    <button type="submit" className="px-2 py-1 rounded bg-emerald-500 text-black text-[10px] font-semibold">
                      Save
                    </button>
                  </form>
                ) : (
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-white leading-snug truncate">
                      {selectedProject.title}
                    </h3>
                    <button
                      onClick={() => {
                        setDraftTitle(selectedProject.title);
                        setEditingTitle(true);
                      }}
                      title="Rename Project"
                      className="p-1 rounded text-zinc-400 hover:text-white cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
                <div className="text-[11px] text-cyan-300 font-medium">{selectedProject.genre}</div>
                {packageNotice && (
                  <div className="p-2 rounded bg-sky-500/15 border border-sky-500/30 text-[10px] text-sky-200">
                    {packageNotice}
                  </div>
                )}
                {selectedProject.logline && (
                  <p className="text-[11px] text-zinc-400 leading-relaxed pt-1 line-clamp-3">
                    {selectedProject.logline}
                  </p>
                )}
              </div>

              {/* 2x2 Project Telemetry Cards */}
              <div className="grid grid-cols-2 gap-2 text-[10px]">
                <div className="p-2.5 rounded-lg bg-[#0f1016] border border-[#242734]">
                  <div className="text-zinc-500 flex items-center gap-1"><Film className="w-3 h-3" /> Scenes</div>
                  <div className="font-mono font-bold text-zinc-100 text-xs mt-0.5">{selectedProject.scenes.length}</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0f1016] border border-[#242734]">
                  <div className="text-zinc-500 flex items-center gap-1"><Clock className="w-3 h-3" /> Duration</div>
                  <div className="font-mono font-bold text-zinc-100 text-xs mt-0.5">{selectedTotalSec}s</div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0f1016] border border-[#242734]">
                  <div className="text-zinc-500 flex items-center gap-1"><FolderOpen className="w-3 h-3" /> Format</div>
                  <div className="font-mono font-bold text-zinc-100 text-xs mt-0.5">
                    {selectedProject.aspectRatio} • {selectedProject.fps}p
                  </div>
                </div>
                <div className="p-2.5 rounded-lg bg-[#0f1016] border border-[#242734]">
                  <div className="text-zinc-500 flex items-center gap-1"><Music className="w-3 h-3" /> Audio</div>
                  <div className="font-mono font-bold text-zinc-100 text-xs mt-0.5">
                    {selectedProject.audioClips.length} tracks
                  </div>
                </div>
              </div>
            </div>

            {/* Action Buttons */}
            <div className="space-y-2 pt-4 border-t border-[#242733]">
              <button
                onClick={() => handleOpenProject(selectedProject.id)}
                className="w-full btn-studio btn-primary btn-pill py-2 text-xs shadow-lg shadow-rose-950/40"
              >
                <Play className="w-3.5 h-3.5 fill-current" /> Open Project
              </button>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => duplicateProject(selectedProject.id)}
                  className="btn-studio btn-secondary py-1.5 text-[11px]"
                >
                  <Copy className="w-3 h-3" /> Duplicate
                </button>
                <button
                  onClick={() => toggleArchiveProject(selectedProject.id)}
                  className="btn-studio btn-secondary py-1.5 text-[11px]"
                >
                  <Archive className="w-3 h-3" /> {selectedProject.archived ? 'Restore' : 'Archive'}
                </button>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={async () => {
                    const res = await exportNativeCxStudioPackage(selectedProject, agentRunLogs);
                    setPackageNotice(`Exported ${res.filename} (${res.mediaCount} binary files).`);
                    setTimeout(() => setPackageNotice(null), 4000);
                  }}
                  className="btn-studio btn-secondary py-1.5 text-[11px] text-emerald-300"
                >
                  <Download className="w-3 h-3" /> .cxstudio
                </button>
                <button
                  onClick={() => exportFullProjectJson(selectedProject)}
                  className="btn-studio btn-secondary py-1.5 text-[11px]"
                >
                  <Download className="w-3 h-3" /> Export JSON
                </button>
              </div>
              {projects.length > 1 && (
                <button
                  onClick={() => deleteProject(selectedProject.id)}
                  className="w-full btn-studio btn-ghost py-1.5 text-[11px] hover:!text-rose-400"
                >
                  <Trash2 className="w-3 h-3" /> Delete Project
                </button>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
