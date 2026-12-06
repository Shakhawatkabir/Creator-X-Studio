import { useState } from 'react';
import {
  Bookmark,
  Eye,
  EyeOff,
  Film,
  Folder,
  Lock,
  Music,
  Play,
  Plus,
  Search,
  Settings2,
  Square,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { saveMediaBlob } from '../../utils/mediaDb';
import {
  audioBufferToWavBlob,
  extractPeaksFromAudioBuffer,
  extractWaveformPeaksFromBlob,
  getSharedAudioContext,
  synthesizeProceduralSfxBuffer,
  type SfxPresetId,
} from '../../utils/audioTools';
import { EditEffectsBrowser } from './EditEffectsBrowser';
import type { SceneItem, TrackId } from '../../types/studio';

export type EditLeftTab = 'media' | 'effects' | 'index' | 'sound';

function tc(sec: number, fps: number) {
  const hrs = Math.floor(sec / 3600) + 1;
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  const frames = Math.floor((sec - Math.floor(sec)) * fps);
  return [hrs, mins, secs, frames].map((n) => String(n).padStart(2, '0')).join(':');
}

export function EditLeftPanel({
  width,
  tab,
  sceneRanges,
  activeScene,
  onSelectScene,
  onSelectOverlay,
  onInsertAtPlayhead,
  onAppliedFx,
}: {
  width: number;
  tab: EditLeftTab;
  sceneRanges: { scene: SceneItem; start: number; end: number }[];
  activeScene?: SceneItem;
  onSelectScene: (id: string, startSec: number) => void;
  onSelectOverlay: (id: string) => void;
  onInsertAtPlayhead: (source?: Partial<SceneItem>) => void;
  onAppliedFx?: () => void;
}) {
  const {
    project,
    playheadSec,
    selectedSceneId,
    setPlayheadSec,
    addScene,
    updateScene,
    addAudioClip,
    addMediaAsset,
    deleteMarker,
    updateTrackState,
    uiPreferences,
  } = useStudioStore();

  const handleImportLocalMedia = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    for (const file of Array.from(files)) {
      const { mediaId, objectUrl } = await saveMediaBlob(file, file.name);
      const isAudio = file.type.startsWith('audio/');
      const isVideo = file.type.startsWith('video/');
      const cleanName = file.name.replace(/\.[^.]+$/, '');
      if (isAudio) {
        const { peaks, durationSec } = await extractWaveformPeaksFromBlob(file);
        addMediaAsset({ name: file.name, kind: 'audio', url: objectUrl, mediaId, bin: 'Uploaded' });
        addAudioClip({
          name: cleanName,
          type: 'music',
          promptOrText: `Imported in Edit: ${file.name}`,
          audioUrl: objectUrl,
          audioMediaId: mediaId,
          waveformPeaks: peaks,
          startTimeSec: Math.round(playheadSec * 10) / 10,
          durationSec,
          volume: 82,
          muted: false,
          solo: false,
        });
      } else {
        addMediaAsset({
          name: file.name,
          kind: isVideo ? 'video' : 'image',
          url: objectUrl,
          mediaId,
          bin: 'Uploaded',
        });
        onInsertAtPlayhead({
          title: cleanName,
          durationSec: 5,
          ...(isVideo
            ? { videoUrl: objectUrl, videoMediaId: mediaId, videoStatus: 'ready' }
            : { startFrame: { prompt: cleanName, imageUrl: objectUrl, status: 'ready' } }),
        });
      }
    }
  };

  const [indexSubTab, setIndexSubTab] = useState<'edits' | 'tracks' | 'markers'>('edits');
  const [smartBin, setSmartBin] = useState<'all' | 'flagged' | 'fx' | 'video'>('all');
  const [attrSceneId, setAttrSceneId] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [playingAudioId, setPlayingAudioId] = useState<string | null>(null);
  const attrScene = project.scenes.find((s) => s.id === attrSceneId);

  const SFX_LIBRARY: { id: SfxPresetId; name: string; dur: number }[] = [
    { id: 'rain', name: 'Monsoon Rain Bed', dur: 4 },
    { id: 'boom', name: 'Cinematic Sub Boom', dur: 2 },
    { id: 'whoosh', name: 'Transition Whoosh', dur: 1.5 },
    { id: 'click', name: 'Camera Shutter Click', dur: 0.6 },
    { id: 'drone', name: 'Dark Analog Drone', dur: 4 },
  ];

  const handleAuditionSoundPreset = async (preset: SfxPresetId, keyId: string) => {
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    setPlayingAudioId(keyId);
    try {
      const buf = await synthesizeProceduralSfxBuffer(preset, 2.2, ctx.sampleRate);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.onended = () => setPlayingAudioId((cur) => (cur === keyId ? null : cur));
      src.start();
    } catch {
      setPlayingAudioId(null);
    }
  };

  const handleAddSynthesizedSfx = async (preset: SfxPresetId, name: string, dur: number) => {
    const buf = await synthesizeProceduralSfxBuffer(preset, dur, 48000);
    const wav = audioBufferToWavBlob(buf);
    const peaks = extractPeaksFromAudioBuffer(buf, 40);
    const { mediaId, objectUrl } = await saveMediaBlob(wav, `${name}.wav`);
    addAudioClip({
      name: `SFX — ${name}`,
      type: 'sfx',
      promptOrText: `Synthesized ${name}`,
      audioUrl: objectUrl,
      audioMediaId: mediaId,
      waveformPeaks: peaks,
      startTimeSec: Math.round(playheadSec * 10) / 10,
      durationSec: dur,
      volume: 78,
      muted: false,
      solo: false,
    });
  };

  const handleAuditionProjectClip = async (clipId: string, url?: string) => {
    if (!url) return;
    const ctx = getSharedAudioContext();
    if (!ctx) return;
    setPlayingAudioId(clipId);
    try {
      const res = await fetch(url);
      const ab = await res.arrayBuffer();
      const buf = await ctx.decodeAudioData(ab.slice(0));
      const src = ctx.createBufferSource();
      src.buffer = buf;
      src.connect(ctx.destination);
      src.onended = () => setPlayingAudioId((cur) => (cur === clipId ? null : cur));
      src.start(0, 0, Math.min(6, buf.duration));
    } catch {
      setPlayingAudioId(null);
    }
  };

  const trackList: { id: TrackId; label: string; kind: 'video' | 'audio' }[] = [
    { id: 'ST1', label: 'Subtitle 1 (Timed Captions)', kind: 'video' },
    { id: 'V2', label: 'Video 2 (Titles / Generators)', kind: 'video' },
    { id: 'V1', label: 'Video 1 (Main Scenes)', kind: 'video' },
    { id: 'A1', label: 'Audio 1 (Voiceover)', kind: 'audio' },
    { id: 'A2', label: 'Audio 2 (Music)', kind: 'audio' },
    { id: 'A3', label: 'Audio 3 (SFX)', kind: 'audio' },
  ];

  return (
    <aside
      style={{ width: `${width}px` }}
      className="shrink-0 bg-[#1C1C1C] flex flex-col overflow-hidden min-w-[210px] text-xs"
    >
      {/* MEDIA POOL TAB */}
      {tab === 'media' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <div className="w-24 bg-[#171717] border-r border-[#222222] p-2 text-[10px] space-y-2 shrink-0">
            <div className="text-zinc-400 font-semibold flex items-center justify-between">
              <span>Bins</span>
              <button onClick={() => addScene()} className="btn-studio btn-ghost p-0.5" title="New Scene Clip">
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <div className="px-2 py-1 rounded bg-[#292929] border border-[#323232] text-zinc-100 flex items-center gap-1.5">
              <Folder className="w-3 h-3 text-cyan-400" /> Master
            </div>
            <div className="pt-2 border-t border-[#292929] text-zinc-500 space-y-1">
              <div className="font-semibold text-zinc-400">Smart Bins</div>
              {(
                [
                  ['all', `All Clips (${project.scenes.length})`],
                  ['flagged', `Flagged (${project.scenes.filter((s) => s.flagged).length})`],
                  ['fx', `Has FX (${project.scenes.filter((s) => (s.effects?.length ?? 0) > 0).length})`],
                  ['video', `Video (${project.scenes.filter((s) => Boolean(s.videoUrl)).length})`],
                ] as const
              ).map(([binId, lbl]) => (
                <button
                  key={binId}
                  onClick={() => setSmartBin(binId)}
                  className={`w-full text-left px-1.5 py-0.5 rounded truncate cursor-pointer ${
                    smartBin === binId ? 'bg-[#292929] text-cyan-300 font-semibold' : 'hover:text-zinc-200'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>
          </div>

          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            <div className="p-1.5 border-b border-[#292929] flex items-center gap-1.5 bg-[#1C1C1C]">
              <div className="relative flex-1">
                <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search pool..."
                  className="w-full studio-input rounded-full pl-6 pr-2 py-0.5 text-[10px] text-zinc-200"
                />
              </div>
              <label
                className="btn-studio btn-primary px-2 py-0.5 text-[10px] cursor-pointer shrink-0"
                title="Import Local Video (MP4/WebM), Image (PNG/JPG), or Audio (MP3/WAV) directly to Timeline"
              >
                <Upload className="w-3 h-3" /> Import
                <input
                  type="file"
                  multiple
                  accept="video/*,image/*,audio/*"
                  className="hidden"
                  onChange={(e) => {
                    handleImportLocalMedia(e.target.files);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                onClick={() => onInsertAtPlayhead()}
                className="btn-studio btn-secondary px-2 py-0.5 text-[10px]"
                title="Insert Clip at Playhead (F9)"
              >
                + F9
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-2 grid grid-cols-2 gap-1.5 content-start">
              {sceneRanges
                .filter(({ scene }) => {
                  if (!scene.title.toLowerCase().includes(search.toLowerCase())) return false;
                  if (smartBin === 'flagged') return Boolean(scene.flagged);
                  if (smartBin === 'fx') return (scene.effects?.length ?? 0) > 0;
                  if (smartBin === 'video') return Boolean(scene.videoUrl);
                  return true;
                })
                .slice()
                .sort((a, b) => {
                  const ord = uiPreferences.timelineSortOrder;
                  if (ord === 'alphabetical') return a.scene.title.localeCompare(b.scene.title);
                  if (ord === 'duration') return b.scene.durationSec - a.scene.durationSec;
                  if (ord === 'recentlyUsed') return (b.scene.id === selectedSceneId ? 1 : 0) - (a.scene.id === selectedSceneId ? 1 : 0);
                  return a.scene.order - b.scene.order;
                })
                .map(({ scene, start }) => {
                  const thumb = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;
                  return (
                    <div
                      key={scene.id}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData(
                          'application/x-creatorx-drag',
                          JSON.stringify({ dragType: 'scene-clone', sceneId: scene.id })
                        );
                        e.dataTransfer.effectAllowed = 'copy';
                      }}
                      onClick={() => onSelectScene(scene.id, start)}
                      title="Click to jump or drag onto V1 timeline"
                      className={`rounded overflow-hidden border text-left transition-all cursor-grab active:cursor-grabbing relative group ${
                        selectedSceneId === scene.id
                          ? 'border-[#F87171] bg-[#222222]'
                          : 'border-[#292929] bg-[#171717] hover:border-zinc-500'
                      }`}
                    >
                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          setAttrSceneId(scene.id);
                        }}
                        title="Clip Attributes (FPS, Pixel Aspect, Audio Channels)"
                        className="absolute top-1 right-1 z-10 p-0.5 rounded bg-black/70 text-zinc-300 hover:text-white opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer"
                      >
                        <Settings2 className="w-3 h-3" />
                      </button>
                      <div className="aspect-video bg-[#121212] flex items-center justify-center overflow-hidden">
                        {thumb ? (
                          <img src={thumb} alt={scene.title} className="w-full h-full object-cover" />
                        ) : (
                          <Film className="w-4 h-4 text-zinc-600" />
                        )}
                      </div>
                      <div className="p-1">
                        <div className="text-[10px] font-medium text-zinc-200 truncate">
                          S{scene.order} {scene.title}
                        </div>
                        <div className="text-[9px] font-mono text-zinc-500">
                          {scene.durationSec}s • {scene.clipAttributes?.fps ?? project.fps}fps
                        </div>
                      </div>
                    </div>
                  );
                })}
            </div>
          </div>

          {/* Resolve Clip Attributes Modal */}
          {attrScene && (
            <div className="fixed inset-0 z-[130] bg-black/70 flex items-center justify-center p-4" onClick={() => setAttrSceneId(null)}>
              <div onClick={(e) => e.stopPropagation()} className="w-full max-w-sm rounded-lg resolve-menu-dropdown p-4 space-y-3 text-xs text-zinc-200">
                <div className="flex items-center justify-between border-b border-[#323232] pb-2">
                  <span className="font-semibold">Clip Attributes — S{attrScene.order}: {attrScene.title}</span>
                  <button onClick={() => setAttrSceneId(null)} className="text-zinc-500 hover:text-white cursor-pointer">
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-400">Video Frame Rate</span>
                  <select
                    value={attrScene.clipAttributes?.fps ?? project.fps}
                    onChange={(e) =>
                      updateScene(attrScene.id, {
                        clipAttributes: {
                          pixelAspect: attrScene.clipAttributes?.pixelAspect ?? 'Square',
                          audioChannels: attrScene.clipAttributes?.audioChannels ?? 'Stereo',
                          fps: Number(e.target.value) as 24 | 30 | 60,
                        },
                      })
                    }
                    className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                  >
                    <option value={24}>24.000 fps (Cinema)</option>
                    <option value={30}>30.000 fps (Web)</option>
                    <option value={60}>60.000 fps (Smooth)</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-400">Pixel Aspect Ratio</span>
                  <select
                    value={attrScene.clipAttributes?.pixelAspect ?? 'Square'}
                    onChange={(e) =>
                      updateScene(attrScene.id, {
                        clipAttributes: {
                          fps: attrScene.clipAttributes?.fps ?? project.fps,
                          audioChannels: attrScene.clipAttributes?.audioChannels ?? 'Stereo',
                          pixelAspect: e.target.value as 'Square' | 'Cinemascope',
                        },
                      })
                    }
                    className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                  >
                    <option value="Square">Square (1.0)</option>
                    <option value="Cinemascope">Cinemascope (2.0 Anamorphic)</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-[10px] text-zinc-400">Audio Channel Format</span>
                  <select
                    value={attrScene.clipAttributes?.audioChannels ?? 'Stereo'}
                    onChange={(e) =>
                      updateScene(attrScene.id, {
                        clipAttributes: {
                          fps: attrScene.clipAttributes?.fps ?? project.fps,
                          pixelAspect: attrScene.clipAttributes?.pixelAspect ?? 'Square',
                          audioChannels: e.target.value as 'Mono' | 'Stereo' | '5.1',
                        },
                      })
                    }
                    className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                  >
                    <option value="Mono">Mono (1.0)</option>
                    <option value="Stereo">Stereo (2.0)</option>
                    <option value="5.1">Surround (5.1)</option>
                  </select>
                </label>
                <div className="flex justify-end pt-1">
                  <button onClick={() => setAttrSceneId(null)} className="btn-resolve-save px-4 py-1 text-xs">
                    OK
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* EFFECTS TAB — Authentic 2-Column DaVinci Resolve 21 Effects Library */}
      {tab === 'effects' && (
        <EditEffectsBrowser
          activeScene={activeScene}
          onSelectOverlay={onSelectOverlay}
          onAppliedFx={onAppliedFx}
        />
      )}

      {/* TIMELINE INDEX TAB (Resolve Shift+3: Edits | Tracks | Markers) */}
      {tab === 'index' && (
        <div className="flex-1 flex flex-col min-h-0 overflow-hidden">
          <div className="grid grid-cols-3 resolve-panel-header text-[10px]">
            {(
              [
                ['edits', 'Edits'],
                ['tracks', 'Tracks'],
                ['markers', `Markers (${(project.markers ?? []).length})`],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                onClick={() => setIndexSubTab(id)}
                className={`py-1.5 text-center border-b-2 cursor-pointer ${
                  indexSubTab === id
                    ? 'border-[#F87171] text-white font-semibold bg-white/[0.04]'
                    : 'border-transparent text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto p-2 space-y-1">
            {indexSubTab === 'edits' &&
              sceneRanges.map(({ scene, start, end }) => (
                <button
                  key={scene.id}
                  onClick={() => onSelectScene(scene.id, start)}
                  className={`w-full px-2 py-1.5 rounded text-left border flex items-center justify-between gap-2 text-[10px] cursor-pointer ${
                    selectedSceneId === scene.id
                      ? 'bg-[#292929] border-[#F87171] text-white'
                      : 'bg-[#171717] border-[#222222] text-zinc-300 hover:border-zinc-500'
                  }`}
                >
                  <div className="truncate">
                    <span className="font-mono text-sky-400 mr-1">V1</span>
                    <span className="font-medium">S{scene.order} {scene.title}</span>
                  </div>
                  <span className="resolve-timecode text-[9px] text-zinc-500 shrink-0">
                    {tc(start, project.fps)} → {tc(end, project.fps)}
                  </span>
                </button>
              ))}

            {indexSubTab === 'tracks' &&
              trackList.map((tr) => {
                const st = project.trackStates?.[tr.id] ?? {
                  locked: false,
                  visible: true,
                  muted: false,
                  solo: false,
                };
                return (
                  <div
                    key={tr.id}
                    className="p-2 rounded bg-[#171717] border border-[#222222] flex items-center justify-between gap-2 text-[10px]"
                  >
                    <span className="text-zinc-200 font-medium truncate">{tr.label}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        onClick={() => updateTrackState(tr.id, { locked: !st.locked })}
                        className={`p-1 rounded cursor-pointer ${st.locked ? 'text-amber-400 bg-amber-500/15' : 'text-zinc-500 hover:text-zinc-200'}`}
                        title="Lock Track"
                      >
                        {st.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
                      </button>
                      {tr.kind === 'video' ? (
                        <button
                          onClick={() => updateTrackState(tr.id, { visible: !st.visible })}
                          className={`p-1 rounded cursor-pointer ${!st.visible ? 'text-rose-400 bg-rose-500/15' : 'text-zinc-300 hover:text-white'}`}
                          title="Enable / Disable Video Track"
                        >
                          {st.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
                        </button>
                      ) : (
                        <>
                          <button
                            onClick={() => updateTrackState(tr.id, { muted: !st.muted })}
                            className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${st.muted ? 'bg-[#F87171] text-white' : 'bg-[#292929] text-zinc-400'}`}
                          >
                            M
                          </button>
                          <button
                            onClick={() => updateTrackState(tr.id, { solo: !st.solo })}
                            className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${st.solo ? 'bg-amber-400 text-zinc-950' : 'bg-[#292929] text-zinc-400'}`}
                          >
                            S
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}

            {indexSubTab === 'markers' &&
              ((project.markers ?? []).length === 0 ? (
                <div className="p-4 text-center text-[11px] text-zinc-500">
                  Press <kbd className="px-1.5 py-0.5 bg-[#292929] rounded">M</kbd> to drop markers on the timeline.
                </div>
              ) : (
                (project.markers ?? []).map((mk) => (
                  <div
                    key={mk.id}
                    className="p-2 rounded bg-[#171717] border border-[#222222] flex items-center justify-between gap-2 text-[10px]"
                  >
                    <button
                      onClick={() => setPlayheadSec(mk.sec)}
                      className="flex items-center gap-1.5 text-left text-zinc-200 hover:text-cyan-300 truncate cursor-pointer"
                    >
                      <Bookmark className="w-3 h-3 text-cyan-400 shrink-0" />
                      <span className="truncate">{mk.label}</span>
                      <span className="resolve-timecode text-zinc-500">{tc(mk.sec, project.fps)}</span>
                    </button>
                    <button onClick={() => deleteMarker(mk.id)} className="text-zinc-600 hover:text-rose-400 cursor-pointer">
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                ))
              ))}
          </div>
        </div>
      )}

      {/* SOUND LIBRARY TAB (Audition & Synthesize WAV SFX + Project Audio Clips) */}
      {tab === 'sound' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-3">
          <div className="space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center gap-1.5">
              <Music className="w-3.5 h-3.5 text-cyan-400" /> Built-In Sound Effects (WAV)
            </div>
            {SFX_LIBRARY.map((sfx) => (
              <div
                key={sfx.id}
                className="p-2 rounded-md bg-[#171717] border border-[#292929] flex items-center justify-between gap-1.5 text-[11px]"
              >
                <div className="min-w-0">
                  <div className="font-medium text-zinc-200 truncate">{sfx.name}</div>
                  <div className="text-[9.5px] text-zinc-500">{sfx.dur}s WAV</div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    onClick={() => void handleAuditionSoundPreset(sfx.id, `sfx_${sfx.id}`)}
                    className={`p-1.5 rounded bg-[#222222] hover:bg-[#2C2C32] cursor-pointer ${
                      playingAudioId === `sfx_${sfx.id}` ? 'text-[#F04B5B]' : 'text-zinc-300'
                    }`}
                    title="Preview Sound"
                  >
                    {playingAudioId === `sfx_${sfx.id}` ? <Square className="w-3 h-3 fill-current" /> : <Play className="w-3 h-3 fill-current" />}
                  </button>
                  <button
                    onClick={() => void handleAddSynthesizedSfx(sfx.id, sfx.name, sfx.dur)}
                    className="btn-studio btn-secondary px-2 py-1 text-[10px]"
                    title="Drop SFX onto A3 at Playhead"
                  >
                    + Add
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 pt-2 border-t border-[#292929]">
            <div className="flex items-center justify-between">
              <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center gap-1.5">
                <Music className="w-3.5 h-3.5 text-emerald-400" /> Project Audio ({project.audioClips.length})
              </span>
            </div>
            {project.audioClips.map((c) => (
              <div key={c.id} className="p-2 rounded-md studio-surface flex items-center justify-between gap-2 text-[11px]">
                <div className="min-w-0">
                  <div className="font-medium text-zinc-200 truncate">{c.name}</div>
                  <div className="text-[9.5px] text-zinc-500 uppercase">
                    {c.type} • @{c.startTimeSec}s • {c.durationSec}s
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {c.audioUrl && (
                    <button
                      onClick={() => void handleAuditionProjectClip(c.id, c.audioUrl)}
                      className={`p-1.5 rounded bg-[#222222] hover:bg-[#2C2C32] cursor-pointer ${
                        playingAudioId === c.id ? 'text-[#F04B5B]' : 'text-zinc-300'
                      }`}
                      title="Preview Audio Clip"
                    >
                      <Play className="w-3 h-3 fill-current" />
                    </button>
                  )}
                  <button
                    onClick={() =>
                      addAudioClip({
                        ...c,
                        startTimeSec: Math.round(playheadSec * 10) / 10,
                      })
                    }
                    className="btn-studio btn-secondary px-2 py-1 text-[10px]"
                    title="Insert Copy at Playhead"
                  >
                    + Use
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
