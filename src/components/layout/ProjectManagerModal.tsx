import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Cloud,
  Copy,
  Database,
  FolderPlus,
  HardDrive,
  Info,
  LayoutGrid,
  List,
  Network,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { exportFullProjectJson } from '../../utils/exporters';
import { ResizeHandle } from '../ui/ResizeHandle';
import type { StudioProject } from '../../types/studio';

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
    createProject,
    switchProject,
    duplicateProject,
    deleteProject,
    importProjectJson,
  } = useStudioStore();

  const [libraryTab, setLibraryTab] = useState<'local' | 'network' | 'cloud'>('local');
  const [sidebarWidth, setSidebarWidth] = useState(240);
  const [selectedId, setSelectedId] = useState<string>(activeProject.id);

  useEffect(() => {
    setSelectedId(activeProject.id);
  }, [activeProject.id]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [cardScale, setCardScale] = useState<number>(4); // columns: 3, 4, 5
  const [search, setSearch] = useState('');
  const [creatingNew, setCreatingNew] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newAspect, setNewAspect] = useState<StudioProject['aspectRatio']>('16:9');
  const [newGenre, setNewGenre] = useState('Cinematic Film');
  const fileRef = useRef<HTMLInputElement>(null);

  if (!open) return null;

  const selectedProject =
    projects.find((p) => p.id === selectedId) ?? activeProject ?? projects[0];

  const filtered = projects.filter((p) =>
    `${p.title} ${p.genre} ${p.logline}`.toLowerCase().includes(search.toLowerCase())
  );

  const handleOpenProject = (id: string) => {
    switchProject(id);
    onClose();
  };

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const created = createProject({
      title: newTitle.trim() || `New Project ${projects.length + 1}`,
      genre: newGenre,
      aspectRatio: newAspect,
      fps: newAspect === '9:16' ? 30 : 24,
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
      const parsed = JSON.parse(await file.text()) as StudioProject;
      if (parsed?.title && Array.isArray(parsed?.scenes)) {
        importProjectJson(parsed);
        setSelectedId(parsed.id);
      }
    } catch {
      // ignore invalid json
    } finally {
      e.target.value = '';
    }
  };

  const gridColsClass =
    cardScale <= 3
      ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3'
      : cardScale === 4
        ? 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
        : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5';

  return (
    <div className="fixed inset-0 z-50 bg-[#141518] text-zinc-100 flex flex-col select-none">
      {/* TOP BAR (Exact Resolve 21 Project Manager Chrome) */}
      <header className="h-11 bg-[#18191d] border-b border-[#272932] px-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-4 h-full">
          <button
            onClick={onClose}
            className="p-1 text-zinc-400 hover:text-white cursor-pointer"
            title="Close Project Manager"
          >
            <X className="w-4 h-4" />
          </button>

          <div className="flex items-center gap-1 h-full text-xs">
            {(
              [
                { id: 'local', label: 'Local', icon: HardDrive },
                { id: 'network', label: 'Network', icon: Network },
                { id: 'cloud', label: 'Cloud', icon: Cloud },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setLibraryTab(id)}
                className={`relative h-full px-3 flex items-center gap-1.5 transition-colors cursor-pointer ${
                  libraryTab === id
                    ? 'text-zinc-100 font-medium'
                    : 'text-zinc-500 hover:text-zinc-300'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{label}</span>
                {libraryTab === id && (
                  <span className="absolute bottom-0 left-2 right-2 h-[2px] bg-[#e5484d]" />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Center Brand */}
        <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
          <span className="relative flex items-center justify-center w-4 h-4">
            <span className="w-2 h-2 rounded-full bg-rose-500 absolute top-0 left-1" />
            <span className="w-2 h-2 rounded-full bg-emerald-400 absolute bottom-0 left-0" />
            <span className="w-2 h-2 rounded-full bg-cyan-400 absolute bottom-0 right-0" />
          </span>
          <span>Creator X Studio</span>
        </div>

        <div className="w-28" />
      </header>

      {/* BODY: Left Project Libraries Sidebar | Right Projects Grid */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT SIDEBAR: Resizable Project Libraries */}
        <aside
          style={{ width: `${sidebarWidth}px` }}
          className="shrink-0 bg-[#15161a] flex flex-col justify-between p-3 min-w-[180px]"
        >
          <div className="space-y-3">
            <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-300 pb-2 border-b border-[#24262f]">
              <span>Project Libraries</span>
              <Database className="w-3.5 h-3.5 text-zinc-500" />
            </div>

            <div className="space-y-1.5">
              <div className="text-[10px] text-zinc-400 font-medium px-1 capitalize">
                {libraryTab}
              </div>
              <div className="w-full px-3 py-2.5 rounded border border-[#e5484d] bg-[#1e1f26] flex items-center justify-between text-xs text-zinc-100">
                <span className="font-medium">
                  {libraryTab === 'local'
                    ? 'Local Database'
                    : libraryTab === 'network'
                      ? 'Studio LAN Server'
                      : 'Creator X Cloud'}
                </span>
                <Info className="w-3.5 h-3.5 text-zinc-400" />
              </div>
              <div className="px-1 text-[10px] text-zinc-500">
                {projects.length} project{projects.length === 1 ? '' : 's'} stored locally
              </div>
            </div>
          </div>

          <button
            onClick={() => setCreatingNew(true)}
            className="w-full btn-studio btn-secondary btn-pill py-1.5 text-[11px]"
          >
            Add Project Library
          </button>
        </aside>

        <ResizeHandle
          direction="horizontal"
          onDelta={(dx) => setSidebarWidth((w) => Math.max(180, Math.min(380, w + dx)))}
          onReset={() => setSidebarWidth(240)}
        />

        {/* RIGHT MAIN AREA: Projects */}
        <section className="flex-1 flex flex-col min-w-0 bg-[#18191e]">
          {/* Projects Sub-Header Toolbar */}
          <div className="h-10 border-b border-[#262831] px-4 flex items-center justify-between gap-3 shrink-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-zinc-200">
              <span>Projects</span>
              <span className="text-[10px] font-normal text-zinc-500">
                (Double-click any project to open)
              </span>
            </div>

            <div className="flex items-center gap-3 text-zinc-400">
              <button
                onClick={() => setCreatingNew(true)}
                className="p-1 hover:text-white cursor-pointer"
                title="New Project"
              >
                <FolderPlus className="w-4 h-4" />
              </button>

              <input
                type="range"
                min={3}
                max={5}
                value={cardScale}
                onChange={(e) => setCardScale(Number(e.target.value))}
                className="w-20 accent-zinc-300 hidden sm:block"
                title="Thumbnail Size"
              />

              <div className="flex items-center gap-1">
                <button
                  onClick={() => setViewMode('grid')}
                  className={`p-1 rounded cursor-pointer ${
                    viewMode === 'grid' ? 'text-white bg-[#292c36]' : 'hover:text-zinc-200'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                </button>
                <button
                  onClick={() => setViewMode('list')}
                  className={`p-1 rounded cursor-pointer ${
                    viewMode === 'list' ? 'text-white bg-[#292c36]' : 'hover:text-zinc-200'
                  }`}
                >
                  <List className="w-3.5 h-3.5" />
                </button>
              </div>

              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search..."
                  className="bg-[#111216] border border-[#2c2f3a] rounded-full pl-7 pr-3 py-1 text-[11px] text-zinc-200 focus:outline-none focus:border-[#e5484d] w-36 sm:w-44"
                />
              </div>
            </div>
          </div>

          {/* Inline New Project Creation Bar */}
          {creatingNew && (
            <form
              onSubmit={handleCreateSubmit}
              className="px-5 py-3 bg-[#1e2028] border-b border-[#323644] flex flex-wrap items-center gap-2.5 text-xs"
            >
              <span className="font-semibold text-zinc-200">Create New Project:</span>
              <input
                autoFocus
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder={`New Project ${projects.length + 1}`}
                className="studio-input rounded px-2.5 py-1 text-zinc-100 w-56"
              />
              <input
                value={newGenre}
                onChange={(e) => setNewGenre(e.target.value)}
                placeholder="Genre / Style"
                className="studio-input rounded px-2.5 py-1 text-zinc-100 w-36"
              />
              <select
                value={newAspect}
                onChange={(e) => setNewAspect(e.target.value as StudioProject['aspectRatio'])}
                className="studio-input rounded px-2 py-1 text-zinc-100"
              >
                <option value="16:9">16:9 YouTube</option>
                <option value="9:16">9:16 Reels / Short</option>
                <option value="2.39:1">2.39:1 Cinema</option>
                <option value="1:1">1:1 Square</option>
              </select>
              <button
                type="submit"
                className="px-4 py-1 rounded-full bg-[#e5484d] text-white font-semibold hover:brightness-110 cursor-pointer"
              >
                Create & Open
              </button>
              <button
                type="button"
                onClick={() => setCreatingNew(false)}
                className="px-3 py-1 rounded-full border border-[#3a3e4d] text-zinc-400 hover:text-white cursor-pointer"
              >
                Cancel
              </button>
            </form>
          )}

          {/* Projects Grid or List */}
          <div className="flex-1 overflow-y-auto p-5">
            {viewMode === 'grid' ? (
              <div className={`grid ${gridColsClass} gap-5`}>
                {filtered.map((proj) => {
                  const isSelected = selectedProject?.id === proj.id;
                  const isCurrentOpen = activeProject.id === proj.id;
                  const thumb = proj.scenes.find((s) => s.startFrame.imageUrl)?.startFrame
                    .imageUrl;

                  return (
                    <div
                      key={proj.id}
                      onClick={() => setSelectedId(proj.id)}
                      onDoubleClick={() => handleOpenProject(proj.id)}
                      className="group flex flex-col items-center cursor-pointer"
                    >
                      {/* 16:9 Resolve Project Thumbnail Card */}
                      <div
                        className={`w-full aspect-video rounded-xs relative overflow-hidden transition-all ${
                          isSelected
                            ? 'border-2 border-[#e5484d] shadow-[0_0_20px_rgba(229,72,77,0.18)]'
                            : 'border border-[#2e313c] hover:border-zinc-500'
                        } bg-[#2a2c32]`}
                      >
                        {thumb ? (
                          <img
                            src={thumb}
                            alt={proj.title}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          /* Iconic Resolve 3-Circle Placeholder Emblem */
                          <div className="w-full h-full flex items-center justify-center">
                            <div className="relative w-12 h-12 opacity-35">
                              <span className="w-5 h-5 rounded-full bg-zinc-400 absolute top-0 left-3.5" />
                              <span className="w-5 h-5 rounded-full bg-zinc-400 absolute bottom-0.5 left-0.5" />
                              <span className="w-5 h-5 rounded-full bg-zinc-400 absolute bottom-0.5 right-0.5" />
                            </div>
                          </div>
                        )}

                        {/* Iconic Red Corner Checkmark Triangle on Active/Selected Project */}
                        {isSelected && (
                          <div
                            className="absolute top-0 left-0 w-7 h-7 bg-[#e5484d] flex items-start justify-start p-0.5"
                            style={{ clipPath: 'polygon(0 0, 100% 0, 0 100%)' }}
                          >
                            <Check className="w-3 h-3 text-zinc-950 stroke-[3]" />
                          </div>
                        )}

                        {/* Subtle Hover Actions */}
                        <div className="absolute top-1.5 right-1.5 opacity-0 group-hover:opacity-100 transition-opacity flex gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              duplicateProject(proj.id);
                            }}
                            className="p-1 rounded bg-black/75 text-zinc-200 hover:text-cyan-300 cursor-pointer"
                            title="Duplicate Project"
                          >
                            <Copy className="w-3 h-3" />
                          </button>
                          {projects.length > 1 && (
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                deleteProject(proj.id);
                              }}
                              className="p-1 rounded bg-black/75 text-zinc-200 hover:text-rose-400 cursor-pointer"
                              title="Delete Project"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>

                        {/* Bottom Metadata Badge */}
                        <div className="absolute bottom-1.5 right-1.5 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-mono text-zinc-300">
                          {proj.scenes.length}s • {proj.aspectRatio}
                        </div>
                      </div>

                      {/* Project Name Below Card */}
                      <div
                        className={`mt-2 text-xs text-center truncate w-full px-1 ${
                          isSelected ? 'text-[#e5484d] font-semibold' : 'text-zinc-300'
                        }`}
                      >
                        {proj.title}
                        {isCurrentOpen && !isSelected && (
                          <span className="text-[10px] text-zinc-500 ml-1">(Open)</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-1.5">
                {filtered.map((proj) => {
                  const isSelected = selectedProject?.id === proj.id;
                  return (
                    <div
                      key={proj.id}
                      onClick={() => setSelectedId(proj.id)}
                      onDoubleClick={() => handleOpenProject(proj.id)}
                      className={`px-3 py-2 rounded border flex items-center justify-between text-xs cursor-pointer ${
                        isSelected
                          ? 'bg-[#252730] border-[#e5484d] text-white'
                          : 'bg-[#141519] border-[#282b35] text-zinc-300 hover:border-zinc-500'
                      }`}
                    >
                      <div>
                        <span className="font-semibold">{proj.title}</span>
                        <span className="text-zinc-500 ml-3 text-[11px]">{proj.genre}</span>
                      </div>
                      <div className="flex items-center gap-3 text-[11px] font-mono text-zinc-400">
                        <span>{proj.scenes.length} scenes</span>
                        <span>{proj.aspectRatio}</span>
                        <span>{proj.fps}fps</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* BOTTOM ACTION BAR (Machined Resolve 21 Pill Buttons) */}
          <footer className="h-12 bg-[#16171b] border-t border-[#262831] px-4 flex flex-wrap items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2">
              <button
                onClick={() => selectedProject && exportFullProjectJson(selectedProject)}
                className="btn-studio btn-secondary btn-pill px-5 py-1.5 text-xs"
              >
                Export
              </button>
              <input
                ref={fileRef}
                type="file"
                accept=".json"
                onChange={handleImportFile}
                className="hidden"
              />
              <button
                onClick={() => fileRef.current?.click()}
                className="btn-studio btn-secondary btn-pill px-5 py-1.5 text-xs"
              >
                Import
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                onClick={() => setCreatingNew(true)}
                className="btn-studio btn-secondary btn-pill px-5 py-1.5 text-xs"
              >
                New Project
              </button>
              <button
                onClick={() => selectedProject && handleOpenProject(selectedProject.id)}
                className="btn-studio btn-primary btn-pill px-6 py-1.5 text-xs"
              >
                Open
              </button>
              <button
                onClick={onClose}
                className="btn-studio btn-secondary btn-pill px-5 py-1.5 text-xs"
              >
                Close
              </button>
            </div>
          </footer>
        </section>
      </div>
    </div>
  );
}
