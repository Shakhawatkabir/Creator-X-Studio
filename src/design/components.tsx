import { useEffect, useState, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from 'react';
import { X } from 'lucide-react';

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
    size === 'sm' ? 'w-8 h-8' : size === 'lg' ? 'w-11 h-11' : 'w-9 h-9';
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
 * Frosted green capsule switch.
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
      className={`inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-md border text-[11px] font-medium backdrop-blur-md ${toneCls} ${className}`}
    >
      {children}
    </span>
  );
}

/* ── Unified Pro Studio Primitives (Phase 02) ─────────────────────────────── */

export type StudioButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'success';
export type StudioButtonSize = 'xs' | 'sm' | 'md';

export function StudioButton({
  variant = 'secondary',
  size = 'sm',
  className = '',
  children,
  type = 'button',
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: StudioButtonVariant;
  size?: StudioButtonSize;
}) {
  const sizeCls =
    size === 'xs'
      ? 'h-6 px-2 text-[10.5px] rounded'
      : size === 'md'
        ? 'h-8 px-3.5 text-[12px] rounded-lg'
        : 'h-7 px-2.5 text-[11px] rounded-md';
  const variantCls =
    variant === 'primary'
      ? 'bg-[#F04B5B] hover:bg-[#DC2626] text-white border border-white/20 font-semibold'
      : variant === 'danger'
        ? 'bg-rose-600/20 hover:bg-rose-600/35 text-rose-200 border border-rose-500/45 font-medium'
        : variant === 'success'
          ? 'bg-emerald-600/20 hover:bg-emerald-600/35 text-emerald-200 border border-emerald-500/45 font-medium'
          : variant === 'ghost'
            ? 'bg-transparent hover:bg-white/[0.07] text-zinc-300 hover:text-white border border-transparent'
            : 'bg-white/[0.05] hover:bg-white/[0.1] text-zinc-200 hover:text-white border border-white/[0.1]';

  return (
    <button
      type={type}
      className={`inline-flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${sizeCls} ${variantCls} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}

export function StudioInput({
  className = '',
  ...rest
}: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      className={`studio-input h-8 px-2.5 text-[11.5px] text-zinc-100 placeholder:text-zinc-500 ${className}`}
      {...rest}
    />
  );
}

export function StudioTextarea({
  className = '',
  ...rest
}: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      className={`studio-input p-2.5 text-[11.5px] text-zinc-100 placeholder:text-zinc-500 ${className}`}
      {...rest}
    />
  );
}

export function StudioPanel({
  children,
  className = '',
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`bg-[#111115] border border-white/[0.08] rounded-lg overflow-hidden ${className}`}
    >
      {children}
    </div>
  );
}

export function StudioPanelHeader({
  title,
  subtitle,
  actions,
  className = '',
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`px-3 py-2 border-b border-white/[0.06] bg-[#16161B] flex items-center justify-between gap-2 ${className}`}
    >
      <div className="min-w-0">
        <div className="text-[11.5px] font-semibold text-zinc-100 truncate">{title}</div>
        {subtitle && <div className="text-[10px] text-zinc-400 truncate">{subtitle}</div>}
      </div>
      {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
    </div>
  );
}

export interface StudioTabItem<T extends string = string> {
  id: T;
  label: string;
  count?: number;
  icon?: ReactNode;
}

export function StudioTabs<T extends string>({
  tabs,
  activeId,
  onChange,
  className = '',
}: {
  tabs: StudioTabItem<T>[];
  activeId: T;
  onChange: (id: T) => void;
  className?: string;
}) {
  return (
    <div
      role="tablist"
      className={`inline-flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#09090B] border border-white/[0.07] ${className}`}
    >
      {tabs.map((tab) => {
        const active = tab.id === activeId;
        return (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(tab.id)}
            className={`h-7 px-2.5 rounded-md text-[11px] font-medium inline-flex items-center gap-1.5 cursor-pointer transition-colors ${
              active
                ? 'bg-[#F04B5B]/20 border border-[#F04B5B]/45 text-white'
                : 'border border-transparent text-zinc-400 hover:text-white hover:bg-white/[0.05]'
            }`}
          >
            {tab.icon}
            <span>{tab.label}</span>
            {typeof tab.count === 'number' && (
              <span className="px-1 py-0.2 rounded bg-white/[0.07] text-[9.5px] font-mono text-zinc-300">
                {tab.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export type WorkflowStatusState =
  | 'draft'
  | 'generating'
  | 'processing'
  | 'in_review'
  | 'approved'
  | 'rejected'
  | 'failed'
  | 'outdated'
  | 'synced';

export function StudioStatusBadge({
  status,
  label,
  className = '',
}: {
  status: WorkflowStatusState;
  label?: string;
  className?: string;
}) {
  const map: Record<WorkflowStatusState, { defaultLabel: string; cls: string }> = {
    draft: {
      defaultLabel: 'Draft',
      cls: 'bg-white/[0.06] border-white/[0.12] text-zinc-300',
    },
    generating: {
      defaultLabel: 'Generating',
      cls: 'bg-[#F04B5B]/15 border-[#F04B5B]/40 text-[#FCA5A5]',
    },
    processing: {
      defaultLabel: 'Processing',
      cls: 'bg-[#F04B5B]/15 border-[#F04B5B]/40 text-[#FCA5A5]',
    },
    in_review: {
      defaultLabel: 'Ready for Review',
      cls: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
    },
    approved: {
      defaultLabel: 'Approved',
      cls: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
    },
    synced: {
      defaultLabel: 'Synced',
      cls: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-300',
    },
    rejected: {
      defaultLabel: 'Rejected',
      cls: 'bg-rose-500/15 border-rose-500/45 text-rose-300',
    },
    failed: {
      defaultLabel: 'Failed',
      cls: 'bg-rose-500/20 border-rose-500/50 text-rose-200',
    },
    outdated: {
      defaultLabel: 'Outdated',
      cls: 'bg-amber-500/15 border-amber-500/45 text-amber-300',
    },
  };
  const cfg = map[status];
  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-medium whitespace-nowrap ${cfg.cls} ${className}`}
    >
      {label ?? cfg.defaultLabel}
    </span>
  );
}

export function StudioModal({
  open,
  title,
  onClose,
  children,
  footer,
  maxWidthClass = 'max-w-lg',
}: {
  open: boolean;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      className="fixed inset-0 z-[110] bg-black/75 backdrop-blur-md flex items-center justify-center p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} bg-[#141418] border border-white/[0.14] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[88vh]`}
      >
        <div className="px-4 py-3 border-b border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
          <div className="text-[13px] font-semibold text-white truncate">{title}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-7 h-7 rounded-md bg-white/[0.05] hover:bg-white/[0.12] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && (
          <div className="px-4 py-2.5 border-t border-white/[0.08] bg-[#101014] flex items-center justify-end gap-2 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}

export function StudioDrawer({
  open,
  side = 'right',
  width = 300,
  title,
  onClose,
  children,
}: {
  open: boolean;
  side?: 'left' | 'right';
  width?: number;
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
}) {
  if (!open) return null;
  return (
    <aside
      style={{ width: `${width}px` }}
      className={`shrink-0 bg-[#111115] ${
        side === 'left' ? 'border-r' : 'border-l'
      } border-white/[0.07] flex flex-col h-full min-h-0 overflow-hidden`}
    >
      <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between gap-2 shrink-0">
        <div className="text-[11.5px] font-semibold text-zinc-100 truncate">{title}</div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close drawer"
          className="w-6 h-6 rounded bg-white/[0.04] hover:bg-white/[0.1] flex items-center justify-center text-zinc-400 hover:text-white cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
      <div className="flex-1 min-h-0 overflow-y-auto">{children}</div>
    </aside>
  );
}

export interface StudioContextMenuItem {
  id: string;
  label: string;
  icon?: ReactNode;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  onSelect: () => void;
}

export function StudioContextMenu({
  position,
  items,
  onClose,
}: {
  position: { x: number; y: number } | null;
  items: StudioContextMenuItem[];
  onClose: () => void;
}) {
  useEffect(() => {
    if (!position) return;
    const dismiss = () => onClose();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('pointerdown', dismiss);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('pointerdown', dismiss);
      window.removeEventListener('keydown', onKey);
    };
  }, [position, onClose]);

  if (!position) return null;

  const left =
    typeof window !== 'undefined' ? Math.min(window.innerWidth - 220, Math.max(8, position.x)) : position.x;
  const top =
    typeof window !== 'undefined' ? Math.min(window.innerHeight - 280, Math.max(8, position.y)) : position.y;

  return (
    <div
      style={{ left: `${left}px`, top: `${top}px` }}
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed z-[130] w-52 rounded-lg bg-[#16161B] border border-white/[0.15] shadow-2xl py-1 text-[11px] text-zinc-200 select-none"
    >
      {items.map((item) => (
        <div key={item.id}>
          {item.dividerBefore && <div className="my-1 border-t border-white/[0.08]" />}
          <button
            type="button"
            disabled={item.disabled}
            onClick={() => {
              item.onSelect();
              onClose();
            }}
            className={`w-full px-3 py-1.5 flex items-center justify-between gap-2 text-left cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed ${
              item.danger
                ? 'text-rose-300 hover:bg-rose-500/20'
                : 'hover:bg-[#F04B5B]/20 hover:text-white'
            }`}
          >
            <span className="flex items-center gap-2 truncate">
              {item.icon}
              <span className="truncate">{item.label}</span>
            </span>
            {item.shortcut && (
              <span className="text-[9.5px] font-mono text-zinc-500 shrink-0">{item.shortcut}</span>
            )}
          </button>
        </div>
      ))}
    </div>
  );
}

export function StudioTooltip({
  content,
  children,
}: {
  content: string;
  children: ReactNode;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <span
      className="relative inline-flex"
      onMouseEnter={() => setVisible(true)}
      onMouseLeave={() => setVisible(false)}
      onFocus={() => setVisible(true)}
      onBlur={() => setVisible(false)}
    >
      {children}
      {visible && content && (
        <span
          role="tooltip"
          className="pointer-events-none absolute bottom-full left-1/2 -translate-x-1/2 mb-1.5 px-2 py-1 rounded bg-[#09090B] border border-white/[0.14] text-[10px] text-zinc-200 whitespace-nowrap shadow-xl z-50"
        >
          {content}
        </span>
      )}
    </span>
  );
}

export function StudioProgressBar({
  value,
  label,
  tone = 'crimson',
}: {
  value?: number;
  label?: string;
  tone?: 'crimson' | 'green' | 'amber';
}) {
  const clamped = typeof value === 'number' ? Math.max(0, Math.min(100, value)) : null;
  const barCls =
    tone === 'green'
      ? 'bg-emerald-400'
      : tone === 'amber'
        ? 'bg-amber-400'
        : 'bg-[#F04B5B]';

  return (
    <div className="space-y-1">
      {label && (
        <div className="flex items-center justify-between text-[10px] text-zinc-400">
          <span className="truncate">{label}</span>
          {clamped !== null && <span className="font-mono text-zinc-300">{Math.round(clamped)}%</span>}
        </div>
      )}
      <div className="h-1.5 rounded-full bg-white/[0.08] overflow-hidden">
        {clamped !== null ? (
          <div style={{ width: `${clamped}%` }} className={`h-full transition-all duration-200 ${barCls}`} />
        ) : (
          <div className={`h-full w-1/3 animate-pulse ${barCls}`} />
        )}
      </div>
    </div>
  );
}
