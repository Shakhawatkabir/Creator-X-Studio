import type { ReactNode } from 'react';

/**
 * Reusable Smoked Liquid Glass Container with carved corners & top specular edge.
 */
export function GlassCard({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`lg-card ${className}`}>{children}</div>;
}

/**
 * Floating Smoked Capsule Bar matching iOS 26 / macOS Tahoe Floating Navigation Dock.
 */
export function GlassCapsule({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return <div className={`lg-dock-capsule ${className}`}>{children}</div>;
}

/**
 * Circular Specular Glass Action Button (Ask AI, Voice, Close, Zoom).
 */
export function GlassCircleButton({
  children,
  onClick,
  title,
  ariaLabel,
  size = 'md',
  className = '',
  disabled = false,
}: {
  children: ReactNode;
  onClick?: () => void;
  title?: string;
  ariaLabel?: string;
  size?: 'sm' | 'md' | 'lg';
  className?: string;
  disabled?: boolean;
}) {
  const dims =
    size === 'sm' ? 'w-7 h-7' : size === 'lg' ? 'w-10 h-10' : 'w-8 h-8';
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title={title}
      aria-label={ariaLabel ?? title}
      className={`lg-circle-btn lg-pop ${dims} ${className}`}
    >
      {children}
    </button>
  );
}

/**
 * Apple Liquid Glass Switch (mirrors iOS/macOS frosted green capsule toggle).
 */
export function GlassSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label?: string;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 cursor-pointer select-none"
    >
      <span
        className={`relative w-10 h-6 rounded-full p-0.5 transition-colors duration-200 border ${
          checked
            ? 'bg-[#30D158]/85 border-white/30 shadow-[inset_0_1px_1px_rgba(255,255,255,0.35),0_0_14px_-2px_rgba(48,209,88,0.6)]'
            : 'bg-white/[0.1] border-white/15'
        }`}
      >
        <span
          className={`block w-4.5 h-4.5 rounded-full bg-white shadow-md transition-transform duration-200 ${
            checked ? 'translate-x-4' : 'translate-x-0'
          }`}
        />
      </span>
      {label && <span className="text-[12px] text-[#F5F7FA]">{label}</span>}
    </button>
  );
}

/**
 * Specular Glass Badge Pill for counters, status signals, and metadata tags.
 */
export function GlassBadge({
  children,
  tone = 'neutral',
  className = '',
}: {
  children: ReactNode;
  tone?: 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'crimson';
  className?: string;
}) {
  const toneCls =
    tone === 'green'
      ? 'bg-[#30D158]/14 border-[#30D158]/40 text-[#4ADE80]'
      : tone === 'amber'
        ? 'bg-[#FF9F0A]/14 border-[#FF9F0A]/40 text-[#FBBF24]'
        : tone === 'red'
          ? 'bg-[#FF453A]/15 border-[#FF453A]/45 text-[#FF6961]'
          : tone === 'blue'
            ? 'bg-[#0A84FF]/16 border-[#0A84FF]/45 text-[#64B5FF]'
            : tone === 'crimson'
              ? 'bg-[#F04B5B]/18 border-[#F04B5B]/45 text-[#FF8A95]'
              : 'bg-white/[0.07] border-white/[0.15] text-[#D2D6DF]';

  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full border text-[11px] font-medium backdrop-blur-md ${toneCls} ${className}`}
    >
      {children}
    </span>
  );
}
