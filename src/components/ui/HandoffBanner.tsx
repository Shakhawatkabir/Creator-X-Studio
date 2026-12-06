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
    <div className="shrink-0 h-9 lg-glass-soft border-b border-white/[0.08] px-4 flex items-center justify-between gap-3 text-[11px] select-none">
      <div className="flex items-center gap-2 min-w-0 text-white/95">
        <span className="w-5 h-5 rounded-full bg-white/[0.08] border border-white/15 flex items-center justify-center shrink-0">
          <Link2 className="w-3 h-3 text-[#F04B5B]" />
        </span>
        <span className="text-white/55 shrink-0">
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
          className="h-6 px-3 rounded-full bg-white/[0.08] hover:bg-white/[0.15] border border-white/15 text-[11px] text-white inline-flex items-center gap-1.5 cursor-pointer transition-all"
        >
          <ArrowLeft className="w-3 h-3" />
          <span>Return to {PAGE_LABELS[handoffContext.from]}</span>
        </button>
        <button
          onClick={clearHandoffContext}
          aria-label="Dismiss handoff banner"
          className="lg-circle-btn w-6 h-6 text-white/60 hover:text-white cursor-pointer"
        >
          <X className="w-3 h-3" />
        </button>
      </div>
    </div>
  );
}
