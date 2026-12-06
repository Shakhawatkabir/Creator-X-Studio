import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  Droplets,
  Palette,
  Plus,
  Search,
  Sparkles,
  Star,
  Subtitles,
  Type,
  Volume2,
  Wand2,
} from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import { ResizeHandle } from '../ui/ResizeHandle';
import {
  createEffectFromDefinition,
  RESOLVE_FX_CATALOG,
  RESOLVE_GENERATOR_PRESETS,
  RESOLVE_TITLE_PRESETS,
  type ResolveFxDefinition,
} from '../../data/resolveFxCatalog';
import type { OverlayClipItem, SceneItem } from '../../types/studio';

type TreeCategory =
  | 'transitions'
  | 'audio-transitions'
  | 'titles'
  | 'subtitles'
  | 'generators'
  | 'fusion'
  | 'filters'
  | 'rfx-transitions'
  | 'audiofx'
  | 'user-presets'
  | 'favorites';

interface UserClipPreset {
  id: string;
  name: string;
  transition: SceneItem['transition'];
  transform?: SceneItem['transform'];
  effectsCount: number;
  effects: NonNullable<SceneItem['effects']>;
}

const USER_PRESETS_KEY = 'cx_edit_user_presets_v1';

const VIDEO_TRANSITION_GROUPS: {
  group: string;
  items: { key: string; name: string; mapTo: SceneItem['transition'] }[];
}[] = [
  {
    group: 'Dissolve',
    items: [
      { key: 'additive', name: 'Additive Dissolve', mapTo: 'crossfade' },
      { key: 'blur-dissolve', name: 'Blur Dissolve', mapTo: 'crossfade' },
      { key: 'cross-dissolve', name: 'Cross Dissolve', mapTo: 'crossfade' },
      { key: 'dip-color', name: 'Dip To Color Dissolve', mapTo: 'fade-black' },
      { key: 'non-additive', name: 'Non-Additive Dissolve', mapTo: 'crossfade' },
      { key: 'smooth-cut', name: 'Smooth Cut', mapTo: 'cut' },
    ],
  },
  {
    group: 'Iris',
    items: [
      { key: 'arrow-iris', name: 'Arrow Iris', mapTo: 'crossfade' },
      { key: 'cross-iris', name: 'Cross Iris', mapTo: 'crossfade' },
      { key: 'diamond-iris', name: 'Diamond Iris', mapTo: 'crossfade' },
      { key: 'eye-iris', name: 'Eye Iris', mapTo: 'crossfade' },
      { key: 'hexagon-iris', name: 'Hexagon Iris', mapTo: 'crossfade' },
      { key: 'oval-iris', name: 'Oval Iris', mapTo: 'crossfade' },
      { key: 'pentagon-iris', name: 'Pentagon Iris', mapTo: 'crossfade' },
      { key: 'square-iris', name: 'Square Iris', mapTo: 'crossfade' },
      { key: 'triangle-iris', name: 'Triangle Iris', mapTo: 'crossfade' },
    ],
  },
  {
    group: 'Motion',
    items: [
      { key: 'barn-door', name: 'Barn Door', mapTo: 'whip-pan' },
      { key: 'push', name: 'Push', mapTo: 'whip-pan' },
      { key: 'slide', name: 'Slide', mapTo: 'whip-pan' },
      { key: 'whip-pan', name: 'Smooth Whip Pan', mapTo: 'whip-pan' },
    ],
  },
];

const AUDIO_TRANSITIONS = [
  { id: 'cf-p3', name: 'Cross Fade +3 dB', fadeSec: 0.6 },
  { id: 'cf-0', name: 'Cross Fade 0 dB', fadeSec: 0.8 },
  { id: 'cf-m3', name: 'Cross Fade -3 dB', fadeSec: 1.0 },
] as const;

export function EditEffectsBrowser({
  activeScene,
  onSelectOverlay,
  onAppliedFx,
}: {
  activeScene?: SceneItem;
  onSelectOverlay: (id: string) => void;
  onAppliedFx?: (tab: 'effects') => void;
}) {
  const {
    project,
    playheadSec,
    updateScene,
    updateAudioClip,
    addOverlayClip,
    addSubtitleCue,
    autoGenerateSubtitlesFromScenes,
  } = useStudioStore();

  const [category, setCategory] = useState<TreeCategory>('filters');
  const [treeWidth, setTreeWidth] = useState(132);
  const [search, setSearch] = useState('');
  const [favorites, setFavorites] = useState<string[]>(['gaussian-blur', 'glow', 'fusion-repeat', 'analog-damage']);
  const [collapsedGroups, setCollapsedGroups] = useState<Record<string, boolean>>({});
  const [presetNameDraft, setPresetNameDraft] = useState('');
  const [userPresets, setUserPresets] = useState<UserClipPreset[]>(() => {
    try {
      const raw = localStorage.getItem(USER_PRESETS_KEY);
      return raw ? (JSON.parse(raw) as UserClipPreset[]) : [];
    } catch {
      return [];
    }
  });

  const saveUserPresetsList = (next: UserClipPreset[]) => {
    setUserPresets(next);
    try {
      localStorage.setItem(USER_PRESETS_KEY, JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  };

  const handleSaveCurrentAsPreset = () => {
    if (!activeScene) return;
    const label = presetNameDraft.trim() || `Preset: ${activeScene.title}`;
    const item: UserClipPreset = {
      id: `up_${Date.now()}`,
      name: label,
      transition: activeScene.transition,
      transform: activeScene.transform ? { ...activeScene.transform } : undefined,
      effectsCount: (activeScene.effects ?? []).length,
      effects: (activeScene.effects ?? []).map((e) => ({ ...e, params: { ...e.params } })),
    };
    saveUserPresetsList([item, ...userPresets]);
    setPresetNameDraft('');
  };

  const toggleFav = (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    setFavorites((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const applyFxToActiveScene = (def: ResolveFxDefinition) => {
    if (!activeScene) return;
    const fx = createEffectFromDefinition(def);
    updateScene(activeScene.id, { effects: [...(activeScene.effects ?? []), fx] });
    onAppliedFx?.('effects');
  };

  const addV2Preset = (preset: Omit<OverlayClipItem, 'id' | 'startTimeSec'>) => {
    const created = addOverlayClip({
      ...preset,
      startTimeSec: Math.round(playheadSec * 10) / 10,
      text: preset.text === 'CINEMATIC TITLE' ? project.title.toUpperCase() : preset.text,
    });
    onSelectOverlay(created.id);
  };

  const q = search.trim().toLowerCase();

  const groupedFilters = useMemo(() => {
    const list = RESOLVE_FX_CATALOG.filter((item) => {
      if (q) return `${item.name} ${item.group}`.toLowerCase().includes(q);
      if (category === 'favorites') return favorites.includes(item.fxId);
      if (category === 'fusion') return item.inspectorCategory === 'fusion';
      if (category === 'audiofx') return item.inspectorCategory === 'audio';
      return item.treeSection === 'filters';
    });
    const map = new Map<string, ResolveFxDefinition[]>();
    for (const item of list) {
      const arr = map.get(item.group) ?? [];
      arr.push(item);
      map.set(item.group, arr);
    }
    return Array.from(map.entries());
  }, [category, favorites, q]);

  const treeRow = (id: TreeCategory, label: string, indent = false) => (
    <button
      key={id}
      onClick={() => {
        setCategory(id);
        setSearch('');
      }}
      className={`w-full text-left py-1 rounded text-[10px] truncate transition-colors cursor-pointer ${
        indent ? 'pl-4 pr-2' : 'px-2'
      } ${
        category === id && !q
          ? 'bg-[#292929] text-white font-semibold border-l-2 border-[#F87171]'
          : 'text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.04]'
      }`}
    >
      {label}
    </button>
  );

  return (
    <div className="flex-1 flex flex-col min-h-0 overflow-hidden bg-[#1C1C1C]">
      {/* Search Bar */}
      <div className="p-1.5 border-b border-[#292929] flex items-center gap-1.5 bg-[#222222]">
        <div className="relative flex-1">
          <Search className="w-3 h-3 absolute left-2 top-1/2 -translate-y-1/2 text-zinc-500" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search Resolve FX, Titles, Blur, Glow..."
            className="w-full studio-input rounded-full pl-6 pr-2 py-0.5 text-[10px] text-zinc-200"
          />
        </div>
      </div>

      {/* Authentic DaVinci Resolve 21 2-Column Effects Library */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        {/* LEFT TREE SIDEBAR */}
        <div
          style={{ width: `${treeWidth}px` }}
          className="shrink-0 bg-[#1C1C1C] overflow-y-auto p-1.5 space-y-0.5"
        >
          <div className="text-[9px] font-semibold uppercase tracking-wider text-zinc-500 px-1.5 pt-0.5">
            Toolbox
          </div>
          {treeRow('transitions', 'Video Transitions', true)}
          {treeRow('audio-transitions', 'Audio Transitions', true)}
          {treeRow('titles', 'Titles', true)}
          {treeRow('subtitles', 'Subtitles', true)}
          {treeRow('generators', 'Generators', true)}
          {treeRow('fusion', 'Effects', true)}

          <div className="text-[9px] font-semibold uppercase tracking-wider text-zinc-500 px-1.5 pt-2">
            Resolve FX
          </div>
          {treeRow('filters', 'Filters', true)}
          {treeRow('rfx-transitions', 'Transitions', true)}

          <div className="text-[9px] font-semibold uppercase tracking-wider text-zinc-500 px-1.5 pt-2">
            Audio FX
          </div>
          {treeRow('audiofx', 'Fairlight FX', true)}

          <div className="pt-2 mt-2 border-t border-[#292929] space-y-0.5">
            {treeRow('user-presets', `User Presets (${userPresets.length})`, false)}
            {treeRow('favorites', `★ Favorites (${favorites.length})`, false)}
          </div>
        </div>
        <ResizeHandle
          direction="horizontal"
          onDelta={(dx) => setTreeWidth((w) => Math.max(92, Math.min(240, w + dx)))}
          onReset={() => setTreeWidth(132)}
        />

        {/* RIGHT FX LIST / CARDS */}
        <div className="flex-1 overflow-y-auto p-2 space-y-2.5 min-w-0">
          {/* VIDEO TRANSITIONS (Exact Resolve 21 Dissolve / Iris / Motion Groups) */}
          {!q && category === 'transitions' && (
            <div className="space-y-2.5">
              {VIDEO_TRANSITION_GROUPS.map((grp) => (
                <div key={grp.group} className="space-y-1">
                  <div className="text-[10px] font-semibold text-zinc-400 border-b border-[#292929] pb-0.5">
                    {grp.group}
                  </div>
                  {grp.items.map((tr) => (
                    <button
                      key={tr.key}
                      draggable
                      onDragStart={(e) =>
                        e.dataTransfer.setData(
                          'application/x-creatorx-drag',
                          JSON.stringify({ dragType: 'transition', transition: tr.mapTo })
                        )
                      }
                      onClick={() => activeScene && updateScene(activeScene.id, { transition: tr.mapTo })}
                      className={`w-full rounded border px-2 py-1 flex items-center justify-between text-[10px] cursor-grab ${
                        activeScene?.transition === tr.mapTo && tr.key === 'cross-dissolve'
                          ? 'bg-[#323232] border-[#F87171] text-white'
                          : 'bg-[#1C1C1C] border-[#323232] text-zinc-200 hover:border-zinc-500'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 truncate">
                        <Wand2 className="w-3 h-3 text-amber-400 shrink-0" />
                        <span className="truncate">{tr.name}</span>
                      </span>
                    </button>
                  ))}
                </div>
              ))}
            </div>
          )}

          {/* AUDIO TRANSITIONS (Cross Fade +3dB / 0dB / -3dB) */}
          {!q && category === 'audio-transitions' && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold text-zinc-400 border-b border-[#292929] pb-0.5">
                Cross Fade (Apply to Audio Clips)
              </div>
              {AUDIO_TRANSITIONS.map((at) => (
                <button
                  key={at.id}
                  onClick={() => {
                    project.audioClips.forEach((c) =>
                      updateAudioClip(c.id, { fadeInSec: at.fadeSec, fadeOutSec: at.fadeSec })
                    );
                  }}
                  className="w-full rounded border border-[#323232] bg-[#1C1C1C] hover:border-emerald-400/70 px-2 py-1.5 flex items-center justify-between text-[10px] text-zinc-200 cursor-pointer"
                  title={`Apply ${at.fadeSec}s Fade In / Out to all audio clips`}
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Volume2 className="w-3 h-3 text-emerald-400 shrink-0" />
                    <span className="truncate">{at.name}</span>
                  </span>
                  <span className="text-[9px] font-mono text-zinc-500">{at.fadeSec}s</span>
                </button>
              ))}
            </div>
          )}

          {/* TITLES (Basic, Big Titles, Liquid Glass Lower Thirds, Minimal, Social) */}
          {!q && category === 'titles' && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold text-zinc-300">Titles & Lower Thirds (V2)</div>
              {RESOLVE_TITLE_PRESETS.map((item) => (
                <button
                  key={item.id}
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData(
                      'application/x-creatorx-drag',
                      JSON.stringify({ dragType: 'v2-preset', preset: item.preset })
                    )
                  }
                  onClick={() => addV2Preset(item.preset)}
                  className="w-full rounded border border-[#323232] bg-[#1C1C1C] hover:border-cyan-400/70 px-2 py-1.5 flex items-center justify-between gap-1.5 text-[10px] text-zinc-200 cursor-grab"
                  title="Click to add at playhead or Drag onto V2"
                >
                  <span className="flex items-center gap-1.5 min-w-0">
                    <Type className="w-3 h-3 text-cyan-400 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>
                  <Plus className="w-3 h-3 text-zinc-400 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {/* SUBTITLES (ST1) */}
          {!q && category === 'subtitles' && (
            <div className="space-y-2">
              <div className="text-[10px] font-semibold text-zinc-300 flex items-center gap-1">
                <Subtitles className="w-3 h-3 text-amber-400" /> Subtitles Track (ST1)
              </div>
              <button
                onClick={() => autoGenerateSubtitlesFromScenes()}
                className="w-full btn-studio btn-ai justify-between px-2.5 py-2 text-[10px]"
              >
                <span>Auto-Generate ST1 from VO</span>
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
                className="w-full btn-studio btn-secondary justify-between px-2.5 py-2 text-[10px]"
              >
                <span>+ Add Caption at Playhead</span>
                <Plus className="w-3 h-3 text-amber-400" />
              </button>
            </div>
          )}

          {/* GENERATORS */}
          {!q && category === 'generators' && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold text-zinc-300">Generators (Add to V2)</div>
              {RESOLVE_GENERATOR_PRESETS.map((gen) => (
                <button
                  key={gen.id}
                  draggable
                  onDragStart={(e) =>
                    e.dataTransfer.setData(
                      'application/x-creatorx-drag',
                      JSON.stringify({ dragType: 'v2-preset', preset: gen.preset })
                    )
                  }
                  onClick={() => addV2Preset(gen.preset)}
                  className="w-full rounded border border-[#323232] bg-[#1C1C1C] hover:border-violet-400/70 px-2 py-1.5 flex items-center justify-between text-[10px] text-zinc-200 cursor-grab"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Palette className="w-3 h-3 text-violet-400 shrink-0" />
                    <span className="truncate">{gen.label}</span>
                  </span>
                  <Plus className="w-3 h-3 text-zinc-400 shrink-0" />
                </button>
              ))}
            </div>
          )}

          {/* RESOLVE FX TRANSITIONS */}
          {!q && category === 'rfx-transitions' && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-semibold text-zinc-300">Resolve FX Transitions</div>
              {[
                { name: 'Light Leak Dissolve', mapTo: 'crossfade' as const },
                { name: 'Prism Blur Wipe', mapTo: 'whip-pan' as const },
                { name: 'Film Burn Dip', mapTo: 'fade-black' as const },
                { name: 'Directional Whip Cut', mapTo: 'whip-pan' as const },
              ].map((rt) => (
                <button
                  key={rt.name}
                  onClick={() => activeScene && updateScene(activeScene.id, { transition: rt.mapTo })}
                  className="w-full rounded-md border border-[#323232] bg-[#1C1C1C] hover:border-[#F87171]/70 px-2.5 py-1.5 flex items-center justify-between text-[10.5px] text-zinc-200 cursor-pointer"
                >
                  <span className="flex items-center gap-1.5 truncate">
                    <Sparkles className="w-3.5 h-3.5 text-[#FCA5A5] shrink-0" />
                    <span className="truncate">{rt.name}</span>
                  </span>
                </button>
              ))}
            </div>
          )}

          {/* USER PRESETS (Save & Reuse Clip FX + Transform Templates) */}
          {!q && category === 'user-presets' && (
            <div className="space-y-2">
              <div className="text-[10px] font-semibold text-zinc-300">User Presets</div>
              <div className="flex gap-1">
                <input
                  value={presetNameDraft}
                  onChange={(e) => setPresetNameDraft(e.target.value)}
                  placeholder="Preset name..."
                  className="flex-1 min-w-0 studio-input px-2 py-1 text-[10.5px]"
                />
                <button
                  onClick={handleSaveCurrentAsPreset}
                  disabled={!activeScene}
                  className="btn-studio btn-primary px-2.5 py-1 text-[10px] disabled:opacity-40"
                >
                  Save
                </button>
              </div>
              {userPresets.length === 0 ? (
                <div className="text-[10px] text-zinc-500 py-3">
                  Select a clip with Transform / Resolve FX and click Save to build reusable presets.
                </div>
              ) : (
                userPresets.map((up) => (
                  <div
                    key={up.id}
                    className="rounded-md border border-[#323232] bg-[#1C1C1C] p-2 flex items-center justify-between gap-1.5 text-[10.5px]"
                  >
                    <button
                      onClick={() =>
                        activeScene &&
                        updateScene(activeScene.id, {
                          transition: up.transition,
                          ...(up.transform ? { transform: { ...up.transform } } : {}),
                          effects: up.effects.map((e) => ({ ...e, id: `fx_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` })),
                        })
                      }
                      className="text-left min-w-0 flex-1 hover:text-white text-zinc-200 cursor-pointer"
                    >
                      <div className="font-medium truncate">{up.name}</div>
                      <div className="text-[9px] text-zinc-500">
                        {up.effectsCount} FX • {up.transition}
                      </div>
                    </button>
                    <button
                      onClick={() => saveUserPresetsList(userPresets.filter((x) => x.id !== up.id))}
                      className="text-zinc-500 hover:text-rose-400 cursor-pointer px-1"
                      title="Delete Preset"
                    >
                      ×
                    </button>
                  </div>
                ))
              )}
            </div>
          )}

          {/* RESOLVE FX FILTERS / FUSION / AUDIO FX / FAVORITES / SEARCH */}
          {(q || category === 'filters' || category === 'fusion' || category === 'audiofx' || category === 'favorites') && (
            <div className="space-y-2.5">
              {groupedFilters.length === 0 ? (
                <div className="text-[10px] text-zinc-500 text-center py-6">No matching Resolve FX</div>
              ) : (
                groupedFilters.map(([groupName, items]) => {
                  const isCollapsed = collapsedGroups[groupName];
                  return (
                    <div key={groupName} className="space-y-1">
                      <button
                        onClick={() =>
                          setCollapsedGroups((prev) => ({ ...prev, [groupName]: !prev[groupName] }))
                        }
                        className="w-full flex items-center justify-between text-[10px] font-semibold text-zinc-300 hover:text-white cursor-pointer"
                      >
                        <span className="truncate">{groupName}</span>
                        {isCollapsed ? (
                          <ChevronRight className="w-3 h-3 text-zinc-500" />
                        ) : (
                          <ChevronDown className="w-3 h-3 text-zinc-500" />
                        )}
                      </button>

                      {!isCollapsed && (
                        <div className="space-y-1">
                          {items.map((fx) => {
                            const isFav = favorites.includes(fx.fxId);
                            const alreadyApplied = (activeScene?.effects ?? []).some(
                              (e) => e.fxId === fx.fxId && e.enabled
                            );
                            return (
                              <div
                                key={fx.fxId}
                                draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.setData(
                                    'application/x-creatorx-drag',
                                    JSON.stringify({ dragType: 'resolve-fx', fxId: fx.fxId })
                                  );
                                  e.dataTransfer.effectAllowed = 'copy';
                                }}
                                onClick={() => applyFxToActiveScene(fx)}
                                title={`Click to apply "${fx.name}" to active clip or Drag directly onto any V1 clip`}
                                className={`rounded border flex items-center justify-between gap-1.5 overflow-hidden text-[10px] transition-colors cursor-grab active:cursor-grabbing ${
                                  alreadyApplied
                                    ? 'bg-[#292929] border-[#F87171]/80 text-white'
                                    : 'bg-[#1C1C1C] border-[#292929] text-zinc-200 hover:border-zinc-400'
                                }`}
                              >
                                <div className="flex items-center gap-1.5 min-w-0">
                                  <span className="w-7 h-6 bg-[#222222] border-r border-[#292929] flex items-center justify-center shrink-0">
                                    {fx.inspectorCategory === 'audio' ? (
                                      <Volume2 className="w-3 h-3 text-emerald-400" />
                                    ) : fx.group.includes('Blur') ? (
                                      <Droplets className="w-3 h-3 text-sky-400" />
                                    ) : (
                                      <Sparkles className="w-3 h-3 text-amber-400" />
                                    )}
                                  </span>
                                  <span className="truncate py-1">{fx.name}</span>
                                </div>
                                <button
                                  onClick={(e) => toggleFav(fx.fxId, e)}
                                  className={`p-1 shrink-0 cursor-pointer ${
                                    isFav ? 'text-amber-400' : 'text-zinc-600 hover:text-zinc-300'
                                  }`}
                                  title="Pin to Favorites"
                                >
                                  <Star className={`w-2.5 h-2.5 ${isFav ? 'fill-current' : ''}`} />
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  );
                })
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
