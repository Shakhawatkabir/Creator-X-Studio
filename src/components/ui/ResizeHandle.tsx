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
      className={`group relative shrink-0 z-20 flex items-center justify-center transition-colors ${
        isHorizontal
          ? 'w-[5px] cursor-col-resize bg-[#121317] hover:bg-[#e5484d]/35'
          : 'h-[5px] cursor-row-resize bg-[#121317] hover:bg-[#e5484d]/35'
      } ${dragging ? '!bg-[#e5484d]/60' : ''} ${className}`}
    >
      <span
        className={`rounded-full transition-all ${
          isHorizontal ? 'w-[1.5px] h-7' : 'h-[1.5px] w-10'
        } ${
          dragging
            ? 'bg-[#f25f64]'
            : 'bg-[#343847] group-hover:bg-[#e5484d]'
        }`}
      />
    </div>
  );
}
