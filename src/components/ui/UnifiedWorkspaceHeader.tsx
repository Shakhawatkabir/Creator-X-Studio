import React from 'react';
import { ArrowRight } from 'lucide-react';

export interface WorkspaceHeaderTab {
  id: string;
  label: string;
  badge?: string | number;
}

interface UnifiedWorkspaceHeaderProps {
  tabs: WorkspaceHeaderTab[];
  activeTab: string;
  onTabChange: (tabId: string) => void;
  telemetry?: string;
  leftExtra?: React.ReactNode;
  rightControls?: React.ReactNode;
  primaryCtaLabel: string;
  onPrimaryCta: () => void;
  primaryCtaDisabled?: boolean;
}

export const UnifiedWorkspaceHeader: React.FC<UnifiedWorkspaceHeaderProps> = ({
  tabs,
  activeTab,
  onTabChange,
  telemetry,
  leftExtra,
  rightControls,
  primaryCtaLabel,
  onPrimaryCta,
  primaryCtaDisabled = false,
}) => {
  return (
    <header className="h-12 shrink-0 px-3 sm:px-4 bg-[#111114] border-b border-white/[0.08] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
      <div className="flex items-center gap-1 min-w-0">
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onTabChange(tab.id)}
              className={`h-8 px-2.5 rounded-md text-[12px] font-medium whitespace-nowrap flex items-center gap-1.5 transition-colors ${
                isActive
                  ? 'bg-[#EF4444]/15 text-[#F4F4F5] border border-[#EF4444]/50'
                  : 'text-[#A1A1AA] hover:text-[#F4F4F5] hover:bg-white/[0.04] border border-transparent'
              }`}
            >
              <span>{tab.label}</span>
              {tab.badge !== undefined && (
                <span
                  className={`px-1.5 py-0.5 rounded text-[10px] font-mono ${
                    isActive ? 'bg-[#EF4444]/25 text-[#F4F4F5]' : 'bg-white/[0.06] text-[#A1A1AA]'
                  }`}
                >
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
        {leftExtra}
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {telemetry && (
          <span className="hidden xl:inline-flex items-center px-2 py-1 rounded bg-[#16161A] border border-white/[0.08] text-[11px] font-mono text-[#A1A1AA] whitespace-nowrap">
            {telemetry}
          </span>
        )}
        {rightControls}
        <button
          type="button"
          disabled={primaryCtaDisabled}
          onClick={onPrimaryCta}
          className="h-8 px-3 rounded-md bg-[#E11D48] hover:bg-[#EF4444] disabled:opacity-50 text-[#F4F4F5] text-[12px] font-semibold whitespace-nowrap inline-flex items-center gap-1.5 transition-colors shadow-[0_0_16px_rgba(225,29,72,0.25)]"
        >
          <span>{primaryCtaLabel}</span>
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </header>
  );
};
