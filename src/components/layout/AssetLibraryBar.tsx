import { useEffect, useRef, useState } from 'react';
import {
  Camera,
  Database,
  Film,
  Flag,
  FolderKanban,
  Image as ImageIcon,
  Music,
  Play,
  Plus,
  Search,
  Trash2,
  Upload,
  Users,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { getClipColorClasses } from '../../utils/colorFilter';
import { deleteMediaBlob, formatBytes, getMediaStorageStats, saveMediaBlob } from '../../utils/mediaDb';
import { extractWaveformPeaksFromBlob } from '../../utils/audioTools';

type LibraryBin = 'all' | 'scenes' | 'cast' | 'media' | 'audio' | 'stills';

export function AssetLibraryBar({
  open,
  width,
  onClose,
}: {
  open: boolean;
  width: number;
  onClose: () => void;
}) {
  const {
    project,
    selectedSceneId,
    setSelectedSceneId,
    setSelectedCharacterId,
    setPlayheadSec,
    setActivePage,
    addScene,
    updateScene,
    addMediaAsset,
    deleteMediaAsset,
    addAudioClip,
    updateColorGrade,
    deleteColorStill,
  } = useStudioStore();

  const [bin, setBin] = useState<LibraryBin>('all');
  const [search, setSearch] = useState('');
  const [dbStats, setDbStats] = useState<{ count: number; totalBytes: number }>({ count: 0, totalBytes: 0 });
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    getMediaStorageStats().then(setDbStats);
  }, [open, project.mediaLibrary?.length, project.audioClips.length]);

  if (!open) return null;

  const q = search.toLowerCase();
  const activeScene =
    project.scenes.find((s) => s.id === selectedSceneId) ?? project.scenes[0];

  const handleUploadFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    for (const file of files) {
      const kind = file.type.startsWith('video/')
        ? 'video'
        : file.type.startsWith('audio/')
          ? 'audio'
          : 'image';

      // Save all uploaded files permanently to IndexedDB!
      const { mediaId, objectUrl } = await saveMediaBlob(file, file.name);
      addMediaAsset({
        name: file.name,
        kind,
        url: objectUrl,
        mediaId,
        bin: 'Uploaded',
      });

      if (kind === 'audio') {
        const { peaks, durationSec } = await extractWaveformPeaksFromBlob(file);
        addAudioClip({
          name: file.name.replace(/\.[^.]+$/, ''),
          type: 'music',
          promptOrText: `Imported file: ${file.name}`,
          audioUrl: objectUrl,
          audioMediaId: mediaId,
          waveformPeaks: peaks,
          startTimeSec: 0,
          durationSec,
          volume: 82,
          muted: false,
          solo: false,
        });
      }
    }
    e.target.value = '';
    setBin('media');
    getMediaStorageStats().then(setDbStats);
  };

  const getSceneStartSec = (sceneId: string) => {
    let acc = 0;
    for (const s of project.scenes) {
      if (s.id === sceneId) return acc;
      acc += s.durationSec;
    }
    return 0;
  };

  const mediaAssets = (project.mediaLibrary ?? []).filter((m) =>
    m.name.toLowerCase().includes(q)
  );
  const scenes = project.scenes.filter((s) =>
    `${s.title} ${s.description}`.toLowerCase().includes(q)
  );
  const characters = project.characters.filter((c) =>
    `${c.name} ${c.role}`.toLowerCase().includes(q)
  );
  const audioClips = project.audioClips.filter((a) =>
    `${a.name} ${a.promptOrText}`.toLowerCase().includes(q)
  );
  const stills = (project.colorStills ?? []).filter((st) =>
    st.name.toLowerCase().includes(q)
  );

  const auditionText = (text: string) => {
    if (!text.trim() || typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(new SpeechSynthesisUtterance(text));
  };

  return (
    <aside
      style={{ width: `${width}px` }}
      className="shrink-0 bg-[#15161b] border-r border-[#292c36] flex flex-col h-full select-none min-w-[220px] max-w-[460px]"
    >
      {/* Header */}
      <div className="resolve-panel-header h-9 px-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <FolderKanban className="w-3.5 h-3.5 text-[#f25f64] shrink-0" />
          <span className="text-xs font-semibold text-zinc-100 truncate">Asset Library</span>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <input
            ref={fileRef}
            type="file"
            multiple
            accept="image/*,video/*,audio/*"
            onChange={handleUploadFiles}
            className="hidden"
          />
          <button
            onClick={() => fileRef.current?.click()}
            className="btn-studio btn-secondary btn-pill px-2 py-0.5 text-[10px]"
            title="Import Image, Video or Audio into Global Pool"
          >
            <Upload className="w-3 h-3 text-cyan-400" /> Import
          </button>
          <button onClick={onClose} className="btn-studio btn-ghost p-1" title="Hide Asset Library (Ctrl+B)">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Search + Bins Tabs */}
      <div className="p-2 border-b border-[#262933] space-y-2 bg-[#131419]">
        <div className="relative">
          <Search className="w-3 h-3 absolute left-2.5 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter scenes, cast, media, stills..."
            className="w-full studio-input rounded-full pl-7 pr-2.5 py-1 text-[11px] text-zinc-200"
          />
        </div>

        <div className="flex flex-wrap gap-1">
          {(
            [
              ['all', 'All'],
              ['scenes', `Scenes (${project.scenes.length})`],
              ['cast', `Cast (${project.characters.length})`],
              ['media', `Media (${(project.mediaLibrary ?? []).length})`],
              ['audio', `Audio (${project.audioClips.length})`],
              ['stills', `Stills (${(project.colorStills ?? []).length})`],
            ] as [LibraryBin, string][]
          ).map(([id, label]) => (
            <button
              key={id}
              onClick={() => setBin(id)}
              className={`btn-studio btn-pill px-2 py-0.5 text-[10px] ${
                bin === id ? 'btn-primary' : 'btn-secondary !text-zinc-400'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Unified Live Assets Feed */}
      <div className="flex-1 overflow-y-auto p-2 space-y-3 text-xs">
        {/* SCENES BIN */}
        {(bin === 'all' || bin === 'scenes') && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              <span className="flex items-center gap-1">
                <Film className="w-3 h-3 text-sky-400" /> Scenes / Clips
              </span>
              <button
                onClick={() => addScene()}
                className="text-zinc-400 hover:text-white cursor-pointer"
                title="Add Scene"
              >
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <div className="space-y-1">
              {scenes.map((s) => {
                const thumb = s.startFrame.upscaledUrl || s.startFrame.imageUrl;
                const tagStyle = getClipColorClasses(s.colorTag);
                return (
                  <button
                    key={s.id}
                    onClick={() => {
                      setSelectedSceneId(s.id);
                      setPlayheadSec(getSceneStartSec(s.id));
                    }}
                    className={`w-full p-1.5 rounded-md border flex items-center gap-2 text-left transition-all cursor-pointer ${
                      selectedSceneId === s.id
                        ? 'bg-[#242733] border-[#e5484d] text-white'
                        : 'bg-[#111217] border-[#262934] text-zinc-300 hover:border-zinc-500'
                    }`}
                  >
                    <span className={`w-1 self-stretch rounded-full shrink-0 ${tagStyle.bar}`} />
                    <div className="w-12 h-7 rounded-xs bg-[#0a0b0e] overflow-hidden shrink-0 flex items-center justify-center">
                      {thumb ? (
                        <img src={thumb} alt="" className="w-full h-full object-cover" />
                      ) : (
                        <Film className="w-3 h-3 text-zinc-600" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="text-[11px] font-medium truncate flex items-center gap-1">
                        <span>S{s.order} {s.title}</span>
                        {s.flagged && <Flag className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />}
                      </div>
                      <div className="text-[9px] font-mono text-zinc-500">
                        {s.durationSec}s • {s.videoUrl ? 'VID' : thumb ? 'IMG' : 'SCRIPT'}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* UPLOADED / SHARED MEDIA BIN */}
        {(bin === 'all' || bin === 'media') && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400">
              <span className="flex items-center gap-1">
                <ImageIcon className="w-3 h-3 text-cyan-400" /> Imported Media
              </span>
              <button
                onClick={() => fileRef.current?.click()}
                className="text-cyan-400 hover:text-cyan-300 text-[10px] cursor-pointer"
              >
                + Upload
              </button>
            </div>
            {mediaAssets.length === 0 ? (
              <div className="p-2.5 rounded-md border border-dashed border-[#2b2e3a] text-[10px] text-zinc-500 text-center">
                Import images, videos, or audio to reuse across all pages.
              </div>
            ) : (
              <div className="space-y-1.5">
                {mediaAssets.map((item) => (
                  <div
                    key={item.id}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData(
                        'application/x-creatorx-drag',
                        JSON.stringify({
                          dragType: 'media',
                          kind: item.kind,
                          name: item.name,
                          url: item.url,
                          mediaId: item.mediaId,
                        })
                      );
                      e.dataTransfer.effectAllowed = 'copy';
                    }}
                    title="Drag onto Edit Timeline or click buttons below"
                    className="p-2 rounded-md bg-[#111217] border border-[#272a35] space-y-1.5 cursor-grab active:cursor-grabbing hover:border-cyan-500/50"
                  >
                    <div className="flex items-center gap-2">
                      {item.kind === 'image' ? (
                        <img src={item.url} alt={item.name} className="w-10 h-7 rounded-xs object-cover shrink-0" />
                      ) : (
                        <div className="w-10 h-7 rounded-xs bg-[#1d2029] flex items-center justify-center shrink-0">
                          {item.kind === 'video' ? (
                            <Film className="w-3.5 h-3.5 text-cyan-400" />
                          ) : (
                            <Music className="w-3.5 h-3.5 text-emerald-400" />
                          )}
                        </div>
                      )}
                      <div className="min-w-0 flex-1">
                        <div className="text-[11px] text-zinc-200 truncate">{item.name}</div>
                        <div className="text-[9px] text-zinc-500 uppercase">
                          {item.kind} {item.mediaId ? '• Vault' : ''}
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          if (item.mediaId) deleteMediaBlob(item.mediaId);
                          deleteMediaAsset(item.id);
                          getMediaStorageStats().then(setDbStats);
                        }}
                        className="text-zinc-600 hover:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>

                    {/* 1-Click Apply to Active Scene across ALL pages */}
                    {item.kind === 'image' && activeScene && (
                      <div className="flex gap-1">
                        <button
                          onClick={() =>
                            updateScene(activeScene.id, {
                              startFrame: { ...activeScene.startFrame, imageUrl: item.url, status: 'ready' },
                            })
                          }
                          className="flex-1 btn-studio btn-secondary py-0.5 text-[9px]"
                        >
                          → S{activeScene.order} Start
                        </button>
                        <button
                          onClick={() =>
                            updateScene(activeScene.id, {
                              endFrame: { ...activeScene.endFrame, imageUrl: item.url, status: 'ready' },
                            })
                          }
                          className="flex-1 btn-studio btn-secondary py-0.5 text-[9px]"
                        >
                          → S{activeScene.order} End
                        </button>
                      </div>
                    )}
                    {item.kind === 'video' && activeScene && (
                      <button
                        onClick={() =>
                          updateScene(activeScene.id, {
                            videoUrl: item.url,
                            videoMediaId: item.mediaId,
                            videoStatus: 'ready',
                          })
                        }
                        className="w-full btn-studio btn-secondary py-0.5 text-[9px]"
                      >
                        → Assign to Scene {activeScene.order} Video
                      </button>
                    )}
                    {item.kind === 'audio' && (
                      <button
                        onClick={() =>
                          addAudioClip({
                            name: item.name,
                            type: 'music',
                            promptOrText: 'Imported audio file',
                            audioUrl: item.url,
                            audioMediaId: item.mediaId,
                            startTimeSec: 0,
                            durationSec: 10,
                            volume: 80,
                            muted: false,
                            solo: false,
                          })
                        }
                        className="w-full btn-studio btn-secondary py-0.5 text-[9px]"
                      >
                        + Add to Fairlight Timeline
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* CAST BIN */}
        {(bin === 'all' || bin === 'cast') && characters.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
              <Users className="w-3 h-3 text-violet-400" /> Cast / Characters
            </div>
            <div className="space-y-1">
              {characters.map((c) => (
                <button
                  key={c.id}
                  onClick={() => {
                    setSelectedCharacterId(c.id);
                    setActivePage('characters');
                  }}
                  className="w-full p-1.5 rounded-md bg-[#111217] border border-[#262934] hover:border-violet-400/50 flex items-center gap-2 text-left cursor-pointer"
                >
                  <div className="w-7 h-7 rounded bg-[#1a1c24] overflow-hidden shrink-0 flex items-center justify-center text-[9px] font-bold text-zinc-400">
                    {c.referenceImageUrl ? (
                      <img src={c.upscaledImageUrl || c.referenceImageUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      c.name.slice(0, 2).toUpperCase()
                    )}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="text-[11px] font-medium text-zinc-200 truncate">{c.name}</div>
                    <div className="text-[9px] text-zinc-500 truncate">{c.role}</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* AUDIO BIN */}
        {(bin === 'all' || bin === 'audio') && audioClips.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
              <Music className="w-3 h-3 text-emerald-400" /> Audio Clips
            </div>
            <div className="space-y-1">
              {audioClips.map((a) => (
                <div
                  key={a.id}
                  className="p-1.5 rounded-md bg-[#111217] border border-[#262934] flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-[11px] text-zinc-200 truncate">{a.name}</div>
                    <div className="text-[9px] text-zinc-500 uppercase">
                      {a.type} • {a.durationSec}s
                    </div>
                  </div>
                  {a.type === 'voiceover' && (
                    <button
                      onClick={() => auditionText(a.promptOrText)}
                      className="btn-studio btn-secondary p-1"
                      title="Audition Voiceover"
                    >
                      <Play className="w-2.5 h-2.5 text-emerald-400" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* COLOR STILLS BIN */}
        {(bin === 'all' || bin === 'stills') && stills.length > 0 && (
          <div className="space-y-1.5">
            <div className="px-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-400 flex items-center gap-1">
              <Camera className="w-3 h-3 text-amber-400" /> Saved Color Stills
            </div>
            <div className="space-y-1">
              {stills.map((st) => (
                <div
                  key={st.id}
                  className="p-1.5 rounded-md bg-[#111217] border border-[#262934] flex items-center justify-between gap-1.5"
                >
                  <button
                    onClick={() => updateColorGrade(st.grade)}
                    className="flex-1 text-left text-[11px] text-zinc-200 hover:text-cyan-300 truncate cursor-pointer"
                    title="Click to apply this saved look across the whole project"
                  >
                    {st.name}
                  </button>
                  <button
                    onClick={() => deleteColorStill(st.id)}
                    className="text-zinc-600 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* IndexedDB Media Vault Status Footer */}
      <div className="px-3 py-1.5 border-t border-[#262933] bg-[#121318] flex items-center justify-between text-[9px] text-zinc-500">
        <span className="flex items-center gap-1">
          <Database className="w-3 h-3 text-emerald-400" /> IndexedDB Vault
        </span>
        <span className="font-mono text-zinc-400">
          {dbStats.count} files • {formatBytes(dbStats.totalBytes)}
        </span>
      </div>
    </aside>
  );
}
