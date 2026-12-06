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
    <div className="shrink-0 min-h-[40px] py-1 lg-glass-soft border-b border-white/[0.08] px-4 flex flex-wrap items-center justify-between gap-3 text-[12px] select-none">
      <div className="flex items-center gap-2.5 min-w-0 text-white/95">
        <span className="w-6 h-6 rounded-md bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0">
          <Link2 className="w-4 h-4 text-[#F04B5B]" />
        </span>
        <span className="text-white/60 shrink-0">
          Linked from <strong className="text-white font-semibold">{PAGE_LABELS[handoffContext.from]}</strong>:
        </span>
        <span className="truncate text-[#FCA5A5]">{handoffContext.summary}</span>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <button
          onClick={() => {
            const backTo = handoffContext.from;
            clearHandoffContext();
            setActivePage(backTo);
          }}
          className="h-7 px-3 rounded-lg bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[11.5px] text-white inline-flex items-center gap-1.5 cursor-pointer transition-all"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Return to {PAGE_LABELS[handoffContext.from]}</span>
        </button>
        <button
          onClick={clearHandoffContext}
          aria-label="Dismiss handoff banner"
          className="lg-circle-btn w-7 h-7 text-white/70 hover:text-white cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
}
