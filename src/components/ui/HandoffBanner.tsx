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
    <div className="shrink-0 h-8 bg-[#191C21] border-b border-[#30353E] px-4 flex items-center justify-between gap-3 text-[11px] select-none">
      <div className="flex items-center gap-2 min-w-0 text-[#F2F4F7]">
        <Link2 className="w-3.5 h-3.5 text-[#69A9E8] shrink-0" />
        <span className="text-[#A6ADB8] shrink-0">
          Linked from <strong className="text-[#F2F4F7]">{PAGE_LABELS[handoffContext.from]}</strong>:
        </span>
        <span className="truncate text-[#69A9E8]">{handoffContext.summary}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => {
            const backTo = handoffContext.from;
            clearHandoffContext();
            setActivePage(backTo);
          }}
          className="h-6 px-2 rounded bg-[#22262D] hover:bg-[#2A2F38] border border-[#30353E] text-[11px] text-[#F2F4F7] inline-flex items-center gap-1 cursor-pointer"
        >
          <ArrowLeft className="w-3 h-3" />
          <span>Return to {PAGE_LABELS[handoffContext.from]}</span>
        </button>
        <button
          onClick={clearHandoffContext}
          aria-label="Dismiss handoff banner"
          className="p-1 rounded text-[#A6ADB8] hover:text-[#F2F4F7] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
