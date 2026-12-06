import { ArrowLeft, Link2, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { StudioPageId } from '../../types/studio';

const PAGE_LABELS: Record<StudioPageId, string> = {
  brainstorm: 'Idea (Brainstorm)',
  storyboard: 'Board (Storyboard)',
  characters: 'Cast (Characters)',
  images: 'Image Studio',
  video: 'Video Motion',
  edit: 'Edit Timeline',
  color: 'Color',
  audio: 'Audio',
  deliver: 'Export',
};

export function HandoffBanner() {
  const { activePage, handoffContext, setActivePage, clearHandoffContext } = useStudioStore();

  if (!handoffContext || handoffContext.to !== activePage) return null;

  return (
    <div className="shrink-0 h-8 bg-[#121A30] border-b border-[#263252] px-4 flex items-center justify-between gap-3 text-[11px] select-none">
      <div className="flex items-center gap-2 min-w-0 text-[#F8FAFC]">
        <Link2 className="w-3.5 h-3.5 text-[#7FB2FF] shrink-0" />
        <span className="text-[#94A3B8] shrink-0">
          Linked from <strong className="text-[#F8FAFC]">{PAGE_LABELS[handoffContext.from]}</strong>:
        </span>
        <span className="truncate text-[#7FB2FF]">{handoffContext.summary}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => {
            const backTo = handoffContext.from;
            clearHandoffContext();
            setActivePage(backTo);
          }}
          className="h-6 px-2 rounded bg-[#1A2440] hover:bg-[#223052] border border-[#263252] text-[11px] text-[#F8FAFC] inline-flex items-center gap-1 cursor-pointer"
        >
          <ArrowLeft className="w-3 h-3" />
          <span>Return to {PAGE_LABELS[handoffContext.from]}</span>
        </button>
        <button
          onClick={clearHandoffContext}
          aria-label="Dismiss handoff banner"
          className="p-1 rounded text-[#94A3B8] hover:text-[#F8FAFC] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
