import { useRef, useState } from 'react';

interface ResizeHandleProps {
  direction: 'horizontal' | 'vertical';
  onDelta: (deltaPx: number) => void;
  onReset?: () => void;
  className?: string;
}

/**
 * Tactile DaVinci Resolve-style draggable splitter handle.
 * - direction="horizontal": drags left/right (resizes columns)
 * - direction="vertical": drags up/down (resizes rows)
 * - Double-click resets panel size to default.
 */
export function ResizeHandle({
  direction,
  onDelta,
  onReset,
  className = '',
}: ResizeHandleProps) {
  const [dragging, setDragging] = useState(false);
  const lastPos = useRef(0);

  const isHorizontal = direction === 'horizontal';

  return (
    <div
      role="separator"
      aria-orientation={isHorizontal ? 'vertical' : 'horizontal'}
      title="Drag to resize • Double-click to reset"
      onDoubleClick={onReset}
      onPointerDown={(e) => {
        e.preventDefault();
        e.currentTarget.setPointerCapture(e.pointerId);
        lastPos.current = isHorizontal ? e.clientX : e.clientY;
        setDragging(true);
      }}
      onPointerMove={(e) => {
        if (!dragging) return;
        const current = isHorizontal ? e.clientX : e.clientY;
        const delta = current - lastPos.current;
        if (delta !== 0) {
          lastPos.current = current;
          onDelta(delta);
        }
      }}
      onPointerUp={(e) => {
        if (dragging) {
          e.currentTarget.releasePointerCapture(e.pointerId);
          setDragging(false);
        }
      }}
      onPointerCancel={() => setDragging(false)}
      className={`group relative shrink-0 z-20 flex items-center justify-center transition-all duration-200 touch-none select-none ${
        isHorizontal
          ? 'w-[7px] cursor-col-resize bg-transparent hover:bg-white/[0.04]'
          : 'h-[7px] cursor-row-resize bg-transparent hover:bg-white/[0.04]'
      } ${dragging ? '!bg-white/[0.09]' : ''} ${className}`}
    >
      <span
        className={`rounded-full transition-all duration-200 ${
          isHorizontal ? 'w-[2px] h-8 group-hover:h-11' : 'h-[2px] w-11 group-hover:w-16'
        } ${
          dragging
            ? 'bg-white/85 shadow-[0_0_12px_rgba(255,255,255,0.55)] scale-110'
            : 'bg-white/15 group-hover:bg-white/55'
        }`}
      />
    </div>
  );
}
