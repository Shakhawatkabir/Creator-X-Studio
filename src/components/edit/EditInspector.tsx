import { useEffect, useState } from 'react';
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
import { upscaleImageLocal } from '../../services/aiEngine';
import type { OverlayClipItem, SceneItem, SubtitleCue, SubtitleStyle } from '../../types/studio';
import { EditInspectorTitle, ResolveToggle } from './EditInspectorTitle';
import { EditInspectorAudioTab, EditInspectorEffectsTab } from './EditInspectorAudioFx';

export type InspectorTab = 'video' | 'audio' | 'effects' | 'transition' | 'metadata' | 'file';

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
  requestedTab,
  onClearOverlaySelection,
  onClearSubtitleSelection,
  timelineLocked,
}: {
  width: number;
  activeScene?: SceneItem;
  activeOverlay?: OverlayClipItem;
  activeSubtitle?: SubtitleCue;
  localPlayheadSec: number;
  requestedTab?: { tab: InspectorTab; nonce: number } | null;
  onClearOverlaySelection: () => void;
  onClearSubtitleSelection: () => void;
  timelineLocked: boolean;
}) {
  const {
    project,
    engineSettings,
    updateScene,
    updateOverlayClip,
    deleteOverlayClip,
    updateSubtitleCue,
    deleteSubtitleCue,
    updateSubtitleStyle,
  } = useStudioStore();

  const [tab, setTab] = useState<InspectorTab>('video');
  const [superScaleMsg, setSuperScaleMsg] = useState<string | null>(null);
  const [secOpen, setSecOpen] = useState({
    transform: true,
    smartReframe: false,
    crop: false,
    dynamicZoom: false,
    composite: true,
    speed: false,
    stabilization: false,
    lensCorrection: false,
    retimeScaling: false,
    superScale: false,
  });

  useEffect(() => {
    if (requestedTab) setTab(requestedTab.tab);
  }, [requestedTab]);

  // ST1 SUBTITLE / ANIMATED CAPTION INSPECTOR
  if (activeSubtitle) {
    const subStyle = project.subtitleStyle ?? defaultSubtitleStyle;
    return (
      <aside
        style={{ width: `${width}px` }}
        className="shrink-0 bg-[#1C1C1C] flex flex-col overflow-hidden text-xs min-w-[240px]"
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

          <div className="pt-2 border-t border-[#222222] space-y-2.5">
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
                <span>Font Size</span><span className="font-mono text-zinc-200">{subStyle.fontSize}px</span>
              </div>
              <input type="range" min={14} max={48} value={subStyle.fontSize} onChange={(e) => updateSubtitleStyle({ fontSize: Number(e.target.value) })} className="w-full" />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between text-[10px] text-zinc-400">
                <span>Bottom Offset</span><span className="font-mono text-zinc-200">{subStyle.posY}%</span>
              </div>
              <input type="range" min={4} max={45} value={subStyle.posY} onChange={(e) => updateSubtitleStyle({ posY: Number(e.target.value) })} className="w-full" />
            </label>
            <div className="grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-[10px] text-zinc-400">Text Color</span>
                <input type="color" value={subStyle.color} onChange={(e) => updateSubtitleStyle({ color: e.target.value })} className="w-full h-7 studio-input rounded cursor-pointer p-0.5" />
              </label>
              <label className="space-y-1">
                <span className="text-[10px] text-zinc-400">Accent / Glow</span>
                <input type="color" value={subStyle.accentColor} onChange={(e) => updateSubtitleStyle({ accentColor: e.target.value })} className="w-full h-7 studio-input rounded cursor-pointer p-0.5" />
              </label>
            </div>
          </div>
        </div>
      </aside>
    );
  }

  // V2 TITLE / GENERATOR INSPECTOR (Exact Resolve 21 Screenshots 1 & 2!)
  if (activeOverlay) {
    return (
      <EditInspectorTitle
        width={width}
        overlay={activeOverlay}
        onUpdate={(patch) => updateOverlayClip(activeOverlay.id, patch)}
        onDelete={() => {
          deleteOverlayClip(activeOverlay.id);
          onClearOverlaySelection();
        }}
      />
    );
  }

  // V1 SCENE CLIP RESOLVE 21 INSPECTOR (Screenshots 3, 4, 5, 6, 7, 8, 9!)
  const tr = evaluateSceneTransformAt(activeScene, localPlayheadSec);
  const rawTr = activeScene?.transform;
  const crop = activeScene?.crop ?? { enabled: true, left: 0, right: 0, top: 0, bottom: 0, softness: 0, retainPosition: false };
  const dynZoom = activeScene?.dynamicZoom ?? { enabled: false, ease: 'linear', swap: false };
  const stab = activeScene?.stabilization ?? { enabled: false, mode: 'perspective', smooth: 0.25, strength: 0.5, zoomLock: true };
  const lens = activeScene?.lensCorrection ?? { enabled: false, distortion: 0 };
  const retime = activeScene?.retimeScaling ?? { enabled: true, retimeProcess: 'project', scaling: 'project' };
  const superScale = activeScene?.superScale ?? { enabled: false, multiplier: 2, sharpness: 0.35, noiseReduction: 0.25 };
  const speed = activeScene?.speed ?? 1;
  const compMode = activeScene?.compositeMode ?? 'normal';
  const kfs = activeScene?.keyframes ?? [];

  const patchTransform = (patch: Partial<NonNullable<SceneItem['transform']>>) => {
    if (!activeScene || timelineLocked) return;
    const nextTransform = {
      ...tr,
      enabled: rawTr?.enabled ?? true,
      anchorX: rawTr?.anchorX ?? 0,
      anchorY: rawTr?.anchorY ?? 0,
      pitch: rawTr?.pitch ?? 0,
      yaw: rawTr?.yaw ?? 0,
      smartReframe: rawTr?.smartReframe ?? 'auto',
      ...patch,
    };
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

  const patchCrop = (patch: Partial<NonNullable<SceneItem['crop']>>) => {
    if (!activeScene || timelineLocked) return;
    updateScene(activeScene.id, { crop: { ...crop, ...patch } });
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
    if (kind === 'clear') updateScene(activeScene.id, { keyframes: [] });
    else if (kind === 'push-in') {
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

  const handleRunSuperScale = async () => {
    if (!activeScene?.startFrame.imageUrl) {
      setSuperScaleMsg('Generate a scene image first to Super Scale.');
      return;
    }
    setSuperScaleMsg('Running Local Upscayl-NCNN...');
    try {
      const res = await upscaleImageLocal(activeScene.startFrame.imageUrl, engineSettings);
      updateScene(activeScene.id, {
        startFrame: { ...activeScene.startFrame, upscaledUrl: res.upscaledUrl },
        superScale: { ...superScale, enabled: true },
      });
      setSuperScaleMsg(`Upscaled via ${res.engine}!`);
    } catch {
      updateScene(activeScene.id, { superScale: { ...superScale, enabled: true } });
      setSuperScaleMsg('Applied live Web Super Scale sharpen (run Local Bridge for Upscayl 4x).');
    }
  };

  const toggleSec = (key: keyof typeof secOpen) => setSecOpen((s) => ({ ...s, [key]: !s[key] }));
  const fxCount = activeScene?.effects?.filter((e) => e.enabled).length ?? 0;

  return (
    <aside
      style={{ width: `${width}px` }}
      className="shrink-0 bg-[#1C1C1C] flex flex-col overflow-hidden text-xs min-w-[245px]"
    >
      {/* 6 Resolve Inspector Tabs: Video | Audio | Effects | Trans | Meta | File */}
      <div className="grid grid-cols-6 resolve-panel-header text-[10px]">
        {(
          [
            ['video', 'Video'],
            ['audio', 'Audio'],
            ['effects', fxCount > 0 ? `FX(${fxCount})` : 'Effects'],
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
                ? 'border-[#F87171] text-white font-semibold bg-white/[0.04]'
                : 'border-transparent text-zinc-500 hover:text-zinc-200'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2">
        {activeScene ? (
          <>
            {tab === 'video' && (
              <div className="space-y-2 text-[10px]">
                {/* 1. TRANSFORM (Screenshots 3 & 5: Zoom, Pos, Rotation, Anchor Point, Pitch, Yaw, Flip, AI Smart Reframe) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <ResolveToggle
                        checked={rawTr?.enabled ?? true}
                        onChange={(enabled) => patchTransform({ enabled })}
                      />
                      <button
                        onClick={() => toggleSec('transform')}
                        className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer"
                      >
                        {secOpen.transform ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        Transform
                      </button>
                    </div>
                    <button
                      onClick={() =>
                        patchTransform({
                          zoom: 1,
                          zoomY: 1,
                          posX: 0,
                          posY: 0,
                          rotation: 0,
                          anchorX: 0,
                          anchorY: 0,
                          pitch: 0,
                          yaw: 0,
                          flipH: false,
                          flipV: false,
                        })
                      }
                      className="text-zinc-500 hover:text-white cursor-pointer"
                      title="Reset Transform"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>

                  {secOpen.transform && (
                    <div className="p-2.5 space-y-2">
                      {/* Quick Keyframe Motion Presets */}
                      <div className="flex flex-wrap items-center justify-between gap-1 pb-1.5 border-b border-[#222222]">
                        <span className="text-[9px] text-amber-300 font-mono flex items-center gap-1">
                          <Sparkles className="w-2.5 h-2.5" /> KFs ({kfs.length}) @{localPlayheadSec.toFixed(1)}s
                        </span>
                        <div className="flex gap-1">
                          <button onClick={() => applyMotionPreset('push-in')} className="px-1.5 py-0.5 rounded bg-[#292929] hover:bg-[#323232] text-[9px] text-zinc-200 cursor-pointer">Push</button>
                          <button onClick={() => applyMotionPreset('slide-in')} className="px-1.5 py-0.5 rounded bg-[#292929] hover:bg-[#323232] text-[9px] text-zinc-200 cursor-pointer">Slide</button>
                          <button onClick={() => applyMotionPreset('fade-in-out')} className="px-1.5 py-0.5 rounded bg-[#292929] hover:bg-[#323232] text-[9px] text-zinc-200 cursor-pointer">Fade</button>
                          {kfs.length > 0 && (
                            <button onClick={() => applyMotionPreset('clear')} className="px-1.5 py-0.5 rounded bg-rose-500/20 text-[9px] text-rose-300 cursor-pointer">Clear</button>
                          )}
                        </div>
                      </div>

                      {/* Zoom X / Y */}
                      <div className="space-y-1">
                        <div className="flex items-center justify-between text-zinc-400">
                          <span className="flex items-center gap-1">
                            Zoom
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
                              {tr.zoom.toFixed(2)} / {tr.zoomY.toFixed(2)}
                            </span>
                            <button onClick={() => toggleKf('zoom')} className={`cursor-pointer ${hasKeyframeNear(kfs, localPlayheadSec, 'zoom') ? 'text-[#F87171]' : 'text-zinc-600 hover:text-amber-300'}`} title="Keyframe Zoom">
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
                          <input type="range" min={0.3} max={2.5} step={0.05} value={tr.zoomY} onChange={(e) => patchTransform({ zoomY: Number(e.target.value) })} className="w-full" />
                        )}
                      </div>

                      {/* Position X / Y */}
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>Pos X</span>
                            <span className="flex items-center gap-1">
                              <span className="font-mono text-zinc-200">{Math.round(tr.posX)}</span>
                              <button type="button" onClick={() => toggleKf('posX')} className={`cursor-pointer ${hasKeyframeNear(kfs, localPlayheadSec, 'posX') ? 'text-[#F87171]' : 'text-zinc-600 hover:text-amber-300'}`}>
                                <Diamond className="w-2.5 h-2.5 fill-current" />
                              </button>
                            </span>
                          </div>
                          <input type="range" min={-200} max={200} value={Math.round(tr.posX)} onChange={(e) => patchTransform({ posX: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label className="space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>Pos Y</span>
                            <span className="flex items-center gap-1">
                              <span className="font-mono text-zinc-200">{Math.round(tr.posY)}</span>
                              <button type="button" onClick={() => toggleKf('posY')} className={`cursor-pointer ${hasKeyframeNear(kfs, localPlayheadSec, 'posY') ? 'text-[#F87171]' : 'text-zinc-600 hover:text-amber-300'}`}>
                                <Diamond className="w-2.5 h-2.5 fill-current" />
                              </button>
                            </span>
                          </div>
                          <input type="range" min={-200} max={200} value={Math.round(tr.posY)} onChange={(e) => patchTransform({ posY: Number(e.target.value) })} className="w-full" />
                        </label>
                      </div>

                      {/* Rotation Angle */}
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400">
                          <span>Rotation Angle</span>
                          <span className="flex items-center gap-1.5">
                            <span className="font-mono text-zinc-200">{Math.round(tr.rotation)}°</span>
                            <button type="button" onClick={() => toggleKf('rotation')} className={`cursor-pointer ${hasKeyframeNear(kfs, localPlayheadSec, 'rotation') ? 'text-[#F87171]' : 'text-zinc-600 hover:text-amber-300'}`}>
                              <Diamond className="w-3 h-3 fill-current" />
                            </button>
                          </span>
                        </div>
                        <input type="range" min={-180} max={180} value={Math.round(tr.rotation)} onChange={(e) => patchTransform({ rotation: Number(e.target.value) })} className="w-full" />
                      </label>

                      {/* Anchor Point X / Y (Screenshot 3!) */}
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>Anchor X</span><span className="font-mono text-zinc-200">{rawTr?.anchorX ?? 0}%</span>
                          </div>
                          <input type="range" min={-50} max={50} value={rawTr?.anchorX ?? 0} onChange={(e) => patchTransform({ anchorX: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label className="space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>Anchor Y</span><span className="font-mono text-zinc-200">{rawTr?.anchorY ?? 0}%</span>
                          </div>
                          <input type="range" min={-50} max={50} value={rawTr?.anchorY ?? 0} onChange={(e) => patchTransform({ anchorY: Number(e.target.value) })} className="w-full" />
                        </label>
                      </div>

                      {/* 3D Pitch & Yaw (Screenshot 3 — Live CSS 3D Perspective!) */}
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>Pitch</span><span className="font-mono text-zinc-200">{rawTr?.pitch ?? 0}°</span>
                          </div>
                          <input type="range" min={-45} max={45} value={rawTr?.pitch ?? 0} onChange={(e) => patchTransform({ pitch: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label className="space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>Yaw</span><span className="font-mono text-zinc-200">{rawTr?.yaw ?? 0}°</span>
                          </div>
                          <input type="range" min={-45} max={45} value={rawTr?.yaw ?? 0} onChange={(e) => patchTransform({ yaw: Number(e.target.value) })} className="w-full" />
                        </label>
                      </div>

                      {/* Flip */}
                      <div className="flex items-center justify-between pt-0.5">
                        <span className="text-zinc-400">Flip</span>
                        <div className="flex gap-1.5">
                          <button onClick={() => patchTransform({ flipH: !tr.flipH })} className={`btn-studio px-2 py-1 text-[10px] ${tr.flipH ? 'btn-primary' : 'btn-secondary'}`}>
                            <FlipHorizontal2 className="w-3 h-3" /> H
                          </button>
                          <button onClick={() => patchTransform({ flipV: !tr.flipV })} className={`btn-studio px-2 py-1 text-[10px] ${tr.flipV ? 'btn-primary' : 'btn-secondary'}`}>
                            <FlipVertical2 className="w-3 h-3" /> V
                          </button>
                        </div>
                      </div>

                      {/* AI Smart Reframe (Screenshot 3!) */}
                      <div className="pt-1.5 border-t border-[#222222]">
                        <button
                          onClick={() => toggleSec('smartReframe')}
                          className="flex items-center gap-1 text-zinc-400 hover:text-zinc-200 font-medium cursor-pointer"
                        >
                          {secOpen.smartReframe ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                          AI Smart Reframe
                        </button>
                        {secOpen.smartReframe && (
                          <div className="mt-1.5 grid grid-cols-3 gap-1">
                            {(
                              [
                                ['auto', 'Auto', { zoom: 1, posX: 0, posY: 0 }],
                                ['9:16', '9:16 Reels', { zoom: 1.55, posX: 0, posY: 0 }],
                                ['1:1', '1:1 Square', { zoom: 1.25, posX: 0, posY: 0 }],
                              ] as const
                            ).map(([id, lbl, preset]) => (
                              <button
                                key={id}
                                onClick={() => patchTransform({ smartReframe: id, ...preset })}
                                className={`btn-studio py-1 text-[9px] ${
                                  (rawTr?.smartReframe ?? 'auto') === id ? 'btn-ai' : 'btn-secondary'
                                }`}
                              >
                                {lbl}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* 2. CROPPING (Screenshot 3: Left/Right/Top/Bottom + Softness + Retain Image Position) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <ResolveToggle checked={crop.enabled ?? true} onChange={(enabled) => patchCrop({ enabled })} />
                      <button onClick={() => toggleSec('crop')} className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer">
                        {secOpen.crop ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        Cropping
                      </button>
                    </div>
                    <button onClick={() => patchCrop({ left: 0, right: 0, top: 0, bottom: 0, softness: 0, retainPosition: false })} className="text-zinc-500 hover:text-white cursor-pointer">
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>
                  {secOpen.crop && (
                    <div className="p-2.5 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        {(['left', 'right', 'top', 'bottom'] as const).map((side) => (
                          <label key={side} className="space-y-0.5">
                            <div className="flex justify-between text-zinc-400 capitalize">
                              <span>Crop {side}</span><span className="font-mono text-zinc-200">{crop[side]}%</span>
                            </div>
                            <input type="range" min={0} max={45} value={crop[side]} onChange={(e) => patchCrop({ [side]: Number(e.target.value) })} className="w-full" />
                          </label>
                        ))}
                      </div>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400">
                          <span>Softness</span><span className="font-mono text-zinc-200">{crop.softness ?? 0}</span>
                        </div>
                        <input type="range" min={0} max={40} value={crop.softness ?? 0} onChange={(e) => patchCrop({ softness: Number(e.target.value) })} className="w-full" />
                      </label>
                      <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                        <input type="checkbox" checked={Boolean(crop.retainPosition)} onChange={(e) => patchCrop({ retainPosition: e.target.checked })} />
                        Retain Image Position
                      </label>
                    </div>
                  )}
                </div>

                {/* 3. DYNAMIC ZOOM (Screenshots 3 & 4: Ease Dropdown + Swap Button!) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <ResolveToggle
                        checked={dynZoom.enabled}
                        onChange={(enabled) => {
                          updateScene(activeScene.id, { dynamicZoom: { ...dynZoom, enabled } });
                          if (enabled) setSecOpen((s) => ({ ...s, dynamicZoom: true }));
                        }}
                      />
                      <button onClick={() => toggleSec('dynamicZoom')} className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer">
                        {secOpen.dynamicZoom ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        Dynamic Zoom
                      </button>
                    </div>
                  </div>
                  {secOpen.dynamicZoom && (
                    <div className={`p-2.5 space-y-2 ${!dynZoom.enabled ? 'opacity-50' : ''}`}>
                      <label className="block space-y-1">
                        <span className="text-zinc-400">Dynamic Zoom Ease</span>
                        <select
                          value={dynZoom.ease}
                          onChange={(e) =>
                            updateScene(activeScene.id, {
                              dynamicZoom: { ...dynZoom, ease: e.target.value as typeof dynZoom.ease },
                            })
                          }
                          className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                        >
                          <option value="linear">Linear</option>
                          <option value="ease-in">Ease In</option>
                          <option value="ease-out">Ease Out</option>
                          <option value="ease-in-out">Ease In and Out</option>
                        </select>
                      </label>
                      <button
                        onClick={() =>
                          updateScene(activeScene.id, { dynamicZoom: { ...dynZoom, swap: !dynZoom.swap } })
                        }
                        className={`w-full btn-studio btn-pill py-1 text-[10px] ${
                          dynZoom.swap ? 'btn-primary' : 'btn-secondary'
                        }`}
                      >
                        Swap ({dynZoom.swap ? 'Zoom Out ←' : 'Zoom In →'})
                      </button>
                    </div>
                  )}
                </div>

                {/* 4. COMPOSITE (Screenshot 4) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <ResolveToggle
                        checked={activeScene.compositeEnabled ?? true}
                        onChange={(compositeEnabled) => updateScene(activeScene.id, { compositeEnabled })}
                      />
                      <button onClick={() => toggleSec('composite')} className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer">
                        {secOpen.composite ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        Composite
                      </button>
                    </div>
                  </div>
                  {secOpen.composite && (
                    <div className="p-2.5 space-y-2">
                      <label className="block space-y-1">
                        <span className="text-zinc-400">Composite Mode</span>
                        <select
                          value={compMode}
                          onChange={(e) =>
                            !timelineLocked &&
                            updateScene(activeScene.id, { compositeMode: e.target.value as SceneItem['compositeMode'] })
                          }
                          className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                        >
                          <option value="normal">Normal</option>
                          <option value="screen">Screen</option>
                          <option value="multiply">Multiply</option>
                          <option value="overlay">Overlay</option>
                          <option value="darken">Darken</option>
                          <option value="lighten">Lighten</option>
                          <option value="color-dodge">Color Dodge</option>
                          <option value="difference">Difference</option>
                          <option value="soft-light">Soft Light</option>
                          <option value="hard-light">Hard Light</option>
                        </select>
                      </label>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400">
                          <span>Opacity</span>
                          <span className="flex items-center gap-1.5">
                            <span className="font-mono text-zinc-200">{tr.opacity.toFixed(2)}</span>
                            <button type="button" onClick={() => toggleKf('opacity')} className={`cursor-pointer ${hasKeyframeNear(kfs, localPlayheadSec, 'opacity') ? 'text-[#F87171]' : 'text-zinc-600 hover:text-amber-300'}`}>
                              <Diamond className="w-3 h-3 fill-current" />
                            </button>
                          </span>
                        </div>
                        <input type="range" min={0} max={100} value={Math.round(tr.opacity)} onChange={(e) => patchTransform({ opacity: Number(e.target.value) })} className="w-full" />
                      </label>
                    </div>
                  )}
                </div>

                {/* 5. SPEED CHANGE (Screenshot 4 & 5) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <ResolveToggle
                        checked={activeScene.speedEnabled ?? true}
                        onChange={(speedEnabled) => updateScene(activeScene.id, { speedEnabled })}
                      />
                      <button onClick={() => toggleSec('speed')} className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer">
                        {secOpen.speed ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        Speed Change
                      </button>
                    </div>
                    <span className="font-mono text-[9px] text-zinc-400">{(speed * 100).toFixed(0)}%</span>
                  </div>
                  {secOpen.speed && (
                    <div className="p-2.5 space-y-2">
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400">
                          <span>Speed %</span><span className="font-mono text-zinc-200">{(speed * 100).toFixed(0)}%</span>
                        </div>
                        <input type="range" min={0.25} max={4} step={0.25} value={speed} onChange={(e) => !timelineLocked && updateScene(activeScene.id, { speed: Number(e.target.value) })} className="w-full" />
                      </label>
                      <label className="block space-y-0.5">
                        <span className="text-zinc-400">Clip Duration (sec)</span>
                        <input type="number" min={0.5} step={0.5} max={60} value={activeScene.durationSec} onChange={(e) => !timelineLocked && updateScene(activeScene.id, { durationSec: Math.max(0.5, Number(e.target.value)) })} className="w-full studio-input rounded px-2 py-1 font-mono text-zinc-100" />
                      </label>
                      <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeScene.speedPitchCorrection ?? true}
                          onChange={(e) => updateScene(activeScene.id, { speedPitchCorrection: e.target.checked })}
                        />
                        Pitch Correction (preserve voice pitch)
                      </label>
                      <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={activeScene.speedRipple ?? true}
                          onChange={(e) => updateScene(activeScene.id, { speedRipple: e.target.checked })}
                        />
                        Ripple Timeline
                      </label>
                    </div>
                  )}
                </div>

                {/* 6. STABILIZATION (Screenshot 5) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <ResolveToggle
                        checked={stab.enabled}
                        onChange={(enabled) => {
                          updateScene(activeScene.id, { stabilization: { ...stab, enabled } });
                          if (enabled) setSecOpen((s) => ({ ...s, stabilization: true }));
                        }}
                      />
                      <button onClick={() => toggleSec('stabilization')} className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer">
                        {secOpen.stabilization ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        Stabilization
                      </button>
                    </div>
                  </div>
                  {secOpen.stabilization && (
                    <div className="p-2.5 space-y-2">
                      <select
                        value={stab.mode}
                        onChange={(e) =>
                          updateScene(activeScene.id, {
                            stabilization: { ...stab, mode: e.target.value as typeof stab.mode },
                          })
                        }
                        className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                      >
                        <option value="perspective">Perspective</option>
                        <option value="similarity">Similarity</option>
                        <option value="translation">Translation</option>
                      </select>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400"><span>Smooth</span><span className="font-mono">{stab.smooth.toFixed(2)}</span></div>
                        <input type="range" min={0} max={1} step={0.05} value={stab.smooth} onChange={(e) => updateScene(activeScene.id, { stabilization: { ...stab, smooth: Number(e.target.value) } })} className="w-full" />
                      </label>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400"><span>Strength</span><span className="font-mono">{stab.strength.toFixed(2)}</span></div>
                        <input type="range" min={0} max={1} step={0.05} value={stab.strength} onChange={(e) => updateScene(activeScene.id, { stabilization: { ...stab, strength: Number(e.target.value) } })} className="w-full" />
                      </label>
                      <label className="flex items-center gap-2 text-zinc-300 cursor-pointer">
                        <input type="checkbox" checked={stab.zoomLock} onChange={(e) => updateScene(activeScene.id, { stabilization: { ...stab, zoomLock: e.target.checked } })} />
                        Zoom Crop Lock
                      </label>
                    </div>
                  )}
                </div>

                {/* 7. LENS CORRECTION (Screenshot 5) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <ResolveToggle
                        checked={lens.enabled}
                        onChange={(enabled) => {
                          updateScene(activeScene.id, { lensCorrection: { ...lens, enabled } });
                          if (enabled) setSecOpen((s) => ({ ...s, lensCorrection: true }));
                        }}
                      />
                      <button onClick={() => toggleSec('lensCorrection')} className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer">
                        {secOpen.lensCorrection ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        Lens Correction
                      </button>
                    </div>
                  </div>
                  {secOpen.lensCorrection && (
                    <div className="p-2.5 space-y-1">
                      <div className="flex justify-between text-zinc-400">
                        <span>Distortion</span><span className="font-mono text-zinc-200">{lens.distortion.toFixed(3)}</span>
                      </div>
                      <input type="range" min={-1} max={1} step={0.02} value={lens.distortion} onChange={(e) => updateScene(activeScene.id, { lensCorrection: { ...lens, distortion: Number(e.target.value) } })} className="w-full" />
                    </div>
                  )}
                </div>

                {/* 8. RETIME AND SCALING (Screenshot 5) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <ResolveToggle
                        checked={retime.enabled}
                        onChange={(enabled) => updateScene(activeScene.id, { retimeScaling: { ...retime, enabled } })}
                      />
                      <button onClick={() => toggleSec('retimeScaling')} className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer">
                        {secOpen.retimeScaling ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        Retime and Scaling
                      </button>
                    </div>
                  </div>
                  {secOpen.retimeScaling && (
                    <div className="p-2.5 space-y-2">
                      <label className="block space-y-1">
                        <span className="text-zinc-400">Retime Process</span>
                        <select value={retime.retimeProcess} onChange={(e) => updateScene(activeScene.id, { retimeScaling: { ...retime, retimeProcess: e.target.value as typeof retime.retimeProcess } })} className="w-full studio-input rounded px-2 py-1 text-zinc-100">
                          <option value="project">Project Settings</option>
                          <option value="nearest">Nearest</option>
                          <option value="frame-blend">Frame Blend</option>
                          <option value="optical-flow">Optical Flow</option>
                        </select>
                      </label>
                      <label className="block space-y-1">
                        <span className="text-zinc-400">Scaling</span>
                        <select value={retime.scaling} onChange={(e) => updateScene(activeScene.id, { retimeScaling: { ...retime, scaling: e.target.value as typeof retime.scaling } })} className="w-full studio-input rounded px-2 py-1 text-zinc-100">
                          <option value="project">Project Settings</option>
                          <option value="crop">Crop</option>
                          <option value="fit">Fit</option>
                          <option value="fill">Fill</option>
                          <option value="stretch">Stretch</option>
                        </select>
                      </label>
                    </div>
                  )}
                </div>

                {/* 9. AI SUPER SCALE (Screenshot 5 — Wired to Upscayl 4x!) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between text-[11px]">
                    <div className="flex items-center gap-2">
                      <ResolveToggle
                        checked={superScale.enabled}
                        onChange={(enabled) => {
                          updateScene(activeScene.id, { superScale: { ...superScale, enabled } });
                          if (enabled) setSecOpen((s) => ({ ...s, superScale: true }));
                        }}
                      />
                      <button onClick={() => toggleSec('superScale')} className="flex items-center gap-1 font-semibold text-zinc-200 cursor-pointer">
                        {secOpen.superScale ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
                        AI Super Scale
                      </button>
                    </div>
                  </div>
                  {secOpen.superScale && (
                    <div className="p-2.5 space-y-2">
                      <div className="grid grid-cols-3 gap-1">
                        {([2, 3, 4] as const).map((mul) => (
                          <button
                            key={mul}
                            onClick={() => updateScene(activeScene.id, { superScale: { ...superScale, multiplier: mul } })}
                            className={`btn-studio py-1 text-[10px] ${superScale.multiplier === mul ? 'btn-primary' : 'btn-secondary'}`}
                          >
                            {mul}x
                          </button>
                        ))}
                      </div>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400"><span>Sharpness</span><span className="font-mono">{superScale.sharpness.toFixed(2)}</span></div>
                        <input type="range" min={0} max={1} step={0.05} value={superScale.sharpness} onChange={(e) => updateScene(activeScene.id, { superScale: { ...superScale, sharpness: Number(e.target.value) } })} className="w-full" />
                      </label>
                      <button onClick={handleRunSuperScale} className="w-full btn-studio btn-ai btn-pill py-1 text-[10px]">
                        <Sparkles className="w-3 h-3" /> Run AI Super Scale ({superScale.multiplier}x)
                      </button>
                      {superScaleMsg && <div className="text-[9px] text-cyan-300">{superScaleMsg}</div>}
                    </div>
                  )}
                </div>

                {/* CLIP COLOR & FLAG */}
                <div className="p-2.5 rounded border border-[#292929] bg-[#1C1C1C] space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] text-zinc-400 font-semibold">Clip Color & Flag</span>
                    <button
                      onClick={() => updateScene(activeScene.id, { flagged: !activeScene.flagged })}
                      className={`btn-studio btn-pill px-2 py-0.5 text-[10px] ${activeScene.flagged ? 'btn-primary' : 'btn-secondary'}`}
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
                          (activeScene.colorTag ?? 'default') === tag.id ? 'ring-2 ring-white scale-110' : 'opacity-65 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'audio' && (
              <EditInspectorAudioTab
                scene={activeScene}
                onUpdateScene={(patch) => !timelineLocked && updateScene(activeScene.id, patch)}
              />
            )}

            {tab === 'effects' && (
              <EditInspectorEffectsTab
                scene={activeScene}
                onUpdateScene={(patch) => !timelineLocked && updateScene(activeScene.id, patch)}
              />
            )}

            {tab === 'transition' && (
              <div className="space-y-3">
                <div className="text-[10.5px] uppercase tracking-wider text-zinc-400 font-semibold">
                  Out Transition — S{activeScene.order}
                </div>
                <div className="space-y-1.5">
                  {VIDEO_TRANSITIONS.map((t) => (
                    <button
                      key={t.id}
                      onClick={() => updateScene(activeScene.id, { transition: t.id })}
                      className={`w-full btn-studio justify-start px-3 py-2 text-[11.5px] ${
                        activeScene.transition === t.id ? 'btn-primary' : 'btn-secondary'
                      }`}
                    >
                      {t.name}
                    </button>
                  ))}
                </div>
                <div className="pt-2 border-t border-[#292929] space-y-2">
                  <button
                    onClick={() =>
                      project.scenes.forEach((sc) =>
                        updateScene(sc.id, { transition: activeScene.transition })
                      )
                    }
                    className="w-full btn-studio btn-ai py-1.5 text-[11px]"
                  >
                    Apply &quot;{VIDEO_TRANSITIONS.find((t) => t.id === activeScene.transition)?.name ?? activeScene.transition}&quot; to All {project.scenes.length} Cuts
                  </button>
                </div>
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
              <div className="space-y-2.5 text-[11px]">
                <label className="block space-y-1">
                  <span className="text-zinc-400">Clip Name</span>
                  <input value={activeScene.title} onChange={(e) => updateScene(activeScene.id, { title: e.target.value })} className="w-full studio-input rounded px-2.5 py-1 text-zinc-100" />
                </label>
                <div className="rounded-md border border-[#292929] bg-[#171717] p-2.5 space-y-1.5 text-[10.5px]">
                  <div className="text-zinc-400 font-semibold uppercase text-[9.5px]">Clip File &amp; Codec Info</div>
                  <div className="flex justify-between"><span className="text-zinc-500">Scene / Track</span><span className="font-mono text-zinc-200">V1 · S{activeScene.order}</span></div>
                  <div className="flex justify-between"><span className="text-zinc-500">Duration / FPS</span><span className="font-mono text-zinc-200">{activeScene.durationSec}s @ {project.fps}fps</span></div>
                  <div className="flex justify-between"><span className="text-zinc-500">Speed</span><span className="font-mono text-zinc-200">{(activeScene.speed ?? 1).toFixed(2)}x</span></div>
                  <div className="flex justify-between"><span className="text-zinc-500">Aspect / Canvas</span><span className="font-mono text-zinc-200">{project.aspectRatio} ({project.timelineResolution || '1920x1080'})</span></div>
                  <div className="flex justify-between"><span className="text-zinc-500">Source Video</span><span className="font-mono text-emerald-400">{activeScene.videoUrl ? 'Ready (Clip)' : 'Frame / Animatic'}</span></div>
                </div>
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
