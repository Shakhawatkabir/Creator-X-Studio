import { useRef, useState } from 'react';
import { Eye, EyeOff, Film, Flag, Lock, Minus, Plus, Subtitles, Unlock, Zap } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { getClipColorClasses } from '../../utils/colorFilter';
import { generateFallbackPeaks } from '../../utils/audioTools';
import { createEffectFromDefinition, RESOLVE_FX_CATALOG } from '../../data/resolveFxCatalog';
import type {
  AudioClipItem,
  OverlayClipItem,
  SceneItem,
  SubtitleCue,
  TrackId,
} from '../../types/studio';
import type { TimelineContextTarget } from './EditContextMenu';

export type EditToolMode = 'select' | 'trim' | 'dynamic-trim' | 'blade';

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
  | { kind: 'v2-move'; id: string; startX: number; startY: number; origStart: number; origTrackIdx: number }
  | { kind: 'v2-trim'; id: string; startX: number; origDur: number }
  | { kind: 'st1-move'; id: string; startX: number; origStart: number }
  | { kind: 'st1-trim'; id: string; startX: number; origDur: number }
  | { kind: 'audio-move'; id: string; startX: number; startY: number; origStart: number; origTrackIdx: number }
  | { kind: 'audio-trim'; id: string; startX: number; origDur: number }
  | { kind: 'audio-gain'; id: string; startY: number; origVol: number };

const AUDIO_ROW_THEMES = [
  { sub: 'VO', col: 'text-emerald-400', clip: 'bg-[#292929] border-[#297557] text-emerald-100', wave: 'bg-emerald-400' },
  { sub: 'MUS', col: 'text-amber-400', clip: 'bg-[#3B2C13] border-[#785C26] text-amber-100', wave: 'bg-amber-400' },
  { sub: 'SFX', col: 'text-teal-400', clip: 'bg-[#292929] border-[#266973] text-teal-100', wave: 'bg-teal-400' },
  { sub: 'AUX', col: 'text-violet-400', clip: 'bg-[#2A2236] border-[#6E4FA3] text-violet-100', wave: 'bg-violet-400' },
  { sub: 'FX', col: 'text-rose-400', clip: 'bg-[#361E26] border-[#9E4258] text-rose-100', wave: 'bg-rose-400' },
  { sub: 'AMB', col: 'text-sky-400', clip: 'bg-[#1D2D3A] border-[#387CA3] text-sky-100', wave: 'bg-sky-400' },
];

function getAudioTrackIdx(c: AudioClipItem): number {
  return c.trackIndex ?? (c.type === 'voiceover' ? 1 : c.type === 'music' ? 2 : 3);
}

function getOverlayTrackIdx(ov: OverlayClipItem): number {
  return Math.max(2, ov.trackIndex ?? 2);
}

export function EditTimeline({
  height,
  pxPerSec,
  toolMode,
  snapping,
  videoTrackHeight = 56,
  audioTrackHeight = 42,
  showWaveforms = true,
  showGainLine = true,
  sceneRanges,
  totalSec,
  selectedOverlayId,
  selectedSubtitleId,
  onSelectScene,
  onSelectOverlay,
  onSelectSubtitle,
  onOpenContextMenu,
  onZoomTimeline,
}: {
  height: number;
  pxPerSec: number;
  toolMode: EditToolMode;
  snapping: boolean;
  videoTrackHeight?: number;
  audioTrackHeight?: number;
  showWaveforms?: boolean;
  showGainLine?: boolean;
  sceneRanges: { scene: SceneItem; start: number; end: number }[];
  totalSec: number;
  selectedOverlayId: string | null;
  selectedSubtitleId: string | null;
  onSelectScene: (id: string) => void;
  onSelectOverlay: (id: string | null) => void;
  onSelectSubtitle: (id: string | null) => void;
  onOpenContextMenu: (target: TimelineContextTarget) => void;
  onZoomTimeline?: (delta: number) => void;
}) {
  const {
    project,
    selectedSceneId,
    playheadSec,
    setPlayheadSec,
    updateScene,
    insertSceneAtIndex,
    splitSceneAtOffset,
    rollEditBetweenScenes,
    reorderScenes,
    addOverlayClip,
    updateOverlayClip,
    updateSubtitleCue,
    addAudioClip,
    updateAudioClip,
    updateTrackState,
    addVideoTrack,
    removeVideoTrack,
    addAudioTrack,
    removeAudioTrack,
    uiPreferences,
  } = useStudioStore();

  const [drag, setDrag] = useState<DragState | null>(null);
  const [snapGuideSec, setSnapGuideSec] = useState<number | null>(null);
  const [dropTrackHighlight, setDropTrackHighlight] = useState<TrackId | null>(null);
  const rulerRef = useRef<HTMLDivElement>(null);

  const subtitles = project.subtitles ?? [];
  const overlays = project.overlayClips ?? [];
  const markers = project.markers ?? [];
  const videoTrackCount = Math.max(2, project.videoTrackCount ?? 2);
  const audioTrackCount = Math.max(3, project.audioTrackCount ?? 3);
  // Overlay video tracks stacked top-to-bottom: Vn ... V3, V2 (above V1)
  const overlayTrackIndices = Array.from(
    { length: videoTrackCount - 1 },
    (_, i) => videoTrackCount - i
  );
  // Audio tracks stacked top-to-bottom: A1, A2, A3 ... An
  const audioTrackIndices = Array.from({ length: audioTrackCount }, (_, i) => i + 1);

  const getTrack = (id: TrackId) =>
    project.trackStates?.[id] ?? { locked: false, visible: true, muted: false, solo: false, autoSelect: true };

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

  const getDropTimeSec = (e: React.DragEvent<HTMLDivElement>) => {
    const rect = rulerRef.current?.getBoundingClientRect() ?? e.currentTarget.getBoundingClientRect();
    const raw = Math.max(0, (e.clientX - rect.left) / pxPerSec);
    return Math.round(raw * 4) / 4;
  };

  const handleTrackDragOver = (trackId: TrackId, e: React.DragEvent<HTMLDivElement>) => {
    if (e.dataTransfer.types.includes('application/x-creatorx-drag')) {
      e.preventDefault();
      e.dataTransfer.dropEffect = 'copy';
      setDropTrackHighlight(trackId);
    }
  };

  const handleTrackDrop = (trackId: TrackId, e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDropTrackHighlight(null);
    const raw = e.dataTransfer.getData('application/x-creatorx-drag');
    if (!raw) return;

    try {
      const payload = JSON.parse(raw);
      const dropSec = getDropTimeSec(e);

      if (payload.dragType === 'v2-preset' && payload.preset) {
        const targetTrackIdx = trackId.startsWith('V') ? Math.max(2, Number(trackId.slice(1)) || 2) : 2;
        const targetTrackId = `V${targetTrackIdx}` as TrackId;
        if (!getTrack(targetTrackId).locked) {
          const created = addOverlayClip({
            ...payload.preset,
            trackIndex: targetTrackIdx,
            startTimeSec: dropSec,
          });
          onSelectSubtitle(null);
          onSelectOverlay(created.id);
        }
        return;
      }

      if (payload.dragType === 'transition' && payload.transition && !getTrack('V1').locked) {
        const hit = sceneRanges.find((r) => dropSec >= r.start && dropSec <= r.end);
        if (hit) updateScene(hit.scene.id, { transition: payload.transition });
        return;
      }

      if (payload.dragType === 'resolve-fx' && payload.fxId && !getTrack('V1').locked) {
        const def = RESOLVE_FX_CATALOG.find((d) => d.fxId === payload.fxId);
        const hit =
          sceneRanges.find((r) => dropSec >= r.start && dropSec <= r.end) ??
          sceneRanges.find((r) => r.scene.id === selectedSceneId) ??
          sceneRanges[0];
        if (def && hit) {
          const fx = createEffectFromDefinition(def);
          updateScene(hit.scene.id, { effects: [...(hit.scene.effects ?? []), fx] });
          onSelectOverlay(null);
          onSelectSubtitle(null);
          onSelectScene(hit.scene.id);
        }
        return;
      }

      if (payload.dragType === 'v1-reorder' && typeof payload.fromIdx === 'number' && !getTrack('V1').locked) {
        const toIdx = sceneRanges.findIndex((r) => dropSec < r.end);
        const target = toIdx === -1 ? project.scenes.length - 1 : toIdx;
        if (target !== payload.fromIdx) reorderScenes(payload.fromIdx, target);
        return;
      }

      if (payload.dragType === 'scene-clone' && payload.sceneId && !getTrack('V1').locked) {
        const src = project.scenes.find((s) => s.id === payload.sceneId);
        if (!src) return;
        const idx = sceneRanges.findIndex((r) => dropSec < r.end);
        insertSceneAtIndex(idx === -1 ? project.scenes.length : idx + 1, {
          title: `${src.title} (Cut)`,
          description: src.description,
          visualPrompt: src.visualPrompt,
          cameraMove: src.cameraMove,
          lighting: src.lighting,
          durationSec: src.durationSec,
          startFrame: { ...src.startFrame },
          endFrame: { ...src.endFrame },
          videoUrl: src.videoUrl,
          videoMediaId: src.videoMediaId,
          colorTag: src.colorTag,
        });
        return;
      }

      if (payload.dragType === 'media') {
        if (payload.kind === 'audio' || trackId.startsWith('A')) {
          const targetAIdx = trackId.startsWith('A') ? Math.max(1, Number(trackId.slice(1)) || 1) : 2;
          addAudioClip({
            name: payload.name || 'Imported Audio',
            type: targetAIdx === 1 ? 'voiceover' : targetAIdx === 3 ? 'sfx' : 'music',
            trackIndex: targetAIdx,
            promptOrText: `Dropped from Media Pool: ${payload.name}`,
            audioUrl: payload.url,
            audioMediaId: payload.mediaId,
            startTimeSec: dropSec,
            durationSec: 6,
            volume: 82,
            muted: false,
            solo: false,
          });
        } else if (!getTrack('V1').locked) {
          const idx = sceneRanges.findIndex((r) => dropSec < r.end);
          insertSceneAtIndex(idx === -1 ? project.scenes.length : idx + 1, {
            title: (payload.name || 'Media Clip').replace(/\.[^.]+$/, ''),
            durationSec: 5,
            ...(payload.kind === 'video'
              ? { videoUrl: payload.url, videoMediaId: payload.mediaId, videoStatus: 'ready' }
              : {
                  startFrame: { prompt: payload.name || 'Uploaded image', imageUrl: payload.url, status: 'ready' },
                }),
          });
        }
      }
    } catch {
      // ignore invalid drag data
    }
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

    if (drag.kind === 'audio-gain') {
      const dy = drag.startY - e.clientY;
      const nextVol = Math.max(0, Math.min(100, Math.round(drag.origVol + dy * 1.8)));
      updateAudioClip(drag.id, { volume: nextVol });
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
    } else if (drag.kind === 'v2-move') {
      const nextStart = applySnap(Math.max(0, drag.origStart + dxSec));
      const rowDelta = Math.round((drag.startY - e.clientY) / 36);
      const nextTrackIdx = Math.max(2, Math.min(videoTrackCount, drag.origTrackIdx + rowDelta));
      const destTrackId = `V${nextTrackIdx}` as TrackId;
      if (!getTrack(destTrackId).locked) {
        updateOverlayClip(drag.id, { startTimeSec: nextStart, trackIndex: nextTrackIdx });
      }
    } else if (drag.kind === 'v2-trim') {
      const nextDur = Math.max(0.5, Math.round((drag.origDur + dxSec) * 4) / 4);
      updateOverlayClip(drag.id, { durationSec: nextDur });
    } else if (drag.kind === 'st1-move' && !getTrack('ST1').locked) {
      const nextStart = applySnap(Math.max(0, drag.origStart + dxSec));
      updateSubtitleCue(drag.id, { startTimeSec: nextStart });
    } else if (drag.kind === 'st1-trim' && !getTrack('ST1').locked) {
      const nextDur = Math.max(0.5, Math.round((drag.origDur + dxSec) * 4) / 4);
      updateSubtitleCue(drag.id, { durationSec: nextDur });
    } else if (drag.kind === 'audio-move') {
      const nextStart = applySnap(Math.max(0, drag.origStart + dxSec));
      const rowDelta = Math.round((e.clientY - drag.startY) / audioTrackHeight);
      const nextTrackIdx = Math.max(1, Math.min(audioTrackCount, drag.origTrackIdx + rowDelta));
      const destTrackId = `A${nextTrackIdx}` as TrackId;
      if (!getTrack(destTrackId).locked) {
        updateAudioClip(drag.id, { startTimeSec: nextStart, trackIndex: nextTrackIdx });
      }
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
    trackId: TrackId,
    trackIdx: number,
    clips: AudioClipItem[],
    colorCls: string,
    waveBarCls: string
  ) => {
    const tr = getTrack(trackId);
    const isDrop = dropTrackHighlight === trackId;
    return (
      <div
        key={trackId}
        style={{ height: `${audioTrackHeight}px` }}
        onDragOver={(e) => handleTrackDragOver(trackId, e)}
        onDragLeave={() => setDropTrackHighlight(null)}
        onDrop={(e) => handleTrackDrop(trackId, e)}
        className={`border-b border-[#292929] relative transition-colors ${
          tr.muted ? 'opacity-45' : ''
        } ${isDrop ? 'bg-cyan-500/15 ring-1 ring-inset ring-cyan-400/60' : ''}`}
      >
        {clips.map((c, idx) => {
          const peaks = c.waveformPeaks?.length
            ? c.waveformPeaks
            : generateFallbackPeaks(36, idx * 7 + c.name.length);
          const hasDuck = (c.volumeKeyframes?.length ?? 0) > 2;
          const gainTopPct = Math.max(8, Math.min(92, 100 - c.volume));
          return (
            <div
              key={c.id}
              onPointerDown={(e) => {
                if (tr.locked || e.button !== 0) return;
                e.stopPropagation();
                if (toolMode === 'blade') {
                  const rect = e.currentTarget.getBoundingClientRect();
                  const clickOffset = Math.round(((e.clientX - rect.left) / pxPerSec) * 10) / 10;
                  if (clickOffset >= 0.3 && clickOffset <= c.durationSec - 0.3) {
                    const tailDur = Math.round((c.durationSec - clickOffset) * 10) / 10;
                    updateAudioClip(c.id, { durationSec: clickOffset });
                    addAudioClip({
                      ...c,
                      trackIndex: trackIdx,
                      name: `${c.name} (Cut)`,
                      startTimeSec: Math.round((c.startTimeSec + clickOffset) * 10) / 10,
                      durationSec: tailDur,
                    });
                  }
                  return;
                }
                setDrag({
                  kind: 'audio-move',
                  id: c.id,
                  startX: e.clientX,
                  startY: e.clientY,
                  origStart: c.startTimeSec,
                  origTrackIdx: trackIdx,
                });
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onOpenContextMenu({ kind: 'audio', audioId: c.id, x: e.clientX, y: e.clientY });
              }}
              style={{
                left: `${c.startTimeSec * pxPerSec}px`,
                width: `${Math.max(46, c.durationSec * pxPerSec - 2)}px`,
              }}
              className={`absolute top-1 bottom-1 rounded-xs border overflow-hidden select-none group ${
                tr.locked
                  ? 'cursor-not-allowed'
                  : toolMode === 'blade'
                    ? 'cursor-crosshair'
                    : 'cursor-grab active:cursor-grabbing'
              } ${c.muted ? 'opacity-45' : ''} ${colorCls}`}
            >
              {/* Live Waveform Visualization Bars */}
              {showWaveforms && (
                <div className="absolute inset-0 flex items-end gap-[1px] px-0.5 pb-0.5 opacity-45 pointer-events-none">
                  {peaks.map((pk, pIdx) => (
                    <div
                      key={pIdx}
                      style={{ height: `${Math.max(12, Math.round(pk * 92))}%` }}
                      className={`flex-1 rounded-t-[1px] ${waveBarCls}`}
                    />
                  ))}
                </div>
              )}

              {/* Fade-In / Fade-Out Crossfade Visual Wedges */}
              {(c.fadeInSec ?? 0) > 0 && (
                <div
                  style={{ width: `${Math.min(40, (c.fadeInSec ?? 0) * pxPerSec)}px` }}
                  className="absolute left-0 top-0 bottom-0 bg-gradient-to-r from-black/70 to-transparent pointer-events-none"
                />
              )}
              {(c.fadeOutSec ?? 0) > 0 && (
                <div
                  style={{ width: `${Math.min(40, (c.fadeOutSec ?? 0) * pxPerSec)}px` }}
                  className="absolute right-0 top-0 bottom-0 bg-gradient-to-l from-black/70 to-transparent pointer-events-none"
                />
              )}

              {/* Resolve Interactive Draggable Clip Gain Line */}
              {showGainLine && !tr.locked && (
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDrag({ kind: 'audio-gain', id: c.id, startY: e.clientY, origVol: c.volume });
                  }}
                  style={{ top: `${gainTopPct}%` }}
                  title={`Clip Gain Line: ${c.volume}% (Drag up/down to adjust volume)`}
                  className="absolute inset-x-0 h-2 -mt-1 z-20 cursor-ns-resize flex items-center group/gain"
                >
                  <div className="w-full h-[1.5px] bg-white/75 group-hover/gain:bg-amber-300 group-hover/gain:h-[2px] shadow" />
                </div>
              )}

              <div className="relative z-10 px-1.5 py-0.5 flex items-center justify-between gap-1 text-[9px] pointer-events-none">
                <span className="truncate font-medium drop-shadow">{c.name}</span>
                {hasDuck && (
                  <span className="px-1 rounded bg-black/55 text-[7px] text-amber-300 font-mono shrink-0">
                    DUCK
                  </span>
                )}
              </div>

              {!tr.locked && (
                <div
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDrag({ kind: 'audio-trim', id: c.id, startX: e.clientX, origDur: c.durationSec });
                  }}
                  className="absolute right-0 top-0 bottom-0 w-2 z-20 cursor-ew-resize hover:bg-white/30"
                  title="Drag edge to trim audio duration"
                />
              )}
            </div>
          );
        })}
      </div>
    );
  };

  const st1State = getTrack('ST1');
  const v1State = getTrack('V1');

  return (
    <section
      style={{ height: `${height}px` }}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
      onWheel={(e) => {
        if ((e.altKey || e.ctrlKey || e.metaKey || uiPreferences.mouseWheelZoomsTimeline) && onZoomTimeline && !e.shiftKey) {
          e.preventDefault();
          onZoomTimeline(e.deltaY < 0 ? 6 : -6);
        } else if (uiPreferences.twoDTimelineScrolling && e.shiftKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
          e.currentTarget.scrollLeft += e.deltaY;
        }
      }}
      className="bg-[#171717] overflow-auto relative shrink-0 select-none"
    >
      <div className="flex min-w-max min-h-full">
        {/* LEFT RESOLVE 21 TRACK HEADERS COLUMN */}
        <div className="w-[216px] shrink-0 bg-[#1B1C20] border-r border-[#2C2D33] sticky left-0 z-30 flex flex-col">
          {/* Big Timecode Header */}
          <div className="h-7 border-b border-[#2C2D33] flex items-center justify-center resolve-timecode text-sm font-bold text-zinc-100 bg-[#1B1C20]">
            {toTimecode(playheadSec, project.fps)}
          </div>

          {/* ST1 Subtitle Track Header (Strictly at Top Above Video Tracks) */}
          <div className="h-8 border-b border-[#2C2D33] relative flex items-center justify-between pr-2 text-[10px]">
            <span className="w-[3px] self-stretch bg-amber-500/80 shrink-0" />
            <div className="w-3.5 self-stretch border-r border-white/[0.06] shrink-0" />
            <div className="flex items-center gap-2 pl-2 flex-1 min-w-0">
              <span className="w-[34px] h-[20px] rounded-[5px] bg-[#2B2418] border border-amber-500/60 font-mono font-bold text-amber-200 text-[10px] flex items-center justify-center shrink-0">
                ST1
              </span>
              <span className="text-zinc-400 text-[9px] truncate">Subtitles</span>
            </div>
            <div className="flex items-center gap-1.5 text-zinc-400 shrink-0">
              <button
                onClick={() => updateTrackState('ST1', { locked: !st1State.locked })}
                className={`p-0.5 cursor-pointer ${st1State.locked ? 'text-amber-400' : 'hover:text-zinc-100'}`}
                title="Lock ST1"
              >
                {st1State.locked ? <Lock className="w-3 h-3" /> : <Unlock className="w-3 h-3 opacity-60" />}
              </button>
              <button
                onClick={() => updateTrackState('ST1', { visible: !st1State.visible })}
                className={`p-0.5 cursor-pointer ${!st1State.visible ? 'text-rose-400' : 'text-zinc-300 hover:text-white'}`}
                title="Toggle ST1 Visibility"
              >
                {st1State.visible ? <Eye className="w-3 h-3" /> : <EyeOff className="w-3 h-3" />}
              </button>
            </div>
          </div>

          {/* Dynamic Overlay Video Track Headers (Vn ... V2) */}
          {overlayTrackIndices.map((vIdx, idxInList) => {
            const vId = `V${vIdx}` as TrackId;
            const vSt = getTrack(vId);
            return (
              <div key={vId} className="h-9 border-b border-[#25262B] relative flex items-center pr-2 text-[10px] bg-[#1B1C20]">
                <span className="w-[3px] self-stretch bg-[#4C8CC4] shrink-0" />
                <div className="w-3.5 self-stretch border-r border-white/[0.06] shrink-0" />
                <div className="flex items-center gap-2 pl-2 flex-1 min-w-0">
                  <span className="w-[34px] h-[20px] rounded-[5px] bg-[#2D1B1D] border border-[#A84A4A] font-sans font-bold text-zinc-100 text-[10px] flex items-center justify-center shrink-0">
                    {vId}
                  </span>
                  <button
                    onClick={() => updateTrackState(vId, { locked: !vSt.locked })}
                    className={`p-0.5 cursor-pointer ${vSt.locked ? 'text-amber-400' : 'text-zinc-500 hover:text-zinc-200'}`}
                    title={`Lock ${vId}`}
                  >
                    <Lock className="w-3 h-3" />
                  </button>
                  <button
                    onClick={() => updateTrackState(vId, { autoSelect: !(vSt.autoSelect ?? true) })}
                    className={`px-0.5 text-[9px] font-mono cursor-pointer ${
                      (vSt.autoSelect ?? true) ? 'text-zinc-200' : 'text-zinc-600'
                    }`}
                    title={`Auto Track Selector (${vId})`}
                  >
                    &lt;|&gt;
                  </button>
                  <button
                    onClick={() => updateTrackState(vId, { visible: !vSt.visible })}
                    className={`p-0.5 cursor-pointer ${!vSt.visible ? 'text-zinc-600 opacity-50' : 'text-zinc-200 hover:text-white'}`}
                    title={`Toggle ${vId} Video Output`}
                  >
                    <Film className="w-3.5 h-3.5" />
                  </button>
                </div>
                {idxInList === 0 && (
                  <div className="flex items-center gap-0.5 shrink-0">
                    <button
                      onClick={addVideoTrack}
                      className="p-0.5 text-zinc-400 hover:text-emerald-300 cursor-pointer"
                      title="Add Video Layer (V+)"
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                    {videoTrackCount > 2 && (
                      <button
                        onClick={removeVideoTrack}
                        className="p-0.5 text-zinc-400 hover:text-rose-300 cursor-pointer"
                        title="Remove Top Video Layer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {/* V1 Track Header (with Video/Audio Heavy Divider at Bottom) */}
          <div
            style={{ height: `${videoTrackHeight}px` }}
            className="border-b-2 border-[#0D0E11] shadow-[0_1px_0_rgba(255,255,255,0.06)] relative flex items-center pr-2 text-[10px] bg-[#1B1C20]"
          >
            <span className="w-[3px] self-stretch bg-[#4C8CC4] shrink-0" />
            <div className="w-3.5 self-stretch border-r border-white/[0.06] shrink-0" />
            <div className="flex items-center gap-2 pl-2 flex-1 min-w-0">
              <span className="w-[34px] h-[20px] rounded-[5px] bg-[#2D1B1D] border border-[#A84A4A] font-sans font-bold text-zinc-100 text-[10px] flex items-center justify-center shrink-0">
                V1
              </span>
              <button
                onClick={() => updateTrackState('V1', { locked: !v1State.locked })}
                className={`p-0.5 cursor-pointer ${v1State.locked ? 'text-amber-400' : 'text-zinc-500 hover:text-zinc-200'}`}
                title="Lock V1"
              >
                <Lock className="w-3 h-3" />
              </button>
              <button
                onClick={() => updateTrackState('V1', { autoSelect: !(v1State.autoSelect ?? true) })}
                className={`px-0.5 text-[9px] font-mono cursor-pointer ${
                  (v1State.autoSelect ?? true) ? 'text-zinc-200' : 'text-zinc-600'
                }`}
                title="Auto Track Selector (V1)"
              >
                &lt;|&gt;
              </button>
              <button
                onClick={() => updateTrackState('V1', { visible: !v1State.visible })}
                className={`p-0.5 cursor-pointer ${!v1State.visible ? 'text-zinc-600 opacity-50' : 'text-zinc-200 hover:text-white'}`}
                title="Toggle V1 Video Output"
              >
                <Film className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {/* Dynamic Audio Track Headers (A1..An) */}
          {audioTrackIndices.map((aIdx) => {
            const id = `A${aIdx}` as TrackId;
            const st = getTrack(id);
            return (
              <div
                key={id}
                style={{ height: `${audioTrackHeight}px` }}
                className="border-b border-[#25262B] relative flex items-center justify-between pr-2 text-[10px] bg-[#1B1C20]"
              >
                <div className="flex items-center self-stretch min-w-0">
                  <span className="w-[3px] self-stretch bg-[#4CA66B] shrink-0" />
                  <div className="w-3.5 self-stretch border-r border-white/[0.06] shrink-0" />
                  <div className="flex items-center gap-2 pl-2">
                    <span className="w-[34px] h-[20px] rounded-[5px] bg-[#2D1B1D] border border-[#A84A4A] font-sans font-bold text-zinc-100 text-[10px] flex items-center justify-center shrink-0">
                      {id}
                    </span>
                    <button
                      onClick={() => updateTrackState(id, { locked: !st.locked })}
                      className={`p-0.5 cursor-pointer ${st.locked ? 'text-amber-400' : 'text-zinc-500 hover:text-zinc-200'}`}
                      title={`Lock ${id}`}
                    >
                      <Lock className="w-3 h-3" />
                    </button>
                    <button
                      onClick={() => updateTrackState(id, { autoSelect: !(st.autoSelect ?? true) })}
                      className={`px-0.5 text-[9px] font-mono cursor-pointer ${
                        (st.autoSelect ?? true) ? 'text-zinc-200' : 'text-zinc-600'
                      }`}
                      title={`Auto Track Selector (${id})`}
                    >
                      &lt;|&gt;
                    </button>
                    <button
                      onClick={() => updateTrackState(id, { solo: !st.solo })}
                      className={`w-[18px] h-[18px] rounded-[4px] font-semibold text-[9px] flex items-center justify-center cursor-pointer ${
                        st.solo ? 'bg-amber-400 text-zinc-950' : 'bg-[#2C2D33] text-zinc-300 hover:bg-[#363840]'
                      }`}
                      title={`Solo ${id}`}
                    >
                      S
                    </button>
                    <button
                      onClick={() => updateTrackState(id, { muted: !st.muted })}
                      className={`w-[18px] h-[18px] rounded-[4px] font-semibold text-[9px] flex items-center justify-center cursor-pointer ${
                        st.muted ? 'bg-[#EF4444] text-white' : 'bg-[#2C2D33] text-zinc-300 hover:bg-[#363840]'
                      }`}
                      title={`Mute ${id}`}
                    >
                      M
                    </button>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <span className="font-mono text-[10px] text-zinc-400">2.0</span>
                  {aIdx === audioTrackCount && (
                    <div className="flex items-center gap-0.5 ml-0.5">
                      <button
                        onClick={addAudioTrack}
                        className="p-0.5 text-zinc-400 hover:text-emerald-300 cursor-pointer"
                        title="Add Audio Layer (A+)"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                      {audioTrackCount > 1 && (
                        <button
                          onClick={removeAudioTrack}
                          className="p-0.5 text-zinc-400 hover:text-rose-300 cursor-pointer"
                          title="Remove Bottom Audio Layer"
                        >
                          <Minus className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* RIGHT MULTI-TRACK TIMELINE CANVAS */}
        <div
          className="relative flex-1"
          style={{
            width: `${Math.max(960, (totalSec + 8) * pxPerSec)}px`,
            backgroundImage: `repeating-linear-gradient(to right, rgba(255,255,255,0.03) 0px, rgba(255,255,255,0.03) 1px, transparent 1px, transparent ${pxPerSec * 4}px)`,
          }}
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
            className="h-7 bg-[#1C1C1C] border-b border-[#292929] relative cursor-ew-resize"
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
                className="absolute top-0 bottom-0 border-l border-[#323232] pl-1 text-[9px] resolve-timecode text-zinc-500 flex items-center pointer-events-none"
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

          {/* ST1 SUBTITLE TRACK (Editable Timed Captions) */}
          <div className={`h-8 border-b border-[#292929] relative ${!st1State.visible ? 'opacity-35' : ''}`}>
            {subtitles.map((sub: SubtitleCue) => {
              const isSel = selectedSubtitleId === sub.id;
              return (
                <div
                  key={sub.id}
                  onPointerDown={(e) => {
                    if (e.button !== 0) return;
                    e.stopPropagation();
                    onSelectOverlay(null);
                    onSelectSubtitle(sub.id);
                    if (!st1State.locked) {
                      setDrag({ kind: 'st1-move', id: sub.id, startX: e.clientX, origStart: sub.startTimeSec });
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onOpenContextMenu({ kind: 'st1', subtitleId: sub.id, x: e.clientX, y: e.clientY });
                  }}
                  style={{
                    left: `${sub.startTimeSec * pxPerSec}px`,
                    width: `${Math.max(44, sub.durationSec * pxPerSec - 2)}px`,
                  }}
                  className={`absolute top-1 bottom-1 rounded-xs border px-1.5 flex items-center gap-1 text-[9px] truncate select-none ${
                    st1State.locked ? 'cursor-not-allowed' : 'cursor-grab active:cursor-grabbing'
                  } ${
                    isSel
                      ? 'bg-[#6B5320] border-[#FACC15] text-white shadow'
                      : 'bg-[#403317] border-[#785E24] text-amber-100 hover:border-amber-300'
                  }`}
                >
                  <Subtitles className="w-2.5 h-2.5 shrink-0 opacity-80" />
                  <span className="truncate">{sub.text}</span>
                  {!st1State.locked && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectOverlay(null);
                        onSelectSubtitle(sub.id);
                        setDrag({ kind: 'st1-trim', id: sub.id, startX: e.clientX, origDur: sub.durationSec });
                      }}
                      className="absolute right-0 top-0 bottom-0 w-2 cursor-ew-resize hover:bg-white/35"
                      title="Drag edge to trim caption duration"
                    />
                  )}
                </div>
              );
            })}
          </div>

          {/* DYNAMIC OVERLAY VIDEO TRACKS (Vn ... V2) — Freely drag clips horizontally & vertically across layers */}
          {overlayTrackIndices.map((vIdx) => {
            const vId = `V${vIdx}` as TrackId;
            const vSt = getTrack(vId);
            const rowOverlays = overlays.filter((ov) => getOverlayTrackIdx(ov) === vIdx);
            return (
              <div
                key={vId}
                onDragOver={(e) => handleTrackDragOver(vId, e)}
                onDragLeave={() => setDropTrackHighlight(null)}
                onDrop={(e) => handleTrackDrop(vId, e)}
                className={`h-9 border-b border-[#292929] relative transition-colors ${
                  !vSt.visible ? 'opacity-35' : ''
                } ${dropTrackHighlight === vId ? 'bg-violet-500/15 ring-1 ring-inset ring-violet-400/60' : ''}`}
              >
                {rowOverlays.map((ov: OverlayClipItem) => {
                  const isSel = selectedOverlayId === ov.id;
                  return (
                    <div
                      key={ov.id}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        onSelectSubtitle(null);
                        onSelectOverlay(ov.id);
                        if (vSt.locked) return;
                        if (toolMode === 'blade') {
                          const rect = e.currentTarget.getBoundingClientRect();
                          const clickOffset = Math.round(((e.clientX - rect.left) / pxPerSec) * 10) / 10;
                          if (clickOffset >= 0.3 && clickOffset <= ov.durationSec - 0.3) {
                            const tailDur = Math.round((ov.durationSec - clickOffset) * 10) / 10;
                            updateOverlayClip(ov.id, { durationSec: clickOffset });
                            addOverlayClip({
                              ...ov,
                              trackIndex: vIdx,
                              name: `${ov.name} (Cut)`,
                              startTimeSec: Math.round((ov.startTimeSec + clickOffset) * 10) / 10,
                              durationSec: tailDur,
                            });
                          }
                          return;
                        }
                        setDrag({
                          kind: 'v2-move',
                          id: ov.id,
                          startX: e.clientX,
                          startY: e.clientY,
                          origStart: ov.startTimeSec,
                          origTrackIdx: vIdx,
                        });
                      }}
                      onContextMenu={(e) => {
                        e.preventDefault();
                        e.stopPropagation();
                        onOpenContextMenu({ kind: 'v2', overlayId: ov.id, x: e.clientX, y: e.clientY });
                      }}
                      style={{
                        left: `${ov.startTimeSec * pxPerSec}px`,
                        width: `${Math.max(46, ov.durationSec * pxPerSec - 2)}px`,
                      }}
                      className={`absolute top-1 bottom-1 rounded-xs border px-2 flex items-center gap-1 text-[10px] truncate select-none ${
                        vSt.locked
                          ? 'cursor-not-allowed'
                          : toolMode === 'blade'
                            ? 'cursor-crosshair'
                            : 'cursor-grab active:cursor-grabbing'
                      } ${
                        isSel
                          ? 'bg-[#8C6496] border-[#FCA5A5] text-white shadow'
                          : 'bg-[#6E4F78] border-[#9670A3] text-purple-50 hover:border-purple-200'
                      }`}
                    >
                      <Zap className="w-2.5 h-2.5 shrink-0 opacity-80" />
                      <span className="truncate font-medium">
                        {ov.name} {ov.durationSec.toFixed(1)}s
                      </span>
                      {!vSt.locked && (
                        <div
                          onPointerDown={(e) => {
                            e.stopPropagation();
                            onSelectSubtitle(null);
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
            );
          })}

          {/* V1 MAIN VIDEO TRACK (Drag-Drop, Right-Click Menu, Trim, Dynamic Trim, Roll Edit, Blade Cut, Keyframe Diamonds) */}
          <div
            style={{ height: `${videoTrackHeight}px` }}
            onDragOver={(e) => handleTrackDragOver('V1', e)}
            onDragLeave={() => setDropTrackHighlight(null)}
            onDrop={(e) => handleTrackDrop('V1', e)}
            className={`border-b border-[#292929] relative transition-colors ${
              !v1State.visible ? 'opacity-35' : ''
            } ${dropTrackHighlight === 'V1' ? 'bg-cyan-500/15 ring-1 ring-inset ring-cyan-400/60' : ''}`}
          >
            {sceneRanges.map(({ scene, start }, idx) => {
              const thumb = scene.startFrame.upscaledUrl || scene.startFrame.imageUrl;
              const tagCls = getClipColorClasses(scene.colorTag);
              const nextScene = sceneRanges[idx + 1]?.scene;
              const isSelected = !selectedOverlayId && !selectedSubtitleId && selectedSceneId === scene.id;
              const clipWidth = Math.max(44, scene.durationSec * pxPerSec - 2);

              return (
                <div
                  key={scene.id}
                  draggable={!v1State.locked && toolMode === 'select'}
                  onDragStart={(e) => {
                    if (v1State.locked || toolMode !== 'select') return;
                    e.dataTransfer.setData(
                      'application/x-creatorx-drag',
                      JSON.stringify({ dragType: 'v1-reorder', fromIdx: idx })
                    );
                    e.dataTransfer.effectAllowed = 'move';
                  }}
                  onClick={(e) => {
                    onSelectOverlay(null);
                    onSelectSubtitle(null);
                    if (toolMode === 'blade' && !v1State.locked) {
                      const rect = e.currentTarget.getBoundingClientRect();
                      const clickOffsetSec = (e.clientX - rect.left) / pxPerSec;
                      splitSceneAtOffset(scene.id, clickOffsetSec);
                    } else {
                      onSelectScene(scene.id);
                      // Only jump playhead if it is currently outside this clip (preserves exact keyframe cursor!)
                      if (playheadSec < start || playheadSec >= start + scene.durationSec) {
                        setPlayheadSec(start);
                      }
                    }
                  }}
                  onContextMenu={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    onSelectOverlay(null);
                    onSelectSubtitle(null);
                    onSelectScene(scene.id);
                    onOpenContextMenu({ kind: 'v1', sceneId: scene.id, x: e.clientX, y: e.clientY });
                  }}
                  style={{
                    left: `${start * pxPerSec}px`,
                    width: `${clipWidth}px`,
                  }}
                  className={`absolute top-1 bottom-1 rounded-xs overflow-hidden text-left border flex items-center transition-colors ${
                    toolMode === 'blade' ? 'cursor-crosshair' : 'cursor-grab active:cursor-grabbing'
                  } ${
                    isSelected
                      ? 'bg-[#2E1F23] border-[#F87171] text-white shadow'
                      : `${tagCls.bg} text-zinc-100 hover:border-white/35`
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
                      {(scene.effects?.filter((e) => e.enabled).length ?? 0) > 0 && (
                        <span
                          className="px-1 rounded bg-[#F87171]/85 text-[7px] font-mono text-white shrink-0"
                          title="Resolve FX Applied"
                        >
                          FX
                        </span>
                      )}
                      {scene.colorGrade && (
                        <span className="w-1.5 h-1.5 rounded-full bg-cyan-300 shrink-0" title="Custom Per-Clip Color Grade" />
                      )}
                    </div>
                    <div className="text-[8px] opacity-75 font-mono truncate">
                      {scene.durationSec}s • {scene.transition}
                      {(scene.speed ?? 1) !== 1 ? ` • ${scene.speed}x` : ''}
                    </div>
                  </div>

                  {/* Keyframe Diamond Markers along bottom edge of clip */}
                  {(scene.keyframes ?? []).map((kf) => (
                    <span
                      key={kf.id}
                      style={{
                        left: `${Math.min(clipWidth - 8, Math.max(4, kf.timeSec * pxPerSec))}px`,
                      }}
                      className="absolute bottom-0.5 text-[8px] leading-none text-amber-300 drop-shadow pointer-events-none"
                      title={`Keyframe @ ${kf.timeSec}s`}
                    >
                      ◆
                    </span>
                  ))}

                  {/* Interactive Right-Edge Trim / Roll Trim Handle */}
                  {!v1State.locked && toolMode !== 'blade' && (
                    <div
                      onPointerDown={(e) => {
                        e.stopPropagation();
                        onSelectOverlay(null);
                        onSelectSubtitle(null);
                        onSelectScene(scene.id);
                        if ((toolMode === 'trim' || toolMode === 'dynamic-trim') && nextScene) {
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
                        toolMode === 'trim' || toolMode === 'dynamic-trim'
                          ? 'bg-amber-400/30 hover:bg-amber-400/75'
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

          {/* DYNAMIC AUDIO TRACKS (A1..An) WITH WAVEFORMS & FREE CROSS-LAYER DRAGGING */}
          {audioTrackIndices.map((aIdx) => {
            const id = `A${aIdx}` as TrackId;
            const theme = AUDIO_ROW_THEMES[(aIdx - 1) % AUDIO_ROW_THEMES.length];
            const rowClips = project.audioClips.filter((c) => getAudioTrackIdx(c) === aIdx);
            return renderAudioRow(id, aIdx, rowClips, theme.clip, theme.wave);
          })}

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
            className={`pointer-events-none absolute top-0 bottom-0 w-px bg-[#F87171] z-30 ${
              uiPreferences.showPlayheadShadow ? 'shadow-[0_0_14px_2px_rgba(239,68,68,0.85)]' : ''
            }`}
          >
            <div className="w-2.5 h-3 -ml-[4.5px] bg-[#F87171] rounded-b-xs shadow" />
          </div>
        </div>
      </div>
    </section>
  );
}
