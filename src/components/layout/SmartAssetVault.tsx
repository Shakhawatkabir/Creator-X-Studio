import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clapperboard,
  Copy,
  Download,
  Edit3,
  Film,
  Folder,
  FolderOpen,
  FolderPlus,
  History,
  Image as ImageIcon,
  Lightbulb,
  LocateFixed,
  Music,
  PackageCheck,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { characterGraphId, sceneGraphId, shotGraphId } from '../../services/projectGraph';
import {
  StudioContextMenu,
  type StudioContextMenuItem,
  StudioStatusBadge,
} from '../../design';
import {
  findMissingMediaIds,
  formatBytes,
  getMediaObjectUrl,
  inspectMediaRecord,
  saveMediaBlob,
} from '../../utils/mediaDb';
import type { MediaAssetItem, StudioPageId, VaultFolderItem } from '../../types/studio';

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
type StatusFilter = 'all' | 'draft' | 'approved' | 'rejected' | 'outdated';

const ROOT_FOLDERS: FolderId[] = [
  '01_Ideas',
  '02_Cast',
  '03_Storyboards',
  '04_Keyframes',
  '05_Generated_Video',
  '06_Audio_Tracks',
  '07_Final_Exports',
];

const AUDIO_BUCKETS = ['Dialogue', 'Voiceover', 'SFX', 'Ambience', 'Music'] as const;
const EXPORT_BUCKETS = ['Drafts', 'Approved', 'Final'] as const;

async function probeFileMetadata(
  file: File
): Promise<{ format?: string; width?: number; height?: number; durationSec?: number }> {
  const ext = file.name.includes('.') ? file.name.split('.').pop()?.toUpperCase() : undefined;
  const mime = file.type.toLowerCase();
  const format = ext || (mime.includes('/') ? mime.split('/')[1].toUpperCase() : undefined);

  if (typeof window === 'undefined' || typeof URL.createObjectURL !== 'function') {
    return { format };
  }

  if (mime.startsWith('image/')) {
    const probeUrl = URL.createObjectURL(file);
    try {
      const dims = await new Promise<{ width?: number; height?: number }>((resolve) => {
        const img = new window.Image();
        img.onload = () => resolve({ width: img.naturalWidth, height: img.naturalHeight });
        img.onerror = () => resolve({});
        img.src = probeUrl;
      });
      return { format, ...dims };
    } finally {
      URL.revokeObjectURL(probeUrl);
    }
  }

  if (mime.startsWith('video/') || mime.startsWith('audio/')) {
    const probeUrl = URL.createObjectURL(file);
    try {
      const meta = await new Promise<{ width?: number; height?: number; durationSec?: number }>((resolve) => {
        const el = document.createElement(mime.startsWith('video/') ? 'video' : 'audio');
        el.preload = 'metadata';
        el.onloadedmetadata = () => {
          const vEl = el as HTMLVideoElement;
          resolve({
            durationSec: Number.isFinite(el.duration) ? Number(el.duration.toFixed(2)) : undefined,
            width: mime.startsWith('video/') && vEl.videoWidth ? vEl.videoWidth : undefined,
            height: mime.startsWith('video/') && vEl.videoHeight ? vEl.videoHeight : undefined,
          });
        };
        el.onerror = () => resolve({});
        el.src = probeUrl;
      });
      return { format, ...meta };
    } finally {
      URL.revokeObjectURL(probeUrl);
    }
  }

  return { format };
}

function classifyAudioBucket(clipType: string, name: string, folder?: string): (typeof AUDIO_BUCKETS)[number] {
  if (folder?.includes('/Dialogue')) return 'Dialogue';
  if (folder?.includes('/Voiceover')) return 'Voiceover';
  if (folder?.includes('/SFX')) return 'SFX';
  if (folder?.includes('/Ambience')) return 'Ambience';
  if (folder?.includes('/Music')) return 'Music';
  const t = `${clipType} ${name}`.toLowerCase();
  if (t.includes('dialogue') || t.includes('dialog') || t.includes('adr')) return 'Dialogue';
  if (t.includes('voiceover') || t.includes('narration') || /(?:^|[^a-z])vo(?:[^a-z]|$)/.test(t))
    return 'Voiceover';
  if (t.includes('sfx') || t.includes('foley')) return 'SFX';
  if (t.includes('ambience') || t.includes('ambient') || t.includes('atmo')) return 'Ambience';
  if (t.includes('music') || t.includes('score')) return 'Music';
  return 'SFX';
}

function inferVaultFolderFromMedia(m: MediaAssetItem): string {
  if (m.vaultFolder && m.vaultFolder.trim()) return m.vaultFolder.trim();
  if (m.frameType === 'cast' || m.characterId) return '02_Cast';
  if (m.frameType === 'video' || m.kind === 'video') return '05_Generated_Video';
  if (m.frameType === 'audio' || m.kind === 'audio') return '06_Audio_Tracks';
  if (m.frameType === 'first' || m.frameType === 'last') return '04_Keyframes';
  if (m.kind === 'image' && m.sceneId) return '03_Storyboards';
  return '01_Ideas';
}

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
    updateMediaAsset,
    duplicateMediaAsset,
    deleteMediaAsset,
    saveIdeaDocument,
    createVaultFolder,
    renameVaultFolder,
    deleteVaultFolder,
  } = useStudioStore();

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [sceneFilter, setSceneFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [dragActive, setDragActive] = useState(false);
  const [dropTargetFolder, setDropTargetFolder] = useState<string | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [newFolderParent, setNewFolderParent] = useState<FolderId>('01_Ideas');
  const [renamingFolderId, setRenamingFolderId] = useState<string | null>(null);
  const [renamingFolderValue, setRenamingFolderValue] = useState('');
  const [inspectMediaId, setInspectMediaId] = useState<string | null>(null);
  const [renamingAsset, setRenamingAsset] = useState(false);
  const [renamingAssetValue, setRenamingAssetValue] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [uploadTargetFolder, setUploadTargetFolder] = useState<string | undefined>(undefined);
  const [relinkTargetId, setRelinkTargetId] = useState<string | null>(null);
  const [missingMediaIds, setMissingMediaIds] = useState<string[]>([]);
  const [contextMenu, setContextMenu] = useState<{
    position: { x: number; y: number };
    items: StudioContextMenuItem[];
  } | null>(null);

  const uploadRef = useRef<HTMLInputElement>(null);
  const relinkRef = useRef<HTMLInputElement>(null);

  const [expanded, setExpanded] = useState<Record<FolderId, boolean>>({
    '01_Ideas': false,
    '02_Cast': true,
    '03_Storyboards': false,
    '04_Keyframes': false,
    '05_Generated_Video': false,
    '06_Audio_Tracks': false,
    '07_Final_Exports': false,
  });

  // Audit local IndexedDB media binaries whenever the media library IDs change
  const trackedMediaIdsKey = useMemo(
    () =>
      (project.mediaLibrary ?? [])
        .map((m) => m.mediaId || '')
        .filter(Boolean)
        .join(','),
    [project.mediaLibrary]
  );

  useEffect(() => {
    let cancelled = false;
    const ids = trackedMediaIdsKey ? trackedMediaIdsKey.split(',').filter(Boolean) : [];
    if (ids.length === 0) {
      setMissingMediaIds([]);
      return;
    }
    void findMissingMediaIds(ids).then((missing) => {
      if (!cancelled) setMissingMediaIds(missing);
    });
    return () => {
      cancelled = true;
    };
  }, [trackedMediaIdsKey]);

  const missingSet = useMemo(() => new Set(missingMediaIds), [missingMediaIds]);

  const inspectMedia = useMemo(
    () => (project.mediaLibrary ?? []).find((m) => m.id === inspectMediaId) ?? null,
    [project.mediaLibrary, inspectMediaId]
  );

  const inspectVersionCount = useMemo(() => {
    if (!inspectMedia) return 0;
    const library = project.mediaLibrary ?? [];
    if (inspectMedia.sceneId) {
      return library.filter(
        (m) => m.sceneId === inspectMedia.sceneId && m.frameType === inspectMedia.frameType
      ).length;
    }
    if (inspectMedia.characterId) {
      return library.filter((m) => m.characterId === inspectMedia.characterId).length;
    }
    return 1;
  }, [inspectMedia, project.mediaLibrary]);

  useEffect(() => {
    if (!inspectMedia?.mediaId || inspectMedia.sizeBytes) return;
    let cancelled = false;
    void inspectMediaRecord(inspectMedia.mediaId).then((info) => {
      if (!cancelled) {
        if (!info.exists && !inspectMedia.missingBinary) {
          updateMediaAsset(inspectMedia.id, { missingBinary: true });
        } else if (info.exists && info.sizeBytes && !inspectMedia.sizeBytes) {
          updateMediaAsset(inspectMedia.id, { sizeBytes: info.sizeBytes, missingBinary: false });
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [inspectMedia?.id, inspectMedia?.mediaId, inspectMedia?.sizeBytes, inspectMedia?.missingBinary, updateMediaAsset]);

  const q = query.trim().toLowerCase();

  const customFolders = project.vaultFolders ?? [];

  const customPathsSet = useMemo(
    () =>
      new Set(
        customFolders.map((cf) => (cf.parentPath ? `${cf.parentPath}/${cf.name}` : cf.name))
      ),
    [customFolders]
  );

  const isInCustomSubfolder = (m: MediaAssetItem) =>
    Boolean(
      (m.customFolderId && customFolders.some((cf) => cf.id === m.customFolderId)) ||
        customPathsSet.has(inferVaultFolderFromMedia(m))
    );

  const availableFolderPaths = useMemo(() => {
    const customPaths = customFolders.map((f) =>
      f.parentPath ? `${f.parentPath}/${f.name}` : f.name
    );
    return Array.from(
      new Set([
        ...ROOT_FOLDERS,
        ...AUDIO_BUCKETS.map((b) => `06_Audio_Tracks/${b}`),
        ...EXPORT_BUCKETS.map((b) => `07_Final_Exports/${b}`),
        ...customPaths,
      ])
    );
  }, [customFolders]);

  const data = useMemo(() => {
    const matchScene = (sceneId?: string) => sceneFilter === 'all' || sceneId === sceneFilter;
    const matchMediaStatus = (m: MediaAssetItem) =>
      statusFilter === 'all' || (m.status ?? 'draft') === statusFilter;

    const rawIdeaDocs = [...(project.ideaAssetDocuments ?? [])];
    if (rawIdeaDocs.length === 0 && (project.ideaNotes.trim() || (project.sceneBeats?.length ?? 0) > 0)) {
      rawIdeaDocs.push({
        id: 'live-concept',
        folderId: '01_Ideas',
        title: project.title || 'Active Concept',
        docType: 'idea',
        category: 'video',
        content: project.ideaNotes || '',
        createdAt: project.updatedAt,
        updatedAt: project.updatedAt,
      });
    }
    const ideaDocs = rawIdeaDocs.filter(
      (d) => !q || d.title.toLowerCase().includes(q)
    );

    const castMap = new Map(project.characters.map((c) => [c.id, { ...c }]));
    for (const m of project.castMembers ?? []) {
      const existing = castMap.get(m.id);
      const st = m.continuityStates.find((s) => s.id === m.activeStateId) || m.continuityStates[0];
      const img = st?.heroImageUrl || st?.turnaroundUrls?.front;
      if (existing) {
        existing.name = m.name || existing.name;
        existing.role = m.archetype || existing.role;
        existing.approvalStatus = m.isLocked ? 'approved' : existing.approvalStatus;
        if (img && !existing.referenceImageUrl) existing.referenceImageUrl = img;
      } else {
        castMap.set(m.id, {
          id: m.id,
          name: m.name,
          role: m.archetype,
          age: m.age,
          appearance: m.physicalDNA,
          outfit: st?.wardrobe || '',
          personality: m.archetype,
          voiceStyle: m.voiceProfile.tone,
          visualPrompt: '',
          seed: 104200,
          referenceImageUrl: img,
          approvalStatus: m.isLocked ? 'approved' : 'draft',
          updatedAt: project.updatedAt,
        });
      }
    }

    const cast = Array.from(castMap.values()).filter(
      (c) =>
        (!q || c.name.toLowerCase().includes(q) || c.role.toLowerCase().includes(q)) &&
        (statusFilter === 'all' ||
          (c.stale ? statusFilter === 'outdated' : (c.approvalStatus ?? 'draft') === statusFilter))
    );
    const boards = project.scenes.filter(
      (s) =>
        matchScene(s.id) &&
        (!q || s.title.toLowerCase().includes(q) || shotGraphId(s).toLowerCase().includes(q)) &&
        (statusFilter === 'all' ||
          (s.stale ? statusFilter === 'outdated' : (s.approvalStatus ?? 'draft') === statusFilter))
    );
    const keyframes = project.scenes.filter(
      (s) =>
        matchScene(s.id) &&
        (s.startFrame.imageUrl || s.endFrame.imageUrl) &&
        (!q || s.title.toLowerCase().includes(q) || shotGraphId(s).toLowerCase().includes(q))
    );
    const videos = project.scenes.filter(
      (s) =>
        matchScene(s.id) &&
        Boolean(s.videoUrl) &&
        (!q || s.title.toLowerCase().includes(q) || shotGraphId(s).toLowerCase().includes(q))
    );
    const audio = project.audioClips.filter(
      (a) =>
        matchScene(a.sceneId) &&
        (!q || a.name.toLowerCase().includes(q) || a.type.toLowerCase().includes(q))
    );
    const snapshots = (project.pipelineSnapshots ?? []).filter(
      (sn) => !q || sn.label.toLowerCase().includes(q) || sn.versionLabel.toLowerCase().includes(q)
    );
    const exportItems = (project.exportHistory ?? []).filter(
      (ex) => !q || ex.fileName.toLowerCase().includes(q) || ex.preset.toLowerCase().includes(q)
    );

    const mediaLib = (project.mediaLibrary ?? []).filter(
      (m) =>
        matchScene(m.sceneId) &&
        matchMediaStatus(m) &&
        (!q ||
          m.name.toLowerCase().includes(q) ||
          m.kind.toLowerCase().includes(q) ||
          (m.vaultFolder ?? '').toLowerCase().includes(q))
    );

    const byRoot = (root: FolderId) =>
      mediaLib.filter((m) => inferVaultFolderFromMedia(m).startsWith(root));

    const keyframeFrameCount =
      keyframes.reduce(
        (sum, s) => sum + (s.startFrame.imageUrl ? 1 : 0) + (s.endFrame.imageUrl ? 1 : 0),
        0
      ) + byRoot('04_Keyframes').length;

    // Group storyboards & keyframes by SCN-xx
    const storyboardGroups = new Map<string, typeof boards>();
    for (const sc of boards) {
      const scn = sceneGraphId(project, sc);
      const list = storyboardGroups.get(scn) ?? [];
      list.push(sc);
      storyboardGroups.set(scn, list);
    }

    const keyframeGroups = new Map<string, typeof keyframes>();
    for (const sc of keyframes) {
      const scn = sceneGraphId(project, sc);
      const list = keyframeGroups.get(scn) ?? [];
      list.push(sc);
      keyframeGroups.set(scn, list);
    }

    return {
      ideaDocs,
      cast,
      boards,
      storyboardGroups: Array.from(storyboardGroups.entries()),
      keyframes,
      keyframeGroups: Array.from(keyframeGroups.entries()),
      keyframeFrameCount,
      videos,
      audio,
      snapshots,
      exportItems,
      ideasMedia: byRoot('01_Ideas'),
      castMedia: byRoot('02_Cast'),
      boardMedia: byRoot('03_Storyboards'),
      keyframeMedia: byRoot('04_Keyframes'),
      videoMedia: byRoot('05_Generated_Video'),
      audioMedia: byRoot('06_Audio_Tracks'),
      exportMedia: byRoot('07_Final_Exports'),
      allMedia: mediaLib,
    };
  }, [project, q, sceneFilter, statusFilter]);

  const handleFiles = async (files: FileList | null, targetFolder?: string) => {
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
        const kind: MediaAssetItem['kind'] = file.type.startsWith('video/')
          ? 'video'
          : file.type.startsWith('audio/')
            ? 'audio'
            : 'image';
        const [meta, saved] = await Promise.all([
          probeFileMetadata(file),
          saveMediaBlob(file, file.name).catch(() => null),
        ]);
        const mediaId = saved?.mediaId;
        const url = saved?.objectUrl || (mediaId ? (await getMediaObjectUrl(mediaId)) || '' : '');
        const newId = addMediaAsset({
          name: file.name,
          kind,
          url,
          mediaId,
          bin: 'Uploaded',
          vaultFolder: targetFolder,
          sizeBytes: file.size,
          width: meta.width,
          height: meta.height,
          durationSec: meta.durationSec,
          format: meta.format,
          status: 'draft',
          missingBinary: !mediaId,
        });
        setInspectMediaId(newId);
        const root = (targetFolder?.split('/')[0] as FolderId | undefined) ||
          (kind === 'video' ? '05_Generated_Video' : kind === 'audio' ? '06_Audio_Tracks' : '01_Ideas');
        setExpanded((p) => ({ ...p, [root]: true }));
      }
    }
  };

  const handleRelinkFile = async (file: File | undefined, assetId: string) => {
    if (!file) return;
    const [meta, saved] = await Promise.all([
      probeFileMetadata(file),
      saveMediaBlob(file, file.name).catch(() => null),
    ]);
    if (!saved?.mediaId) return;
    const url = saved.objectUrl || (await getMediaObjectUrl(saved.mediaId)) || '';
    updateMediaAsset(assetId, {
      mediaId: saved.mediaId,
      url,
      name: file.name,
      sizeBytes: file.size,
      width: meta.width,
      height: meta.height,
      durationSec: meta.durationSec,
      format: meta.format,
      missingBinary: false,
    });
    setMissingMediaIds((prev) => prev.filter((id) => id !== saved.mediaId));
    setRelinkTargetId(null);
  };

  const openAssetContextMenu = (e: React.MouseEvent, asset: MediaAssetItem) => {
    e.preventDefault();
    e.stopPropagation();
    const isApproved = asset.status === 'approved';
    const folder = inferVaultFolderFromMedia(asset);
    const items: StudioContextMenuItem[] = [
      {
        id: 'inspect',
        label: 'Open / Inspect Metadata',
        icon: <Search className="w-3 h-3" />,
        onSelect: () => {
          setInspectMediaId(asset.id);
          setRenamingAsset(false);
        },
      },
      {
        id: 'versions',
        label: 'View Version History',
        icon: <History className="w-3 h-3" />,
        onSelect: () => {
          setInspectMediaId(asset.id);
          setRenamingAsset(false);
        },
      },
      {
        id: 'copy-ref',
        label: 'Copy Reference',
        icon: <Copy className="w-3 h-3" />,
        onSelect: () => {
          const refText = `[Asset: ${asset.name} (${asset.id})]`;
          if (typeof navigator !== 'undefined' && navigator.clipboard) {
            void navigator.clipboard.writeText(refText).catch(() => {});
          }
        },
      },
      {
        id: 'reveal',
        label: 'Reveal in Project',
        icon: <LocateFixed className="w-3 h-3" />,
        onSelect: () => {
          if (asset.sceneId) setSelectedSceneId(asset.sceneId);
          if (asset.characterId) setSelectedCharacterId(asset.characterId);
          if (asset.characterId) setActivePage('characters');
          else if (asset.kind === 'video') setActivePage('video');
          else if (asset.kind === 'audio') setActivePage('audio');
          else if (asset.frameType === 'first' || asset.frameType === 'last') setActivePage('images');
          else setActivePage('storyboard');
        },
      },
      {
        id: 'rename',
        label: 'Rename',
        icon: <Edit3 className="w-3 h-3" />,
        dividerBefore: true,
        onSelect: () => {
          setInspectMediaId(asset.id);
          setRenamingAsset(true);
          setRenamingAssetValue(asset.name);
        },
      },
      {
        id: 'duplicate',
        label: 'Duplicate',
        icon: <Copy className="w-3 h-3" />,
        onSelect: () => {
          const copyId = duplicateMediaAsset(asset.id, folder);
          if (copyId) setInspectMediaId(copyId);
        },
      },
      {
        id: 'toggle-approved',
        label: isApproved ? 'Mark Draft' : 'Mark Approved',
        icon: <Check className="w-3 h-3 text-[#22C55E]" />,
        onSelect: () =>
          updateMediaAsset(asset.id, { status: isApproved ? 'draft' : 'approved' }),
      },
      {
        id: 'move-final',
        label: 'Move to 07_Final_Exports/Final',
        icon: <PackageCheck className="w-3 h-3 text-[#A1A1AA]" />,
        dividerBefore: true,
        onSelect: () => {
          updateMediaAsset(asset.id, { vaultFolder: '07_Final_Exports/Final' });
          setExpanded((p) => ({ ...p, '07_Final_Exports': true }));
        },
      },
      {
        id: 'delete',
        label: 'Delete',
        icon: <Trash2 className="w-3 h-3" />,
        danger: true,
        dividerBefore: true,
        onSelect: () => {
          deleteMediaAsset(asset.id);
          if (inspectMediaId === asset.id) setInspectMediaId(null);
        },
      },
    ];
    setContextMenu({ position: { x: e.clientX, y: e.clientY }, items });
  };

  const openFolderContextMenu = (e: React.MouseEvent, folderPath: string, customFolder?: VaultFolderItem) => {
    e.preventDefault();
    e.stopPropagation();
    const items: StudioContextMenuItem[] = [
      {
        id: 'upload-here',
        label: 'Upload File Here',
        icon: <Upload className="w-3 h-3" />,
        onSelect: () => {
          setUploadTargetFolder(folderPath);
          uploadRef.current?.click();
        },
      },
      {
        id: 'new-sub',
        label: 'New Subfolder Here',
        icon: <FolderPlus className="w-3 h-3" />,
        onSelect: () => {
          const root = folderPath.split('/')[0] as FolderId;
          setNewFolderParent(ROOT_FOLDERS.includes(root) ? root : '01_Ideas');
          setNewFolderOpen(true);
        },
      },
    ];
    if (customFolder) {
      items.push(
        {
          id: 'rename-folder',
          label: 'Rename Subfolder',
          icon: <Edit3 className="w-3 h-3" />,
          dividerBefore: true,
          onSelect: () => {
            setRenamingFolderId(customFolder.id);
            setRenamingFolderValue(customFolder.name);
          },
        },
        {
          id: 'delete-folder',
          label: 'Delete Subfolder',
          icon: <Trash2 className="w-3 h-3" />,
          danger: true,
          onSelect: () => deleteVaultFolder(customFolder.id),
        }
      );
    }
    setContextMenu({ position: { x: e.clientX, y: e.clientY }, items });
  };

  if (!open) {
    return (
      <div className="shrink-0 w-10 bg-[#101012] border-r border-[#303036] flex flex-col items-center py-2.5 gap-2">
        <button
          type="button"
          onClick={onToggle}
          title="Open Smart Asset Vault"
          className="w-7 h-7 rounded-[6px] bg-[#151518] hover:bg-[#1C1C20] border border-[#303036] flex items-center justify-center text-[#F4F4F5] cursor-pointer"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
        <span
          className="text-[9.5px] font-mono uppercase tracking-widest text-[#71717A] mt-2"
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

  const renderCustomSubfolders = (parentRoot: FolderId) => {
    const subs = customFolders.filter(
      (f) => f.parentPath === parentRoot || f.parentPath.startsWith(`${parentRoot}/`)
    );
    if (subs.length === 0) return null;
    return (
      <div className="mt-1 space-y-1">
        {subs.map((cf) => {
          const fullPath = cf.parentPath ? `${cf.parentPath}/${cf.name}` : cf.name;
          const folderAssets = data.allMedia.filter(
            (m) => inferVaultFolderFromMedia(m) === fullPath || m.customFolderId === cf.id
          );
          return (
            <div
              key={cf.id}
              onDragOver={(e) => {
                e.preventDefault();
                setDropTargetFolder(fullPath);
              }}
              onDragLeave={() => setDropTargetFolder((prev) => (prev === fullPath ? null : prev))}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDropTargetFolder(null);
                const movedMediaId = e.dataTransfer.getData('application/x-cx-vault-media-id');
                if (movedMediaId) {
                  updateMediaAsset(movedMediaId, { vaultFolder: fullPath, customFolderId: cf.id });
                } else if (e.dataTransfer.files.length > 0) {
                  void handleFiles(e.dataTransfer.files, fullPath);
                }
              }}
              onContextMenu={(e) => openFolderContextMenu(e, fullPath, cf)}
              className={`rounded border px-1.5 py-1 transition-colors ${
                dropTargetFolder === fullPath
                  ? 'border-[#F04B5B] bg-[#F04B5B]/10'
                  : 'border-white/[0.06] bg-white/[0.02]'
              }`}
            >
              {renamingFolderId === cf.id ? (
                <div className="flex items-center gap-1">
                  <input
                    value={renamingFolderValue}
                    onChange={(e) => setRenamingFolderValue(e.target.value)}
                    className="flex-1 h-6 px-1.5 rounded bg-[#08080A] border border-[#F04B5B]/60 text-[10.5px] text-white focus:outline-none"
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => {
                      renameVaultFolder(cf.id, renamingFolderValue);
                      setRenamingFolderId(null);
                    }}
                    className="h-6 px-1.5 rounded bg-[#F04B5B] text-white text-[10px] cursor-pointer"
                  >
                    Save
                  </button>
                </div>
              ) : (
                <div className="flex items-center justify-between gap-1 text-[10.5px] text-zinc-300">
                  <span className="flex items-center gap-1 min-w-0">
                    <Folder className="w-3 h-3 text-[#F04B5B] shrink-0" />
                    <span className="truncate font-medium">{cf.name}</span>
                  </span>
                  <span className="text-[9px] font-mono text-zinc-500">{folderAssets.length}</span>
                </div>
              )}
              {folderAssets.length > 0 && (
                <div className="pl-3 mt-1 space-y-0.5">
                  {folderAssets.map((m) => renderMediaRow(m))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const renderMediaRow = (m: MediaAssetItem) => {
    const broken = Boolean(m.missingBinary || (m.mediaId && missingSet.has(m.mediaId)));
    const selected = inspectMediaId === m.id;
    return (
      <button
        type="button"
        key={m.id}
        draggable
        onDragStart={(e) => e.dataTransfer.setData('application/x-cx-vault-media-id', m.id)}
        onContextMenu={(e) => openAssetContextMenu(e, m)}
        onClick={() => {
          setInspectMediaId(m.id);
          setRenamingAsset(false);
          setConfirmDeleteId(null);
        }}
        className={`w-full px-2 py-1 rounded text-left truncate flex items-center justify-between gap-1 cursor-pointer transition-colors ${
          selected
            ? 'bg-[#F04B5B]/15 border border-[#F04B5B]/45 text-white'
            : 'text-zinc-300 hover:bg-white/[0.05] border border-transparent'
        }`}
      >
        <span className="flex items-center gap-1.5 min-w-0">
          {broken && <AlertTriangle className="w-3 h-3 text-amber-400 shrink-0" />}
          <span className="truncate">{m.name}</span>
        </span>
        <span className="text-[9px] font-mono text-zinc-500 shrink-0">
          {m.format || m.kind.toUpperCase()}
        </span>
      </button>
    );
  };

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
        setDropTargetFolder(null);
        const movedMediaId = e.dataTransfer.getData('application/x-cx-vault-media-id');
        if (!movedMediaId && e.dataTransfer.files.length > 0) {
          void handleFiles(e.dataTransfer.files, uploadTargetFolder);
        }
      }}
      className={`shrink-0 bg-[#101012] border-r flex flex-col h-full min-h-0 overflow-hidden select-none min-w-[240px] max-w-[340px] transition-colors ${
        dragActive ? 'border-[#F04B5B] bg-[#F04B5B]/[0.04]' : 'border-[#303036]'
      }`}
    >
      {/* Header */}
      <div className="px-3 py-2.5 bg-[#151518] border-b border-[#303036] flex items-center justify-between gap-2 shrink-0">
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
            type="button"
            onClick={() => {
              setUploadTargetFolder(undefined);
              uploadRef.current?.click();
            }}
            title="Upload Media or Documents into Vault"
            className="w-6 h-6 rounded bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
          >
            <Upload className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setNewFolderOpen((v) => !v)}
            title="Create Custom Subfolder"
            className="w-6 h-6 rounded bg-white/[0.04] hover:bg-white/[0.09] flex items-center justify-center text-zinc-300 hover:text-white cursor-pointer"
          >
            <FolderPlus className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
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
            void handleFiles(e.target.files, uploadTargetFolder);
            setUploadTargetFolder(undefined);
            e.target.value = '';
          }}
          className="hidden"
        />
        <input
          ref={relinkRef}
          type="file"
          accept="image/*,video/*,audio/*"
          onChange={(e) => {
            if (relinkTargetId) {
              void handleRelinkFile(e.target.files?.[0], relinkTargetId);
            }
            e.target.value = '';
          }}
          className="hidden"
        />
      </div>

      {/* Search + Type Filter Pills + Scene & Status Filters */}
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
              type="button"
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
        <div className="grid grid-cols-2 gap-1">
          <select
            aria-label="Filter Vault by Scene"
            value={sceneFilter}
            onChange={(e) => setSceneFilter(e.target.value)}
            className="h-6 px-1.5 rounded bg-[#08080A] border border-white/[0.08] text-[10px] text-zinc-300 focus:outline-none focus:border-[#F04B5B]"
          >
            <option value="all">All Scenes</option>
            {project.scenes.map((sc) => (
              <option key={sc.id} value={sc.id}>
                {shotGraphId(sc)} · {sc.title}
              </option>
            ))}
          </select>
          <select
            aria-label="Filter Vault by Status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
            className="h-6 px-1.5 rounded bg-[#08080A] border border-white/[0.08] text-[10px] text-zinc-300 focus:outline-none focus:border-[#F04B5B]"
          >
            <option value="all">All Status</option>
            <option value="draft">Draft</option>
            <option value="approved">Approved</option>
            <option value="outdated">Outdated</option>
            <option value="rejected">Rejected</option>
          </select>
        </div>
        {newFolderOpen && (
          <div className="space-y-1 pt-1 border-t border-white/[0.06]">
            <select
              aria-label="Parent Root Folder"
              value={newFolderParent}
              onChange={(e) => setNewFolderParent(e.target.value as FolderId)}
              className="w-full h-6 px-1.5 rounded bg-[#08080A] border border-white/[0.08] text-[10px] text-zinc-300 focus:outline-none"
            >
              {ROOT_FOLDERS.map((rf) => (
                <option key={rf} value={rf}>
                  Inside {rf}
                </option>
              ))}
            </select>
            <div className="flex items-center gap-1">
              <input
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                placeholder="Subfolder name..."
                className="flex-1 h-7 px-2 rounded bg-[#08080A] border border-white/[0.1] text-[11px] text-white focus:outline-none focus:border-[#F04B5B]"
              />
              <button
                type="button"
                onClick={() => {
                  if (newFolderName.trim()) {
                    createVaultFolder(newFolderName.trim(), newFolderParent);
                    setExpanded((p) => ({ ...p, [newFolderParent]: true }));
                    setNewFolderName('');
                    setNewFolderOpen(false);
                  }
                }}
                className="h-7 px-2 rounded bg-[#F04B5B] hover:bg-[#DC2626] text-[10.5px] font-medium text-white cursor-pointer"
              >
                Add
              </button>
            </div>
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
            count={data.ideaDocs.length + data.ideasMedia.length}
            open={expanded['01_Ideas']}
            isDropHighlighted={dropTargetFolder === '01_Ideas'}
            onToggle={() => toggleFolder('01_Ideas')}
            onContextMenu={(e) => openFolderContextMenu(e, '01_Ideas')}
            onDropMedia={(id) => updateMediaAsset(id, { vaultFolder: '01_Ideas' })}
            onDropFiles={(files) => void handleFiles(files, '01_Ideas')}
            onDragHover={(over) => setDropTargetFolder(over ? '01_Ideas' : null)}
            icon={<Lightbulb className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {(project.ideaAssetFolders ?? []).map((f) => (
              <div
                key={f.id}
                className="px-2 py-0.5 text-[10px] font-mono text-zinc-500 flex items-center gap-1"
              >
                <Folder className="w-3 h-3" />
                <span className="truncate">{f.name}</span>
              </div>
            ))}
            {data.ideaDocs.length === 0 && data.ideasMedia.length === 0 ? (
              <EmptyRow label="No saved idea docs" onClick={() => jumpTo('brainstorm')} />
            ) : (
              <>
                {data.ideaDocs.map((doc) => (
                  <button
                    type="button"
                    key={doc.id}
                    onClick={() => jumpTo('brainstorm')}
                    className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.06] truncate flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="truncate">{doc.title}</span>
                    <span className="text-[9.5px] font-mono text-zinc-500 shrink-0">
                      {doc.category}
                    </span>
                  </button>
                ))}
                {data.ideasMedia
                  .filter((m) => inferVaultFolderFromMedia(m) === '01_Ideas')
                  .map((m) => renderMediaRow(m))}
              </>
            )}
            {renderCustomSubfolders('01_Ideas')}
          </FolderSection>
        )}

        {showFolder('cast') && (
          <FolderSection
            id="02_Cast"
            label="02_Cast"
            count={data.cast.length + data.castMedia.length}
            open={expanded['02_Cast']}
            isDropHighlighted={dropTargetFolder === '02_Cast'}
            onToggle={() => toggleFolder('02_Cast')}
            onContextMenu={(e) => openFolderContextMenu(e, '02_Cast')}
            onDropMedia={(id) => updateMediaAsset(id, { vaultFolder: '02_Cast' })}
            onDropFiles={(files) => void handleFiles(files, '02_Cast')}
            onDragHover={(over) => setDropTargetFolder(over ? '02_Cast' : null)}
            icon={<Users className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.cast.length === 0 && data.castMedia.length === 0 ? (
              <EmptyRow label="Add cast in Cast Studio" onClick={() => jumpTo('characters')} />
            ) : (
              <>
                {data.cast.map((ch) => {
                  const selected = ch.id === selectedCharacterId;
                  return (
                    <button
                      type="button"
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
                      <span className="flex items-center gap-1.5 shrink-0">
                        {selected && (
                          <span className="px-1.5 py-0.5 rounded bg-[#F04B5B]/20 border border-[#F04B5B]/45 text-[9px] font-medium text-[#FCA5A5]">
                            Selected
                          </span>
                        )}
                        <span className="text-[9px] font-mono text-zinc-400">
                          {characterGraphId(project, ch.id)} v{ch.version ?? 1}
                        </span>
                      </span>
                    </button>
                  );
                })}
                {data.castMedia
                  .filter((m) => inferVaultFolderFromMedia(m) === '02_Cast')
                  .map((m) => renderMediaRow(m))}
              </>
            )}
            {renderCustomSubfolders('02_Cast')}
          </FolderSection>
        )}

        {showFolder('boards') && (
          <FolderSection
            id="03_Storyboards"
            label="03_Storyboards"
            count={data.boards.length + data.boardMedia.length}
            open={expanded['03_Storyboards']}
            isDropHighlighted={dropTargetFolder === '03_Storyboards'}
            onToggle={() => toggleFolder('03_Storyboards')}
            onContextMenu={(e) => openFolderContextMenu(e, '03_Storyboards')}
            onDropMedia={(id) => updateMediaAsset(id, { vaultFolder: '03_Storyboards' })}
            onDropFiles={(files) => void handleFiles(files, '03_Storyboards')}
            onDragHover={(over) => setDropTargetFolder(over ? '03_Storyboards' : null)}
            icon={<Clapperboard className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.boards.length === 0 && data.boardMedia.length === 0 ? (
              <EmptyRow label="No shots planned" onClick={() => jumpTo('storyboard')} />
            ) : (
              <>
                {data.storyboardGroups.map(([scn, groupShots]) => (
                  <div key={scn} className="space-y-0.5">
                    <div className="px-1.5 pt-1 text-[9.5px] font-mono text-zinc-500">
                      {scn.replace('-', '_')}
                    </div>
                    {groupShots.map((sc) => (
                      <button
                        type="button"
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
                    ))}
                  </div>
                ))}
                {data.boardMedia.filter((m) => !isInCustomSubfolder(m)).map((m) => renderMediaRow(m))}
              </>
            )}
            {renderCustomSubfolders('03_Storyboards')}
          </FolderSection>
        )}

        {showFolder('keyframes') && (
          <FolderSection
            id="04_Keyframes"
            label="04_Keyframes"
            count={data.keyframeFrameCount}
            open={expanded['04_Keyframes']}
            isDropHighlighted={dropTargetFolder === '04_Keyframes'}
            onToggle={() => toggleFolder('04_Keyframes')}
            onContextMenu={(e) => openFolderContextMenu(e, '04_Keyframes')}
            onDropMedia={(id) => updateMediaAsset(id, { vaultFolder: '04_Keyframes' })}
            onDropFiles={(files) => void handleFiles(files, '04_Keyframes')}
            onDragHover={(over) => setDropTargetFolder(over ? '04_Keyframes' : null)}
            icon={<ImageIcon className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.keyframes.length === 0 && data.keyframeMedia.length === 0 ? (
              <EmptyRow label="No generated keyframes" onClick={() => jumpTo('images')} />
            ) : (
              <>
                {data.keyframeGroups.map(([scn, groupShots]) => (
                  <div key={scn} className="space-y-0.5">
                    <div className="px-1.5 pt-1 text-[9.5px] font-mono text-zinc-500">
                      {scn.replace('-', '_')}
                    </div>
                    {groupShots.map((sc) => (
                      <button
                        type="button"
                        key={sc.id}
                        onClick={() => {
                          setSelectedSceneId(sc.id);
                          jumpTo('images');
                        }}
                        className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                      >
                        <span className="truncate">
                          {shotGraphId(sc).replace('-', '_')} · {sc.title}
                        </span>
                        <span className="text-[9.5px] font-mono text-emerald-300 shrink-0">
                          {(sc.startFrame.imageUrl ? 1 : 0) + (sc.endFrame.imageUrl ? 1 : 0)}/2
                          {(sc.frameVersions?.length ?? 0) > 0 ? ` · ${sc.frameVersions?.length}v` : ''}
                        </span>
                      </button>
                    ))}
                  </div>
                ))}
                {data.keyframeMedia
                  .filter((m) => !isInCustomSubfolder(m))
                  .map((m) => renderMediaRow(m))}
              </>
            )}
            {renderCustomSubfolders('04_Keyframes')}
          </FolderSection>
        )}

        {showFolder('video') && (
          <FolderSection
            id="05_Generated_Video"
            label="05_Generated_Video"
            count={data.videos.length + data.videoMedia.length}
            open={expanded['05_Generated_Video']}
            isDropHighlighted={dropTargetFolder === '05_Generated_Video'}
            onToggle={() => toggleFolder('05_Generated_Video')}
            onContextMenu={(e) => openFolderContextMenu(e, '05_Generated_Video')}
            onDropMedia={(id) => updateMediaAsset(id, { vaultFolder: '05_Generated_Video' })}
            onDropFiles={(files) => void handleFiles(files, '05_Generated_Video')}
            onDragHover={(over) => setDropTargetFolder(over ? '05_Generated_Video' : null)}
            icon={<Film className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.videos.length === 0 && data.videoMedia.length === 0 ? (
              <EmptyRow label="No rendered video clips" onClick={() => jumpTo('video')} />
            ) : (
              <>
                {data.videos.map((sc) => (
                  <button
                    type="button"
                    key={sc.id}
                    onClick={() => {
                      setSelectedSceneId(sc.id);
                      jumpTo('video');
                    }}
                    className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="truncate">
                      {shotGraphId(sc).replace('-', '_')} · {sc.title}
                    </span>
                    <span className="text-[9.5px] font-mono text-zinc-500 shrink-0">
                      {sc.durationSec}s
                      {(sc.videoVersions?.length ?? 0) > 0 ? ` · ${sc.videoVersions?.length}v` : ''}
                    </span>
                  </button>
                ))}
                {data.videoMedia.filter((m) => !isInCustomSubfolder(m)).map((m) => renderMediaRow(m))}
              </>
            )}
            {renderCustomSubfolders('05_Generated_Video')}
          </FolderSection>
        )}

        {showFolder('audio') && (
          <FolderSection
            id="06_Audio_Tracks"
            label="06_Audio_Tracks"
            count={data.audio.length + data.audioMedia.length}
            open={expanded['06_Audio_Tracks']}
            isDropHighlighted={dropTargetFolder === '06_Audio_Tracks'}
            onToggle={() => toggleFolder('06_Audio_Tracks')}
            onContextMenu={(e) => openFolderContextMenu(e, '06_Audio_Tracks')}
            onDropMedia={(id) => updateMediaAsset(id, { vaultFolder: '06_Audio_Tracks' })}
            onDropFiles={(files) => void handleFiles(files, '06_Audio_Tracks')}
            onDragHover={(over) => setDropTargetFolder(over ? '06_Audio_Tracks' : null)}
            icon={<Music className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.audio.length === 0 && data.audioMedia.length === 0 ? (
              <EmptyRow label="No audio tracks yet" onClick={() => jumpTo('audio')} />
            ) : (
              AUDIO_BUCKETS.map((bucket) => {
                const bucketClips = data.audio.filter(
                  (c) => classifyAudioBucket(c.type, c.name) === bucket
                );
                const bucketMedia = data.audioMedia.filter(
                  (m) => classifyAudioBucket(m.kind, m.name, m.vaultFolder) === bucket
                );
                if (bucketClips.length === 0 && bucketMedia.length === 0) return null;
                return (
                  <div key={bucket} className="space-y-0.5">
                    <div className="px-1.5 pt-1 text-[9.5px] font-mono text-zinc-500">
                      {bucket} ({bucketClips.length + bucketMedia.length})
                    </div>
                    {bucketClips.map((clip) => (
                      <button
                        type="button"
                        key={clip.id}
                        onClick={() => jumpTo('audio')}
                        className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                      >
                        <span className="truncate">{clip.name}</span>
                        <span className="text-[9.5px] font-mono text-zinc-500 uppercase shrink-0">
                          {clip.durationSec}s
                        </span>
                      </button>
                    ))}
                    {bucketMedia.map((m) => renderMediaRow(m))}
                  </div>
                );
              })
            )}
            {renderCustomSubfolders('06_Audio_Tracks')}
          </FolderSection>
        )}

        {showFolder('exports') && (
          <FolderSection
            id="07_Final_Exports"
            label="07_Final_Exports"
            count={data.exportItems.length + data.snapshots.length + data.exportMedia.length}
            open={expanded['07_Final_Exports']}
            isDropHighlighted={dropTargetFolder === '07_Final_Exports'}
            onToggle={() => toggleFolder('07_Final_Exports')}
            onContextMenu={(e) => openFolderContextMenu(e, '07_Final_Exports')}
            onDropMedia={(id) => updateMediaAsset(id, { vaultFolder: '07_Final_Exports/Drafts' })}
            onDropFiles={(files) => void handleFiles(files, '07_Final_Exports/Drafts')}
            onDragHover={(over) => setDropTargetFolder(over ? '07_Final_Exports' : null)}
            icon={<PackageCheck className="w-3.5 h-3.5 text-zinc-400" />}
          >
            {data.exportItems.length === 0 &&
            data.snapshots.length === 0 &&
            data.exportMedia.length === 0 ? (
              <EmptyRow label="Open Export Studio" onClick={() => jumpTo('deliver')} />
            ) : (
              <>
                {EXPORT_BUCKETS.map((bucket) => {
                  const items = data.exportItems.filter((e) => e.folderBucket === bucket);
                  const media = data.exportMedia.filter((m) =>
                    inferVaultFolderFromMedia(m).endsWith(`/${bucket}`)
                  );
                  if (items.length === 0 && media.length === 0) return null;
                  return (
                    <div key={bucket} className="space-y-0.5">
                      <div className="px-1.5 pt-1 text-[9.5px] font-mono text-zinc-500">
                        {bucket} ({items.length + media.length})
                      </div>
                      {items.map((ex) => (
                        <button
                          type="button"
                          key={ex.id}
                          onClick={() => jumpTo('deliver')}
                          className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                        >
                          <span className="truncate">{ex.fileName}</span>
                          <span className="text-[9.5px] font-mono text-emerald-300 shrink-0">
                            {ex.resolution}
                          </span>
                        </button>
                      ))}
                      {media.map((m) => renderMediaRow(m))}
                    </div>
                  );
                })}
                {data.snapshots.map((sn) => (
                  <button
                    type="button"
                    key={sn.id}
                    onClick={() => jumpTo('deliver')}
                    className="w-full px-2 py-1 rounded text-left text-zinc-300 hover:bg-white/[0.05] truncate flex items-center justify-between gap-1 cursor-pointer"
                  >
                    <span className="truncate">{sn.label}</span>
                    <span className="text-[9.5px] font-mono text-zinc-500 shrink-0">
                      {sn.versionLabel}
                    </span>
                  </button>
                ))}
              </>
            )}
            {renderCustomSubfolders('07_Final_Exports')}
          </FolderSection>
        )}
      </div>

      {/* Detailed Asset Inspector */}
      {inspectMedia && (
        <div className="p-2.5 border-t border-white/[0.08] bg-[#08080A] space-y-2 shrink-0 max-h-[340px] overflow-y-auto">
          <div className="flex items-center justify-between gap-2">
            {renamingAsset ? (
              <div className="flex items-center gap-1 flex-1 min-w-0">
                <input
                  value={renamingAssetValue}
                  onChange={(e) => setRenamingAssetValue(e.target.value)}
                  className="flex-1 h-6 px-1.5 rounded bg-[#111115] border border-[#F04B5B]/60 text-[10.5px] text-white focus:outline-none min-w-0"
                  autoFocus
                />
                <button
                  type="button"
                  onClick={() => {
                    if (renamingAssetValue.trim()) {
                      updateMediaAsset(inspectMedia.id, { name: renamingAssetValue.trim() });
                    }
                    setRenamingAsset(false);
                  }}
                  className="h-6 px-1.5 rounded bg-[#F04B5B] text-white text-[10px] cursor-pointer"
                >
                  Save
                </button>
              </div>
            ) : (
              <span className="text-[11px] font-medium text-white truncate">
                {inspectMedia.name}
              </span>
            )}
            <div className="flex items-center gap-1 shrink-0">
              {!renamingAsset && (
                <button
                  type="button"
                  onClick={() => {
                    setRenamingAsset(true);
                    setRenamingAssetValue(inspectMedia.name);
                  }}
                  title="Rename Asset"
                  className="w-5 h-5 rounded bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setInspectMediaId(null);
                  setConfirmDeleteId(null);
                  setRenamingAsset(false);
                }}
                title="Close Inspector"
                className="w-5 h-5 rounded bg-white/[0.06] hover:bg-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          </div>

          {(inspectMedia.missingBinary ||
            (inspectMedia.mediaId && missingSet.has(inspectMedia.mediaId)) ||
            !inspectMedia.url) && (
            <div className="p-2 rounded bg-amber-500/12 border border-amber-400/35 text-[10px] text-amber-200 flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 min-w-0">
                <AlertTriangle className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span className="truncate">Local media binary unavailable</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setRelinkTargetId(inspectMedia.id);
                  relinkRef.current?.click();
                }}
                className="px-2 py-0.5 rounded bg-amber-500/25 hover:bg-amber-500/40 text-amber-100 font-medium inline-flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <RefreshCw className="w-2.5 h-2.5" />
                <span>Relink</span>
              </button>
            </div>
          )}

          {inspectMedia.url && inspectMedia.kind === 'image' && (
            <img
              src={inspectMedia.url}
              alt={inspectMedia.name}
              className="w-full h-24 object-cover rounded border border-white/[0.08]"
            />
          )}
          {inspectMedia.url && inspectMedia.kind === 'video' && (
            <video
              src={inspectMedia.url}
              controls
              className="w-full h-24 rounded border border-white/[0.08] bg-black"
            />
          )}
          {inspectMedia.url && inspectMedia.kind === 'audio' && (
            <audio src={inspectMedia.url} controls className="w-full h-8" />
          )}

          <div className="grid grid-cols-2 gap-x-2 gap-y-1 text-[9.5px] font-mono text-zinc-400 bg-white/[0.02] p-1.5 rounded border border-white/[0.06]">
            <span>Size: {inspectMedia.sizeBytes ? formatBytes(inspectMedia.sizeBytes) : '—'}</span>
            <span>Format: {inspectMedia.format || inspectMedia.kind.toUpperCase()}</span>
            <span>
              Dims:{' '}
              {inspectMedia.width && inspectMedia.height
                ? `${inspectMedia.width}×${inspectMedia.height}`
                : '—'}
            </span>
            <span>
              Dur: {inspectMedia.durationSec ? `${inspectMedia.durationSec}s` : '—'}
            </span>
            <span className="col-span-2 truncate">
              Created: {new Date(inspectMedia.createdAt).toLocaleString()}
            </span>
            <span className="col-span-2 truncate">
              Link: {inspectMedia.shotLabel || inspectMedia.sceneId || inspectMedia.characterId || inspectMedia.bin} · {inspectVersionCount} ver
            </span>
          </div>

          <div className="flex items-center gap-1">
            <select
              aria-label="Asset Folder Location"
              value={inferVaultFolderFromMedia(inspectMedia)}
              onChange={(e) =>
                updateMediaAsset(inspectMedia.id, { vaultFolder: e.target.value })
              }
              className="flex-1 h-6 px-1.5 rounded bg-[#111115] border border-white/[0.1] text-[10px] text-zinc-200 focus:outline-none truncate"
            >
              {availableFolderPaths.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <select
              aria-label="Asset Approval Status"
              value={inspectMedia.status ?? 'draft'}
              onChange={(e) =>
                updateMediaAsset(inspectMedia.id, {
                  status: e.target.value as MediaAssetItem['status'],
                })
              }
              className="w-24 h-6 px-1.5 rounded bg-[#111115] border border-white/[0.1] text-[10px] text-zinc-200 focus:outline-none"
            >
              <option value="draft">Draft</option>
              <option value="approved">Approved</option>
              <option value="outdated">Outdated</option>
              <option value="rejected">Rejected</option>
            </select>
          </div>

          <div className="flex items-center justify-between gap-1.5 text-[10px] text-zinc-400">
            <StudioStatusBadge status={inspectMedia.status ?? 'draft'} />
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  const copyId = duplicateMediaAsset(inspectMedia.id);
                  if (copyId) setInspectMediaId(copyId);
                }}
                title="Duplicate Asset"
                className="px-2 py-1 rounded bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <Copy className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => {
                  if (!inspectMedia.url) return;
                  const a = document.createElement('a');
                  a.href = inspectMedia.url;
                  a.download = inspectMedia.name;
                  a.click();
                }}
                disabled={!inspectMedia.url}
                title="Download Asset"
                className="px-2 py-1 rounded bg-white/[0.05] hover:bg-white/[0.1] disabled:opacity-40 text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
              >
                <Download className="w-3 h-3" />
              </button>
              {confirmDeleteId === inspectMedia.id ? (
                <button
                  type="button"
                  onClick={() => {
                    deleteMediaAsset(inspectMedia.id);
                    setInspectMediaId(null);
                    setConfirmDeleteId(null);
                  }}
                  className="px-2 py-1 rounded bg-rose-600 hover:bg-rose-500 text-white font-medium cursor-pointer"
                >
                  Confirm
                </button>
              ) : (
                <button
                  type="button"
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

      <StudioContextMenu
        position={contextMenu?.position ?? null}
        items={contextMenu?.items ?? []}
        onClose={() => setContextMenu(null)}
      />
    </aside>
  );
}

function FolderSection({
  label,
  count,
  open,
  isDropHighlighted,
  onToggle,
  onContextMenu,
  onDropMedia,
  onDropFiles,
  onDragHover,
  icon,
  children,
}: {
  id: FolderId;
  label: string;
  count: number;
  open: boolean;
  isDropHighlighted?: boolean;
  onToggle: () => void;
  onContextMenu?: (e: React.MouseEvent) => void;
  onDropMedia?: (mediaId: string) => void;
  onDropFiles?: (files: FileList) => void;
  onDragHover?: (over: boolean) => void;
  icon: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div
      className="space-y-0.5"
      onDragOver={(e) => {
        e.preventDefault();
        onDragHover?.(true);
      }}
      onDragLeave={() => onDragHover?.(false)}
      onDrop={(e) => {
        e.preventDefault();
        e.stopPropagation();
        onDragHover?.(false);
        const movedMediaId = e.dataTransfer.getData('application/x-cx-vault-media-id');
        if (movedMediaId) {
          onDropMedia?.(movedMediaId);
        } else if (e.dataTransfer.files.length > 0) {
          onDropFiles?.(e.dataTransfer.files);
        }
      }}
    >
      <button
        type="button"
        onClick={onToggle}
        onContextMenu={onContextMenu}
        className={`w-full px-2 py-1.5 rounded-md flex items-center justify-between gap-2 text-left transition-colors cursor-pointer ${
          isDropHighlighted
            ? 'bg-[#F04B5B]/20 border border-[#F04B5B]/50 text-white'
            : open
              ? 'bg-white/[0.06] border border-transparent text-white'
              : 'text-zinc-300 border border-transparent hover:bg-white/[0.04]'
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
      type="button"
      onClick={onClick}
      className="w-full px-2 py-1 rounded text-left text-[10.5px] text-zinc-500 hover:text-zinc-300 hover:bg-white/[0.04] cursor-pointer"
    >
      {label} &rarr;
    </button>
  );
}
