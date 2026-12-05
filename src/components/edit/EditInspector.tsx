import { useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Diamond,
  FlipHorizontal2,
  FlipVertical2,
  Flag,
  Link2,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { defaultSubtitleStyle, useStudioStore } from '../../store/useStudioStore';
import { CLIP_COLOR_TAGS } from '../../utils/colorFilter';
import {
  evaluateSceneTransformAt,
  hasKeyframeNear,
  removeKeyframeNear,
  upsertClipKeyframe,
} from '../../utils/keyframes';
import type { OverlayClipItem, SceneItem, SubtitleCue, SubtitleStyle } from '../../types/studio';

type InspectorTab = 'video' | 'audio' | 'effects' | 'transition' | 'metadata' | 'file';

const VIDEO_TRANSITIONS = [
  { id: 'cut', name: 'Hard Cut' },
  { id: 'crossfade', name: 'Cross Dissolve' },
  { id: 'fade-black', name: 'Dip to Color Dissolve' },
  { id: 'whip-pan', name: 'Smooth Whip Pan' },
] as const;

export function EditInspector({
  width,
  activeScene,
  activeOverlay,
  activeSubtitle,
  localPlayheadSec,
  onClearOverlaySelection,
  onClearSubtitleSelection,
  timelineLocked,
}: {
  width: number;
  activeScene?: SceneItem;
  activeOverlay?: OverlayClipItem;
  activeSubtitle?: SubtitleCue;
  localPlayheadSec: number;
  onClearOverlaySelection: () => void;
  onClearSubtitleSelection: () => void;
  timelineLocked: boolean;
}) {
  const {
    project,
    updateScene,
    updateOverlayClip,
    deleteOverlayClip,
    updateSubtitleCue,
    deleteSubtitleCue,
    updateSubtitleStyle,
    setActivePage,
  } = useStudioStore();

  const [tab, setTab] = useState<InspectorTab>('video');
  const [secOpen, setSecOpen] = useState({
    transform: true,
    crop: false,
    composite: true,
    speed: false,
    tag: true,
  });

  // ST1 SUBTITLE / ANIMATED CAPTION INSPECTOR
  if (activeSubtitle) {
    const subStyle = project.subtitleStyle ?? defaultSubtitleStyle;
    return (
      <aside
        style={{ width: `${width}px` }}
        className="shrink-0 bg-[#191a20] flex flex-col overflow-hidden text-xs min-w-[230px]"
      >
        <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-amber-300 truncate">ST1 Subtitle Caption</span>
          <button
            onClick={() => {
              deleteSubtitleCue(activeSubtitle.id);
              onClearSubtitleSelection();
            }}
            className="btn-studio btn-ghost p-1 hover:!text-rose-400"
            title="Delete Caption Cue"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          <label className="block space-y-1">
            <span className="text-[10px] text-zinc-400">Caption Text</span>
            <textarea
              rows={3}
              value={activeSubtitle.text}
              onChange={(e) => updateSubtitleCue(activeSubtitle.id, { text: e.target.value })}
              className="w-full studio-input rounded p-2 text-zinc-100 resize-none"
            />
          </label>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Start (s)</span>
              <input
                type="number"
                min={0}
                step={0.2}
                value={activeSubtitle.startTimeSec}
                onChange={(e) =>
                  updateSubtitleCue(activeSubtitle.id, { startTimeSec: Math.max(0, Number(e.target.value)) })
                }
                className="w-full studio-input rounded px-2 py-1 font-mono text-zinc-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Duration (s)</span>
              <input
                type="number"
                min={0.5}
                step={0.2}
                value={activeSubtitle.durationSec}
                onChange={(e) =>
                  updateSubtitleCue(activeSubtitle.id, { durationSec: Math.max(0.5, Number(e.target.value)) })
                }
                className="w-full studio-input rounded px-2 py-1 font-mono text-zinc-100"
              />
            </label>
          </div>

          <div className="pt-2 border-t border-[#2b2e3a] space-y-2.5">
            <div className="text-[10px] uppercase tracking-wider font-semibold text-zinc-400">
              Track Caption Style (Reels / Cinema)
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  ['cinema', 'Cinema Classic'],
                  ['reels-pop', 'Reels Pop Yellow'],
                  ['netflix-bold', 'Netflix Bold'],
                  ['cyber-glow', 'Cyber Glow'],
                ] as [SubtitleStyle['preset'], string][]
              ).map(([presetId, label]) => (
                <button
                  key={presetId}
                  onClick={() => updateSubtitleStyle({ preset: presetId })}
                  className={`btn-studio py-1.5 px-2 text-[10px] ${
                    subStyle.preset === presetId ? 'btn-primary' : 'btn-secondary'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <label className="block space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>Font Size</span>
                <span className="font-mono text-zinc-200">{subStyle.fontSize}px</span>
              </div>
              <input
                type="range"
                min={14}
                max={48}
                value={subStyle.fontSize}
                onChange={(e) => updateSubtitleStyle({ fontSize: Number(e.target.value) })}
                className="w-full"
              />
            </label>

            <label className="block space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>Bottom Offset</span>
                <span className="font-mono text-zinc-200">{subStyle.posY}%</span>
              </div>
              <input
                type="range"
                min={4}
                max={45}
                value={subStyle.posY}
                onChange={(e) => updateSubtitleStyle({ posY: Number(e.target.value) })}
                className="w-full"
              />
            </label>

            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-zinc-400">Text Color</span>
                <input
                  type="color"
                  value={subStyle.color}
                  onChange={(e) => updateSubtitleStyle({ color: e.target.value })}
                  className="w-full h-7 studio-input rounded cursor-pointer p-0.5"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-zinc-400">Accent / Glow</span>
                <input
                  type="color"
                  value={subStyle.accentColor}
                  onChange={(e) => updateSubtitleStyle({ accentColor: e.target.value })}
                  className="w-full h-7 studio-input rounded cursor-pointer p-0.5"
                />
              </label>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // V2 OVERLAY / TITLE / SOLID COLOR GENERATOR INSPECTOR (Matches Screenshot: Generator - Solid Color!)
  if (activeOverlay) {
    return (
      <aside
        style={{ width: `${width}px` }}
        className="shrink-0 bg-[#191a20] flex flex-col overflow-hidden text-xs min-w-[230px]"
      >
        <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between text-[11px]">
          <span className="font-semibold text-zinc-100 truncate">
            {activeOverlay.kind === 'solid'
              ? 'Generator - Solid Color'
              : activeOverlay.kind === 'gradient'
                ? 'Generator - Gradient'
                : `Title - ${activeOverlay.name}`}
          </span>
          <button
            onClick={() => {
              deleteOverlayClip(activeOverlay.id);
              onClearOverlaySelection();
            }}
            className="btn-studio btn-ghost p-1 hover:!text-rose-400"
            title="Delete V2 Clip"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-3 space-y-3">
          {(activeOverlay.kind === 'title' || activeOverlay.kind === 'lower-third') && (
            <>
              <label className="block space-y-1">
                <span className="text-[10px] text-zinc-400">Title Text</span>
                <input
                  value={activeOverlay.text ?? ''}
                  onChange={(e) => updateOverlayClip(activeOverlay.id, { text: e.target.value })}
                  className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100 font-semibold"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-[10px] text-zinc-400">Subtitle / Kicker</span>
                <input
                  value={activeOverlay.subtext ?? ''}
                  onChange={(e) => updateOverlayClip(activeOverlay.id, { subtext: e.target.value })}
                  className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-200"
                />
              </label>
              <label className="block space-y-1">
                <div className="flex justify-between text-[10px] text-zinc-400">
                  <span>Font Size</span>
                  <span className="font-mono text-zinc-200">{activeOverlay.fontSize}px</span>
                </div>
                <input
                  type="range"
                  min={14}
                  max={64}
                  value={activeOverlay.fontSize}
                  onChange={(e) => updateOverlayClip(activeOverlay.id, { fontSize: Number(e.target.value) })}
                  className="w-full"
                />
              </label>
            </>
          )}

          {/* Color Swatches (Exact Resolve Generator Color Box) */}
          <div className="grid grid-cols-2 gap-2.5">
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">
                {activeOverlay.kind === 'solid' ? 'Solid Color' : 'Background'}
              </span>
              <div className="flex items-center gap-2 studio-input rounded px-2 py-1">
                <input
                  type="color"
                  value={activeOverlay.bgColor === 'transparent' ? '#000000' : activeOverlay.bgColor}
                  onChange={(e) => updateOverlayClip(activeOverlay.id, { bgColor: e.target.value })}
                  className="w-6 h-5 bg-transparent cursor-pointer"
                />
                <span className="font-mono text-[10px] text-zinc-300 truncate">
                  {activeOverlay.bgColor}
                </span>
              </div>
            </label>

            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Text / Accent</span>
              <div className="flex items-center gap-2 studio-input rounded px-2 py-1">
                <input
                  type="color"
                  value={activeOverlay.color}
                  onChange={(e) => updateOverlayClip(activeOverlay.id, { color: e.target.value })}
                  className="w-6 h-5 bg-transparent cursor-pointer"
                />
                <span className="font-mono text-[10px] text-zinc-300 truncate">
                  {activeOverlay.color}
                </span>
              </div>
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>Pos X</span>
                <span className="font-mono">{activeOverlay.posX}%</span>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                value={activeOverlay.posX}
                onChange={(e) => updateOverlayClip(activeOverlay.id, { posX: Number(e.target.value) })}
                className="w-full"
              />
            </label>
            <label className="space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>Pos Y</span>
                <span className="font-mono">{activeOverlay.posY}%</span>
              </div>
              <input
                type="range"
                min={-45}
                max={45}
                value={activeOverlay.posY}
                onChange={(e) => updateOverlayClip(activeOverlay.id, { posY: Number(e.target.value) })}
                className="w-full"
              />
            </label>
          </div>

          <label className="block space-y-1">
            <div className="flex justify-between text-[10px] text-zinc-400">
              <span>Opacity</span>
              <span className="font-mono text-zinc-200">{activeOverlay.opacity}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              value={activeOverlay.opacity}
              onChange={(e) => updateOverlayClip(activeOverlay.id, { opacity: Number(e.target.value) })}
              className="w-full"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-[10px] text-zinc-400">Composite Mode</span>
            <select
              value={activeOverlay.compositeMode}
              onChange={(e) =>
                updateOverlayClip(activeOverlay.id, {
                  compositeMode: e.target.value as OverlayClipItem['compositeMode'],
                })
              }
              className="w-full studio-input rounded px-2 py-1 text-zinc-100"
            >
              <option value="normal">Normal</option>
              <option value="screen">Screen</option>
              <option value="multiply">Multiply</option>
              <option value="overlay">Overlay</option>
              <option value="lighten">Lighten</option>
            </select>
          </label>

          <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#2b2e3a]">
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Start (s)</span>
              <input
                type="number"
                min={0}
                step={0.5}
                value={activeOverlay.startTimeSec}
                onChange={(e) =>
                  updateOverlayClip(activeOverlay.id, { startTimeSec: Math.max(0, Number(e.target.value)) })
                }
                className="w-full studio-input rounded px-2 py-1 font-mono text-zinc-100"
              />
            </label>
            <label className="space-y-1">
              <span className="text-[10px] text-zinc-400">Duration (s)</span>
              <input
                type="number"
                min={0.5}
                step={0.5}
                value={activeOverlay.durationSec}
                onChange={(e) =>
                  updateOverlayClip(activeOverlay.id, { durationSec: Math.max(0.5, Number(e.target.value)) })
                }
                className="w-full studio-input rounded px-2 py-1 font-mono text-zinc-100"
              />
            </label>
          </div>
        </div>
      </aside>
    );
  }

  // V1 SCENE CLIP RESOLVE 21 INSPECTOR (Live Keyframe-Aware!)
  const tr = evaluateSceneTransformAt(activeScene, localPlayheadSec);
  const crop = activeScene?.crop ?? { left: 0, right: 0, top: 0, bottom: 0 };
  const speed = activeScene?.speed ?? 1;
  const compMode = activeScene?.compositeMode ?? 'normal';
  const kfs = activeScene?.keyframes ?? [];

  const patchTransform = (patch: Partial<NonNullable<SceneItem['transform']>>) => {
    if (!activeScene || timelineLocked) return;
    const nextTransform = { ...tr, ...patch };
    // If clip already has keyframes, auto-keyframe the edited property at current playhead!
    if (kfs.length > 0) {
      const kfPatch: Record<string, number> = {};
      if (patch.zoom !== undefined) kfPatch.zoom = patch.zoom;
      if (patch.posX !== undefined) kfPatch.posX = patch.posX;
      if (patch.posY !== undefined) kfPatch.posY = patch.posY;
      if (patch.rotation !== undefined) kfPatch.rotation = patch.rotation;
      if (patch.opacity !== undefined) kfPatch.opacity = patch.opacity;
      if (Object.keys(kfPatch).length > 0) {
        updateScene(activeScene.id, {
          transform: nextTransform,
          keyframes: upsertClipKeyframe(kfs, localPlayheadSec, kfPatch),
        });
        return;
      }
    }
    updateScene(activeScene.id, { transform: nextTransform });
  };

  const toggleKf = (prop: 'zoom' | 'posX' | 'posY' | 'rotation' | 'opacity') => {
    if (!activeScene || timelineLocked) return;
    if (hasKeyframeNear(kfs, localPlayheadSec, prop)) {
      updateScene(activeScene.id, { keyframes: removeKeyframeNear(kfs, localPlayheadSec, prop) });
    } else {
      updateScene(activeScene.id, {
        keyframes: upsertClipKeyframe(kfs, localPlayheadSec, { [prop]: tr[prop] }),
      });
    }
  };

  const applyMotionPreset = (kind: 'push-in' | 'slide-in' | 'fade-in-out' | 'clear') => {
    if (!activeScene || timelineLocked) return;
    const dur = Math.max(1, activeScene.durationSec);
    if (kind === 'clear') {
      updateScene(activeScene.id, { keyframes: [] });
    } else if (kind === 'push-in') {
      updateScene(activeScene.id, {
        keyframes: [
          { id: 'kf_p1', timeSec: 0, zoom: 1.0 },
          { id: 'kf_p2', timeSec: dur, zoom: 1.28 },
        ],
      });
    } else if (kind === 'slide-in') {
      updateScene(activeScene.id, {
        keyframes: [
          { id: 'kf_s1', timeSec: 0, posX: -90, opacity: 0 },
          { id: 'kf_s2', timeSec: Math.min(1.0, dur * 0.3), posX: 0, opacity: 100 },
        ],
      });
    } else if (kind === 'fade-in-out') {
      updateScene(activeScene.id, {
        keyframes: [
          { id: 'kf_f1', timeSec: 0, opacity: 0 },
          { id: 'kf_f2', timeSec: Math.min(0.8, dur * 0.2), opacity: 100 },
          { id: 'kf_f3', timeSec: Math.max(0.8, dur - 0.8), opacity: 100 },
          { id: 'kf_f4', timeSec: dur, opacity: 0 },
        ],
      });
    }
  };

  const patchCrop = (patch: Partial<NonNullable<SceneItem['crop']>>) => {
    if (!activeScene || timelineLocked) return;
    updateScene(activeScene.id, { crop: { ...crop, ...patch } });
  };

  const toggleSec = (key: keyof typeof secOpen) =>
    setSecOpen((s) => ({ ...s, [key]: !s[key] }));

  return (
    <aside
      style={{ width: `${width}px` }}
      className="shrink-0 bg-[#191a20] flex flex-col overflow-hidden text-xs min-w-[230px]"
    >
      {/* 6 Resolve Inspector Tabs: Video | Audio | Effects | Trans | Meta | File */}
      <div className="grid grid-cols-6 resolve-panel-header text-[10px]">
        {(
          [
            ['video', 'Video'],
            ['audio', 'Audio'],
            ['effects', 'Effects'],
            ['transition', 'Trans'],
            ['metadata', 'Meta'],
            ['file', 'File'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`py-2 text-center border-b-2 transition-colors cursor-pointer ${
              tab === id
                ? 'border-[#e5484d] text-white font-semibold bg-white/[0.04]'
                : 'border-transparent text-zinc-500 hover:text-zinc-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {activeScene ? (
          <>
            {tab === 'video' && (
              <div className="space-y-2.5">
                {/* TRANSFORM ACCORDION */}
                <div className="rounded border border-[#2d303c] bg-[#15161c] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#1e2028] flex items-center justify-between text-[11px]">
                    <button
                      onClick={() => toggleSec('transform')}
                      className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer"
                    >
                      {secOpen.transform ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Transform
                    </button>
                    <button
                      onClick={() =>
                        patchTransform({ zoom: 1, zoomY: 1, posX: 0, posY: 0, rotation: 0, flipH: false, flipV: false })
                      }
                      className="text-zinc-500 hover:text-white cursor-pointer"
                      title="Reset Transform"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>

                  {secOpen.transform && (
                    <div className="p-2.5 space-y-2.5 text-[10px]">
                      {/* Quick Keyframe Motion Presets */}
                      <div className="flex flex-wrap items-center justify-between gap-1 pb-1.5 border-b border-[#252834]">
                        <span className="text-[9px] text-amber-300 font-mono flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" /> KFs ({kfs.length}) @{localPlayheadSec.toFixed(1)}s
                        </span>
                        <div className="flex gap-1">
                          <button onClick={() => applyMotionPreset('push-in')} className="px-1.5 py-0.5 rounded bg-[#232632] hover:bg-[#313545] text-[9px] text-zinc-200 cursor-pointer" title="Animate Smooth Push-In">Push</button>
                          <button onClick={() => applyMotionPreset('slide-in')} className="px-1.5 py-0.5 rounded bg-[#232632] hover:bg-[#313545] text-[9px] text-zinc-200 cursor-pointer" title="Animate Slide Reveal">Slide</button>
                          <button onClick={() => applyMotionPreset('fade-in-out')} className="px-1.5 py-0.5 rounded bg-[#232632] hover:bg-[#313545] text-[9px] text-zinc-200 cursor-pointer" title="Animate Fade In/Out">Fade</button>
                          {kfs.length > 0 && (
                            <button onClick={() => applyMotionPreset('clear')} className="px-1.5 py-0.5 rounded bg-rose-500/20 hover:bg-rose-500/40 text-[9px] text-rose-300 cursor-pointer" title="Clear All Keyframes">Clear</button>
                          )}
                        </div>
                      </div>

                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-zinc-400">
                          <span className="flex items-center gap-1">
                            Zoom X / Y
                            <button
                              onClick={() => patchTransform({ linkZoom: !(tr.linkZoom ?? true) })}
                              className={`p-0.5 rounded cursor-pointer ${(tr.linkZoom ?? true) ? 'text-cyan-400' : 'text-zinc-600'}`}
                              title="Link X/Y Zoom"
                            >
                              <Link2 className="w-3 h-3" />
                            </button>
                          </span>
                          <span className="flex items-center gap-1.5">
                            <span className="font-mono text-zinc-200">
                              {tr.zoom.toFixed(2)} / {(tr.zoomY ?? tr.zoom).toFixed(2)}
                            </span>
                            <button
                              onClick={() => toggleKf('zoom')}
                              title="Toggle Zoom Keyframe at Playhead"
                              className={`cursor-pointer ${hasKeyframeNear(kfs, localPlayheadSec, 'zoom') ? 'text-[#e5484d]' : 'text-zinc-600 hover:text-amber-300'}`}
                            >
                              <Diamond className="w-3 h-3 fill-current" />
                            </button>
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0.3}
                          max={2.5}
                          step={0.05}
                          value={tr.zoom}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            patchTransform((tr.linkZoom ?? true) ? { zoom: val, zoomY: val } : { zoom: val });
                          }}
                          className="w-full"
                        />
                        {!(tr.linkZoom ?? true) && (
                          <input
                            type="range"
                            min={0.3}
                            max={2.5}
                            step={0.05}
                            value={tr.zoomY ?? tr.zoom}
                            onChange={(e) => patchTransform({ zoomY: Number(e.target.value) })}
                            className="w-full"
                          />
                        )}
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-1">
                          <div className="flex justify-between text-zinc-400">
                            <span>Pos X</span>
                            <span className="flex items-center gap-1">
                              <span className="font-mono text-zinc-200">{Math.round(tr.posX)}</span>
                              <button type="button" onClick={() => toggleKf('posX')} className={`cursor-pointer ${hasKeyframeNear(kfs, localPlayheadSec, 'posX') ? 'text-[#e5484d]' : 'text-zinc-600 hover:text-amber-300'}`} title="Keyframe Pos X">
                                <Diamond className="w-2.5 h-2.5 fill-current" />
                              </button>
                            </span>
                          </div>
                          <input type="range" min={-200} max={200} value={Math.round(tr.posX)} onChange={(e) => patchTransform({ posX: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label className="space-y-1">
                          <div className="flex justify-between text-zinc-400">
                            <span>Pos Y</span>
                            <span className="flex items-center gap-1">
                              <span className="font-mono text-zinc-200">{Math.round(tr.posY)}</span>
                              <button type="button" onClick={() => toggleKf('posY')} className={`cursor-pointer ${hasKeyframeNear(kfs, localPlayheadSec, 'posY') ? 'text-[#e5484d]' : 'text-zinc-600 hover:text-amber-300'}`} title="Keyframe Pos Y">
                                <Diamond className="w-2.5 h-2.5 fill-current" />
                              </button>
                            </span>
                          </div>
                          <input type="range" min={-200} max={200} value={Math.round(tr.posY)} onChange={(e) => patchTransform({ posY: Number(e.target.value) })} className="w-full" />
                        </label>
                      </div>

                      <label className="block space-y-1">
                        <div className="flex justify-between text-zinc-400">
                          <span>Rotation Angle</span>
                          <span className="flex items-center gap-1.5">
                            <span className="font-mono text-zinc-200">{Math.round(tr.rotation)}°</span>
                            <button type="button" onClick={() => toggleKf('rotation')} className={`cursor-pointer ${hasKeyframeNear(kfs, localPlayheadSec, 'rotation') ? 'text-[#e5484d]' : 'text-zinc-600 hover:text-amber-300'}`} title="Keyframe Rotation">
                              <Diamond className="w-3 h-3 fill-current" />
                            </button>
                          </span>
                        </div>
                        <input type="range" min={-180} max={180} value={Math.round(tr.rotation)} onChange={(e) => patchTransform({ rotation: Number(e.target.value) })} className="w-full" />
                      </label>

                      <div className="flex items-center justify-between pt-1">
                        <span className="text-zinc-400">Flip</span>
                        <div className="flex gap-1.5">
                          <button
                            onClick={() => patchTransform({ flipH: !tr.flipH })}
                            className={`btn-studio px-2 py-1 text-[10px] ${tr.flipH ? 'btn-primary' : 'btn-secondary'}`}
                            title="Flip Horizontal"
                          >
                            <FlipHorizontal2 className="w-3 h-3" /> H
                          </button>
                          <button
                            onClick={() => patchTransform({ flipV: !tr.flipV })}
                            className={`btn-studio px-2 py-1 text-[10px] ${tr.flipV ? 'btn-primary' : 'btn-secondary'}`}
                            title="Flip Vertical"
                          >
                            <FlipVertical2 className="w-3 h-3" /> V
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </div>

                {/* CROPPING ACCORDION */}
                <div className="rounded border border-[#2d303c] bg-[#15161c] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#1e2028] flex items-center justify-between text-[11px]">
                    <button
                      onClick={() => toggleSec('crop')}
                      className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer"
                    >
                      {secOpen.crop ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Cropping
                    </button>
                    <button
                      onClick={() => patchCrop({ left: 0, right: 0, top: 0, bottom: 0 })}
                      className="text-zinc-500 hover:text-white cursor-pointer"
                      title="Reset Crop"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>
                  {secOpen.crop && (
                    <div className="p-2.5 grid grid-cols-2 gap-2 text-[10px]">
                      {(['left', 'right', 'top', 'bottom'] as const).map((side) => (
                        <label key={side} className="space-y-1">
                          <div className="flex justify-between text-zinc-400 capitalize">
                            <span>{side}</span><span className="font-mono text-zinc-200">{crop[side]}%</span>
                          </div>
                          <input
                            type="range"
                            min={0}
                            max={45}
                            value={crop[side]}
                            onChange={(e) => patchCrop({ [side]: Number(e.target.value) })}
                            className="w-full"
                          />
                        </label>
                      ))}
                    </div>
                  )}
                </div>

                {/* COMPOSITE ACCORDION */}
                <div className="rounded border border-[#2d303c] bg-[#15161c] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#1e2028] flex items-center justify-between text-[11px]">
                    <button
                      onClick={() => toggleSec('composite')}
                      className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer"
                    >
                      {secOpen.composite ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Composite
                    </button>
                  </div>
                  {secOpen.composite && (
                    <div className="p-2.5 space-y-2 text-[10px]">
                      <label className="block space-y-1">
                        <span className="text-zinc-400">Composite Mode</span>
                        <select
                          value={compMode}
                          onChange={(e) =>
                            !timelineLocked &&
                            updateScene(activeScene.id, {
                              compositeMode: e.target.value as SceneItem['compositeMode'],
                            })
                          }
                          className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                        >
                          <option value="normal">Normal</option>
                          <option value="screen">Screen</option>
                          <option value="multiply">Multiply</option>
                          <option value="overlay">Overlay</option>
                          <option value="lighten">Lighten</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <div className="flex justify-between text-zinc-400">
                          <span>Opacity</span>
                          <span className="flex items-center gap-1.5">
                            <span className="font-mono text-zinc-200">{Math.round(tr.opacity)}%</span>
                            <button type="button" onClick={() => toggleKf('opacity')} className={`cursor-pointer ${hasKeyframeNear(kfs, localPlayheadSec, 'opacity') ? 'text-[#e5484d]' : 'text-zinc-600 hover:text-amber-300'}`} title="Keyframe Opacity">
                              <Diamond className="w-3 h-3 fill-current" />
                            </button>
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={Math.round(tr.opacity)}
                          onChange={(e) => patchTransform({ opacity: Number(e.target.value) })}
                          className="w-full"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* SPEED & DURATION ACCORDION */}
                <div className="rounded border border-[#2d303c] bg-[#15161c] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#1e2028] flex items-center justify-between text-[11px]">
                    <button
                      onClick={() => toggleSec('speed')}
                      className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer"
                    >
                      {secOpen.speed ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
                      Speed & Duration
                    </button>
                  </div>
                  {secOpen.speed && (
                    <div className="p-2.5 space-y-2 text-[10px]">
                      <label className="block space-y-1">
                        <div className="flex justify-between text-zinc-400">
                          <span>Speed</span><span className="font-mono text-zinc-200">{(speed * 100).toFixed(0)}%</span>
                        </div>
                        <input
                          type="range"
                          min={0.25}
                          max={4}
                          step={0.25}
                          value={speed}
                          onChange={(e) => !timelineLocked && updateScene(activeScene.id, { speed: Number(e.target.value) })}
                          className="w-full"
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-zinc-400">Clip Duration (sec)</span>
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          max={60}
                          value={activeScene.durationSec}
                          onChange={(e) =>
                            !timelineLocked &&
                            updateScene(activeScene.id, { durationSec: Math.max(0.5, Number(e.target.value)) })
                          }
                          className="w-full studio-input rounded px-2 py-1 font-mono text-zinc-100"
                        />
                      </label>
                    </div>
                  )}
                </div>

                {/* CLIP COLOR & FLAG */}
                <div className="p-2.5 rounded border border-[#2d303c] bg-[#15161c] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-zinc-400 font-semibold">Clip Color & Flag</span>
                    <button
                      onClick={() => updateScene(activeScene.id, { flagged: !activeScene.flagged })}
                      className={`btn-studio btn-pill px-2 py-0.5 text-[10px] ${
                        activeScene.flagged ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      <Flag className="w-2.5 h-2.5" /> {activeScene.flagged ? 'Flagged' : 'Flag'}
                    </button>
                  </div>
                  <div className="flex items-center gap-1.5">
                    {CLIP_COLOR_TAGS.map((tag) => (
                      <button
                        key={tag.id}
                        onClick={() => updateScene(activeScene.id, { colorTag: tag.id })}
                        title={tag.label}
                        className={`w-5 h-5 rounded-full ${tag.dot} transition-transform cursor-pointer ${
                          (activeScene.colorTag ?? 'default') === tag.id
                            ? 'ring-2 ring-white scale-110'
                            : 'opacity-65 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'transition' && (
              <div className="space-y-2">
                <div className="text-[10px] uppercase tracking-wider text-zinc-400 font-semibold">
                  Out Transition — S{activeScene.order}
                </div>
                {VIDEO_TRANSITIONS.map((t) => (
                  <button
                    key={t.id}
                    onClick={() => updateScene(activeScene.id, { transition: t.id })}
                    className={`w-full btn-studio justify-start px-3 py-2 text-[11px] ${
                      activeScene.transition === t.id ? 'btn-primary' : 'btn-secondary'
                    }`}
                  >
                    {t.name}
                  </button>
                ))}
              </div>
            )}

            {tab === 'audio' && (
              <div className="space-y-2.5 text-[11px] text-zinc-400">
                <label className="block space-y-1">
                  <span>Voiceover / Subtitle Line</span>
                  <textarea
                    rows={3}
                    value={activeScene.voiceoverText}
                    onChange={(e) => updateScene(activeScene.id, { voiceoverText: e.target.value })}
                    className="w-full studio-input rounded p-2 text-zinc-100 resize-none"
                  />
                </label>
                <label className="block space-y-1">
                  <span>SFX Cue</span>
                  <input
                    value={activeScene.sfxCues}
                    onChange={(e) => updateScene(activeScene.id, { sfxCues: e.target.value })}
                    className="w-full studio-input rounded px-2.5 py-1.5 text-zinc-100"
                  />
                </label>
              </div>
            )}

            {tab === 'effects' && (
              <div className="space-y-2.5 text-[11px] text-zinc-400">
                <div className="p-2.5 rounded studio-surface space-y-1">
                  <div className="text-zinc-200 font-semibold">Color Grade Active</div>
                  <div>Preset: <span className="text-cyan-300">{project.colorGrade.preset}</span></div>
                  <div>Status: {project.colorGrade.bypass ? 'Bypassed' : 'Live Synced'}</div>
                </div>
                <button onClick={() => setActivePage('color')} className="w-full btn-studio btn-secondary py-2 text-xs">
                  Open Color Grading Page →
                </button>
              </div>
            )}

            {tab === 'metadata' && (
              <div className="space-y-2 text-[11px]">
                <label className="block space-y-1">
                  <span className="text-zinc-400">Camera Move</span>
                  <input value={activeScene.cameraMove} onChange={(e) => updateScene(activeScene.id, { cameraMove: e.target.value })} className="w-full studio-input rounded px-2.5 py-1 text-zinc-100" />
                </label>
                <label className="block space-y-1">
                  <span className="text-zinc-400">Lighting</span>
                  <input value={activeScene.lighting} onChange={(e) => updateScene(activeScene.id, { lighting: e.target.value })} className="w-full studio-input rounded px-2.5 py-1 text-zinc-100" />
                </label>
                <label className="block space-y-1">
                  <span className="text-zinc-400">Scene Description</span>
                  <textarea rows={3} value={activeScene.description} onChange={(e) => updateScene(activeScene.id, { description: e.target.value })} className="w-full studio-input rounded p-2 text-zinc-200 resize-none" />
                </label>
              </div>
            )}

            {tab === 'file' && (
              <div className="space-y-2 text-[11px]">
                <label className="block space-y-1">
                  <span className="text-zinc-400">Clip Name</span>
                  <input value={activeScene.title} onChange={(e) => updateScene(activeScene.id, { title: e.target.value })} className="w-full studio-input rounded px-2.5 py-1 text-zinc-100" />
                </label>
                <label className="block space-y-1">
                  <span className="text-zinc-400">AI Visual Prompt</span>
                  <textarea rows={4} value={activeScene.visualPrompt} onChange={(e) => updateScene(activeScene.id, { visualPrompt: e.target.value })} className="w-full studio-input rounded p-2 font-mono text-[10px] text-cyan-200 resize-none" />
                </label>
              </div>
            )}
          </>
        ) : (
          <div className="h-full flex items-center justify-center text-zinc-600">
            Nothing to inspect
          </div>
        )}
      </div>
    </aside>
  );
}
