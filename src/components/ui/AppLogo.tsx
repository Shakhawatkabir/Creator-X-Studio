/**
 * Unified Creator X Studio Logo — single source of truth used across
 * TopBar, BottomDock, ProjectManagerModal, and matched 1:1 with public/favicon.svg.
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
          <stop offset="100%" stopColor="#0E0F12" />
        </linearGradient>
        <linearGradient id="cxLogoAccent" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#FF5F6D" />
          <stop offset="100%" stopColor="#DC2626" />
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
      <path
        d="M19 18L32 32L19 46"
        fill="none"
        stroke="#FFFFFF"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M45 18L32 32L45 46"
        fill="none"
        stroke="url(#cxLogoAccent)"
        strokeWidth="6.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="32" r="3.5" fill="#FFFFFF" />
    </svg>
  );
}
