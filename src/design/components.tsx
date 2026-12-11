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
      ? 'h-7 px-2.5 text-[11px] rounded-[6px]'
      : size === 'md'
        ? 'h-9 px-4 text-[13px] rounded-[8px]'
        : 'h-8 px-3 text-[12px] rounded-[6px]';
  const variantCls =
    variant === 'primary'
      ? 'bg-[#F04B5B] hover:bg-[#E63850] text-white border border-[#E63850] font-semibold'
      : variant === 'danger'
        ? 'bg-[#EF4444]/15 hover:bg-[#EF4444]/25 text-[#FCA5A5] border border-[#EF4444]/45 font-medium'
        : variant === 'success'
          ? 'bg-[#22C55E]/15 hover:bg-[#22C55E]/25 text-[#4ADE80] border border-[#22C55E]/45 font-medium'
          : variant === 'ghost'
            ? 'bg-transparent hover:bg-[#1C1C20] text-[#A1A1AA] hover:text-[#F4F4F5] border border-transparent'
            : 'bg-[#1C1C20] hover:bg-[#25252B] text-[#F4F4F5] border border-[#303036]';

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
      className={`studio-input h-8 px-2.5 text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] ${className}`}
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
      className={`studio-input p-2.5 text-[13px] text-[#F4F4F5] placeholder:text-[#71717A] ${className}`}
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
      className={`bg-[#151518] border border-[#303036] rounded-[8px] overflow-hidden ${className}`}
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
      className={`px-3 py-2 border-b border-[#303036] bg-[#151518] flex items-center justify-between gap-2 ${className}`}
    >
      <div className="min-w-0">
        <div className="text-[13px] font-semibold text-[#F4F4F5] truncate">{title}</div>
        {subtitle && <div className="text-[11px] text-[#A1A1AA] truncate">{subtitle}</div>}
      </div>
      {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function StudioPageHeader({
  title,
  subtitle,
  contextBadge,
  actions,
  className = '',
}: {
  title: string;
  subtitle?: string;
  contextBadge?: ReactNode;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <header
      className={`px-4 py-2.5 bg-[#101012] border-b border-[#303036] flex flex-wrap items-center justify-between gap-3 shrink-0 ${className}`}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="min-w-0">
          <div className="flex items-center gap-2.5">
            <h1 className="text-[20px] leading-tight font-semibold tracking-tight text-[#F4F4F5] truncate">
              {title}
            </h1>
            {contextBadge}
          </div>
          {subtitle && (
            <p className="text-[12px] text-[#A1A1AA] mt-0.5 truncate">{subtitle}</p>
          )}
        </div>
      </div>
      {actions && <div className="flex items-center flex-wrap gap-2 shrink-0">{actions}</div>}
    </header>
  );
}

export function StudioSectionHeader({
  title,
  count,
  actions,
  className = '',
}: {
  title: string;
  count?: number | string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`flex items-center justify-between gap-2 ${className}`}>
      <div className="flex items-center gap-2 min-w-0">
        <h2 className="text-[15px] font-semibold text-[#F4F4F5] truncate">{title}</h2>
        {count !== undefined && (
          <span className="px-1.5 py-0.5 rounded bg-[#1C1C20] border border-[#303036] text-[11px] font-mono text-[#A1A1AA]">
            {count}
          </span>
        )}
      </div>
      {actions && <div className="flex items-center gap-1.5 shrink-0">{actions}</div>}
    </div>
  );
}

export function StudioEmptyState({
  icon,
  title,
  description,
  actionLabel,
  onAction,
  className = '',
}: {
  icon?: ReactNode;
  title: string;
  description: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}) {
  return (
    <div
      className={`p-6 rounded-[8px] bg-[#151518] border border-dashed border-[#303036] flex flex-col items-center justify-center text-center gap-2 ${className}`}
    >
      {icon && (
        <div className="w-9 h-9 rounded-[8px] bg-[#1C1C20] border border-[#303036] flex items-center justify-center text-[#A1A1AA]">
          {icon}
        </div>
      )}
      <div className="text-[13px] font-semibold text-[#F4F4F5]">{title}</div>
      <p className="text-[12px] text-[#71717A] max-w-md">{description}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-1 h-8 px-3.5 rounded-[6px] bg-[#F04B5B] hover:bg-[#E63850] text-white text-[12px] font-semibold cursor-pointer transition-colors"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}

export function StudioCard({
  selected = false,
  onClick,
  children,
  className = '',
}: {
  selected?: boolean;
  onClick?: () => void;
  children: ReactNode;
  className?: string;
}) {
  const baseCls = `rounded-[8px] border transition-colors ${
    selected
      ? 'bg-[#1C1C20] border-[#F04B5B]'
      : 'bg-[#151518] border-[#303036] hover:border-[#3F3F46]'
  } ${className}`;
  if (onClick) {
    return (
      <div role="button" tabIndex={0} onClick={onClick} onKeyDown={(e) => e.key === 'Enter' && onClick()} className={`${baseCls} cursor-pointer`}>
        {children}
      </div>
    );
  }
  return <div className={baseCls}>{children}</div>;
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
        className={`w-full ${maxWidthClass} bg-[#151518] border border-[#303036] rounded-[10px] shadow-2xl overflow-hidden flex flex-col max-h-[88vh]`}
      >
        <div className="px-4 py-3 border-b border-[#303036] flex items-center justify-between gap-2 shrink-0">
          <div className="text-[13px] font-semibold text-[#F4F4F5] truncate">{title}</div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="w-7 h-7 rounded-[6px] bg-[#1C1C20] hover:bg-[#25252B] border border-[#303036] flex items-center justify-center text-[#A1A1AA] hover:text-[#F4F4F5] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-4">{children}</div>
        {footer && (
          <div className="px-4 py-2.5 border-t border-[#303036] bg-[#101012] flex items-center justify-end gap-2 shrink-0">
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
      className="fixed z-[130] w-52 rounded-[8px] bg-[#1C1C20] border border-[#303036] shadow-2xl py-1 text-[11.5px] text-[#F4F4F5] select-none"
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
