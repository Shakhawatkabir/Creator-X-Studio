import { useState } from 'react';
import {
  AlignCenter,
  AlignJustify,
  AlignLeft,
  AlignRight,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import type { OverlayClipItem } from '../../types/studio';
import { useStudioStore } from '../../store/useStudioStore';
import {
  BUILT_IN_FREE_FONT_GROUPS,
  COMMON_SYSTEM_FONTS,
  loadLocalSystemFonts,
} from '../../utils/studioFonts';

const FONT_FACES = [
  { label: 'Regular', weight: '400' },
  { label: 'Medium', weight: '500' },
  { label: 'SemiBold', weight: '600' },
  { label: 'Bold', weight: '700' },
  { label: 'ExtraBold', weight: '800' },
  { label: 'Black', weight: '900' },
];

export function ResolveToggle({
  checked,
  onChange,
  title,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  title?: string;
}) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onChange(!checked);
      }}
      title={title}
      className={`w-7 h-3.5 rounded-full p-0.5 transition-colors cursor-pointer shrink-0 flex items-center ${
        checked ? 'bg-[#171717] border border-[#323232] justify-end' : 'bg-[#171717] border border-[#292929] justify-start'
      }`}
    >
      <span
        className={`w-2.5 h-2.5 rounded-full transition-colors ${
          checked ? 'bg-[#F87171] shadow-[0_0_6px_rgba(229,72,77,0.8)]' : 'bg-zinc-500'
        }`}
      />
    </button>
  );
}

/**
 * Exact DaVinci Resolve 21 Title / Generator Inspector (Screenshots 1 & 2):
 * Sub-tabs: `Title` | `Settings`
 * Controls: Text, Position X/Y, Formatting (Font, Font Face, Size, Alignment, Anchor, Color),
 * Drop Shadow (Color, Offset X/Y, Blur, Opacity), Background (Color, Outline Color/Width, Width/Height, Corner Radius, Center X/Y, Opacity)
 */
export function EditInspectorTitle({
  width,
  overlay,
  onUpdate,
  onDelete,
}: {
  width: number;
  overlay: OverlayClipItem;
  onUpdate: (patch: Partial<OverlayClipItem>) => void;
  onDelete: () => void;
}) {
  const [subTab, setSubTab] = useState<'title' | 'settings'>('title');
  const [osFonts, setOsFonts] = useState<string[]>([]);
  const [loadingOsFonts, setLoadingOsFonts] = useState(false);
  const showFontPreviews = useStudioStore((s) => s.uiPreferences.showFontPreviews);

  const handleLoadSystemFonts = async () => {
    if (loadingOsFonts) return;
    setLoadingOsFonts(true);
    try {
      const res = await loadLocalSystemFonts();
      setOsFonts(res.fonts);
    } finally {
      setLoadingOsFonts(false);
    }
  };
  const isTitle = overlay.kind === 'title' || overlay.kind === 'lower-third';

  const shadow = overlay.dropShadow ?? {
    enabled: false,
    color: '#000000',
    offsetX: 0,
    offsetY: 0,
    blur: 20,
    opacity: 75,
  };
  const bg = overlay.background ?? {
    enabled: false,
    color: '#000000',
    outlineColor: '#000000',
    outlineWidth: 0,
    width: 0.9,
    height: 0.16,
    cornerRadius: 0.037,
    centerX: 0,
    centerY: 0,
    opacity: 50,
  };

  const patchShadow = (p: Partial<typeof shadow>) => onUpdate({ dropShadow: { ...shadow, ...p } });
  const patchBg = (p: Partial<typeof bg>) => onUpdate({ background: { ...bg, ...p } });

  return (
    <aside
      style={{ width: `${width}px` }}
      className="shrink-0 bg-[#1C1C1C] flex flex-col overflow-hidden text-xs min-w-[240px]"
    >
      {/* Header */}
      <div className="resolve-panel-header px-3 py-1.5 flex items-center justify-between text-[11px]">
        <span className="font-semibold text-zinc-100 truncate">
          {overlay.kind === 'solid'
            ? 'Generator - Solid Color'
            : overlay.kind === 'gradient'
              ? 'Generator - Gradient'
              : `Title - ${overlay.name}`}
        </span>
        <button onClick={onDelete} className="btn-studio btn-ghost p-1 hover:!text-rose-400" title="Delete V2 Clip">
          <Trash2 className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Resolve 21 Segmented Sub-Tabs: Title | Settings */}
      <div className="p-1.5 bg-[#171717] border-b border-[#292929]">
        <div className="grid grid-cols-2 rounded bg-[#171717] border border-[#323232] p-0.5 text-[10px]">
          <button
            onClick={() => setSubTab('title')}
            className={`py-1 rounded-xs cursor-pointer transition-colors ${
              subTab === 'title' ? 'bg-[#222222] text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {isTitle ? 'Title' : 'Generator'}
          </button>
          <button
            onClick={() => setSubTab('settings')}
            className={`py-1 rounded-xs cursor-pointer transition-colors ${
              subTab === 'settings' ? 'bg-[#222222] text-white font-semibold' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            Settings
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-2.5 space-y-2.5 text-[10px]">
        {subTab === 'title' ? (
          <>
            {isTitle ? (
              <>
                {/* TEXT BOX + POSITION */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] p-2.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-zinc-200">
                    <span>Text</span>
                    <button
                      onClick={() => onUpdate({ posX: 0, posY: 0 })}
                      className="text-zinc-500 hover:text-white cursor-pointer"
                      title="Reset Position"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>
                  <textarea
                    rows={3}
                    value={overlay.text ?? ''}
                    onChange={(e) => onUpdate({ text: e.target.value })}
                    placeholder="Scroll Title / Main Heading"
                    className="w-full studio-input rounded p-2 text-zinc-100 text-xs font-medium resize-none"
                  />
                  <input
                    value={overlay.subtext ?? ''}
                    onChange={(e) => onUpdate({ subtext: e.target.value })}
                    placeholder="Optional subtitle / kicker..."
                    className="w-full studio-input rounded px-2 py-1 text-zinc-300"
                  />
                  <div className="grid grid-cols-2 gap-2 pt-0.5">
                    <label className="flex items-center gap-1.5 text-zinc-400">
                      <span>Pos X</span>
                      <input
                        type="number"
                        value={overlay.posX}
                        onChange={(e) => onUpdate({ posX: Number(e.target.value) })}
                        className="w-full studio-input rounded px-1.5 py-0.5 font-mono text-zinc-100"
                      />
                    </label>
                    <label className="flex items-center gap-1.5 text-zinc-400">
                      <span>Pos Y</span>
                      <input
                        type="number"
                        value={overlay.posY}
                        onChange={(e) => onUpdate({ posY: Number(e.target.value) })}
                        className="w-full studio-input rounded px-1.5 py-0.5 font-mono text-zinc-100"
                      />
                    </label>
                  </div>
                </div>

                {/* FORMATTING (Font, Font Face, Size, Alignment, Anchor, Color) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] p-2.5 space-y-2">
                  <div className="text-[11px] font-semibold text-zinc-200">Formatting</div>
                  <div className="grid grid-cols-12 items-center gap-1.5">
                    <span className="col-span-4 text-right text-zinc-400">Font</span>
                    <div className="col-span-8 flex items-center gap-1">
                      <select
                        value={overlay.fontFamily || 'Inter'}
                        onChange={(e) => onUpdate({ fontFamily: e.target.value })}
                        style={showFontPreviews ? { fontFamily: overlay.fontFamily || 'Inter' } : undefined}
                        className="flex-1 min-w-0 studio-input rounded px-2 py-1 text-zinc-100"
                      >
                        {BUILT_IN_FREE_FONT_GROUPS.map((grp) => (
                          <optgroup key={grp.group} label={grp.group}>
                            {grp.fonts.map((f) => (
                              <option
                                key={f}
                                value={f}
                                style={showFontPreviews ? { fontFamily: f } : undefined}
                              >
                                {f}
                              </option>
                            ))}
                          </optgroup>
                        ))}
                        <optgroup label={osFonts.length > 0 ? `System Fonts (${osFonts.length})` : 'System Fonts'}>
                          {(osFonts.length > 0 ? osFonts : COMMON_SYSTEM_FONTS).map((f) => (
                            <option
                              key={`sys_${f}`}
                              value={f}
                              style={showFontPreviews ? { fontFamily: f } : undefined}
                            >
                              {f}
                            </option>
                          ))}
                        </optgroup>
                      </select>
                      <button
                        type="button"
                        onClick={() => void handleLoadSystemFonts()}
                        disabled={loadingOsFonts}
                        title="Load all fonts installed on your computer"
                        className="px-2 py-1 rounded bg-white/[0.06] hover:bg-white/[0.14] border border-white/10 text-[10px] text-zinc-200 shrink-0 cursor-pointer"
                      >
                        {loadingOsFonts ? '...' : osFonts.length > 0 ? `${osFonts.length}` : 'OS'}
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-12 items-center gap-1.5">
                    <span className="col-span-4 text-right text-zinc-400">Font Face</span>
                    <select
                      value={overlay.fontWeight || '700'}
                      onChange={(e) => onUpdate({ fontWeight: e.target.value })}
                      className="col-span-8 studio-input rounded px-2 py-1 text-zinc-100"
                    >
                      {FONT_FACES.map((f) => (
                        <option key={f.weight} value={f.weight}>{f.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="grid grid-cols-12 items-center gap-1.5">
                    <span className="col-span-4 text-right text-zinc-400">Size</span>
                    <input
                      type="range"
                      min={14}
                      max={96}
                      value={overlay.fontSize}
                      onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
                      className="col-span-5"
                    />
                    <input
                      type="number"
                      min={12}
                      max={140}
                      value={overlay.fontSize}
                      onChange={(e) => onUpdate({ fontSize: Number(e.target.value) })}
                      className="col-span-3 studio-input rounded px-1 py-0.5 font-mono text-center text-zinc-100"
                    />
                  </div>
                  <div className="grid grid-cols-12 items-center gap-1.5">
                    <span className="col-span-4 text-right text-zinc-400">Alignment</span>
                    <div className="col-span-8 flex gap-1">
                      {(
                        [
                          ['left', AlignLeft],
                          ['center', AlignCenter],
                          ['right', AlignRight],
                          ['justify', AlignJustify],
                        ] as const
                      ).map(([al, Icon]) => (
                        <button
                          key={al}
                          onClick={() => onUpdate({ align: al })}
                          className={`flex-1 btn-studio py-1 ${
                            (overlay.align ?? 'center') === al ? 'btn-primary' : 'btn-secondary'
                          }`}
                        >
                          <Icon className="w-3 h-3" />
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-12 items-center gap-1.5">
                    <span className="col-span-4 text-right text-zinc-400">Anchor</span>
                    <div className="col-span-8 grid grid-cols-3 gap-1">
                      {(['top', 'middle', 'bottom'] as const).map((an) => (
                        <button
                          key={an}
                          onClick={() => onUpdate({ anchor: an })}
                          className={`btn-studio py-0.5 capitalize text-[9px] ${
                            (overlay.anchor ?? 'middle') === an ? 'btn-primary' : 'btn-secondary'
                          }`}
                        >
                          {an}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="grid grid-cols-12 items-center gap-1.5">
                    <span className="col-span-4 text-right text-zinc-400">Color</span>
                    <div className="col-span-8 flex items-center gap-2 studio-input rounded px-1.5 py-0.5">
                      <input
                        type="color"
                        value={overlay.color}
                        onChange={(e) => onUpdate({ color: e.target.value })}
                        className="w-7 h-5 bg-transparent cursor-pointer"
                      />
                      <span className="font-mono text-zinc-300">{overlay.color}</span>
                    </div>
                  </div>
                </div>

                {/* DROP SHADOW (Screenshot 1) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ResolveToggle
                        checked={shadow.enabled}
                        onChange={(enabled) => patchShadow({ enabled })}
                      />
                      <span className="text-[11px] font-semibold text-zinc-200">Drop Shadow</span>
                    </div>
                    <button
                      onClick={() =>
                        patchShadow({ color: '#000000', offsetX: 0, offsetY: 0, blur: 20, opacity: 75 })
                      }
                      className="text-zinc-500 hover:text-white cursor-pointer"
                      title="Reset Drop Shadow"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>
                  {shadow.enabled && (
                    <div className="p-2.5 space-y-2">
                      <div className="grid grid-cols-12 items-center gap-1.5">
                        <span className="col-span-4 text-right text-zinc-400">Color</span>
                        <input
                          type="color"
                          value={shadow.color}
                          onChange={(e) => patchShadow({ color: e.target.value })}
                          className="col-span-8 h-6 studio-input rounded p-0.5 cursor-pointer"
                        />
                      </div>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>Offset X</span><span className="font-mono">{shadow.offsetX}</span>
                          </div>
                          <input type="range" min={-30} max={30} value={shadow.offsetX} onChange={(e) => patchShadow({ offsetX: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label className="space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>Offset Y</span><span className="font-mono">{shadow.offsetY}</span>
                          </div>
                          <input type="range" min={-30} max={30} value={shadow.offsetY} onChange={(e) => patchShadow({ offsetY: Number(e.target.value) })} className="w-full" />
                        </label>
                      </div>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400">
                          <span>Blur</span><span className="font-mono text-zinc-200">{shadow.blur}</span>
                        </div>
                        <input type="range" min={0} max={50} value={shadow.blur} onChange={(e) => patchShadow({ blur: Number(e.target.value) })} className="w-full" />
                      </label>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400">
                          <span>Opacity</span><span className="font-mono text-zinc-200">{shadow.opacity}%</span>
                        </div>
                        <input type="range" min={0} max={100} value={shadow.opacity} onChange={(e) => patchShadow({ opacity: Number(e.target.value) })} className="w-full" />
                      </label>
                    </div>
                  )}
                </div>

                {/* BACKGROUND BOX (Screenshot 1) */}
                <div className="rounded border border-[#292929] bg-[#1C1C1C] overflow-hidden">
                  <div className="px-2.5 py-1.5 bg-[#222222] flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <ResolveToggle
                        checked={bg.enabled}
                        onChange={(enabled) => patchBg({ enabled })}
                      />
                      <span className="text-[11px] font-semibold text-zinc-200">Background</span>
                    </div>
                    <button
                      onClick={() =>
                        patchBg({
                          color: '#000000',
                          outlineColor: '#000000',
                          outlineWidth: 0,
                          width: 0.9,
                          height: 0.16,
                          cornerRadius: 0.037,
                          centerX: 0,
                          centerY: 0,
                          opacity: 50,
                        })
                      }
                      className="text-zinc-500 hover:text-white cursor-pointer"
                      title="Reset Background"
                    >
                      <RotateCcw className="w-3 h-3" />
                    </button>
                  </div>
                  {bg.enabled && (
                    <div className="p-2.5 space-y-2">
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-0.5">
                          <span className="text-zinc-400">Color</span>
                          <input type="color" value={bg.color} onChange={(e) => patchBg({ color: e.target.value })} className="w-full h-6 studio-input rounded p-0.5 cursor-pointer" />
                        </label>
                        <label className="space-y-0.5">
                          <span className="text-zinc-400">Outline Color</span>
                          <input type="color" value={bg.outlineColor} onChange={(e) => patchBg({ outlineColor: e.target.value })} className="w-full h-6 studio-input rounded p-0.5 cursor-pointer" />
                        </label>
                      </div>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400">
                          <span>Outline Width</span><span className="font-mono text-zinc-200">{bg.outlineWidth}px</span>
                        </div>
                        <input type="range" min={0} max={8} value={bg.outlineWidth} onChange={(e) => patchBg({ outlineWidth: Number(e.target.value) })} className="w-full" />
                      </label>
                      <div className="grid grid-cols-2 gap-2">
                        <label className="space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>Width</span><span className="font-mono">{bg.width.toFixed(2)}</span>
                          </div>
                          <input type="range" min={0.2} max={1.5} step={0.05} value={bg.width} onChange={(e) => patchBg({ width: Number(e.target.value) })} className="w-full" />
                        </label>
                        <label className="space-y-0.5">
                          <div className="flex justify-between text-zinc-400">
                            <span>Corner Radius</span><span className="font-mono">{bg.cornerRadius.toFixed(2)}</span>
                          </div>
                          <input type="range" min={0} max={0.5} step={0.01} value={bg.cornerRadius} onChange={(e) => patchBg({ cornerRadius: Number(e.target.value) })} className="w-full" />
                        </label>
                      </div>
                      <label className="block space-y-0.5">
                        <div className="flex justify-between text-zinc-400">
                          <span>Opacity</span><span className="font-mono text-zinc-200">{bg.opacity}%</span>
                        </div>
                        <input type="range" min={0} max={100} value={bg.opacity} onChange={(e) => patchBg({ opacity: Number(e.target.value) })} className="w-full" />
                      </label>
                    </div>
                  )}
                </div>
              </>
            ) : (
              /* SOLID / GRADIENT GENERATOR CONTROLS */
              <div className="rounded border border-[#292929] bg-[#1C1C1C] p-2.5 space-y-2.5">
                <div className="text-[11px] font-semibold text-zinc-200">Generator</div>
                <div className="grid grid-cols-2 gap-2">
                  <label className="space-y-1">
                    <span className="text-zinc-400">Color</span>
                    <input
                      type="color"
                      value={overlay.bgColor === 'transparent' ? '#000000' : overlay.bgColor}
                      onChange={(e) => onUpdate({ bgColor: e.target.value })}
                      className="w-full h-7 studio-input rounded p-0.5 cursor-pointer"
                    />
                  </label>
                  <label className="space-y-1">
                    <span className="text-zinc-400">Accent Color</span>
                    <input
                      type="color"
                      value={overlay.color}
                      onChange={(e) => onUpdate({ color: e.target.value })}
                      className="w-full h-7 studio-input rounded p-0.5 cursor-pointer"
                    />
                  </label>
                </div>
              </div>
            )}
          </>
        ) : (
          /* SETTINGS TAB: Transform, Composite & Timing */
          <div className="space-y-2.5">
            <div className="rounded border border-[#292929] bg-[#1C1C1C] p-2.5 space-y-2">
              <div className="text-[11px] font-semibold text-zinc-200">Transform & Composite</div>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-zinc-400">
                  <span>Zoom</span><span className="font-mono text-zinc-200">{(overlay.zoom ?? 1).toFixed(2)}</span>
                </div>
                <input type="range" min={0.4} max={2.5} step={0.05} value={overlay.zoom ?? 1} onChange={(e) => onUpdate({ zoom: Number(e.target.value) })} className="w-full" />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-zinc-400">
                  <span>Rotation</span><span className="font-mono text-zinc-200">{overlay.rotation ?? 0}°</span>
                </div>
                <input type="range" min={-180} max={180} value={overlay.rotation ?? 0} onChange={(e) => onUpdate({ rotation: Number(e.target.value) })} className="w-full" />
              </label>
              <label className="block space-y-0.5">
                <div className="flex justify-between text-zinc-400">
                  <span>Opacity</span><span className="font-mono text-zinc-200">{overlay.opacity}%</span>
                </div>
                <input type="range" min={0} max={100} value={overlay.opacity} onChange={(e) => onUpdate({ opacity: Number(e.target.value) })} className="w-full" />
              </label>
              <label className="block space-y-0.5">
                <span className="text-zinc-400">Composite Mode</span>
                <select
                  value={overlay.compositeMode}
                  onChange={(e) => onUpdate({ compositeMode: e.target.value as OverlayClipItem['compositeMode'] })}
                  className="w-full studio-input rounded px-2 py-1 text-zinc-100"
                >
                  <option value="normal">Normal</option>
                  <option value="screen">Screen</option>
                  <option value="multiply">Multiply</option>
                  <option value="overlay">Overlay</option>
                  <option value="lighten">Lighten</option>
                </select>
              </label>
            </div>

            <div className="rounded border border-[#292929] bg-[#1C1C1C] p-2.5 grid grid-cols-2 gap-2">
              <label className="space-y-1">
                <span className="text-zinc-400">Start (s)</span>
                <input type="number" min={0} step={0.5} value={overlay.startTimeSec} onChange={(e) => onUpdate({ startTimeSec: Math.max(0, Number(e.target.value)) })} className="w-full studio-input rounded px-2 py-1 font-mono text-zinc-100" />
              </label>
              <label className="space-y-1">
                <span className="text-zinc-400">Duration (s)</span>
                <input type="number" min={0.5} step={0.5} value={overlay.durationSec} onChange={(e) => onUpdate({ durationSec: Math.max(0.5, Number(e.target.value)) })} className="w-full studio-input rounded px-2 py-1 font-mono text-zinc-100" />
              </label>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}
