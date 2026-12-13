import { useEffect, useState } from 'react';
import {
  Check,
  Edit3,
  FileText,
  GitCompare,
  History,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { StoryVersionItem } from '../../types/studio';

const PROJECT_TYPES = [
  'Short Film',
  'Feature Movie',
  'Sci-Fi Noir',
  'Commercial Ad',
  'Documentary',
  'Music Video',
  'Social Reel / Shorts',
  '3D Animation',
];

export function NewConceptModal({
  open,
  onClose,
  onNotify,
}: {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const { project, addIdeaBoardItem, saveStoryVersion, updateProjectMeta } = useStudioStore();
  const [name, setName] = useState('');
  const [projectType, setProjectType] = useState('Short Film');
  const [description, setDescription] = useState('');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleCreate = () => {
    const cleanName = name.trim() || `Concept ${(project.ideaBoard?.length ?? 0) + 1}`;
    // Preserve current concept on Idea Board + Version History before starting a fresh workspace
    if (project.ideaNotes.trim() || project.storyScript.trim()) {
      saveStoryVersion(`Saved before creating "${cleanName}"`, 'draft');
      addIdeaBoardItem({
        title: project.title || 'Previous Concept',
        logline: project.logline || project.ideaNotes.slice(0, 120),
        ideaNotes: project.ideaNotes,
        format: project.genre || 'Short Film',
        status: 'developing',
        tags: project.creativeBrief?.toneTags ?? ['Cinematic'],
      });
    }
    updateProjectMeta({
      title: cleanName,
      genre: projectType,
      ideaNotes: description.trim(),
      originalIdea: description.trim(),
      logline: '',
      storyScript: '',
    });
    setName('');
    setDescription('');
    onNotify(`Created new independent concept "${cleanName}" (previous draft saved to Version History & Idea Board).`);
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-lg rounded-xl bg-[#151518] border border-[#303036] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#303036] bg-[#101012] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#E8455B]" />
            <h2 className="text-[14px] font-semibold text-[#F4F4F5]">New Concept Workspace</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close New Concept"
            className="p-1 rounded text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C20] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3.5 text-[12px]">
          <p className="text-[11px] text-[#A1A1AA]">
            Your active draft is automatically archived to Version History &amp; Idea Board before switching.
          </p>
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#A1A1AA]">Concept Name</label>
            <input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Monsoon Signal"
              className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-[#303036] text-[#F4F4F5] focus:outline-none focus:border-[#E8455B]"
            />
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#A1A1AA]">Project Type</label>
            <select
              value={projectType}
              onChange={(e) => setProjectType(e.target.value)}
              className="w-full h-9 px-3 rounded-lg bg-[#09090B] border border-[#303036] text-[#F4F4F5] focus:outline-none focus:border-[#E8455B]"
            >
              {PROJECT_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1">
            <label className="text-[11px] font-medium text-[#A1A1AA]">Initial Description</label>
            <textarea
              rows={4}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Describe the core premise, characters, or mood in plain natural language..."
              className="w-full p-3 rounded-lg bg-[#09090B] border border-[#303036] text-[#F4F4F5] placeholder:text-[#71717A] focus:outline-none focus:border-[#E8455B] resize-none"
            />
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#303036] bg-[#101012] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="h-8 px-3 rounded-lg border border-[#303036] bg-[#1C1C20] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCreate}
            className="h-8 px-4 rounded-lg bg-[#E8455B] hover:bg-[#d63b50] text-[12px] font-semibold text-white cursor-pointer"
          >
            Create Concept
          </button>
        </div>
      </div>
    </div>
  );
}

export interface StagedTreatmentImport {
  fileName: string;
  fileType: string;
  content: string;
  status: 'ready' | 'error';
}

export function ImportTreatmentModal({
  staged,
  onCancel,
  onConfirm,
}: {
  staged: StagedTreatmentImport | null;
  onCancel: () => void;
  onConfirm: (mode: 'replace' | 'append') => void;
}) {
  useEffect(() => {
    if (!staged) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCancel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [staged, onCancel]);

  if (!staged) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-xl bg-[#151518] border border-[#303036] shadow-2xl overflow-hidden">
        <div className="px-4 py-3 border-b border-[#303036] bg-[#101012] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Upload className="w-4 h-4 text-[#E8455B]" />
            <h2 className="text-[14px] font-semibold text-[#F4F4F5]">Import Treatment Preview</h2>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="Cancel Import"
            className="p-1 rounded text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C20] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 space-y-3 text-[12px]">
          <div className="grid grid-cols-3 gap-2 p-2.5 rounded-lg bg-[#09090B] border border-[#303036] text-[11px]">
            <div className="truncate">
              <span className="text-[#71717A] block">File Name</span>
              <span className="text-[#F4F4F5] font-medium truncate">{staged.fileName}</span>
            </div>
            <div>
              <span className="text-[#71717A] block">File Type</span>
              <span className="text-[#F4F4F5] font-mono">{staged.fileType}</span>
            </div>
            <div>
              <span className="text-[#71717A] block">Import Status</span>
              <span className="text-[#22C55E] font-medium">
                {staged.status === 'ready' ? 'Parsed & Ready' : 'Error'}
              </span>
            </div>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-medium text-[#A1A1AA] flex items-center gap-1.5">
              <FileText className="w-3.5 h-3.5" />
              <span>Preview ({staged.content.length} chars)</span>
            </span>
            <pre className="max-h-56 overflow-y-auto p-3 rounded-lg bg-[#09090B] border border-[#303036] font-mono text-[11px] text-[#F4F4F5] whitespace-pre-wrap leading-relaxed">
              {staged.content.slice(0, 3000)}
              {staged.content.length > 3000 ? '\n…' : ''}
            </pre>
          </div>
        </div>

        <div className="px-4 py-3 border-t border-[#303036] bg-[#101012] flex flex-wrap items-center justify-end gap-2">
          <button
            type="button"
            onClick={onCancel}
            className="h-8 px-3 rounded-lg border border-[#303036] bg-[#1C1C20] text-[12px] text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={() => onConfirm('append')}
            className="h-8 px-3 rounded-lg border border-[#303036] bg-[#1C1C20] hover:bg-[#25252B] text-[12px] text-[#F4F4F5] cursor-pointer"
          >
            Append to Draft
          </button>
          <button
            type="button"
            onClick={() => onConfirm('replace')}
            className="h-8 px-4 rounded-lg bg-[#E8455B] hover:bg-[#d63b50] text-[12px] font-semibold text-white cursor-pointer"
          >
            Load (Backup Saved)
          </button>
        </div>
      </div>
    </div>
  );
}

export function VersionHistoryModal({
  open,
  onClose,
  onNotify,
}: {
  open: boolean;
  onClose: () => void;
  onNotify: (msg: string) => void;
}) {
  const {
    project,
    saveStoryVersion,
    restoreStoryVersion,
    updateProjectMeta,
  } = useStudioStore();
  const versions = project.storyVersions ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(versions[0]?.id ?? null);
  const [compareMode, setCompareMode] = useState(false);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameText, setRenameText] = useState('');

  useEffect(() => {
    if (!open) return;
    if (!selectedId && versions[0]) setSelectedId(versions[0].id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, versions, selectedId, onClose]);

  if (!open) return null;

  const selected: StoryVersionItem | undefined =
    versions.find((v) => v.id === selectedId) ?? versions[0];

  const handleRename = (id: string) => {
    const label = renameText.trim();
    if (!label) {
      setRenamingId(null);
      return;
    }
    updateProjectMeta({
      storyVersions: versions.map((v) => (v.id === id ? { ...v, label } : v)),
    });
    setRenamingId(null);
    onNotify(`Renamed version to "${label}".`);
  };

  const handleDelete = (id: string) => {
    updateProjectMeta({
      storyVersions: versions.filter((v) => v.id !== id),
    });
    if (selectedId === id) {
      setSelectedId(versions.find((v) => v.id !== id)?.id ?? null);
    }
    onNotify('Removed version from history.');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
      <div className="w-full max-w-4xl h-[78vh] rounded-xl bg-[#151518] border border-[#303036] shadow-2xl flex flex-col overflow-hidden">
        <div className="px-4 py-3 border-b border-[#303036] bg-[#101012] flex items-center justify-between">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#E8455B]" />
            <h2 className="text-[14px] font-semibold text-[#F4F4F5]">
              Concept Version History ({versions.length})
            </h2>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                saveStoryVersion('Manual Snapshot', 'draft');
                onNotify('Saved new version snapshot.');
              }}
              className="h-7 px-2.5 rounded-lg bg-[#E8455B] hover:bg-[#d63b50] text-[11px] font-semibold text-white cursor-pointer"
            >
              + Save Snapshot
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Version History"
              className="p-1 rounded text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-[#1C1C20] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12">
          {/* Left version list */}
          <div className="md:col-span-5 border-r border-[#303036] overflow-y-auto p-3 space-y-2">
            {versions.length === 0 ? (
              <div className="p-6 text-center text-[12px] text-[#71717A] border border-dashed border-[#303036] rounded-lg">
                No saved versions yet. Click <strong>+ Save Snapshot</strong> or refine/generate to record history.
              </div>
            ) : (
              versions.map((ver) => {
                const active = selected?.id === ver.id;
                return (
                  <div
                    key={ver.id}
                    onClick={() => setSelectedId(ver.id)}
                    className={`p-2.5 rounded-lg border cursor-pointer space-y-1.5 ${
                      active
                        ? 'bg-[#1C1C20] border-[#E8455B]'
                        : 'bg-[#09090B] border-[#303036] hover:border-[#52525B]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10.5px] font-mono text-[#E8455B]">
                        v{ver.versionNo} · {ver.status.toUpperCase()}
                      </span>
                      <span className="text-[10px] font-mono text-[#71717A]">
                        {new Date(ver.createdAt).toLocaleString()}
                      </span>
                    </div>

                    {renamingId === ver.id ? (
                      <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                        <input
                          value={renameText}
                          onChange={(e) => setRenameText(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleRename(ver.id);
                          }}
                          autoFocus
                          className="flex-1 h-7 px-2 rounded bg-[#151518] border border-[#E8455B] text-[11px] text-[#F4F4F5]"
                        />
                        <button
                          type="button"
                          onClick={() => handleRename(ver.id)}
                          className="h-7 px-2 rounded bg-[#22C55E]/20 text-[#22C55E]"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="text-[12px] font-medium text-[#F4F4F5] truncate">
                        {ver.label}
                      </div>
                    )}

                    <div className="flex items-center justify-end gap-1 pt-1" onClick={(e) => e.stopPropagation()}>
                      <button
                        type="button"
                        onClick={() => {
                          setRenamingId(ver.id);
                          setRenameText(ver.label);
                        }}
                        title="Rename version"
                        className="h-6 px-2 rounded bg-[#151518] border border-[#303036] text-[10px] text-[#A1A1AA] hover:text-[#F4F4F5] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Edit3 className="w-3 h-3" />
                        Rename
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(ver.id)}
                        title="Delete version"
                        className="h-6 px-2 rounded bg-[#151518] border border-[#303036] text-[10px] text-[#A1A1AA] hover:text-[#EF4444] inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right preview / compare */}
          <div className="md:col-span-7 flex flex-col min-h-0 p-4 space-y-3 overflow-y-auto bg-[#09090B]">
            {selected ? (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="text-[13px] font-semibold text-[#F4F4F5]">
                      v{selected.versionNo} — {selected.label}
                    </div>
                    <div className="text-[10.5px] text-[#71717A]">
                      {selected.ideaNotes.trim() ? `${selected.ideaNotes.trim().split(/\s+/).length} words` : 'Empty'}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setCompareMode((v) => !v)}
                      className={`h-7 px-2.5 rounded-lg border text-[11px] inline-flex items-center gap-1 cursor-pointer ${
                        compareMode
                          ? 'border-[#E8455B] bg-[#E8455B]/15 text-[#F4F4F5]'
                          : 'border-[#303036] bg-[#151518] text-[#A1A1AA] hover:text-[#F4F4F5]'
                      }`}
                    >
                      <GitCompare className="w-3.5 h-3.5" />
                      <span>{compareMode ? 'Hide Compare' : 'Compare w/ Current'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        restoreStoryVersion(selected.id);
                        onNotify(`Restored v${selected.versionNo} ("${selected.label}").`);
                        onClose();
                      }}
                      className="h-7 px-3 rounded-lg bg-[#E8455B] hover:bg-[#d63b50] text-[11px] font-semibold text-white inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Restore Version</span>
                    </button>
                  </div>
                </div>

                {compareMode ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 flex-1 min-h-0">
                    <div className="p-3 rounded-lg bg-[#151518] border border-[#303036] overflow-y-auto space-y-2">
                      <span className="text-[10px] font-mono uppercase text-[#E8455B]">
                        Selected v{selected.versionNo}
                      </span>
                      <p className="text-[11.5px] text-[#F4F4F5] whitespace-pre-wrap leading-relaxed">
                        {selected.ideaNotes || '—'}
                      </p>
                    </div>
                    <div className="p-3 rounded-lg bg-[#151518] border border-[#303036] overflow-y-auto space-y-2">
                      <span className="text-[10px] font-mono uppercase text-[#22C55E]">
                        Current Active Draft
                      </span>
                      <p className="text-[11.5px] text-[#F4F4F5] whitespace-pre-wrap leading-relaxed">
                        {project.ideaNotes || '—'}
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 flex-1">
                    <div className="p-3 rounded-lg bg-[#151518] border border-[#303036] space-y-1.5">
                      <span className="text-[10px] font-mono uppercase text-[#71717A]">Idea Prompt</span>
                      <p className="text-[12px] text-[#F4F4F5] whitespace-pre-wrap leading-relaxed">
                        {selected.ideaNotes || 'Empty draft'}
                      </p>
                    </div>
                    {selected.logline && (
                      <div className="p-3 rounded-lg bg-[#151518] border border-[#303036] space-y-1">
                        <span className="text-[10px] font-mono uppercase text-[#71717A]">Logline</span>
                        <p className="text-[12px] text-[#A1A1AA]">{selected.logline}</p>
                      </div>
                    )}
                    {selected.storyScript && (
                      <div className="p-3 rounded-lg bg-[#151518] border border-[#303036] space-y-1">
                        <span className="text-[10px] font-mono uppercase text-[#71717A]">Screenplay</span>
                        <pre className="text-[11px] font-mono text-[#A1A1AA] whitespace-pre-wrap max-h-48 overflow-y-auto">
                          {selected.storyScript}
                        </pre>
                      </div>
                    )}
                  </div>
                )}
              </>
            ) : (
              <div className="flex-1 flex items-center justify-center text-[12px] text-[#71717A]">
                Select a version to preview, compare, or restore.
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
