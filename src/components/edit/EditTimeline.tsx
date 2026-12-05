import { useRef, useState } from 'react';
import { Eye, EyeOff, Flag, Lock, Unlock, Zap } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { getClipColorClasses } from '../../utils/colorFilter';
import type { AudioClipItem, OverlayClipItem, SceneItem, TrackId } from '../../types/studio';

export type EditToolMode = 'select' | 'trim' | 'blade';

function toTimecode(sec: number, fps: number) {
  const hrs = Math.floor(sec / 3600) + 1;
  const mins = Math.floor((sec % 3600) / 60);
  const secs = Math.floor(sec % 60);
  const frames = Math.floor((sec - Math.floor(sec)) * fps);
  return [hrs, mins, secs, frames].map((n) => String(n).padStart(2, '0')).join(':');
}

type DragState =
  | { kind: 'scrub' }
  | { kind: 'v1-trim'; sceneId: string; startX: number; origDur: number }
  | { kind: 'v1-roll'; leftId: string; rightId: string; startX: number }
  | { kind: 'v2-move'; id: string; startX: number; origStart: number }
  | { kind: 'v2-trim'; id: string; startX: number; origDur: number }
  | { kind: 'audio-move'; id: string; startX: number; origStart: number }
  | { kind: 'audio-trim'; id: string; startX: number; origDur: number };

export function EditTimeline({
  height,
  pxPerSec,
  toolMode,
  snapping,
  sceneRanges,
  totalSec,
  selectedOverlayId,
  onSelectScene,
  onSelectOverlay,
}: {
  height: number;
  pxPerSec: number;
  toolMode: EditToolMode;
  snapping: boolean;
  sceneRanges: { scene: SceneItem; start: number; end: number }[];
  totalSec: number;
  selectedOverlayId: string | null;
  onSelectScene: (id: string) => void;
  onSelectOverlay: (id: string | null) => void;
}) {
  const {
    project,
    selectedSceneId,
    playheadSec,
    setPlayheadSec,
    updateScene,
    splitSceneAtOffset,
    rollEditBetweenScenes,
    reorderScenes,
    updateOverlayClip,
    updateAudioClip,
    updateTrackState,
  } = useStudioStore();

  const [drag, setDrag] = useState<DragState | null>(null);
  const [snapGuideSec, setSnapGuideSec] = useState<number | null>(null);
  const rulerRef = useRef<HTMLDivElement>(null);

  const overlays = project.overlayClips ?? [];
  const markers = project.markers ?? [];
  const voClips = project.audioClips.filter((c) => c.type === 'voiceover');
  const musicClips = project.audioClips.filter((c) => c.type === 'music');
  const sfxClips = project.audioClips.filter((c) => c.type === 'sfx');

  const getTrack = (id: TrackId) =>
    project.trackStates?.[id] ?? { locked: false, visible: true, muted: false, solo: false };

  // Magnetic snap points: playhead + all V1 boundaries + all markers
  const snapPoints = [
    0,
    playheadSec,
    ...sceneRanges.flatMap((r) => [r.start, r.end]),
    ...markers.map((m) => m.sec),
  ];

  const applySnap = (rawSec: number): number => {
    if (!snapping) {
      setSnapGuideSec(null);
      return Math.max(0, Math.round(rawSec * 10) / 10);
    }
    const thresholdSec = 8 / pxPerSec;
    for (const pt of snapPoints) {
      if (Math.abs(rawSec - pt) <= thresholdSec) {
        setSnapGuideSec(pt);
        return pt;
      }
    }
    setSnapGuideSec(null);
    return Math.max(0, Math.round(rawSec * 4) / 4);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!drag) return;

    if (drag.kind === 'scrub') {
      if (rulerRef.current) {
        const rect = rulerRef.current.getBoundingClientRect();
        const raw = Math.max(0, Math.min(totalSec + 2, (e.clientX - rect.left) / pxPerSec));
        const sec = applySnap(raw);
        setPlayheadSec(Math.min(totalSec, sec));
        const hit = sceneRanges.find((r) => sec >= r.start && sec < r.end);
        if (hit) onSelectScene(hit.scene.id);
      }
      return;
    }

    const dxSec = (e.clientX - drag.startX) / pxPerSec;

    if (drag.kind === 'v1-trim' && !getTrack('V1').locked) {
      const nextDur = Math.max(0.5, Math.min(60, Math.round((drag.origDur + dxSec) * 4) / 4));
      updateScene(drag.sceneId, { durationSec: nextDur });
    } else if (drag.kind === 'v1-roll' && !getTrack('V1').locked) {
      if (Math.abs(dxSec) >= 0.25) {
        rollEditBetweenScenes(drag.leftId, drag.rightId, Math.round(dxSec * 4) / 4);
        setDrag({ ...drag, startX: e.clientX });
      }
    } else if (drag.kind === 'v2-move' && !getTrack('V2').locked) {
      const nextStart = applySnap(Math.max(0, drag.origStart + dxSec));
      updateOverlayClip(drag.id, { startTimeSec: nextStart });
    } else if (drag.kind === 'v2-trim' && !getTrack('V2').locked) {
      const nextDur = Math.max(0.5, Math.round((drag.origDur + dxSec) * 4) / 4);
      updateOverlayClip(drag.id, { durationSec: nextDur });
    } else if (drag.kind === 'audio-move') {
      const nextStart = applySnap(Math.max(0, drag.origStart + dxSec));
      updateAudioClip(drag.id, { startTimeSec: nextStart });
    } else if (drag.kind === 'audio-trim') {
      const nextDur = Math.max(0.5, Math.round((drag.origDur + dxSec) * 4) / 4);
      updateAudioClip(drag.id, { durationSec: nextDur });
    }
  };

  const endDrag = () => {
    setDrag(null);
    setSnapGuideSec(null);
  };

  const renderAudioRow = (
    trackId: 'A1' | 'A2' | 'A3',
    clips: AudioClipItem[],
    colorCls: string
  ) => {
    const tr = getTrack(trackId);
    return (
      <div className={`h-9 border-b border-[#22242d] relative ${tr.muted ? 'opacity-45' : ''}`}>
        {clips.map((c) => (
          <div
            key={c.id}
            onPointerDown={(e) => {
              if (tr.locked) return;
              e.stopPropagation();
              setDrag({ kind: 'audio-move', id: c.id, startX: e.clientX, origStart: c.startTimeSec });
            }}
            style={{
              left: `${c.startTimeSec * pxPerSec}px`,
              width: `${Math.max(40, c.durationSec * pxPerSec - 2)}px`,
            }}
            className={`absolute top-1 bottom-1 rounded-xs border px-1.5 flex items-center text-[9px] truncate select-none group ${
              tr.locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
            } ${colorCls}`}
          >
            <span className="truncate pointer-events-none">{c.name}</span>
            {!tr.locked && (
              <div
                onPointerDown={(e) => {
                  e.stopPropagation();
                  setDrag({ kind: 'audio-trim', id: c.id, startX: e.clientX, origDur: c.durationSec });
                }}
                className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/30"
                title="Drag edge to trim audio duration"
              />
            )}
          </div>
        ))}
      </div>
    );
  };

  const v2State = getTrack('V2');
  const v1State = getTrack('V1');

  return (
    <section
      style={{ height: `${height}px` }}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      className="bg-[#131419] overflow-auto relative shrink-0 select-none"
    >
      <div className="flex min-w-max min-h-full">
        {/* LEFT RESOLVE 21 TRACK HEADERS COLUMN */}
        <div className="w-40 shrink-0 bg-[#1a1b21] border-r border-[#2c2f3a] sticky left-0 z-30 flex flex-col">
          {/* Big Timecode Header */}
          <div className="h-7 border-b border-[#2c2f3a] flex items-center justify-center resolve-timecode text-sm font-bold text-zinc-100 bg-[#18191e]">
            {toTimecode(playheadSec, project.fps)}
          </div>

          {/* V2 Track Header */}
          <div className="h-9 border-b border-[#252832] px-2 flex items-center justify-between text-[10px]">
            <div className="flex items-center gap-1.5">
              <span className="px-1.5 py-0.5 rounded-xs bg-[#2c1f22] border border-[#e5484d]/60 font-mono font-bold text-rose-200 text-[9px]">
                V2
              </span>
              <span className="text-zinc-400 text-[9px] truncate">Titles</span>
            </div>
            <div className="flex items-center gap-1 text-zinc-500">
              <button onClick={() => updateTrackState('V2', { locked: !v2State.locked })} className={`p-0.5 cursor-pointer ${v2State.locked ? 'text-amber-400' : 'hover:text-zinc-200'}`} title="Lock V2">
                {v2State.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
              <button onClick={() => updateTrackState('V2', { visible: !v2State.visible })} className={`p-0.5 cursor-pointer ${!v2State.visible ? 'text-rose-400' : 'text-zinc-300 hover:text-white'}`} title="Toggle V2 Visibility">
                {v2State.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* V1 Track Header */}
          <div className="h-14 border-b border-[#252832] px-2 flex items-center justify-between text-[10px]">
            <div>
              <div className="flex items-center gap-1.5">
                <span className="px-1.5 py-0.5 rounded-xs bg-[#2c1f22] border border-[#e5484d]/60 font-mono font-bold text-rose-200 text-[9px]">
                  V1
                </span>
                <span className="text-zinc-300 font-medium text-[10px]">Video 1</span>
              </div>
              <div className="text-[9px] text-zinc-500 mt-0.5">{project.scenes.length} Clips</div>
            </div>
            <div className="flex items-center gap-1 text-zinc-500">
              <button onClick={() => updateTrackState('V1', { locked: !v1State.locked })} className={`p-0.5 cursor-pointer ${v1State.locked ? 'text-amber-400' : 'hover:text-zinc-200'}`} title="Lock V1">
                {v1State.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3" />}
              </button>
              <button onClick={() => updateTrackState('V1', { visible: !v1State.visible })} className={`p-0.5 cursor-pointer ${!v1State.visible ? 'text-rose-400' : 'text-zinc-300 hover:text-white'}`} title="Toggle V1 Visibility">
                {v1State.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* A1 / A2 / A3 Resolve Audio Track Headers */}
          {(
            [
              ['A1', 'VO', 'text-emerald-400'],
              ['A2', 'MUS', 'text-amber-400'],
              ['A3', 'SFX', 'text-teal-400'],
            ] as const
          ).map(([id, sub, col]) => {
            const st = getTrack(id);
            return (
              <div key={id} className="h-9 border-b border-[#252832] px-2 flex items-center justify-between text-[9px]">
                <div className="flex items-center gap-1">
                  <span className={`font-mono font-bold ${col}`}>{id}</span>
                  <span className="text-zinc-500">{sub}</span>
                </div>
                <div className="flex items-center gap-1">
                  <button onClick={() => updateTrackState(id, { locked: !st.locked })} className={`p-0.5 cursor-pointer ${st.locked ? 'text-amber-400' : 'text-zinc-600 hover:text-zinc-300'}`}>
                    {st.locked ? <Lock className="w-2.5 h-2.5" /> : <Unlock className="w-2.5 h-2.5" />}
                  </button>
                  <button onClick={() => updateTrackState(id, { solo: !st.solo })} className={`px-1 rounded-xs font-bold cursor-pointer ${st.solo ? 'bg-amber-400 text-zinc-950' : 'bg-[#252730] text-zinc-400'}`}>
                    S
                  </button>
                  <button onClick={() => updateTrackState(id, { muted: !st.muted })} className={`px-1 rounded-xs font-bold cursor-pointer ${st.muted ? 'bg-[#e5484d] text-white' : 'bg-[#252730] text-zinc-400'}`}>
                    M
                  </button>
                  <span className="text-[8px] font-mono text-zinc-600 ml-0.5">2.0</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* RIGHT MULTI-TRACK TIMELINE CANVAS */}
        <div
          className="relative flex-1"
          style={{ width: `${Math.max(960, (totalSec + 8) * pxPerSec)}px` }}
        >
          {/* Clickable / Draggable Time Ruler */}
          <div
            ref={rulerRef}
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              const raw = Math.max(0, Math.min(totalSec, (e.clientX - rect.left) / pxPerSec));
              setPlayheadSec(applySnap(raw));
              setDrag({ kind: 'scrub' });
            }}
            className="h-7 bg-[#17181d] border-b border-[#2c2f3a] relative cursor-ew-resize"
          >
            {/* Shaded In/Out Range Bar */}
            {(project.markInSec != null || project.markOutSec != null) && (
              <div
                style={{
                  left: `${(project.markInSec ?? 0) * pxPerSec}px`,
                  width: `${Math.max(4, ((project.markOutSec ?? totalSec) - (project.markInSec ?? 0)) * pxPerSec)}px`,
                }}
                className="absolute top-0 bottom-0 bg-cyan-400/20 border-x-2 border-cyan-400 pointer-events-none z-10"
              />
            )}

            {Array.from({ length: Math.ceil(totalSec) + 8 }, (_, s) => (
              <div
                key={s}
                style={{ left: `${s * pxPerSec}px` }}
                className="absolute top-0 bottom-0 border-l border-[#2c2f3b] pl-1 text-[9px] resolve-timecode text-zinc-500 flex items-center pointer-events-none"
              >
                {s % 4 === 0 ? toTimecode(s, project.fps) : ''}
              </div>
            ))}

            {/* Clickable Markers */}
            {markers.map((mk) => (
              <button
                key={mk.id}
                onPointerDown={(e) => e.stopPropagation()}
                onClick={(e) => {
                  e.stopPropagation();
                  setPlayheadSec(mk.sec);
                }}
                style={{ left: `${mk.sec * pxPerSec}px` }}
                className="absolute top-1 -ml-1.5 w-3 h-3 rounded-xs bg-cyan-400 text-[7px] text-zinc-950 font-bold flex items-center justify-center z-20 cursor-pointer shadow"
                title={`${mk.label} (${toTimecode(mk.sec, project.fps)})`}
              >
                ◆
              </button>
            ))}
          </div>

          {/* V2 OVERLAY / TITLES / SOLID COLOR GENERATORS TRACK (Resolve Purple!) */}
          <div className={`h-9 border-b border-[#232630] relative ${!v2State.visible ? 'opacity-35' : ''}`}>
            {overlays.map((ov: OverlayClipItem) => {
              const isSel = selectedOverlayId === ov.id;
              return (
                <div
                  key={ov.id}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    onSelectOverlay(ov.id);
                    if (!v2State.locked) {
                      setDrag({ kind: 'v2-move', id: ov.id, startX: e.clientX, origStart: ov.startTimeSec });
                    }
                  }}
                  style={{
                    left: `${ov.startTimeSec * pxPerSec}px`,
                    width: `${Math.max(46, ov.durationSec * pxPerSec - 2)}px`,
                  }}
                  className={`absolute top-1 bottom-1 rounded-xs border px-2 flex items-center gap-1 text-[10px] truncate select-none ${
                    v2State.locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
                  } ${
                    isSel
                      ? 'bg-[#8c6496] border-[#f25f64] text-white shadow'
                      : 'bg-[#6e4f78] border-[#9670a3] text-purple-50 hover:border-purple-200'
                  }`}
                >
                  <Zap className="w-2.5 h-2.5 shrink-0 opacity-80" />
                  <span className="truncate font-medium">
                    {ov.name} {ov.durationSec.toFixed(1)}s
                  </span>
                  {!v2State.locked && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectOverlay(ov.id);
                        setDrag({ kind: 'v2-trim', id: ov.id, startX: e.clientX, origDur: ov.durationSec });
                      }}
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/35"
                      title="Drag edge to trim overlay duration"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* V1 MAIN VIDEO TRACK (Interactive Trim, Roll Edit, Exact-Position Blade Cut!) */}
          <div className={`h-14 border-b border-[#232630] relative ${!v1State.visible ? 'opacity-35' : ''}`}>
            {sceneRanges.map(({ scene, start }, idx) => {
              const thumb = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;
              const tagCls = getClipColorClasses(scene.colorTag);
              const nextScene = sceneRanges[idx + 1]?.scene;
              const isSelected = !selectedOverlayId && selectedSceneId === scene.id;

              return (
                <div
                  key={scene.id}
                  onClick={(e) => {
                    onSelectOverlay(null);
                    if (toolMode === 'blade' && !v1State.locked) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const clickOffsetSec = (e.clientX - rect.left) / pxPerSec;
                      splitSceneAtOffset(scene.id, clickOffsetSec);
                    } else {
                      onSelectScene(scene.id);
                      setPlayheadSec(start);
                    }
                  }}
                  onDoubleClick={() => !v1State.locked && idx > 0 && reorderScenes(idx, idx - 1)}
                  style={{
                    left: `${start * pxPerSec}px`,
                    width: `${Math.max(44, scene.durationSec * pxPerSec - 2)}px`,
                  }}
                  className={`absolute top-1 bottom-1 rounded-xs overflow-hidden text-left border flex items-center transition-colors ${
                    toolMode === 'blade' ? 'cursor-crosshair' : 'cursor-pointer'
                  } ${
                    isSelected
                      ? 'bg-[#2b4c6f] border-[#e5484d] text-white shadow'
                      : `${tagCls.bg} text-sky-100 hover:border-sky-300`
                  }`}
                >
                  <span className={`w-1 h-full shrink-0 ${tagCls.bar}`} />
                  {thumb && (
                    <img
                      src={thumb}
                      alt=""
                      className="h-full w-11 object-cover shrink-0 border-r border-black/40 pointer-events-none"
                    />
                  )}
                  <div className="px-1.5 min-w-0 flex-1 pointer-events-none">
                    <div className="text-[10px] font-semibold truncate flex items-center gap-1">
                      <span>S{scene.order} {scene.title}</span>
                      {scene.flagged && <Flag className="w-2.5 h-2.5 text-amber-400 fill-amber-400 shrink-0" />}
                    </div>
                    <div className="text-[8px] opacity-75 font-mono truncate">
                      {scene.durationSec}s • {scene.transition}
                      {(scene.speed ?? 1) !== 1 ? ` • ${scene.speed}x` : ''}
                    </div>
                  </div>

                  {/* Interactive Right-Edge Trim / Roll Trim Handle */}
                  {!v1State.locked && toolMode !== 'blade' && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectOverlay(null);
                        onSelectScene(scene.id);
                        if (toolMode === 'trim' && nextScene) {
                          setDrag({
                            kind: 'v1-roll',
                            leftId: scene.id,
                            rightId: nextScene.id,
                            startX: e.clientX,
                          });
                        } else {
                          setDrag({
                            kind: 'v1-trim',
                            sceneId: scene.id,
                            startX: e.clientX,
                            origDur: scene.durationSec,
                          });
                        }
                      }}
                      className={`absolute right-0 top-0 bottom-0 w-2.5 cursor-ew-resize transition-colors ${
                        toolMode === 'trim'
                          ? 'bg-amber-400/25 hover:bg-amber-400/70'
                          : 'hover:bg-white/30'
                      }`}
                      title={
                        toolMode === 'trim' && nextScene
                          ? 'Roll Edit: drag to shift cut point between adjacent clips'
                          : 'Trim: drag edge to change clip duration'
                      }
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* A1 / A2 / A3 AUDIO TRACKS */}
          {renderAudioRow('A1', voClips, 'bg-[#173f2f] border-[#297557] text-emerald-100')}
          {renderAudioRow('A2', musicClips, 'bg-[#423216] border-[#785c26] text-amber-100')}
          {renderAudioRow('A3', sfxClips, 'bg-[#163a40] border-[#266973] text-teal-100')}

          {/* Magnetic Snap Guide Line */}
          {snapGuideSec != null && (
            <div
              style={{ left: `${snapGuideSec * pxPerSec}px` }}
              className="pointer-events-none absolute top-0 bottom-0 w-px bg-white/80 z-20"
            />
          )}

          {/* Iconic DaVinci Resolve Red Playhead */}
          <div
            style={{ left: `${playheadSec * pxPerSec}px` }}
            className="pointer-events-none absolute top-0 bottom-0 w-px bg-[#e5484d] z-30"
          >
            <div className="w-2.5 h-3 -ml-[4.5px] bg-[#e5484d] rounded-b-xs shadow" />
          </div>
        </div>
      </div>
    </section>
  );
}
