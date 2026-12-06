import { useStudioStore } from '../../store/useStudioStore';
import { useWorkforceStore } from '../../store/useWorkforceStore';

/**
 * Unified Creator X Studio Logo — single source of truth using the exact
 * transparent white-and-red emblem PNG (`public/brand-logo.png`), paired with
 * a live workload-reactive heartbeat animation (slow idle pulse -> rapid heavy pulse).
 */

export function useLogoHeartbeatClass(): string {
  const generationTasks = useStudioStore((s) => s.generationTasks);
  const aiBusy = useStudioStore((s) => s.aiControlStatus?.busy ?? false);
  const runs = useWorkforceStore((s) => s.runs);

  const activeGenCount = generationTasks.filter(
    (t) => t.status === 'processing' || t.status === 'queued'
  ).length;
  const activeWfCount = runs.filter(
    (r) => r.status === 'running' || r.status === 'awaiting_approval'
  ).length;

  const loadScore = activeGenCount + (aiBusy ? 1 : 0) + activeWfCount * 2;
  if (loadScore >= 2) return 'cx-logo-beat-heavy';
  if (loadScore === 1) return 'cx-logo-beat-mid';
  return 'cx-logo-beat-low';
}

/**
 * Bare transparent white-and-red emblem (used inline in `Creator [Logo] Studio`).
 */
export function BrandMark({
  size = 28,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  const beatCls = useLogoHeartbeatClass();

  return (
    <img
      src="./brand-logo.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 object-contain select-none ${beatCls} ${className}`}
    />
  );
}

/**
 * Full rounded dark graphite studio badge wrapping the exact transparent white-and-red logo.
 */
export function AppLogo({
  size = 26,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  const beatCls = useLogoHeartbeatClass();

  return (
    <span
      role="img"
      aria-label="Creator X Studio Logo"
      style={{
        width: size,
        height: size,
        borderRadius: Math.max(4, Math.round(size * 0.22)),
      }}
      className={`inline-flex items-center justify-center overflow-hidden shrink-0 bg-gradient-to-br from-[#1E1F24] to-[#0D0E12] border border-white/15 shadow-sm select-none ${className}`}
    >
      <img
        src="./brand-logo.png"
        alt="Creator X Studio"
        draggable={false}
        className={`w-[90%] h-[90%] object-contain select-none ${beatCls}`}
      />
    </span>
  );
}

/**
 * Inline wordmark replacing "X" with the enlarged beating emblem: Creator [Logo] Studio
 */
export function BrandWordmark({
  markSize = 24,
  className = '',
  showStudio = true,
}: {
  markSize?: number;
  className?: string;
  showStudio?: boolean;
}) {
  return (
    <span className={`inline-flex items-center gap-[0.26em] whitespace-nowrap ${className}`}>
      <span>Creator</span>
      <BrandMark size={markSize} />
      {showStudio && <span>Studio</span>}
    </span>
  );
}
