import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowUpDown,
  BookmarkPlus,
  Copy,
  Edit3,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { createDefaultIdeaLabState } from '../../services/ideaLabEngine';
import { persistImageSourceToVault } from '../../utils/mediaDb';
import type { IdeaAssetDocument } from '../../types/studio';

type SortKey = 'date' | 'name' | 'type';

export function IdeaAssetExplorer({
  onOpenDocument,
  onNotify,
}: {
  onOpenDocument: (doc: IdeaAssetDocument) => void;
  onNotify: (msg: string) => void;
}) {
  const {
    project,
    ensureDefaultIdeaFolders,
    createIdeaFolder,
    renameIdeaFolder,
    deleteIdeaFolder,
    saveIdeaDocument,
    renameIdeaDocument,
    duplicateIdeaDocument,
    moveIdeaDocument,
    archiveIdeaDocument,
    deleteIdeaDocument,
  } = useStudioStore();

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFolderId, setSelectedFolderId] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('date');
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [folderDraftName, setFolderDraftName] = useState('');
  const [confirmDeleteFolderId, setConfirmDeleteFolderId] = useState<string | null>(null);
  const [renamingDocId, setRenamingDocId] = useState<string | null>(null);
  const [docDraftTitle, setDocDraftTitle] = useState('');
  const [confirmDeleteDocId, setConfirmDeleteDocId] = useState<string | null>(null);
  const [dragDocId, setDragDocId] = useState<string | null>(null);

  useEffect(() => {
    if (!(project.ideaAssetFolders ?? []).length) {
      ensureDefaultIdeaFolders();
    }
  }, [project.id, project.ideaAssetFolders, ensureDefaultIdeaFolders]);

  const folders = project.ideaAssetFolders ?? [];
  const docs = project.ideaAssetDocuments ?? [];
  const ideaLab = project.ideaLab ?? createDefaultIdeaLabState(project);

  const visibleDocs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = docs.filter((d) => {
      if (selectedFolderId !== 'all' && d.folderId !== selectedFolderId) return false;
      if (q) {
        const hay = `${d.title} ${d.docType} ${d.category || ''} ${d.content}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'name') return a.title.localeCompare(b.title);
      if (sortBy === 'type') return a.docType.localeCompare(b.docType);
      return b.updatedAt.localeCompare(a.updatedAt);
    });
  }, [docs, selectedFolderId, search, sortBy]);

  const handleSaveCurrentSnapshotDoc = () => {
    const cat = ideaLab.selectedOutputType;
    const folderKey =
      cat === 'video' ? 'video_prompts' : cat === 'image' ? 'image_prompts' : 'audio_prompts';
    const targetFolder =
      folders.find((f) => f.id === selectedFolderId) ||
      folders.find((f) => f.systemKey === folderKey) ||
      folders[0];
    const folderId = targetFolder?.id || 'fld_master_prompts';
    const title = `${ideaLab.refinedIdea.projectTitle || project.title} (${cat.toUpperCase()} Pack)`;
    const serialized = JSON.stringify(ideaLab);
    const saved = saveIdeaDocument({
      folderId,
      title,
      docType: 'master_prompt',
      category: cat,
      content: ideaLab.masterPrompt || ideaLab.originalIdea,
      payload: serialized,
    });
    setSelectedFolderId(folderId);
    onNotify(`Saved "${saved.title}" to ${targetFolder?.name || 'Project Assets'}.`);
  };

  const handleImportReference = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    const uploadFolder =
      folders.find((f) => f.systemKey === 'uploads') ||
      folders.find((f) => f.systemKey === 'references') ||
      folders[0];
    const folderId = uploadFolder?.id || 'fld_uploads';

    for (const f of files) {
      if (f.type.startsWith('image/')) {
        const reader = new FileReader();
        const dataUrl = await new Promise<string>((resolve) => {
          reader.onload = () => resolve(String(reader.result || ''));
          reader.readAsDataURL(f);
        });
        const savedMedia = await persistImageSourceToVault(dataUrl, f.name);
        saveIdeaDocument({
          folderId,
          title: f.name,
          docType: 'reference',
          content: `Image Reference: ${f.name} (${Math.round(f.size / 1024)} KB)`,
          mediaId: savedMedia.mediaId,
        });
      } else {
        const text = await f.text().catch(() => `Uploaded document: ${f.name}`);
        saveIdeaDocument({
          folderId,
          title: f.name,
          docType: 'upload',
          content: text.slice(0, 12000),
        });
      }
    }
    e.target.value = '';
    setSelectedFolderId(folderId);
    onNotify(`Imported ${files.length} reference file(s) into Explorer.`);
  };

  return (
    <div className="flex flex-col h-full min-h-0 text-xs">
      {/* Header */}
      <div className="p-2.5 border-b border-white/[0.07] space-y-2 shrink-0">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <FolderOpen className="w-3.5 h-3.5 text-[#F04B5B] shrink-0" />
            <span className="font-semibold text-[11.5px] text-white truncate">
              Project Assets ({docs.length})
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <button
              type="button"
              onClick={handleSaveCurrentSnapshotDoc}
              title="Save current Idea, Brief & Master Prompt into Explorer"
              className="h-6 px-2 rounded bg-[#F04B5B]/15 hover:bg-[#F04B5B]/25 border border-[#F04B5B]/40 text-[10px] text-[#FCA5A5] inline-flex items-center gap-1 cursor-pointer"
            >
              <BookmarkPlus className="w-3 h-3" />
              <span>Save Doc</span>
            </button>
            <button
              type="button"
              onClick={() => setNewFolderOpen((v) => !v)}
              title="Create Custom Folder"
              className="h-6 w-6 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center text-zinc-200 cursor-pointer"
            >
              <FolderPlus className="w-3 h-3" />
            </button>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept=".txt,.md,.json,.csv,image/*"
              onChange={(e) => void handleImportReference(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="Import Text, Script, JSON or Reference Image"
              className="h-6 w-6 rounded bg-white/[0.06] hover:bg-white/[0.12] border border-white/10 flex items-center justify-center text-zinc-200 cursor-pointer"
            >
              <Upload className="w-3 h-3" />
            </button>
          </div>
        </div>

        {newFolderOpen && (
          <div className="flex items-center gap-1">
            <input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name..."
              className="flex-1 h-6 px-2 rounded bg-[#141418] border border-white/15 text-[10.5px] text-white focus:outline-none focus:border-[#F04B5B]"
            />
            <button
              type="button"
              onClick={() => {
                if (!newFolderName.trim()) return;
                const created = createIdeaFolder(newFolderName.trim());
                setNewFolderName('');
                setNewFolderOpen(false);
                setSelectedFolderId(created.id);
              }}
              className="h-6 px-2 rounded bg-[#F04B5B] text-white text-[10px] font-semibold cursor-pointer"
            >
              Add
            </button>
          </div>
        )}

        <div className="flex items-center gap-1.5">
          <div className="relative flex-1">
            <Search className="w-3 h-3 text-zinc-500 absolute left-2 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search docs & prompts..."
              className="w-full h-6 pl-6 pr-2 rounded bg-[#141418] border border-white/10 text-[10.5px] text-white focus:outline-none focus:border-[#F04B5B]"
            />
          </div>
          <button
            type="button"
            onClick={() =>
              setSortBy((s) => (s === 'date' ? 'name' : s === 'name' ? 'type' : 'date'))
            }
            title={`Sort by: ${sortBy}`}
            className="h-6 px-1.5 rounded bg-white/[0.05] border border-white/10 text-[9.5px] font-mono text-zinc-300 inline-flex items-center gap-1 cursor-pointer shrink-0"
          >
            <ArrowUpDown className="w-2.5 h-2.5" />
            <span className="uppercase">{sortBy}</span>
          </button>
        </div>
      </div>

      {/* Folder Tree */}
      <div className="px-2 py-1.5 border-b border-white/[0.06] max-h-48 overflow-y-auto space-y-0.5 shrink-0">
        <button
          type="button"
          onClick={() => setSelectedFolderId('all')}
          className={`w-full px-2 py-1 rounded flex items-center justify-between text-[10.5px] cursor-pointer ${
            selectedFolderId === 'all'
              ? 'bg-[#F04B5B]/15 text-white font-semibold'
              : 'text-zinc-400 hover:bg-white/[0.05] hover:text-zinc-200'
          }`}
        >
          <span>All Project Assets</span>
          <span className="font-mono text-[9.5px] text-zinc-500">{docs.length}</span>
        </button>

        {folders.map((folder) => {
          const count = docs.filter((d) => d.folderId === folder.id).length;
          const active = selectedFolderId === folder.id;
          return (
            <div
              key={folder.id}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => {
                if (dragDocId) {
                  moveIdeaDocument(dragDocId, folder.id);
                  setDragDocId(null);
                  onNotify(`Moved document to ${folder.name}.`);
                }
              }}
              className={`rounded px-1.5 py-0.5 flex items-center justify-between gap-1 text-[10.5px] ${
                active ? 'bg-[#F04B5B]/15 text-white' : 'text-zinc-300 hover:bg-white/[0.04]'
              }`}
            >
              {renamingFolderId === folder.id ? (
                <div className="flex items-center gap-1 flex-1">
                  <input
                    value={folderDraftName}
                    onChange={(e) => setFolderDraftName(e.target.value)}
                    className="flex-1 h-5 px-1.5 rounded bg-black border border-white/20 text-[10px] text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      renameIdeaFolder(folder.id, folderDraftName);
                      setRenamingFolderId(null);
                    }}
                    className="text-[9.5px] text-emerald-300 cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setSelectedFolderId(folder.id)}
                    className="flex items-center gap-1.5 min-w-0 flex-1 text-left cursor-pointer py-0.5"
                  >
                    <Folder className={`w-3 h-3 shrink-0 ${active ? 'text-[#F04B5B]' : 'text-zinc-400'}`} />
                    <span className="truncate">{folder.name}</span>
                  </button>
                  <div className="flex items-center gap-1 shrink-0">
                    <span className="font-mono text-[9.5px] text-zinc-500">{count}</span>
                    {!folder.systemKey && confirmDeleteFolderId === folder.id ? (
                      <button
                        type="button"
                        onClick={() => {
                          deleteIdeaFolder(folder.id);
                          setConfirmDeleteFolderId(null);
                          if (selectedFolderId === folder.id) setSelectedFolderId('all');
                        }}
                        className="text-[9px] px-1 rounded bg-rose-600 text-white cursor-pointer"
                      >
                        Confirm
                      </button>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setRenamingFolderId(folder.id);
                            setFolderDraftName(folder.name);
                          }}
                          title="Rename Folder"
                          className="p-0.5 text-zinc-500 hover:text-white cursor-pointer"
                        >
                          <Edit3 className="w-2.5 h-2.5" />
                        </button>
                        {!folder.systemKey && (
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteFolderId(folder.id)}
                            title="Delete Folder"
                            className="p-0.5 text-zinc-500 hover:text-rose-300 cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>

      {/* Documents List */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1.5 min-h-0">
        {visibleDocs.length === 0 ? (
          <div className="p-3 rounded-lg bg-white/[0.02] border border-white/[0.06] text-[10.5px] text-zinc-500 text-center space-y-1">
            <FileText className="w-4 h-4 mx-auto opacity-50" />
            <p>No saved items in this folder yet. Click Save Doc or import a reference.</p>
          </div>
        ) : (
          visibleDocs.map((doc) => (
            <div
              key={doc.id}
              draggable
              onDragStart={() => setDragDocId(doc.id)}
              onDragEnd={() => setDragDocId(null)}
              className="p-2 rounded-lg bg-[#141418] border border-white/[0.08] hover:border-white/25 space-y-1.5"
            >
              {renamingDocId === doc.id ? (
                <div className="flex items-center gap-1">
                  <input
                    value={docDraftTitle}
                    onChange={(e) => setDocDraftTitle(e.target.value)}
                    className="flex-1 h-6 px-1.5 rounded bg-black border border-white/20 text-[10.5px] text-white"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      renameIdeaDocument(doc.id, docDraftTitle);
                      setRenamingDocId(null);
                    }}
                    className="h-6 px-2 rounded bg-emerald-500/20 text-emerald-200 text-[10px] cursor-pointer"
                  >
                    Ok
                  </button>
                </div>
              ) : (
                <div className="flex items-start justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => onOpenDocument(doc)}
                    className="text-left min-w-0 flex-1 cursor-pointer"
                    title="Load this document into the Idea Workspace"
                  >
                    <div className="font-semibold text-[11px] text-zinc-100 truncate hover:text-[#FCA5A5]">
                      {doc.title}
                    </div>
                    <div className="text-[9.5px] font-mono text-zinc-500">
                      {doc.category ? `${doc.category.toUpperCase()} · ` : ''}
                      {doc.docType}
                      {doc.archived ? ' · Archived' : ''}
                    </div>
                  </button>
                </div>
              )}

              <div className="flex items-center justify-between gap-1 pt-1 border-t border-white/[0.05]">
                <select
                  value={doc.folderId}
                  onChange={(e) => moveIdeaDocument(doc.id, e.target.value)}
                  className="h-5 max-w-[115px] px-1 rounded bg-black/50 border border-white/10 text-[9.5px] text-zinc-400"
                  title="Move to folder"
                >
                  {folders.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                    </option>
                  ))}
                </select>

                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setRenamingDocId(doc.id);
                      setDocDraftTitle(doc.title);
                    }}
                    title="Rename Document"
                    className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <Edit3 className="w-2.5 h-2.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => duplicateIdeaDocument(doc.id)}
                    title="Duplicate Document"
                    className="p-1 text-zinc-400 hover:text-white cursor-pointer"
                  >
                    <Copy className="w-2.5 h-2.5" />
                  </button>
                  {!doc.archived && (
                    <button
                      type="button"
                      onClick={() => {
                        archiveIdeaDocument(doc.id);
                        onNotify(`Archived "${doc.title}".`);
                      }}
                      title="Archive Document"
                      className="p-1 text-zinc-400 hover:text-amber-300 cursor-pointer"
                    >
                      <Archive className="w-2.5 h-2.5" />
                    </button>
                  )}
                  {confirmDeleteDocId === doc.id ? (
                    <button
                      type="button"
                      onClick={() => {
                        deleteIdeaDocument(doc.id);
                        setConfirmDeleteDocId(null);
                      }}
                      className="px-1.5 py-0.5 rounded bg-rose-600 text-white text-[9px] cursor-pointer"
                    >
                      Del
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteDocId(doc.id)}
                      title="Delete Document"
                      className="p-1 text-zinc-400 hover:text-rose-300 cursor-pointer"
                    >
                      <Trash2 className="w-2.5 h-2.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
