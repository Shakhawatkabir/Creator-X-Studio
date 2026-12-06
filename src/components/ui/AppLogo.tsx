/**
 * Unified Creator X Studio Logo — single source of truth using the exact
 * transparent white-and-red emblem PNG (`public/brand-logo.png`).
 */

/**
 * Bare transparent white-and-red emblem (used inline in `Creator [Logo] Studio`).
 */
export function BrandMark({
  size = 18,
  className = '',
}: {
  size?: number;
  className?: string;
}) {
  return (
    <img
      src="./brand-logo.png"
      alt=""
      aria-hidden="true"
      draggable={false}
      style={{ width: size, height: size }}
      className={`inline-block shrink-0 object-contain select-none ${className}`}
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
        className="w-[84%] h-[84%] object-contain select-none"
      />
    </span>
  );
}

/**
 * Inline wordmark replacing "X" with the logo: Creator [Logo] Studio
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
