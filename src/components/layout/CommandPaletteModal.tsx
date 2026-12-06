import { useEffect, useState } from 'react';
import { ArrowRight, Search, X } from 'lucide-react';
import { useStudioStore } from '../../store/useStudioStore';
import type { StudioPageId } from '../../types/studio';
import {
  exportAllPromptsTxt,
  exportFullProjectJson,
  exportIdeaAndStoryMarkdown,
  exportSubtitlesSrt,
} from '../../utils/exporters';

export function CommandPaletteModal({
  open,
  onClose,
  onOpenProjects,
}: {
  open: boolean;
  onClose: () => void;
  onOpenProjects: () => void;
}) {
  const { project, setActivePage, addScene, addCharacter, setSettingsOpen } = useStudioStore();
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (open) setQuery('');
  }, [open]);

  if (!open) return null;

  const actions: { label: string; category: string; run: () => void }[] = [
    ...([
      ['brainstorm', 'Go to 1. Idea (Natural Language & Production Blueprint)'],
      ['characters', 'Go to 2. Cast (Characters, Turnarounds & Scene Appearances)'],
      ['storyboard', 'Go to 3. Board (Storyboard Shots & Continuity)'],
      ['images', 'Go to 4. Image Studio (Start/End + Upscayl)'],
      ['video', 'Go to 5. Video & Sound (Wan / LTX / VO / Music / SFX)'],
      ['edit', 'Go to 6. Edit Page (NLE Timeline)'],
      ['color', 'Go to 7. Color Grading (Wheels, Nodes & LUTs)'],
      ['audio', 'Go to 8. Fairlight Audio (VO, Music, SFX)'],
      ['deliver', 'Go to 9. Deliver & Granular Exports'],
    ] as [StudioPageId, string][]).map(([id, label]) => ({
      label,
      category: 'Navigate',
      run: () => setActivePage(id),
    })),
    { label: 'Add New Character Profile', category: 'Create', run: () => { addCharacter(); setActivePage('characters'); } },
    { label: 'Add New Shot to Board', category: 'Create', run: () => { addScene(); setActivePage('storyboard'); } },
    { label: 'Open Project Manager', category: 'Studio', run: onOpenProjects },
    { label: 'Configure Local AI Engines (Ollama / Upscayl / ComfyUI)', category: 'Studio', run: () => setSettingsOpen(true) },
    { label: 'Export Idea & Story (.md)', category: 'Export', run: () => exportIdeaAndStoryMarkdown(project) },
    { label: 'Export All AI Prompts (.txt)', category: 'Export', run: () => exportAllPromptsTxt(project) },
    { label: 'Export Subtitles (.srt)', category: 'Export', run: () => exportSubtitlesSrt(project) },
    { label: 'Export Full Project Backup (.json)', category: 'Export', run: () => exportFullProjectJson(project) },
  ];

  const filtered = actions.filter((a) =>
    `${a.label} ${a.category}`.toLowerCase().includes(query.toLowerCase())
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 bg-black/70 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-lg bg-[#131926] border border-[#283552] rounded-lg shadow-2xl overflow-hidden"
      >
        <div className="px-3 py-2.5 border-b border-[#212B42] flex items-center gap-2">
          <Search className="w-4 h-4 text-zinc-400" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Type a command, page, or export action..."
            className="flex-1 bg-transparent text-xs text-zinc-100 focus:outline-none"
          />
          <button onClick={onClose} className="text-zinc-500 hover:text-zinc-200 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="max-h-72 overflow-y-auto p-1.5 space-y-0.5">
          {filtered.map((item) => (
            <button
              key={item.label}
              onClick={() => {
                item.run();
                onClose();
              }}
              className="w-full px-3 py-2 rounded text-left text-xs flex items-center justify-between hover:bg-[#1E273C] text-zinc-200 cursor-pointer"
            >
              <span>{item.label}</span>
              <span className="text-[10px] text-zinc-500 flex items-center gap-1">
                {item.category} <ArrowRight className="w-3 h-3" />
              </span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
