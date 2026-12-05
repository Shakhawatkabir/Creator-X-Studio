import { useState } from 'react';
import {
  Bookmark,
  Eye,
  EyeOff,
  Film,
  Folder,
  Lock,
  Music,
  Palette,
  Plus,
  Search,
  Sparkles,
  Subtitles,
  Trash2,
  Type,
  Unlock,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { OverlayClipItem, SceneItem, TrackId } from '../../types/studio';

export type EditLeftTab = 'media' | 'effects' | 'index' | 'sound';

function tc(sec: number, fps: number) {
  const hrs = Math.floor(sec / 3600) + 1;
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  const frames = Math.floor((sec - Math.floor(sec)) * fps);
  return [hrs, mins, secs, frames].map((n) => String(n).padStart(2, '0')).join(':');
}

const TRANSITIONS = [
  { id: 'cut', name: 'Hard Cut' },
  { id: 'crossfade', name: 'Cross Dissolve' },
  { id: 'fade-black', name: 'Dip to Color Dissolve' },
  { id: 'whip-pan', name: 'Smooth Whip Pan' },
] as const;

export function EditLeftPanel({
  width,
  tab,
  sceneRanges,
  activeScene,
  onSelectScene,
  onSelectOverlay,
  onInsertAtPlayhead,
}: {
  width: number;
  tab: EditLeftTab;
  sceneRanges: { scene: SceneItem; start: number; end: number }[];
  activeScene?: SceneItem;
  onSelectScene: (id: string, startSec: number) => void;
  onSelectOverlay: (id: string) => void;
  onInsertAtPlayhead: (source?: Partial<SceneItem>) => void;
}) {
  const {
    project,
    playheadSec,
    selectedSceneId,
    setPlayheadSec,
    addScene,
    updateScene,
    addOverlayClip,
    addSubtitleCue,
    autoGenerateSubtitlesFromScenes,
    addAudioClip,
    deleteMarker,
    updateTrackState,
  } = useStudioStore();

  const [indexSubTab, setIndexSubTab] = useState<'edits' | 'tracks' | 'markers'>('edits');
  const [search, setSearch] = useState('');

  const addV2Preset = (preset: Omit<OverlayClipItem, 'id' | 'startTimeSec'>) => {
    const created = addOverlayClip({
      ...preset,
      startTimeSec: Math.round(playheadSec * 10) / 10,
    });
    onSelectOverlay(created.id);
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
      className="shrink-0 bg-[#191a20] flex flex-col overflow-hidden min-w-[210px] text-xs"
    >
      {/* MEDIA POOL TAB */}
      {tab === 'media' && (
        <div className="flex-1 flex min-h-0 overflow-hidden">
          <div className="w-24 bg-[#15161b] border-r border-[#2a2d38] p-2 text-[10px] space-y-2 shrink-0">
            <div className="text-zinc-400 font-semibold flex items-center justify-between">
              <span>Bins</span>
              <button onClick={() => addScene()} className="btn-studio btn-ghost p-0.5" title="New Scene Clip">
                <Plus className="w-3 h-3" />
              </button>
            </div>
            <div className="px-2 py-1 rounded bg-[#272a35] border border-[#3a3e4d] text-zinc-100 flex items-center gap-1.5">
              <Folder className="w-3 h-3 text-cyan-400" /> Master
            </div>
            <div className="pt-2 border-t border-[#262933] text-zinc-500 space-y-1">
              <div className="font-semibold text-zinc-400">Smart Bins</div>
              <div className="pl-1">V1 ({project.scenes.length})</div>
              <div className="pl-1">V2 ({(project.overlayClips ?? []).length})</div>
              <div className="pl-1">Audio ({project.audioClips.length})</div>
            </div>
          </div>

          <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
            <div className="p-1.5 border-b border-[#292c36] flex items-center gap-1.5 bg-[#1b1c22]">
              <div className="relative flex-1">
                <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500" />
                <input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search pool..."
                  className="w-full studio-input rounded-full pl-6 pr-2 py-0.5 text-[10px] text-zinc-200"
                />
              </div>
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
                .filter(({ scene }) => scene.title.toLowerCase().includes(search.toLowerCase()))
                .map(({ scene, start }) => {
                  const thumb = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;
                  return (
                    <button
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
                      title="Click to jump or drag onto V1 timeline to insert a copy"
                      className={`rounded overflow-hidden border text-left transition-all cursor-grab active:cursor-grabbing ${
                        selectedSceneId === scene.id
                          ? 'border-[#e5484d] bg-[#262934]'
                          : 'border-[#2d303c] bg-[#14151a] hover:border-zinc-500'
                      }`}
                    >
                      <div className="aspect-video bg-[#0b0c10] flex items-center justify-center overflow-hidden">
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
                        <div className="text-[9px] font-mono text-zinc-500">{scene.durationSec}s</div>
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>
        </div>
      )}

      {/* EFFECTS TAB (Titles, Generators like Solid Color, Video Transitions) */}
      {tab === 'effects' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-4">
          {/* Titles (Drop onto V2) */}
          <div className="space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center gap-1">
              <Type className="w-3 h-3 text-cyan-400" /> Titles (Add to V2 at Playhead)
            </div>
            <button
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(
                  'application/x-creatorx-drag',
                  JSON.stringify({
                    dragType: 'v2-preset',
                    preset: {
                      name: 'Text Title',
                      kind: 'title',
                      durationSec: 4,
                      text: project.title.toUpperCase(),
                      subtext: 'DIRECTED IN CREATOR X STUDIO',
                      color: '#ffffff',
                      bgColor: 'transparent',
                      fontSize: 34,
                      posX: 0,
                      posY: 0,
                      opacity: 100,
                      compositeMode: 'normal',
                    },
                  })
                );
              }}
              onClick={() =>
                addV2Preset({
                  name: 'Text Title',
                  kind: 'title',
                  durationSec: 4,
                  text: project.title.toUpperCase(),
                  subtext: 'DIRECTED IN CREATOR X STUDIO',
                  color: '#ffffff',
                  bgColor: 'transparent',
                  fontSize: 34,
                  posX: 0,
                  posY: 0,
                  opacity: 100,
                  compositeMode: 'normal',
                })
              }
              title="Click to add at playhead or Drag onto V2 track"
              className="w-full btn-studio btn-secondary justify-between px-3 py-2 text-[11px] cursor-grab"
            >
              <span>Cinematic Center Title</span>
              <Plus className="w-3 h-3 text-cyan-400" />
            </button>
            <button
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(
                  'application/x-creatorx-drag',
                  JSON.stringify({
                    dragType: 'v2-preset',
                    preset: {
                      name: 'Lower Third',
                      kind: 'lower-third',
                      durationSec: 4,
                      text: activeScene?.title || 'Scene Title',
                      subtext: activeScene?.cameraMove || 'LOCATION • NIGHT',
                      color: '#ffffff',
                      bgColor: '#e5484d',
                      fontSize: 20,
                      posX: -28,
                      posY: 32,
                      opacity: 95,
                      compositeMode: 'normal',
                    },
                  })
                );
              }}
              onClick={() =>
                addV2Preset({
                  name: 'Lower Third',
                  kind: 'lower-third',
                  durationSec: 4,
                  text: activeScene?.title || 'Scene Title',
                  subtext: activeScene?.cameraMove || 'LOCATION • NIGHT',
                  color: '#ffffff',
                  bgColor: '#e5484d',
                  fontSize: 20,
                  posX: -28,
                  posY: 32,
                  opacity: 95,
                  compositeMode: 'normal',
                })
              }
              title="Click to add at playhead or Drag onto V2 track"
              className="w-full btn-studio btn-secondary justify-between px-3 py-2 text-[11px] cursor-grab"
            >
              <span>Clean Lower Third</span>
              <Plus className="w-3 h-3 text-cyan-400" />
            </button>
          </div>

          {/* ST1 Subtitles & Animated Captions */}
          <div className="space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center gap-1">
              <Subtitles className="w-3 h-3 text-amber-400" /> Subtitles Track (ST1)
            </div>
            <button
              onClick={() => autoGenerateSubtitlesFromScenes()}
              className="w-full btn-studio btn-ai justify-between px-3 py-2 text-[11px]"
            >
              <span>Auto-Generate ST1 Captions</span>
              <Sparkles className="w-3 h-3" />
            </button>
            <button
              onClick={() =>
                addSubtitleCue({
                  startTimeSec: Math.round(playheadSec * 10) / 10,
                  durationSec: 3,
                  text: 'New subtitle line...',
                })
              }
              className="w-full btn-studio btn-secondary justify-between px-3 py-2 text-[11px]"
            >
              <span>+ Add Caption at Playhead</span>
              <Plus className="w-3 h-3 text-amber-400" />
            </button>
          </div>

          {/* Generators (Matching Resolve 21 Screenshot: Generator - Solid Color!) */}
          <div className="space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center gap-1">
              <Palette className="w-3 h-3 text-violet-400" /> Generators (Add to V2)
            </div>
            <button
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(
                  'application/x-creatorx-drag',
                  JSON.stringify({
                    dragType: 'v2-preset',
                    preset: {
                      name: 'Solid Color',
                      kind: 'solid',
                      durationSec: 5,
                      text: '',
                      color: '#ffffff',
                      bgColor: '#000000',
                      fontSize: 24,
                      posX: 0,
                      posY: 0,
                      opacity: 85,
                      compositeMode: 'normal',
                    },
                  })
                );
              }}
              onClick={() =>
                addV2Preset({
                  name: 'Solid Color',
                  kind: 'solid',
                  durationSec: 5,
                  text: '',
                  color: '#ffffff',
                  bgColor: '#000000',
                  fontSize: 24,
                  posX: 0,
                  posY: 0,
                  opacity: 85,
                  compositeMode: 'normal',
                })
              }
              title="Click or Drag onto V2"
              className="w-full btn-studio btn-secondary justify-between px-3 py-2 text-[11px] cursor-grab"
            >
              <span>Solid Color (5s)</span>
              <Plus className="w-3 h-3 text-violet-400" />
            </button>
            <button
              draggable
              onDragStart={(e) => {
                e.dataTransfer.setData(
                  'application/x-creatorx-drag',
                  JSON.stringify({
                    dragType: 'v2-preset',
                    preset: {
                      name: 'Cinema Gradient',
                      kind: 'gradient',
                      durationSec: 5,
                      text: '',
                      color: '#22d3ee',
                      bgColor: '#1e1b4b',
                      fontSize: 24,
                      posX: 0,
                      posY: 0,
                      opacity: 45,
                      compositeMode: 'screen',
                    },
                  })
                );
              }}
              onClick={() =>
                addV2Preset({
                  name: 'Cinema Gradient',
                  kind: 'gradient',
                  durationSec: 5,
                  text: '',
                  color: '#22d3ee',
                  bgColor: '#1e1b4b',
                  fontSize: 24,
                  posX: 0,
                  posY: 0,
                  opacity: 45,
                  compositeMode: 'screen',
                })
              }
              title="Click or Drag onto V2"
              className="w-full btn-studio btn-secondary justify-between px-3 py-2 text-[11px] cursor-grab"
            >
              <span>Light Leak / Gradient</span>
              <Plus className="w-3 h-3 text-violet-400" />
            </button>
          </div>

          {/* Video Transitions (Click or Drag onto any V1 clip!) */}
          <div className="space-y-1.5">
            <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center gap-1">
              <Sparkles className="w-3 h-3 text-amber-400" /> Video Transitions (Drag to V1)
            </div>
            {TRANSITIONS.map((tr) => (
              <button
                key={tr.id}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData(
                    'application/x-creatorx-drag',
                    JSON.stringify({ dragType: 'transition', transition: tr.id })
                  );
                }}
                onClick={() => activeScene && updateScene(activeScene.id, { transition: tr.id })}
                title="Click to apply to active clip or Drag directly onto any V1 clip"
                className={`w-full btn-studio justify-between px-3 py-2 text-[11px] cursor-grab ${
                  activeScene?.transition === tr.id ? 'btn-primary' : 'btn-secondary'
                }`}
              >
                <span>{tr.name}</span>
                <Wand2 className="w-3 h-3" />
              </button>
            ))}
          </div>
        </div>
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
                    ? 'border-[#e5484d] text-white font-semibold bg-white/[0.04]'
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
                      ? 'bg-[#282b36] border-[#e5484d] text-white'
                      : 'bg-[#14151a] border-[#282b35] text-zinc-300 hover:border-zinc-500'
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
                    className="p-2 rounded bg-[#14151a] border border-[#282b35] flex items-center justify-between gap-2 text-[10px]"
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
                            className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${st.muted ? 'bg-[#e5484d] text-white' : 'bg-[#24262f] text-zinc-400'}`}
                          >
                            M
                          </button>
                          <button
                            onClick={() => updateTrackState(tr.id, { solo: !st.solo })}
                            className={`px-1.5 py-0.5 rounded font-bold cursor-pointer ${st.solo ? 'bg-amber-400 text-zinc-950' : 'bg-[#24262f] text-zinc-400'}`}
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
                  Press <kbd className="px-1.5 py-0.5 bg-[#252730] rounded">M</kbd> to drop markers on the timeline.
                </div>
              ) : (
                (project.markers ?? []).map((mk) => (
                  <div
                    key={mk.id}
                    className="p-2 rounded bg-[#14151a] border border-[#282b35] flex items-center justify-between gap-2 text-[10px]"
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

      {/* SOUND LIBRARY TAB */}
      {tab === 'sound' && (
        <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold flex items-center gap-1">
              <Music className="w-3 h-3 text-emerald-400" /> Project Audio ({project.audioClips.length})
            </span>
            <button
              onClick={() =>
                addAudioClip({
                  name: `SFX — Ambience ${project.audioClips.length + 1}`,
                  type: 'sfx',
                  promptOrText: 'Cinematic ambient soundscape',
                  startTimeSec: Math.round(playheadSec),
                  durationSec: 5,
                  volume: 70,
                  muted: false,
                  solo: false,
                })
              }
              className="btn-studio btn-secondary px-2 py-0.5 text-[10px]"
            >
              + SFX
            </button>
          </div>
          {project.audioClips.map((c) => (
            <div key={c.id} className="p-2 rounded studio-surface text-[11px]">
              <div className="font-medium text-zinc-200 truncate">{c.name}</div>
              <div className="text-[10px] text-zinc-500 uppercase">
                {c.type} • @{c.startTimeSec}s • {c.durationSec}s
              </div>
            </div>
          ))}
        </div>
      )}
    </aside>
  );
}
