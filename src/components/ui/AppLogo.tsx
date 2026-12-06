/**
 * Unified Creator X Studio Logo — single source of truth used across
 * TopBar, BottomDock, SplashScreen, ProjectManagerModal, DesktopUpdaterBanner,
 * public/favicon.svg, and scripts/generate-win-icon.mjs.
 */

export const BRAND_MARK_PATH =
  'M10.5 51 L32 13 L53.5 13 L42.7 32 L40.8 28.8 L47.7 16.5 L34.0 16.5 L16.3 47.5 L30.2 47.5 L32.0 51 Z';

/**
 * Bare vivid-red geometric ribbon emblem (used inline as the "X" in Creator [Logo] Studio).
 */
export function BrandMark({
  size = 18,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-hidden="true"
      className={`inline-block shrink-0 ${className}`}
    >
      <path d={BRAND_MARK_PATH} fill="#FF0A0A" />
    </svg>
  );
}

/**
 * Full rounded dark graphite studio badge containing the unified Creator X emblem.
 */
export function AppLogo({
  size = 26,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      viewBox="0 0 64 64"
      width={size}
      height={size}
      aria-label="Creator X Studio Logo"
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id="cxLogoBg" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#1E1F24" />
          <stop offset="100%" stopColor="#0D0E12" />
        </linearGradient>
      </defs>
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill="url(#cxLogoBg)"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="2.5"
      />
      <g transform="translate(8.3 8.3) scale(0.74)">
        <path d={BRAND_MARK_PATH} fill="#FF0A0A" />
      </g>
    </svg>
  );
}

/**
 * Inline wordmark replacing "X" with the red emblem: Creator [Logo] Studio
 */
export function BrandWordmark({
  markSize = 14,
  className = '',
  showStudio = true,
}: {
  markSize?: number;
  className?: string;
  showStudio?: boolean;
}) {
  return (
    <span className={`inline-flex items-center gap-[0.28em] whitespace-nowrap ${className}`}>
      <span>Creator</span>
      <BrandMark size={markSize} />
      {showStudio && <span>Studio</span>}
    </span>
  );
}
