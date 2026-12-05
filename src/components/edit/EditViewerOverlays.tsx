import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Film, Frame, Sparkles } from 'lucide-react';

export type AspectMaskId =
  | 'Default'
  | '1:1'
  | '4:5'
  | '9:16'
  | '1.91:1'
  | '16:9'
  | '1.33'
  | '1.77'
  | '1.85'
  | '2.35'
  | '2.39'
  | '2.40';

export type ProxyModeId = 'disable' | 'prefer-proxies' | 'prefer-originals';

export interface ViewerGuidesState {
  aspectMask: AspectMaskId;
  safeExtents: boolean;
  safeAction: boolean;
  safeTitle: boolean;
  safeCenter: boolean;
  rulers: boolean;
  guides: boolean;
  proxyMode: ProxyModeId;
  bypassColorAndFx: boolean;
}

export const DEFAULT_VIEWER_GUIDES: ViewerGuidesState = {
  aspectMask: 'Default',
  safeExtents: false,
  safeAction: false,
  safeTitle: false,
  safeCenter: false,
  rulers: false,
  guides: false,
  proxyMode: 'prefer-originals',
  bypassColorAndFx: false,
};

const SOCIAL_MASKS: AspectMaskId[] = ['1:1', '4:5', '9:16', '1.91:1', '16:9'];
const FILM_MASKS: AspectMaskId[] = ['Default', '1.33', '1.77', '1.85', '2.35', '2.39', '2.40'];

export function EditViewerToolbarControls({
  state,
  onChange,
}: {
  state: ViewerGuidesState;
  onChange: (patch: Partial<ViewerGuidesState>) => void;
}) {
  const [openPop, setOpenPop] = useState<'guides' | 'proxy' | null>(null);
  const [popPos, setPopPos] = useState<{ left: number; top: number }>({ left: 200, top: 90 });
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!openPop) return;
    const onDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpenPop(null);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpenPop(null);
    };
    document.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [openPop]);

  const togglePopover = (kind: 'guides' | 'proxy', el: HTMLButtonElement) => {
    if (openPop === kind) {
      setOpenPop(null);
      return;
    }
    const r = el.getBoundingClientRect();
    const width = kind === 'guides' ? 300 : 210;
    setPopPos({
      left: Math.max(8, Math.min(window.innerWidth - width - 10, r.right - width)),
      top: r.bottom + 4,
    });
    setOpenPop(kind);
  };

  const anyGuideActive =
    state.aspectMask !== 'Default' ||
    state.safeExtents ||
    state.safeAction ||
    state.safeTitle ||
    state.safeCenter ||
    state.rulers ||
    state.guides;

  return (
    <div ref={wrapRef} className="flex items-center gap-1">
      {/* Social Media / Broadcast / Safe Area / Ruler Guides Popover Button (Screenshot 10) */}
      <button
        onClick={(e) => togglePopover('guides', e.currentTarget)}
        className={`btn-studio px-1.5 py-0.5 text-[10px] ${
          anyGuideActive ? 'btn-ghost-active !text-cyan-300' : 'btn-ghost'
        }`}
        title="Aspect Masks (Social / Film), Safe Area & Ruler Guides"
      >
        <Frame className="w-3.5 h-3.5" />
        <ChevronDown className="w-2.5 h-2.5 opacity-70" />
      </button>

      {/* Proxy Playback Mode Popover Button (Screenshot 11) */}
      <button
        onClick={(e) => togglePopover('proxy', e.currentTarget)}
        className={`btn-studio px-1.5 py-0.5 text-[9px] font-mono ${
          state.proxyMode === 'prefer-proxies'
            ? 'bg-fuchsia-500/20 text-fuchsia-300 border border-fuchsia-400/50'
            : 'btn-ghost'
        }`}
        title="Proxy Handling Mode (HQ / PXY)"
      >
        <Film className="w-3 h-3" />
        <span>
          {state.proxyMode === 'prefer-proxies'
            ? 'PXY'
            : state.proxyMode === 'disable'
              ? 'OFF'
              : 'HQ'}
        </span>
        <ChevronDown className="w-2.5 h-2.5 opacity-70" />
      </button>

      {/* Bypass Color Grades & Resolve FX Toggle (Rainbow Circle Icon in Screenshot 10 & 11) */}
      <button
        onClick={() => onChange({ bypassColorAndFx: !state.bypassColorAndFx })}
        className={`btn-studio p-1 ${
          state.bypassColorAndFx
            ? 'bg-rose-500/25 text-rose-300 border border-rose-400/60'
            : 'btn-ghost !text-cyan-300'
        }`}
        title={
          state.bypassColorAndFx
            ? 'Color Grades & Resolve FX Bypassed (Click to Re-enable)'
            : 'Bypass Color Grades & Resolve FX'
        }
      >
        <Sparkles className="w-3.5 h-3.5" />
      </button>

      {/* FIXED PORTAL-LIKE POPOVER: SOCIAL / BROADCAST / SAFE AREA / RULERS */}
      {openPop === 'guides' && (
        <div
          style={{ left: `${popPos.left}px`, top: `${popPos.top}px` }}
          className="fixed z-[115] w-[300px] rounded-md resolve-menu-dropdown p-3 space-y-3 text-[10px] text-zinc-200 shadow-2xl"
        >
          {/* Social Media */}
          <div className="space-y-1.5">
            <div className="font-semibold text-zinc-100">Social Media</div>
            <div className="grid grid-cols-5 gap-1.5">
              {SOCIAL_MASKS.map((m) => (
                <button
                  key={m}
                  onClick={() => onChange({ aspectMask: state.aspectMask === m ? 'Default' : m })}
                  className={`py-1.5 rounded border text-center font-mono text-[9px] cursor-pointer transition-colors ${
                    state.aspectMask === m
                      ? 'bg-[#2a2f3d] border-white text-white font-bold'
                      : 'bg-[#16171d] border-[#2e313e] text-zinc-400 hover:border-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[#2d303c]" />

          {/* Broadcast and Film */}
          <div className="space-y-1.5">
            <div className="font-semibold text-zinc-100">Broadcast and Film</div>
            <div className="grid grid-cols-5 gap-1.5">
              {FILM_MASKS.map((m) => (
                <button
                  key={m}
                  onClick={() => onChange({ aspectMask: m })}
                  className={`py-1.5 rounded border text-center font-mono text-[9px] cursor-pointer transition-colors ${
                    state.aspectMask === m
                      ? 'bg-[#2a2f3d] border-white text-white font-bold'
                      : 'bg-[#16171d] border-[#2e313e] text-zinc-400 hover:border-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[#2d303c]" />

          {/* Safe Area Guides */}
          <div className="space-y-1.5">
            <div className="font-semibold text-zinc-100">Safe Area Guides</div>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  ['safeExtents', 'Extents'],
                  ['safeAction', 'Action'],
                  ['safeTitle', 'Title'],
                  ['safeCenter', 'Center'],
                ] as const
              ).map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => onChange({ [key]: !state[key] })}
                  className={`py-1.5 rounded border text-center text-[9px] cursor-pointer ${
                    state[key]
                      ? 'bg-[#2a2f3d] border-cyan-400 text-cyan-200 font-semibold'
                      : 'bg-[#16171d] border-[#2e313e] text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[#2d303c]" />

          {/* Ruler Guides */}
          <div className="space-y-1.5">
            <div className="font-semibold text-zinc-100">Ruler Guides</div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                onClick={() => onChange({ rulers: !state.rulers })}
                className={`py-1.5 rounded border text-center text-[9px] cursor-pointer ${
                  state.rulers
                    ? 'bg-[#2a2f3d] border-cyan-400 text-cyan-200 font-semibold'
                    : 'bg-[#16171d] border-[#2e313e] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Rulers
              </button>
              <button
                onClick={() => onChange({ guides: !state.guides })}
                className={`py-1.5 rounded border text-center text-[9px] cursor-pointer ${
                  state.guides
                    ? 'bg-[#2a2f3d] border-cyan-400 text-cyan-200 font-semibold'
                    : 'bg-[#16171d] border-[#2e313e] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                Grid Guides (3×3)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* FIXED PORTAL-LIKE POPOVER: PROXY MODE (Screenshot 11) */}
      {openPop === 'proxy' && (
        <div
          style={{ left: `${popPos.left}px`, top: `${popPos.top}px` }}
          className="fixed z-[115] w-[210px] rounded-md resolve-menu-dropdown py-1 text-[11px] text-zinc-200 shadow-2xl"
        >
          {(
            [
              ['disable', 'Disable All Proxies', 'OFF'],
              ['prefer-proxies', 'Prefer Proxies', 'PXY'],
              ['prefer-originals', 'Prefer Camera Originals', 'HQ'],
            ] as const
          ).map(([id, label, badge]) => (
            <button
              key={id}
              onClick={() => {
                onChange({ proxyMode: id });
                setOpenPop(null);
              }}
              className="w-full px-3 py-1.5 flex items-center justify-between gap-2 hover:bg-[#e5484d] hover:text-white cursor-pointer"
            >
              <span className="flex items-center gap-2">
                <span className="w-3.5 inline-flex justify-center">
                  {state.proxyMode === id && <Check className="w-3 h-3" />}
                </span>
                <span>{label}</span>
              </span>
              <span className="text-[9px] font-mono px-1 rounded bg-black/40">{badge}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Live overlay painted directly inside the Edit Program Viewer:
 * renders exact Social/Film aspect crop boxes, Safe Area boxes, Rulers & 3x3 Guides.
 */
export function ViewerGuideCanvasOverlay({
  state,
  globalSafeGuides,
}: {
  state: ViewerGuidesState;
  globalSafeGuides: boolean;
}) {
  const aspectRatioBox: Record<AspectMaskId, string | null> = {
    Default: null,
    '1:1': 'aspect-square h-[88%]',
    '4:5': 'aspect-[4/5] h-[88%]',
    '9:16': 'aspect-[9/16] h-[88%]',
    '1.91:1': 'aspect-[191/100] w-[92%]',
    '16:9': 'aspect-video w-[92%]',
    '1.33': 'aspect-[4/3] h-[88%]',
    '1.77': 'aspect-video w-[92%]',
    '1.85': 'aspect-[185/100] w-[92%]',
    '2.35': 'aspect-[235/100] w-[92%]',
    '2.39': 'aspect-[239/100] w-[92%]',
    '2.40': 'aspect-[240/100] w-[92%]',
  };

  const maskCls = aspectRatioBox[state.aspectMask];

  return (
    <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden flex items-center justify-center">
      {/* Social Media / Broadcast Film Aspect Mask */}
      {maskCls && (
        <div
          className={`${maskCls} max-w-[96%] max-h-[92%] border border-amber-300/80 shadow-[0_0_0_9999px_rgba(0,0,0,0.52)] relative`}
        >
          <span className="absolute top-1 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[8px] font-mono text-amber-300">
            {state.aspectMask} Guide
          </span>
        </div>
      )}

      {/* Safe Area Guides */}
      {(globalSafeGuides || state.safeExtents) && (
        <div className="absolute inset-[2%] border border-white/25" />
      )}
      {(globalSafeGuides || state.safeAction) && (
        <div className="absolute inset-[5%] border border-white/35" />
      )}
      {(globalSafeGuides || state.safeTitle) && (
        <div className="absolute inset-[10%] border border-dashed border-cyan-300/50" />
      )}
      {(globalSafeGuides || state.safeCenter) && (
        <>
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-5 h-px bg-cyan-300/70" />
          <div className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 h-5 w-px bg-cyan-300/70" />
        </>
      )}

      {/* 3x3 Rule-of-Thirds Grid Guides */}
      {state.guides && (
        <>
          <div className="absolute top-0 bottom-0 left-1/3 w-px bg-cyan-400/35" />
          <div className="absolute top-0 bottom-0 left-2/3 w-px bg-cyan-400/35" />
          <div className="absolute left-0 right-0 top-1/3 h-px bg-cyan-400/35" />
          <div className="absolute left-0 right-0 top-2/3 h-px bg-cyan-400/35" />
        </>
      )}

      {/* Top & Left Pixel Rulers */}
      {state.rulers && (
        <>
          <div className="absolute top-0 inset-x-0 h-3.5 bg-black/70 border-b border-white/20 flex justify-between px-2 text-[7px] font-mono text-zinc-400 items-center">
            {['0', '240', '480', '720', '960', '1200', '1440', '1680', '1920'].map((n) => (
              <span key={n}>{n}</span>
            ))}
          </div>
          <div className="absolute left-0 top-3.5 bottom-0 w-4 bg-black/70 border-r border-white/20 flex flex-col justify-between py-2 text-[7px] font-mono text-zinc-400 items-center">
            {['0', '270', '540', '810', '1080'].map((n) => (
              <span key={n} className="-rotate-90">{n}</span>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
