import { useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Download,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  Lightbulb,
  Music,
  PackageCheck,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { characterGraphId, shotGraphId } from '../../services/projectGraph';
import type { MediaAssetItem, StudioPageId } from '../../types/studio';

interface SmartAssetVaultProps {
  open: boolean;
  width: number;
  onToggle: () => void;
}

type FolderId =
  | '01_Ideas'
  | '02_Cast'
  | '03_Storyboards'
  | '04_Keyframes'
  | '05_Generated_Video'
  | '06_Audio_Tracks'
  | '07_Final_Exports';

type TypeFilter = 'all' | 'ideas' | 'cast' | 'boards' | 'keyframes' | 'video' | 'audio' | 'exports';

export function SmartAssetVault({ open, width, onToggle }: SmartAssetVaultProps) {
  const {
    project,
    saveState,
    selectedCharacterId,
    selectedSceneId,
    setActivePage,
    setSelectedCharacterId,
    setSelectedSceneId,
    addMediaAsset,
    deleteMediaAsset,
    saveIdeaDocument,
    createIdeaFolder,
  } = useStudioStore();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [dragActive, setDragActive] = useState(false);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [inspectMedia, setInspectMedia] = useState<MediaAssetItem | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const uploadRef = useRef<HTMLInputElement>(null);

  const [expanded, setExpanded] = useState<Record<FolderId, boolean>>({
    '01_Ideas': false,
    '02_Cast': true,
    '03_Storyboards': false,
    '04_Keyframes': false,
    '05_Generated_Video': false,
    '06_Audio_Tracks': false,
    '07_Final_Exports': false,
  });

  const q = query.trim().toLowerCase();

  const data = useMemo(() => {
    const ideaDocs = (project.ideaAssetDocuments ?? []).filter(
      (d) => !q || d.title.toLowerCase().includes(q)
    );
    const cast = project.characters.filter(
      (c) => !q || c.name.toLowerCase().includes(q) || c.role.toLowerCase().includes(q)
    );
    const boards = project.scenes.filter(
      (s) => !q || s.title.toLowerCase().includes(q) || shotGraphId(s).toLowerCase().includes(q)
    );
    const keyframes = project.scenes.filter(
      (s) =>
        (s.startFrame.imageUrl || s.endFrame.imageUrl) &&
        (!q || s.title.toLowerCase().includes(q) || shotGraphId(s).toLowerCase().includes(q))
    );
    const videos = project.scenes.filter(
      (s) =>
        Boolean(s.videoUrl) &&
        (!q || s.title.toLowerCase().includes(q) || shotGraphId(s).toLowerCase().includes(q))
    );
    const audio = project.audioClips.filter(
      (a) => !q || a.name.toLowerCase().includes(q) || a.type.toLowerCase().includes(q)
    );
    const exports = (project.pipelineSnapshots ?? []).filter(
      (sn) => !q || sn.label.toLowerCase().includes(q) || sn.versionLabel.toLowerCase().includes(q)
    );
    const mediaLib = (project.mediaLibrary ?? []).filter(
      (m) => !q || m.name.toLowerCase().includes(q) || m.kind.toLowerCase().includes(q)
    );
    const uploadedImages = mediaLib.filter((m) => m.kind === 'image');
    const uploadedVideos = mediaLib.filter((m) => m.kind === 'video');
    const uploadedAudio = mediaLib.filter((m) => m.kind === 'audio');
    const keyframeFrameCount =
      keyframes.reduce(
        (sum, s) => sum + (s.startFrame.imageUrl ? 1 : 0) + (s.endFrame.imageUrl ? 1 : 0),
        0
      ) + uploadedImages.length;

    return {
      ideaDocs,
      cast,
      boards,
      keyframes,
      keyframeFrameCount,
      videos,
      audio,
      exports,
      uploadedImages,
      uploadedVideos,
      uploadedAudio,
    };
  }, [project, q]);

  const handleFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const lower = file.name.toLowerCase();
      if (lower.endsWith('.txt') || lower.endsWith('.md') || lower.endsWith('.json')) {
        const text = await file.text();
        saveIdeaDocument({
          title: file.name,
          folderId: (project.ideaAssetFolders ?? [])[0]?.id || 'folder_ideas',
          category: project.ideaLab?.selectedOutputType ?? 'video',
          docType: 'reference',
          content: text,
        });
        setExpanded((p) => ({ ...p, '01_Ideas': true }));
      } else {
        const url = await new Promise<string>((resolve) => {
          const reader = new FileReader();
          reader.onload = () => resolve(typeof reader.result === 'string' ? reader.result : '');
          reader.onerror = () => resolve('');
          reader.readAsDataURL(file);
        });
        if (!url) continue;
        const kind: MediaAssetItem['kind'] = file.type.startsWith('video/')
          ? 'video'
          : file.type.startsWith('audio/')
            ? 'audio'
            : 'image';
        addMediaAsset({ name: file.name, kind, url, bin: 'Uploaded' });
        if (kind === 'image') setExpanded((p) => ({ ...p, '04_Keyframes': true }));
        if (kind === 'video') setExpanded((p) => ({ ...p, '05_Generated_Video': true }));
        if (kind === 'audio') setExpanded((p) => ({ ...p, '06_Audio_Tracks': true }));
      }
    }
  };

  if (!open) {
    return (
      <div className="shrink-0 w-9 bg-[#111115] border-r border-white/[0.06] flex flex-col items-center py-2.5 gap-2">
        <button
          onClick={onToggle}
          title="Open Smart Asset Vault"
          className="w-7 h-7 rounded-md bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <span
          className="text-[9px] font-mono uppercase tracking-widest text-zinc-500 mt-2"
          style={{ writingMode: 'vertical-rl' }}
        >
          Asset Vault
        </span>
      </div>
    );
  }

  const toggleFolder = (id: FolderId) => {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const jumpTo = (page: StudioPageId) => setActivePage(page);
  const showFolder = (f: TypeFilter) => typeFilter === 'all' || typeFilter === f;

  return (
    <aside
      style={{ width: `${width}px` }}
      onDragOver={(e) => {
        e.preventDefault();
        setDragActive(true);
      }}
      onDragLeave={() => setDragActive(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDragActive(false);
        void handleFiles(e.dataTransfer.files);
      }}
      className={`shrink-0 bg-[#111115] border-r flex flex-col h-full min-h-0 overflow-hidden select-none min-w-[220px] max-w-[360px] transition-colors ${
        dragActive ? 'border-[#F04B5B] bg-[#F04B5B]/[0.04]' : 'border-white/[0.06]'
      }`}
    >
      {/* Header */}
      <div className="px-3 py-2.5 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2 min-w-0">
          <FolderOpen className="w-4 h-4 text-[#F04B5B] shrink-0" />
          <span className="text-[12px] font-semibold text-zinc-100 truncate">
            Smart Asset Vault
          </span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <span
            className={`px-1.5 py-0.5 rounded-full text-[9.5px] font-medium border ${
              saveState === 'saved'
                ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                : saveState === 'saving'
                  ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                  : 'bg-rose-500/15 border-rose-500/35 text-rose-300'
            }`}
          >
            {saveState === 'saved' ? 'Synced' : saveState === 'saving' ? 'Saving...' : 'Error'}
          </span>
          <button
            onClick={() => uploadRef.current?.click()}
            title="Upload Media or Documents into Vault"
            className="w-6 h-6 rounded bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => setNewFolderOpen((v) => !v)}
            title="Create Custom Subfolder"
            className="w-6 h-6 rounded bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={onToggle}
            title="Collapse Smart Asset Vault"
            className="w-6 h-6 rounded bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
          >
            <ChevronLeft className="w-3.5 h-3.5" />
          </button>
        </div>
        <input
          ref={uploadRef}
          type="file"
          multiple
          accept="image/*,video/*,audio/*,.txt,.md,.json"
          onChange={(e) => {
            void handleFiles(e.target.files);
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>

      {/* Search + Type Filter Pills */}
      <div className="px-2.5 py-2 border-b border-white/[0.06] space-y-1.5 shrink-0">
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search project assets..."
            className="w-full h-7 pl-7 pr-2 rounded-md bg-[#08080A] border border-white/[0.08] text-[11px] text-zinc-200 placeholder:text-zinc-500 focus:outline-none focus:border-[#F04B5B]"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {(
            [
              ['all', 'All'],
              ['ideas', 'Ideas'],
              ['cast', 'Cast'],
              ['boards', 'Board'],
              ['keyframes', 'Img'],
              ['video', 'Vid'],
              ['audio', 'Aud'],
              ['exports', 'Exp'],
            ] as [TypeFilter, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setTypeFilter(id)}
              className={`px-1.5 py-0.5 rounded text-[9.5px] font-medium cursor-pointer transition-colors ${
                typeFilter === id
                  ? 'bg-[#F04B5B]/20 border border-[#F04B5B]/45 text-white'
                  : 'bg-white/[0.03] border border-transparent text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
        {newFolderOpen && (
          <div className="flex items-center gap-1 pt-1">
            <input
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="New folder name..."
              className="flex-1 h-7 px-2 rounded bg-[#08080A] border border-white/[0.1] text-[11px] text-white focus:outline-none focus:border-[#F04B5B]"
            />
            <button
              onClick={() => {
                if (newFolderName.trim()) {
                  createIdeaFolder(newFolderName.trim());
                  setNewFolderName('');
                  setNewFolderOpen(false);
                }
              }}
              className="h-7 px-2 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[10.5px] font-medium text-white cursor-pointer"
            >
              Add
            </button>
          </div>
        )}
      </div>

      {/* Project Folder Tree */}
      <div className="flex-1 overflow-y-auto p-2 space-y-1 text-[11px]">
        <div className="px-1.5 py-1 text-[10px] font-mono uppercase tracking-wider text-zinc-500 truncate flex items-center justify-between">
          <span className="truncate">{project.title || 'Project Assets'}</span>
          {dragActive && <span className="text-[#F04B5B]">Drop to upload</span>}
        </div>

        {showFolder('ideas') && (
          <FolderSection
            id="01_Ideas"
            label="01_Ideas"
            count={data.ideaDocs.length}
            open={expanded['01_Ideas']}
            onToggle={() => toggleFolder('01_Ideas')}
            icon={<Lightbulb className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.ideaDocs.length === 0 ? (
              <EmptyRow label="No saved idea docs" onClick={() => jumpTo('brainstorm')} />
            ) : (
              data.ideaDocs.map((doc) => (
                <button
                  key={doc.id}
                  onClick={() => jumpTo('brainstorm')}
                  className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.06] truncate flex items-center justify-between gap-1 cursor-pointer"
                >
                  <span className="truncate">{doc.title}</span>
                  <span className="text-[9.5px] font-mono text-zinc-500 shrink-0">
                    {doc.category}
                  </span>
                </button>
              ))
            )}
          </FolderSection>
        )}

        {showFolder('cast') && (
          <FolderSection
            id="02_Cast"
            label="02_Cast"
            count={data.cast.length}
            open={expanded['02_Cast']}
            onToggle={() => toggleFolder('02_Cast')}
            icon={<Users className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.cast.length === 0 ? (
              <EmptyRow label="Add cast in Cast Studio" onClick={() => jumpTo('characters')} />
            ) : (
              data.cast.map((ch) => {
                const selected = ch.id === selectedCharacterId;
                return (
                  <button
                    key={ch.id}
                    onClick={() => {
                      setSelectedCharacterId(ch.id);
                      jumpTo('characters');
                    }}
                    className={`w-full px-2 py-1.5 rounded-md text-left flex items-center justify-between gap-2 cursor-pointer transition-colors ${
                      selected
                        ? 'bg-[#F04B5B]/15 border border-[#F04B5B]/40 text-white'
                        : 'text-zinc-300 hover:bg-white/[0.06] border border-transparent'
                    }`}
                  >
                    <span className="flex items-center gap-2 min-w-0">
                      {ch.referenceImageUrl ? (
                        <img
                          src={ch.referenceImageUrl}
                          alt={ch.name}
                          className="w-5 h-5 rounded-full object-cover shrink-0 border border-white/15"
                        />
                      ) : (
                        <span className="w-5 h-5 rounded-full bg-white/[0.08] text-[9px] font-mono flex items-center justify-center shrink-0">
                          {ch.name.slice(0, 1).toUpperCase()}
                        </span>
                      )}
                      <span className="truncate">{ch.name}</span>
                    </span>
                    <span className="text-[9px] font-mono text-zinc-400 shrink-0">
                      {characterGraphId(project, ch.id)} v{ch.version ?? 1}
                    </span>
                  </button>
                );
              })
            )}
          </FolderSection>
        )}

        {showFolder('boards') && (
          <FolderSection
            id="03_Storyboards"
            label="03_Storyboards"
            count={data.boards.length}
            open={expanded['03_Storyboards']}
            onToggle={() => toggleFolder('03_Storyboards')}
            icon={<Clapperboard className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.boards.length === 0 ? (
              <EmptyRow label="No shots planned" onClick={() => jumpTo('storyboard')} />
            ) : (
              data.boards.map((sc) => (
                <button
                  key={sc.id}
                  onClick={() => {
                    setSelectedSceneId(sc.id);
                    jumpTo('storyboard');
                  }}
                  className={`w-full px-2 py-1 rounded text-left truncate flex items-center justify-between gap-1 cursor-pointer ${
                    sc.id === selectedSceneId
                      ? 'bg-white/[0.08] text-white'
                      : 'text-zinc-300 hover:bg-white/[0.05]'
                  }`}
                >
                  <span className="truncate">
                    {shotGraphId(sc)} · {sc.title}
                  </span>
                  <span className="text-[9.5px] font-mono text-zinc-500 shrink-0">
                    {sc.durationSec}s
                  </span>
                </button>
              ))
            )}
          </FolderSection>
        )}

        {showFolder('keyframes') && (
          <FolderSection
            id="04_Keyframes"
            label="04_Keyframes"
            count={data.keyframeFrameCount}
            open={expanded['04_Keyframes']}
            onToggle={() => toggleFolder('04_Keyframes')}
            icon={<ImageIcon className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.keyframes.length === 0 && data.uploadedImages.length === 0 ? (
              <EmptyRow label="No generated keyframes" onClick={() => jumpTo('images')} />
            ) : (
              <>
                {data.keyframes.map((sc) => (
                  <button
                    key={sc.id}
                    onClick={() => {
                      setSelectedSceneId(sc.id);
                      jumpTo('images');
                    }}
                    className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="truncate">
                      {shotGraphId(sc)} · {sc.title}
                    </span>
                    <span className="text-[9.5px] font-mono text-emerald-300 shrink-0">
                      {(sc.startFrame.imageUrl ? 1 : 0) + (sc.endFrame.imageUrl ? 1 : 0)}/2
                      {(sc.frameVersions?.length ?? 0) > 0 ? ` · ${sc.frameVersions?.length}v` : ''}
                    </span>
                  </button>
                ))}
                {data.uploadedImages.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setInspectMedia(m)}
                    className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="truncate">{m.name}</span>
                    <span className="text-[9px] font-mono text-zinc-500 shrink-0">IMG</span>
                  </button>
                ))}
              </>
            )}
          </FolderSection>
        )}

        {showFolder('video') && (
          <FolderSection
            id="05_Generated_Video"
            label="05_Generated_Video"
            count={data.videos.length + data.uploadedVideos.length}
            open={expanded['05_Generated_Video']}
            onToggle={() => toggleFolder('05_Generated_Video')}
            icon={<Film className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.videos.length === 0 && data.uploadedVideos.length === 0 ? (
              <EmptyRow label="No rendered video clips" onClick={() => jumpTo('video')} />
            ) : (
              <>
                {data.videos.map((sc) => (
                  <button
                    key={sc.id}
                    onClick={() => {
                      setSelectedSceneId(sc.id);
                      jumpTo('video');
                    }}
                    className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="truncate">
                      {shotGraphId(sc)} · {sc.title}
                    </span>
                    <span className="text-[9.5px] font-mono text-zinc-500 shrink-0">
                      {sc.durationSec}s
                      {(sc.videoVersions?.length ?? 0) > 0 ? ` · ${sc.videoVersions?.length}v` : ''}
                    </span>
                  </button>
                ))}
                {data.uploadedVideos.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setInspectMedia(m)}
                    className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="truncate">{m.name}</span>
                    <span className="text-[9px] font-mono text-zinc-500 shrink-0">VID</span>
                  </button>
                ))}
              </>
            )}
          </FolderSection>
        )}

        {showFolder('audio') && (
          <FolderSection
            id="06_Audio_Tracks"
            label="06_Audio_Tracks"
            count={data.audio.length + data.uploadedAudio.length}
            open={expanded['06_Audio_Tracks']}
            onToggle={() => toggleFolder('06_Audio_Tracks')}
            icon={<Music className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.audio.length === 0 && data.uploadedAudio.length === 0 ? (
              <EmptyRow label="No audio tracks yet" onClick={() => jumpTo('audio')} />
            ) : (
              <>
                {data.audio.map((clip) => (
                  <button
                    key={clip.id}
                    onClick={() => jumpTo('audio')}
                    className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="truncate">{clip.name}</span>
                    <span className="text-[9.5px] font-mono text-zinc-500 uppercase shrink-0">
                      {clip.type}
                    </span>
                  </button>
                ))}
                {data.uploadedAudio.map((m) => (
                  <button
                    key={m.id}
                    onClick={() => setInspectMedia(m)}
                    className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="truncate">{m.name}</span>
                    <span className="text-[9px] font-mono text-zinc-500 shrink-0">AUD</span>
                  </button>
                ))}
              </>
            )}
          </FolderSection>
        )}

        {showFolder('exports') && (
          <FolderSection
            id="07_Final_Exports"
            label="07_Final_Exports"
            count={data.exports.length}
            open={expanded['07_Final_Exports']}
            onToggle={() => toggleFolder('07_Final_Exports')}
            icon={<PackageCheck className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.exports.length === 0 ? (
              <EmptyRow label="Open Export Studio" onClick={() => jumpTo('deliver')} />
            ) : (
              data.exports.map((sn) => (
                <button
                  key={sn.id}
                  onClick={() => jumpTo('deliver')}
                  className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                >
                  <span className="truncate">{sn.label}</span>
                  <span className="text-[9.5px] font-mono text-zinc-500 shrink-0">
                    {sn.versionLabel}
                  </span>
                </button>
              ))
            )}
          </FolderSection>
        )}
      </div>

      {/* Inline Uploaded Asset Preview / Inspector */}
      {inspectMedia && (
        <div className="p-2.5 border-t border-white/[0.08] bg-[#08080A] space-y-2 shrink-0">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-medium text-white truncate">{inspectMedia.name}</span>
            <button
              onClick={() => {
                setInspectMedia(null);
                setConfirmDeleteId(null);
              }}
              className="w-5 h-5 rounded bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
          {inspectMedia.kind === 'image' && (
            <img
              src={inspectMedia.url}
              alt={inspectMedia.name}
              className="w-full h-24 object-cover rounded border border-white/[0.08]"
            />
          )}
          {inspectMedia.kind === 'video' && (
            <video
              src={inspectMedia.url}
              controls
              className="w-full h-24 rounded border border-white/[0.08] bg-black"
            />
          )}
          {inspectMedia.kind === 'audio' && (
            <audio src={inspectMedia.url} controls className="w-full h-8" />
          )}
          <div className="flex items-center justify-between gap-1.5 text-[10px] text-zinc-400">
            <span className="font-mono uppercase">{inspectMedia.kind} · {inspectMedia.bin}</span>
            <div className="flex items-center gap-1">
              <button
                onClick={() => {
                  const a = document.createElement('a');
                  a.href = inspectMedia.url;
                  a.download = inspectMedia.name;
                  a.click();
                }}
                title="Download Asset"
                className="px-2 py-1 rounded bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
              </button>
              {confirmDeleteId === inspectMedia.id ? (
                <button
                  onClick={() => {
                    deleteMediaAsset(inspectMedia.id);
                    setInspectMedia(null);
                    setConfirmDeleteId(null);
                  }}
                  className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium cursor-pointer"
                >
                  Confirm Delete
                </button>
              ) : (
                <button
                  onClick={() => setConfirmDeleteId(inspectMedia.id)}
                  title="Delete Asset"
                  className="px-2 py-1 rounded bg-white/[0.05] hover:bg-rose-500/20 text-zinc-300 hover:text-rose-300 cursor-pointer"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}

function FolderSection({
  label,
  count,
  open,
  onToggle,
  icon,
  children,
}: {
  id: FolderId;
  label: string;
  count: number;
  open: boolean;
  onToggle: () => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-0.5">
      <button
        onClick={onToggle}
        className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
          open ? 'bg-white/[0.06] text-white' : 'text-zinc-300 hover:bg-white/[0.04]'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {open ? (
            <ChevronDown className="w-3 h-3 text-zinc-400 shrink-0" />
          ) : (
            <ChevronRight className="w-3 h-3 text-zinc-500 shrink-0" />
          )}
          {open ? (
            <FolderOpen className="w-3.5 h-3.5 text-[#F04B5B] shrink-0" />
          ) : (
            <Folder className="w-3.5 h-3.5 text-zinc-400 shrink-0" />
          )}
          <span className="truncate font-medium">{label}</span>
        </span>
        <span className="flex items-center gap-1 shrink-0">
          {icon}
          <span className="px-1.5 py-0.2 rounded-full bg-white/[0.06] text-[9.5px] font-mono text-zinc-400">
            {count}
          </span>
        </span>
      </button>
      {open && <div className="pl-5 pr-1 py-0.5 space-y-0.5">{children}</div>}
    </div>
  );
}

function EmptyRow({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      className="w-full px-2 py-1 rounded text-left text-[10.5px] text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.04] cursor-pointer"
    >
      {label} &rarr;
    </button>
  );
}
