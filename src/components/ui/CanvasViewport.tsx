import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Maximize2, Minimize2 } from 'lucide-react';
import type { StudioProject } from '../../types/studio';

/**
 * Reusable DaVinci Resolve-style Main Canvas Viewport:
 * - Strictly clips ALL children (video, grades, vignette, power windows, burn-in, subtitles, guides)
 *   inside the exact project aspectRatio rectangle (`overflow-hidden`) — NOTHING spills outside!
 * - Smooth Mouse Scroll Wheel Zoom In / Out (25% – 600%) + Drag-to-Pan + Double-Click Fit.
 * - Full Screen Canvas mode (native Fullscreen API + fixed cinema overlay fallback, Esc to exit).
 */
export function CanvasViewport({
  aspectRatio,
  grayBg,
  fullScreen,
  onToggleFullScreen,
  children,
}: {
  aspectRatio: StudioProject['aspectRatio'];
  grayBg?: boolean;
  fullScreen: boolean;
  onToggleFullScreen: () => void;
  children: ReactNode;
}) {
  const viewportRef = useRef<HTMLDivElement | null>(null);
  const panRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const [size, setSize] = useState({ w: 640, h: 360 });
  const [zoom, setZoom] = useState(1);
  const [zoomMode, setZoomMode] = useState<'fit' | 'custom'>('fit');
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [panning, setPanning] = useState(false);

  const resetView = () => {
    setZoom(1);
    setZoomMode('fit');
    setPan({ x: 0, y: 0 });
  };

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const measure = () => {
      const r = el.getBoundingClientRect();
      if (r.width > 40 && r.height > 40) setSize({ w: r.width, h: r.height });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [fullScreen]);

  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
      setZoomMode('custom');
      setZoom((prev) => {
        const next = Math.max(0.25, Math.min(6, Math.round(prev * factor * 100) / 100));
        if (next <= 1) setPan({ x: 0, y: 0 });
        return next;
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [fullScreen]);

  const aspectNum =
    aspectRatio === '9:16'
      ? 9 / 16
      : aspectRatio === '1:1'
        ? 1
        : aspectRatio === '2.39:1'
          ? 2.39
          : 16 / 9;

  const pad = fullScreen ? 8 : 16;
  const availW = Math.max(160, size.w - pad);
  const availH = Math.max(90, size.h - pad);
  const canvasW = Math.round(availW / availH > aspectNum ? availH * aspectNum : availW);
  const canvasH = Math.round(canvasW / aspectNum);
  const zoomPct = Math.round(zoom * 100);

  return (
    <div
      ref={viewportRef}
      onDoubleClick={resetView}
      onPointerDown={(e) => {
        if (e.button === 1 || e.altKey || (e.button === 0 && zoom > 1)) {
          e.preventDefault();
          setPanning(true);
          panRef.current = { sx: e.clientX, sy: e.clientY, ox: pan.x, oy: pan.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }
      }}
      onPointerMove={(e) => {
        if (!panRef.current) return;
        setPan({
          x: Math.round(panRef.current.ox + (e.clientX - panRef.current.sx)),
          y: Math.round(panRef.current.oy + (e.clientY - panRef.current.sy)),
        });
      }}
      onPointerUp={() => {
        panRef.current = null;
        setPanning(false);
      }}
      onPointerCancel={() => {
        panRef.current = null;
        setPanning(false);
      }}
      className={`flex-1 relative flex items-center justify-center overflow-hidden transition-colors ${
        grayBg ? 'bg-[#1D263B]' : 'bg-[#06070B]'
      } ${panning ? 'cursor-grabbing' : zoom > 1 ? 'cursor-grab' : ''}`}
    >
      {/* Strictly Clipped Main Canvas */}
      <div
        style={{
          width: `${canvasW}px`,
          height: `${canvasH}px`,
          transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
          transformOrigin: 'center center',
        }}
        className="relative shrink-0 overflow-hidden bg-black shadow-[0_0_0_1px_rgba(255,255,255,0.09),0_18px_48px_rgba(0,0,0,0.85)]"
      >
        {children}
      </div>

      {/* Subtle Floating Corner HUD (Zoom % + Full Screen Toggle — outside Main Canvas area) */}
      <div className="absolute top-2 right-2 z-30 flex items-center gap-1 opacity-75 hover:opacity-100 transition-opacity">
        {zoomMode === 'custom' && (
          <button
            onClick={(e) => {
              e.stopPropagation();
              resetView();
            }}
            className="px-1.5 py-0.5 rounded bg-black/75 border border-white/15 text-[9px] font-mono text-cyan-300 hover:text-white cursor-pointer"
            title="Reset Canvas Zoom to Fit (Double-Click)"
          >
            {zoomPct}% • Fit
          </button>
        )}
        <button
          onClick={(e) => {
            e.stopPropagation();
            onToggleFullScreen();
          }}
          className="p-1 rounded bg-black/75 border border-white/15 text-zinc-200 hover:text-white hover:border-cyan-400/60 cursor-pointer"
          title={fullScreen ? 'Exit Full Screen Canvas (Esc)' : 'Full Screen Canvas'}
        >
          {fullScreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    </div>
  );
}
