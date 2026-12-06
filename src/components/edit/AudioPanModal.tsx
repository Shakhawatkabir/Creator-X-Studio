import { useRef } from 'react';
import { RotateCcw, X } from 'lucide-react';

export interface TrackPanSettings {
  enabled: boolean;
  is3D: boolean;
  leftRight: number; // -100 (L) .. 0 (C) .. 100 (R)
  frontBack: number; // -100 (B) .. 0 (C) .. 100 (F)
  rotate: number; // 0 .. 360
  spread: number; // 0 .. 100
  spreadAuto: boolean;
  divergence: number; // 0 .. 100
  divergence2D: boolean;
  boomDb: number; // -60 .. 10
  boomOn: boolean;
  boomPre: boolean;
}

export const DEFAULT_TRACK_PAN: TrackPanSettings = {
  enabled: true,
  is3D: false,
  leftRight: 0,
  frontBack: 100,
  rotate: 0,
  spread: 100,
  spreadAuto: true,
  divergence: 0,
  divergence2D: true,
  boomDb: -60,
  boomOn: false,
  boomPre: false,
};

function formatLrLabel(val: number): string {
  if (Math.abs(val) < 2) return 'C';
  return val < 0 ? `${Math.round(Math.abs(val))}L` : `${Math.round(val)}R`;
}

function formatFbLabel(val: number): string {
  if (Math.abs(val) < 2) return 'C';
  return val >= 0 ? `${Math.round(val)}F` : `${Math.round(Math.abs(val))}B`;
}

function KnobDial({
  valuePct,
  accentColor = '#38BDF8',
}: {
  valuePct: number;
  accentColor?: string;
}) {
  const clamped = Math.max(0, Math.min(1, valuePct));
  const deg = -135 + clamped * 270;
  return (
    <div className="w-7 h-7 rounded-full bg-gradient-to-b from-[#3A3C44] to-[#1A1B20] border border-black/80 shadow-[inset_0_1px_1px_rgba(255,255,255,0.18),0_2px_4px_rgba(0,0,0,0.65)] relative flex items-center justify-center shrink-0">
      <div
        style={{ transform: `rotate(${deg}deg)` }}
        className="w-full h-full relative"
      >
        <span
          style={{ backgroundColor: accentColor }}
          className="w-[2px] h-[7px] rounded-full absolute top-[3px] left-1/2 -translate-x-1/2"
        />
      </div>
    </div>
  );
}

export function AudioPanModal({
  trackId,
  trackTitle,
  pan,
  onChange,
  onReset,
  onClose,
}: {
  trackId: string;
  trackTitle: string;
  pan: TrackPanSettings;
  onChange: (patch: Partial<TrackPanSettings>) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  const padRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const rect = padRef.current?.getBoundingClientRect();
    if (!rect) return;
    const rx = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    const ry = Math.max(0, Math.min(1, (clientY - rect.top) / rect.height));
    const leftRight = Math.round((rx * 2 - 1) * 100);
    const frontBack = Math.round((1 - ry * 2) * 100);
    onChange({ leftRight, frontBack, enabled: true });
  };

  const dotX = 50 + (pan.leftRight / 100) * 48;
  const dotY = 50 - (pan.frontBack / 100) * 48;
  const spreadInsetPct = Math.round((1 - pan.spread / 100) * 44);

  return (
    <div
      role="dialog"
      aria-label={`Audio Pan - ${trackTitle}`}
      className="fixed inset-0 z-[175] pointer-events-none flex items-center justify-center p-4 select-none"
    >
      <div className="pointer-events-auto w-full max-w-[540px] rounded-md overflow-hidden bg-[#1D1E23] border border-white/[0.12] shadow-[0_26px_70px_rgba(0,0,0,0.85)] text-zinc-200">
        {/* Title Bar matching Resolve Audio Pan Popup */}
        <div className="h-9 px-3 bg-[#18191E] border-b border-white/[0.08] flex items-center justify-between">
          <button
            type="button"
            onClick={onClose}
            className="text-zinc-400 hover:text-white p-1 cursor-pointer"
            title="Close Audio Pan"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <span className="text-[12px] font-medium text-zinc-200">
            Audio Pan - {trackTitle} ({trackId})
          </span>
          <button
            type="button"
            onClick={onReset}
            className="text-zinc-400 hover:text-cyan-300 p-1 cursor-pointer"
            title="Reset Pan Settings"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Sub-Toolbar: Pan Active Toggle + 3D Mode */}
        <div className="px-4 py-2.5 flex items-center justify-between border-b border-white/[0.06]">
          <button
            type="button"
            onClick={() => onChange({ enabled: !pan.enabled })}
            className="flex items-center gap-2 text-[11px] font-medium text-zinc-200 cursor-pointer"
          >
            <span
              className={`w-6 h-3.5 rounded-full border p-0.5 flex items-center transition-colors ${
                pan.enabled
                  ? 'bg-[#2C181A] border-[#E04F4F]/60 justify-start'
                  : 'bg-[#141519] border-white/15 justify-end'
              }`}
            >
              <span
                className={`w-2 h-2 rounded-full ${
                  pan.enabled ? 'bg-[#EF4444]' : 'bg-zinc-500'
                }`}
              />
            </span>
            <span>Pan</span>
          </button>

          <button
            type="button"
            onClick={() => onChange({ is3D: !pan.is3D })}
            className={`h-6 px-6 rounded-full border text-[11px] font-medium transition-colors cursor-pointer ${
              pan.is3D
                ? 'border-[#38BDF8]/70 bg-[#38BDF8]/15 text-white'
                : 'border-white/20 bg-transparent text-zinc-400 hover:text-zinc-200'
            }`}
          >
            3D
          </button>
        </div>

        {/* Body: Left Parameter Cards + Right 8x8 Spatial Pan Grid */}
        <div className="p-3.5 grid grid-cols-1 sm:grid-cols-[152px_1fr] gap-3.5">
          {/* Left Rotary / Value Cards */}
          <div className="space-y-1.5 text-[10px]">
            {/* Left / Right */}
            <div className="p-2 rounded bg-[#23242A] border border-white/[0.05] space-y-1.5">
              <div className="text-center text-zinc-300">Left / Right</div>
              <div className="flex items-center justify-between gap-2">
                <div className="w-12 h-5 rounded bg-[#141519] border border-white/10 flex items-center justify-center font-mono text-[10px] text-zinc-100">
                  {formatLrLabel(pan.leftRight)}
                </div>
                <KnobDial valuePct={(pan.leftRight + 100) / 200} />
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                value={pan.leftRight}
                onChange={(e) => onChange({ leftRight: Number(e.target.value), enabled: true })}
                className="w-full accent-[#38BDF8] h-1 cursor-pointer"
              />
            </div>

            {/* Front / Back */}
            <div className="p-2 rounded bg-[#23242A] border border-white/[0.05] space-y-1.5">
              <div className="text-center text-zinc-300">Front / Back</div>
              <div className="flex items-center justify-between gap-2">
                <div className="w-12 h-5 rounded bg-[#141519] border border-white/10 flex items-center justify-center font-mono text-[10px] text-zinc-100">
                  {formatFbLabel(pan.frontBack)}
                </div>
                <KnobDial valuePct={(pan.frontBack + 100) / 200} />
              </div>
              <input
                type="range"
                min={-100}
                max={100}
                value={pan.frontBack}
                onChange={(e) => onChange({ frontBack: Number(e.target.value), enabled: true })}
                className="w-full accent-[#38BDF8] h-1 cursor-pointer"
              />
            </div>

            {/* Rotate */}
            <div className="p-2 rounded bg-[#23242A] border border-white/[0.05] space-y-1.5">
              <div className="text-center text-zinc-300">Rotate</div>
              <div className="flex items-center justify-between gap-2">
                <div className="w-12 h-5 rounded bg-[#141519] border border-white/10 flex items-center justify-center font-mono text-[10px] text-zinc-100">
                  {pan.rotate}
                </div>
                <KnobDial valuePct={pan.rotate / 360} />
              </div>
              <input
                type="range"
                min={0}
                max={360}
                value={pan.rotate}
                onChange={(e) => onChange({ rotate: Number(e.target.value), enabled: true })}
                className="w-full accent-[#38BDF8] h-1 cursor-pointer"
              />
            </div>

            {/* Spread */}
            <div className="p-2 rounded bg-[#23242A] border border-white/[0.05] space-y-1.5">
              <div className="text-center text-zinc-300">Spread</div>
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => onChange({ spreadAuto: !pan.spreadAuto })}
                  className={`h-5 px-2.5 rounded-full border text-[9px] cursor-pointer ${
                    pan.spreadAuto
                      ? 'border-white/25 bg-white/[0.07] text-zinc-100'
                      : 'border-white/10 text-zinc-500'
                  }`}
                >
                  Auto
                </button>
                <KnobDial valuePct={pan.spread / 100} accentColor="#84CC16" />
              </div>
              <div className="h-5 rounded bg-[#141519] border border-white/10 flex items-center justify-center font-mono text-[10px] text-zinc-100">
                {pan.spread >= 98 ? 'FULL' : `${pan.spread}%`}
              </div>
              <input
                type="range"
                min={0}
                max={100}
                value={pan.spread}
                onChange={(e) => onChange({ spread: Number(e.target.value), spreadAuto: false })}
                className="w-full accent-[#84CC16] h-1 cursor-pointer"
              />
            </div>

            {/* Divergence */}
            <div className="p-2 rounded bg-[#23242A] border border-white/[0.05] space-y-1.5">
              <div className="text-center text-zinc-300">Divergence</div>
              <div className="flex items-center justify-between gap-1.5">
                <button
                  type="button"
                  onClick={() => onChange({ divergence2D: !pan.divergence2D })}
                  className={`h-5 px-2.5 rounded-full border text-[9px] cursor-pointer ${
                    pan.divergence2D
                      ? 'border-white/25 bg-white/[0.07] text-zinc-100'
                      : 'border-white/10 text-zinc-500'
                  }`}
                >
                  2D
                </button>
                <KnobDial valuePct={pan.divergence / 100} />
              </div>
              <div className="h-5 rounded bg-[#141519] border border-white/10 flex items-center justify-center font-mono text-[10px] text-zinc-100">
                {pan.divergence}
              </div>
            </div>

            {/* Boom */}
            <div className="p-2 rounded bg-[#23242A] border border-white/[0.05] space-y-1.5">
              <div className="text-center text-zinc-300">Boom</div>
              <div className="flex items-center justify-between gap-1.5">
                <div className="flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={() => onChange({ boomOn: !pan.boomOn })}
                    className={`h-4 px-2.5 rounded-full border text-[8.5px] cursor-pointer ${
                      pan.boomOn
                        ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200'
                        : 'border-white/15 text-zinc-400'
                    }`}
                  >
                    On
                  </button>
                  <button
                    type="button"
                    onClick={() => onChange({ boomPre: !pan.boomPre })}
                    className={`h-4 px-2.5 rounded-full border text-[8.5px] cursor-pointer ${
                      pan.boomPre
                        ? 'border-cyan-400/50 bg-cyan-500/20 text-cyan-200'
                        : 'border-white/15 text-zinc-400'
                    }`}
                  >
                    Pre
                  </button>
                </div>
                <KnobDial valuePct={(pan.boomDb + 60) / 70} />
              </div>
              <div className="h-5 rounded bg-[#141519] border border-white/10 flex items-center justify-center font-mono text-[10px] text-zinc-100">
                {pan.boomDb <= -58 ? '-∞' : `${pan.boomDb} dB`}
              </div>
            </div>
          </div>

          {/* Right Interactive 2D Spatial Pan Grid (8x8 + Inner Box + L/R/F/B) */}
          <div className="flex flex-col justify-center">
            <div
              ref={padRef}
              onPointerDown={(e) => {
                draggingRef.current = true;
                e.currentTarget.setPointerCapture(e.pointerId);
                updateFromPointer(e.clientX, e.clientY);
              }}
              onPointerMove={(e) => {
                if (!draggingRef.current) return;
                updateFromPointer(e.clientX, e.clientY);
              }}
              onPointerUp={(e) => {
                draggingRef.current = false;
                e.currentTarget.releasePointerCapture(e.pointerId);
              }}
              onDoubleClick={() => onChange({ leftRight: 0, frontBack: 100 })}
              title="Drag inside pad to position L/R & F/B pan (Double-click to center front)"
              className="w-full aspect-square bg-[#1E1F24] border border-white/15 relative cursor-crosshair overflow-hidden"
              style={{
                backgroundImage:
                  'linear-gradient(to right, rgba(255,255,255,0.06) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.06) 1px, transparent 1px)',
                backgroundSize: '12.5% 12.5%',
              }}
            >
              {/* Center Axes */}
              <div className="absolute inset-y-0 left-1/2 w-px bg-white/15 pointer-events-none" />
              <div className="absolute inset-x-0 top-1/2 h-px bg-white/15 pointer-events-none" />

              {/* Inner Reference Square (Mid Room Field) */}
              <div className="absolute inset-[25%] border border-white/15 pointer-events-none" />

              {/* Field Labels F, B, L, R */}
              <span className="absolute top-1 left-1/2 -translate-x-1/2 text-[9px] font-mono text-zinc-400 pointer-events-none">
                F
              </span>
              <span className="absolute bottom-1 left-1/2 -translate-x-1/2 text-[9px] font-mono text-zinc-400 pointer-events-none">
                B
              </span>
              <span className="absolute left-1.5 top-1/2 -translate-y-1/2 text-[9px] font-mono text-zinc-400 pointer-events-none">
                L
              </span>
              <span className="absolute right-1.5 top-1/2 -translate-y-1/2 text-[9px] font-mono text-zinc-400 pointer-events-none">
                R
              </span>

              {/* Green Spread L/R Corner Dots */}
              <span
                style={{ left: `${4 + spreadInsetPct}%`, top: '4%' }}
                className="w-2 h-2 rounded-full bg-[#84CC16] -translate-x-1/2 -translate-y-1/2 absolute pointer-events-none shadow"
              />
              <span
                style={{ left: `${96 - spreadInsetPct}%`, top: '4%' }}
                className="w-2 h-2 rounded-full bg-[#84CC16] -translate-x-1/2 -translate-y-1/2 absolute pointer-events-none shadow"
              />

              {/* Active Cyan Pan Control Dot */}
              <span
                style={{ left: `${dotX}%`, top: `${dotY}%` }}
                className={`w-2.5 h-2.5 rounded-xs -translate-x-1/2 -translate-y-1/2 absolute pointer-events-none transition-[left,top] duration-75 shadow-[0_0_8px_rgba(56,189,248,0.9)] ${
                  pan.enabled ? 'bg-[#38BDF8]' : 'bg-zinc-500'
                }`}
              />
            </div>
            <p className="mt-2 text-[10px] text-zinc-500 text-center">
              Drag spatial target to pan · Double-click to reset to Center Front
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
